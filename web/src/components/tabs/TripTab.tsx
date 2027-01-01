import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Droplets,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Fuel,
  Landmark,
  Lock,
  MapPin,
  Phone,
  PhoneCall,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CAR_COLOR_OPTIONS, getCarPalette, MORANDI_COLORS } from '../../constants/colors';
import { findMountainSpot, TAIWAN_MOUNTAIN_SPOTS } from '../../constants/taiwanMountains';
import { useApp } from '../../context/AppContext';
import {
  CHARTER_DRIVER_ID,
  type BloodType,
  type CarColorTag,
  type Member,
  type SafetyCheckInStatus,
  type TripInfo,
  type Vehicle,
} from '../../types/schema';
import { buildStayBehindReportText, downloadInsuranceCsv } from '../../utils/exportHelpers';
import { formatTaiwanDateTime, getTaiwanTodayString } from '../../utils/date';
import { generateUniqueId } from '../../utils/id';
import {
  canPerformLeaderAction,
  getEffectivePurgeDays,
  hasSensitiveMemberChanges,
  isValidFourDigitPin,
} from '../../utils/memberPrivacy';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

function computeDays(start: string, end: string): number {
  if (!start || !end) return 1;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 1;
}

function buildGoogleMapsUrl(customUrl?: string, placeName?: string): string {
  const raw = (customUrl || '').trim();
  if (raw) {
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  }
  const query = (placeName || '').trim();
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function TripTab() {
  const { data, myMemberId, isMockMode, mutateRecord, showToast } = useApp();
  const trip: TripInfo | undefined = data.行程資訊[0];
  const vehicles = data.車輛;
  const members = data.人員;
  const isLeaderOrUnrestricted = canPerformLeaderAction(trip, myMemberId);
  const leaderName = trip?.領隊ID
    ? members.find((m) => m.人員ID === trip.領隊ID)?.姓名 || trip.領隊ID
    : '';
  const purgeDays = getEffectivePurgeDays(trip);

  // 行程資訊編輯
  const [editingTrip, setEditingTrip] = useState(false);
  const [tripDraft, setTripDraft] = useState<TripInfo>({
    行程ID: 'T01',
    行程名稱: '',
    出發日期: '',
    結束日期: '',
    天數: 1,
    總集合地點: '',
    總集合地圖連結: '',
    緊急聯絡人: '',
    備註: '',
  });

  // 車輛新增／編輯彈窗
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [vehicleDirty, setVehicleDirty] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehicleDraft, setVehicleDraft] = useState<Omit<Vehicle, '車輛ID'>>({
    車輛名稱: '',
    色系標籤: '藍',
    集合出發地點: '',
    集合地圖連結: '',
    主駕駛ID: '',
    副駕駛ID: '',
    車資代付者ID: '',
    座位上限: 4,
    油錢過路停車總計: 0,
    備註: '',
  });

  // 人員新增／編輯彈窗
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberDirty, setMemberDirty] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberDraft, setMemberDraft] = useState<Omit<Member, '人員ID'>>({
    姓名: '',
    綽號: '',
    出發地: '',
    搭乘車輛ID: '',
    角色備註: '',
    手機: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
    銀行代碼: '',
    匯款帳號: '',
    血型同意分享: false,
    血型: '',
    藥物過敏: '',
    慢性病史: '',
    性別: '',
    年紀: '',
  });

  const [showAllMembers, setShowAllMembers] = useState(true);
  const [emergencyInfoMember, setEmergencyInfoMember] = useState<Member | null>(null);
  const [revealModalMedical, setRevealModalMedical] = useState(false);
  const [verifyPinInput, setVerifyPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [clearPinChecked, setClearPinChecked] = useState(false);

  const editingOriginalMember = useMemo(
    () => (editingMemberId ? members.find((m) => m.人員ID === editingMemberId) : undefined),
    [editingMemberId, members],
  );

  const memberNeedsPinVerify = useMemo(() => {
    if (!editingOriginalMember?.已設PIN) return false;
    return (
      hasSensitiveMemberChanges(editingOriginalMember, memberDraft) ||
      Boolean(newPinInput.trim()) ||
      clearPinChecked
    );
  }, [editingOriginalMember, memberDraft, newPinInput, clearPinChecked]);

  const passengersByCar = useMemo(() => {
    const map = new Map<string, Member[]>();
    for (const v of vehicles) map.set(v.車輛ID, []);
    for (const m of members) {
      if (m.搭乘車輛ID && map.has(m.搭乘車輛ID)) {
        map.get(m.搭乘車輛ID)!.push(m);
      }
    }
    return map;
  }, [vehicles, members]);

  const unassignedMembers = useMemo(
    () => members.filter((m) => !m.搭乘車輛ID || !vehicles.some((v) => v.車輛ID === m.搭乘車輛ID)),
    [members, vehicles],
  );

  // --- 行程操作 ---
  function startEditTrip() {
    setTripDraft(
      trip
        ? { ...trip, 總集合地圖連結: trip.總集合地圖連結 || '' }
        : {
            行程ID: 'T01',
            行程名稱: '冬季登山行程',
            出發日期: getTaiwanTodayString(),
            結束日期: getTaiwanTodayString(),
            天數: 1,
            總集合地點: '',
            總集合地圖連結: '',
            緊急聯絡人: '',
            備註: '',
            預計下山時間: '',
            留守寬限分鐘: 60,
            平安報備狀態: '尚未出發',
            平安報備時間: '',
            留守逾時已通知: false,
            山區地點: '奇萊主山南峰',
            山區緯度: 24.06,
            山區經度: 121.2797,
            領隊ID: '',
            個資清除天數: 30,
            個資已清除: false,
          },
    );
    setEditingTrip(true);
  }

  function saveTrip(e: React.FormEvent) {
    e.preventDefault();
    const key = tripDraft.行程ID || 'T01';
    const spot = findMountainSpot(tripDraft.山區地點);
    const nextPurgeDays = Math.max(0, Math.min(365, Math.floor(Number(tripDraft.個資清除天數 ?? 30) || 0)));
    mutateRecord('行程資訊', 'upsert', key, {
      ...tripDraft,
      總集合地圖連結: (tripDraft.總集合地圖連結 || '').trim(),
      天數: Number(tripDraft.天數) || 1,
      留守寬限分鐘: Math.max(0, Number(tripDraft.留守寬限分鐘 ?? 60)),
      領隊ID: (tripDraft.領隊ID || '').trim(),
      個資清除天數: nextPurgeDays,
      // 若修改了預計下山時間或狀態改回行程中，重置逾時已通知旗標以便重新監控
      留守逾時已通知:
        tripDraft.預計下山時間 !== trip?.預計下山時間 ||
        tripDraft.平安報備狀態 === '已平安下山'
          ? false
          : Boolean(tripDraft.留守逾時已通知),
      山區地點: spot.name,
      山區緯度: spot.lat,
      山區經度: spot.lng,
    });
    setEditingTrip(false);
    showToast('已更新行程資訊與留守設定');
  }

  function handleQuickSafetyStatus(status: SafetyCheckInStatus) {
    if (!trip) return;
    const reporterName =
      members.find((m) => m.人員ID === myMemberId)?.姓名 || (myMemberId ? myMemberId : '未選身分隊員');
    if (
      status === '已平安下山' &&
      !window.confirm(
        `確定要以「${reporterName}」身分回報「全員已平安下山」並停止後端留守逾時自動通知嗎？`,
      )
    ) {
      return;
    }
    if (
      status === '行程中' &&
      trip.平安報備狀態 === '已平安下山' &&
      !window.confirm(`確定要以「${reporterName}」身分將留守狀態改回「行程中」並重新開啟逾時提醒嗎？`)
    ) {
      return;
    }
    mutateRecord('行程資訊', 'patch', trip.行程ID, {
      平安報備狀態: status,
      平安報備時間: new Date().toISOString(),
      平安報備者ID: myMemberId || '',
      留守逾時已通知: false,
    });
    showToast(
      status === '已平安下山'
        ? `已由 ${reporterName} 回報全員平安下山！連線同步後將停止留守逾時提醒`
        : `已由 ${reporterName} 將留守狀態改回「${status}」（已記錄操作人）`,
    );
  }

  // --- 車輛操作 ---
  function openNewVehicle() {
    setVehicleDirty(false);
    const usedColors = new Set(vehicles.map((v) => v.色系標籤));
    const suggestedColor: CarColorTag =
      CAR_COLOR_OPTIONS.find((c) => !usedColors.has(c)) || '藍';
    setEditingVehicleId(null);
    setVehicleDraft({
      車輛名稱: `${vehicles.length + 1}車・`,
      色系標籤: suggestedColor,
      集合出發地點: '',
      集合地圖連結: '',
      主駕駛ID: '',
      副駕駛ID: '',
      車資代付者ID: '',
      座位上限: 4,
      油錢過路停車總計: 0,
      備註: '',
    });
    setVehicleModalOpen(true);
  }

  function openEditVehicle(v: Vehicle) {
    setVehicleDirty(false);
    setEditingVehicleId(v.車輛ID);
    setVehicleDraft({
      車輛名稱: v.車輛名稱,
      色系標籤: v.色系標籤,
      集合出發地點: v.集合出發地點,
      集合地圖連結: v.集合地圖連結 || '',
      主駕駛ID: v.主駕駛ID,
      副駕駛ID: v.副駕駛ID,
      車資代付者ID: v.車資代付者ID || '',
      座位上限: Number(v.座位上限) || 4,
      油錢過路停車總計: Number(v.油錢過路停車總計) || 0,
      備註: v.備註,
    });
    setVehicleModalOpen(true);
  }

  function saveVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!vehicleDraft.車輛名稱.trim()) return;
    const id = editingVehicleId || generateUniqueId('C', myMemberId);
    const isCharter = vehicleDraft.主駕駛ID === CHARTER_DRIVER_ID;
    mutateRecord('車輛', editingVehicleId ? 'patch' : 'upsert', id, {
      ...vehicleDraft,
      車輛名稱: vehicleDraft.車輛名稱.trim(),
      集合地圖連結: (vehicleDraft.集合地圖連結 || '').trim(),
      車資代付者ID: isCharter ? (vehicleDraft.車資代付者ID || '').trim() : '',
      座位上限: Math.max(1, Number(vehicleDraft.座位上限) || 1),
      油錢過路停車總計: Math.max(0, Number(vehicleDraft.油錢過路停車總計) || 0),
    });
    setVehicleDirty(false);
    setVehicleModalOpen(false);
    showToast(editingVehicleId ? '已更新車輛資訊' : '已新增車輛');
  }

  function deleteVehicle(v: Vehicle) {
    if (!isLeaderOrUnrestricted) {
      showToast(`僅領隊（${leaderName}）可刪除車輛`);
      return;
    }
    if (!window.confirm(`確定要刪除「${v.車輛名稱}」嗎？車上隊員會轉為未分車。`)) return;
    mutateRecord('車輛', 'delete', v.車輛ID);
    // 將原本搭乘此車的隊員清為未分車（逐筆 patch），並同步清理其公裝攜帶車輛
    const affectedMemberIds = new Set<string>();
    for (const m of members) {
      if (m.搭乘車輛ID === v.車輛ID) {
        affectedMemberIds.add(m.人員ID);
        mutateRecord('人員', 'patch', m.人員ID, { 搭乘車輛ID: '' });
      }
    }
    for (const g of data.團體裝備) {
      if (g.攜帶車輛ID === v.車輛ID || affectedMemberIds.has(g.裝備負責人ID)) {
        mutateRecord('團體裝備', 'patch', g.公裝ID, { 攜帶車輛ID: '' });
      }
    }
    showToast(`已刪除車輛「${v.車輛名稱}」`);
  }

  // --- 人員操作 ---
  function openNewMember(defaultCarId = '') {
    setMemberDirty(false);
    setEditingMemberId(null);
    setVerifyPinInput('');
    setNewPinInput('');
    setClearPinChecked(false);
    setMemberDraft({
      姓名: '',
      綽號: '',
      出發地: '',
      搭乘車輛ID: defaultCarId,
      角色備註: '',
      手機: '',
      緊急聯絡人: '',
      緊急聯絡人關係: '',
      緊急連絡人手機: '',
      銀行代碼: '',
      匯款帳號: '',
      血型同意分享: false,
      血型: '',
      藥物過敏: '',
      慢性病史: '',
      性別: '',
      年紀: '',
    });
    setMemberModalOpen(true);
  }

  function openEditMember(m: Member) {
    setMemberDirty(false);
    setEditingMemberId(m.人員ID);
    setVerifyPinInput('');
    setNewPinInput('');
    setClearPinChecked(false);
    setMemberDraft({
      姓名: m.姓名 || '',
      綽號: m.綽號 || '',
      出發地: m.出發地 || '',
      搭乘車輛ID: m.搭乘車輛ID || '',
      角色備註: m.角色備註 || '',
      手機: m.手機 || '',
      緊急聯絡人: m.緊急聯絡人 || '',
      緊急聯絡人關係: m.緊急聯絡人關係 || '',
      緊急連絡人手機: m.緊急連絡人手機 || '',
      銀行代碼: m.銀行代碼 || '',
      匯款帳號: m.匯款帳號 || '',
      血型同意分享: Boolean(m.血型同意分享),
      血型: m.血型同意分享 ? m.血型 || '' : '',
      藥物過敏: m.血型同意分享 ? m.藥物過敏 || '' : '',
      慢性病史: m.血型同意分享 ? m.慢性病史 || '' : '',
      性別: m.性別 || '',
      年紀: m.年紀 !== undefined && m.年紀 !== null ? String(m.年紀) : '',
    });
    setMemberModalOpen(true);
  }

  function saveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!memberDraft.姓名.trim()) return;

    const cleanVerifyPin = verifyPinInput.trim();
    const cleanNewPin = newPinInput.trim();

    if (cleanNewPin && !isValidFourDigitPin(cleanNewPin)) {
      showToast('個人 PIN 碼必須為 4 位數字（例如 1234）');
      return;
    }

    if (memberNeedsPinVerify) {
      if (!isValidFourDigitPin(cleanVerifyPin)) {
        showToast('修改敏感資料或變更 PIN 前，請先輸入目前的 4 位數 PIN 碼');
        return;
      }
      // 展示模式下同步於本機 sessionStorage 模擬後端 PIN 驗證
      if (isMockMode && editingMemberId) {
        try {
          const mockPins = JSON.parse(sessionStorage.getItem('wm_mock_member_pins') || '{}') as Record<string, string>;
          if (mockPins[editingMemberId] && mockPins[editingMemberId] !== cleanVerifyPin) {
            showToast('個人 4 位數 PIN 碼錯誤，未允許修改敏感資料');
            return;
          }
        } catch {
          // ignore
        }
      }
    }

    const id = editingMemberId || generateUniqueId('M', myMemberId);
    const consentBlood = Boolean(memberDraft.血型同意分享);
    const nextCarId = memberDraft.搭乘車輛ID || '';
    const cleanedAge =
      memberDraft.年紀 === '' || memberDraft.年紀 === undefined || memberDraft.年紀 === null
        ? ''
        : String(memberDraft.年紀).trim();

    const payload: Record<string, unknown> = {
      ...memberDraft,
      姓名: memberDraft.姓名.trim(),
      綽號: (memberDraft.綽號 || '').trim(),
      搭乘車輛ID: nextCarId,
      手機: memberDraft.手機.trim(),
      緊急聯絡人: memberDraft.緊急聯絡人.trim(),
      緊急聯絡人關係: memberDraft.緊急聯絡人關係.trim(),
      緊急連絡人手機: memberDraft.緊急連絡人手機.trim(),
      銀行代碼: (memberDraft.銀行代碼 || '').trim(),
      匯款帳號: (memberDraft.匯款帳號 || '').trim(),
      血型同意分享: consentBlood,
      血型: consentBlood ? String(memberDraft.血型 || '').trim() : '',
      藥物過敏: consentBlood ? String(memberDraft.藥物過敏 || '').trim() : '',
      慢性病史: consentBlood ? String(memberDraft.慢性病史 || '').trim() : '',
      性別: (memberDraft.性別 || '').trim(),
      年紀: cleanedAge,
    };

    if (cleanVerifyPin) payload._verifyPin = cleanVerifyPin;
    if (clearPinChecked) {
      payload._clearPin = true;
    } else if (cleanNewPin) {
      payload._newPin = cleanNewPin;
    }

    if (isMockMode) {
      try {
        const mockPins = JSON.parse(sessionStorage.getItem('wm_mock_member_pins') || '{}') as Record<string, string>;
        if (clearPinChecked) {
          delete mockPins[id];
        } else if (cleanNewPin) {
          mockPins[id] = cleanNewPin;
        }
        sessionStorage.setItem('wm_mock_member_pins', JSON.stringify(mockPins));
      } catch {
        // ignore
      }
    }

    mutateRecord('人員', editingMemberId ? 'patch' : 'upsert', id, payload);

    // 公裝攜帶車輛跟隨裝備負責人：當該隊員換車時，自動同步其負責公裝的攜帶車輛ID
    if (editingMemberId) {
      for (const g of data.團體裝備) {
        if (g.裝備負責人ID === id && g.攜帶車輛ID !== nextCarId) {
          mutateRecord('團體裝備', 'patch', g.公裝ID, { 攜帶車輛ID: nextCarId });
        }
      }
    }

    setMemberDirty(false);
    setMemberModalOpen(false);
    showToast(editingMemberId ? '已更新隊員資料' : '已新增隊員');
  }

  async function handleCopyStayBehind() {
    const text = buildStayBehindReportText(data);
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製完整留守計畫，可直接貼進 LINE 群組！');
    } catch {
      showToast('瀏覽器不支援自動複製，請改用下載 CSV');
    }
  }

  function deleteMember(m: Member) {
    if (!isLeaderOrUnrestricted) {
      showToast(`僅領隊（${leaderName}）可移除隊員`);
      return;
    }
    if (!window.confirm(`確定要移除隊員「${m.姓名}」嗎？`)) return;
    if (m.已設PIN) {
      const pin = window.prompt(
        `「${m.姓名}」已啟用 4 位數 PIN 保護，請輸入其個人 4 位數 PIN 碼確認刪除（若已忘記，請至試算表清空「個人PIN雜湊」後再刪）：`,
      );
      if (pin === null) return;
      if (!isValidFourDigitPin(pin)) {
        showToast('PIN 碼格式錯誤，必須為 4 位數字');
        return;
      }
      mutateRecord('人員', 'delete', m.人員ID, { _verifyPin: pin.trim() });
    } else {
      mutateRecord('人員', 'delete', m.人員ID);
    }
    showToast(`已移除隊員「${m.姓名}」`);
  }

  const totalSeats = vehicles.reduce((sum, v) => sum + (Number(v.座位上限) || 0), 0);
  const totalCarFares = vehicles.reduce((sum, v) => sum + (Number(v.油錢過路停車總計) || 0), 0);

  return (
    <div className="space-y-5">
      {/* 1. 行程資訊卡片 */}
      <section className="editable-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-800 px-4 py-3 text-white">
          <div className="min-w-[160px] flex-1">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
              行程總覽
            </div>
            <h1 className="text-lg font-extrabold leading-snug line-clamp-2 break-words">
              {trip?.行程名稱 || '尚未建立行程資訊'}
            </h1>
          </div>
          {!editingTrip && (
            <button
              type="button"
              onClick={startEditTrip}
              className="ml-auto inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-white/20 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/30 active:scale-95"
            >
              <Edit3 className="h-4 w-4" />
              編輯行程
            </button>
          )}
        </div>

        {editingTrip ? (
          <form onSubmit={saveTrip} className="p-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                行程名稱
              </label>
              <input
                type="text"
                required
                value={tripDraft.行程名稱}
                onChange={(e) => setTripDraft({ ...tripDraft, 行程名稱: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  出發日期
                </label>
                <input
                  type="date"
                  value={tripDraft.出發日期}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setTripDraft({
                      ...tripDraft,
                      出發日期: nextStart,
                      天數: computeDays(nextStart, tripDraft.結束日期),
                    });
                  }}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  結束日期
                </label>
                <input
                  type="date"
                  value={tripDraft.結束日期}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setTripDraft({
                      ...tripDraft,
                      結束日期: nextEnd,
                      天數: computeDays(tripDraft.出發日期, nextEnd),
                    });
                  }}
                  className="input-field text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  天數
                </label>
                <input
                  type="number"
                  min={1}
                  value={tripDraft.天數}
                  onChange={(e) => setTripDraft({ ...tripDraft, 天數: Number(e.target.value) })}
                  className="input-field"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  緊急聯絡人（留守人）
                </label>
                <input
                  type="text"
                  value={tripDraft.緊急聯絡人}
                  onChange={(e) => setTripDraft({ ...tripDraft, 緊急聯絡人: e.target.value })}
                  className="input-field text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                總集合地點
              </label>
              <input
                type="text"
                value={tripDraft.總集合地點}
                onChange={(e) => setTripDraft({ ...tripDraft, 總集合地點: e.target.value })}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                總集合地點 Google Map 連結（選填，留空則自動搜尋地點）
              </label>
              <input
                type="url"
                value={tripDraft.總集合地圖連結 || ''}
                onChange={(e) =>
                  setTripDraft({ ...tripDraft, 總集合地圖連結: e.target.value })
                }
                placeholder="https://maps.app.goo.gl/..."
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                行程備註
              </label>
              <textarea
                rows={2}
                value={tripDraft.備註}
                onChange={(e) => setTripDraft({ ...tripDraft, 備註: e.target.value })}
                className="input-field text-sm"
              />
            </div>

            {/* 留守逾時提醒與目標山區設定（D2 + D3） */}
            <div className="rounded-xl border-2 border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-2.5">
              <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                留守逾時提醒 & 氣象預報山區地點
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    預計下山時間（台灣時間）
                  </label>
                  <input
                    type="datetime-local"
                    value={tripDraft.預計下山時間 || ''}
                    onChange={(e) =>
                      setTripDraft({ ...tripDraft, 預計下山時間: e.target.value })
                    }
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    留守寬限時間（分鐘）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={720}
                    step={15}
                    value={tripDraft.留守寬限分鐘 ?? 60}
                    onChange={(e) =>
                      setTripDraft({ ...tripDraft, 留守寬限分鐘: Number(e.target.value) })
                    }
                    className="input-field text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  目標山區（連動 Open-Meteo 天氣與日落）
                </label>
                <select
                  value={tripDraft.山區地點 || '奇萊主山南峰'}
                  onChange={(e) => setTripDraft({ ...tripDraft, 山區地點: e.target.value })}
                  className="input-field text-sm font-bold"
                >
                  {TAIWAN_MOUNTAIN_SPOTS.map((s) => (
                    <option key={s.id} value={s.name}>
                      [{s.group}] {s.name}（{s.elevationM}m）
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-emerald-200 dark:border-emerald-800/70">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    領隊身分（刪除人車／訂餐綁定權限）
                  </label>
                  <select
                    value={tripDraft.領隊ID || ''}
                    onChange={(e) => setTripDraft({ ...tripDraft, 領隊ID: e.target.value })}
                    className="input-field text-sm font-bold"
                  >
                    <option value="">— 不限制（全員皆可管理）—</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    結束後自動清除敏感個資（天，0 停用）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={tripDraft.個資清除天數 ?? 30}
                    onChange={(e) =>
                      setTripDraft({ ...tripDraft, 個資清除天數: Number(e.target.value) })
                    }
                    className="input-field text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="submit" className="btn-primary flex-1">
                <Save className="h-4 w-4" />
                儲存行程
              </button>
              <button
                type="button"
                onClick={() => setEditingTrip(false)}
                className="btn-secondary"
              >
                取消
              </button>
            </div>
          </form>
        ) : (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
              <div className="flex items-start gap-2">
                <Calendar className="h-4 w-4 mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {trip?.出發日期 || '未定'} ~ {trip?.結束日期 || '未定'}
                  </span>
                  {trip?.天數 ? (
                    <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-sky-100 dark:bg-sky-900/60 px-2 py-0.5 text-xs font-bold text-sky-800 dark:text-sky-200">
                      共 {trip.天數} 天
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex items-start gap-2">
                <PhoneCall className="h-4 w-4 mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {trip?.緊急聯絡人 || '未設定緊急聯絡人'}
                </span>
              </div>
              <div className="flex items-start gap-2 sm:col-span-2">
                <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 break-words">
                    總集合：{trip?.總集合地點 || '未設定'}
                  </span>
                  {buildGoogleMapsUrl(trip?.總集合地圖連結, trip?.總集合地點) && (
                    <a
                      href={buildGoogleMapsUrl(trip?.總集合地圖連結, trip?.總集合地點)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="開啟 Google 地圖"
                      aria-label="在 Google 地圖開啟總集合地點"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 active:scale-95"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {trip?.備註 && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-3 py-2 text-xs font-medium text-amber-950 dark:text-amber-200">
                {trip.備註}
              </div>
            )}

            {(leaderName || purgeDays > 0 || trip?.個資已清除) && (
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                {leaderName && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5">
                    <Lock className="h-3 w-3 text-sky-700 dark:text-sky-400" />
                    管理領隊：{leaderName}
                  </span>
                )}
                {trip?.個資已清除 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 text-emerald-900 dark:text-emerald-200">
                    行程結束敏感個資已自動清除
                  </span>
                ) : purgeDays > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5">
                    結束後 {purgeDays} 天自動清除敏感個資
                  </span>
                ) : null}
              </div>
            )}

            {/* 留守逾時報平安狀態卡（D2） */}
            {trip && (
              <div
                className={`rounded-2xl border-2 p-3 space-y-2 ${
                  trip.平安報備狀態 === '已平安下山'
                    ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-sky-300 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                    <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>留守平安報備：{trip.平安報備狀態 || '尚未出發'}</span>
                  </div>
                  {trip.預計下山時間 ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <Clock className="h-3.5 w-3.5" />
                      預計下山 {trip.預計下山時間.replace('T', ' ')}（+{trip.留守寬限分鐘 ?? 60}分）
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      點「編輯行程」可設定預計下山時間
                    </span>
                  )}
                </div>

                {trip.平安報備狀態 === '已平安下山' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        已報平安並停止逾時推播
                        {trip.平安報備者ID || trip.平安報備時間
                          ? `（由 ${
                              members.find((m) => m.人員ID === trip.平安報備者ID)?.姓名 ||
                              trip.平安報備者ID ||
                              '隊員'
                            }${
                              trip.平安報備時間 ? ` 於 ${formatTaiwanDateTime(trip.平安報備時間)}` : ''
                            } 回報）`
                          : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuickSafetyStatus('行程中')}
                      className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      改回行程中
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {trip.平安報備者ID && trip.平安報備時間 && (
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        最近狀態變更：由{' '}
                        {members.find((m) => m.人員ID === trip.平安報備者ID)?.姓名 ||
                          trip.平安報備者ID}{' '}
                        於 {formatTaiwanDateTime(trip.平安報備時間)} 設為「{trip.平安報備狀態 || '行程中'}」
                      </div>
                    )}
                    <div className="flex items-start gap-1.5 text-xs font-semibold text-amber-950 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-800 dark:text-amber-400" />
                      <span>
                        逾時未報平安時，GAS 定時觸發器將自動推播通知留守人；<strong>若山區沒有訊號，報平安可能延遲送達</strong>，請適時使用衛星通訊器或電話聯繫。
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQuickSafetyStatus('已平安下山')}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-extrabold text-white active:scale-95"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      回報全員平安下山（停止留守逾時警報）
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 自動計算唯讀摘要 */}
            <div className="readonly-surface grid grid-cols-3 divide-x divide-slate-300 dark:divide-slate-700 p-2.5 text-center">
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                  隊員／總座位
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {members.length} / {totalSeats}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                  出車數
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {vehicles.length} 台
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                  總車資（自動分帳）
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  ${totalCarFares.toLocaleString()}
                </div>
              </div>
            </div>

            {/* 留守計畫與保險名冊一鍵匯出 */}
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleCopyStayBehind()}
                className="btn-secondary py-2 px-3 text-xs"
              >
                <Copy className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                複製留守計畫
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadInsuranceCsv(data);
                  showToast('已下載保險／入園名冊 CSV（Excel 可直接開啟）');
                }}
                className="btn-secondary py-2 px-3 text-xs"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                匯出保險名冊 CSV
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. 車輛編組（莫蘭迪六色系連動） */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Car className="h-5 w-5 text-slate-700 dark:text-sky-400" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              車輛與共乘編組（{vehicles.length} 台）
            </h2>
          </div>
          <button type="button" onClick={openNewVehicle} className="btn-secondary py-2 px-3 text-xs">
            <Plus className="h-4 w-4" />
            新增車輛
          </button>
        </div>

        <div className="space-y-3">
          {vehicles.map((v) => {
            const palette = getCarPalette(v.色系標籤);
            const carMembers = passengersByCar.get(v.車輛ID) || [];
            const seatLimit = Number(v.座位上限) || 0;
            const remainingSeats = seatLimit - carMembers.length;
            const totalFare = Number(v.油錢過路停車總計) || 0;
            const perPersonFare = carMembers.length > 0 ? Math.round(totalFare / carMembers.length) : 0;

            return (
              <article
                key={v.車輛ID}
                className={`overflow-hidden rounded-2xl border-2 shadow-sm ${palette.cardBg} ${palette.cardBorder}`}
              >
                {/* 莫蘭迪標題列（省略「集合出發：」前綴並設最小標題寬度，避免手機版按鈕擠壓或覆蓋車名） */}
                <div className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${palette.headerBg}`}>
                  <div className="flex items-start gap-2.5 min-w-[100px] flex-1">
                    <span
                      className="mt-1 h-4 w-4 rounded-full shrink-0 ring-2 ring-white/80 dark:ring-slate-900"
                      style={{ backgroundColor: palette.swatchHex }}
                    />
                    <div className="min-w-0">
                      <h3 className={`text-base font-extrabold leading-snug line-clamp-2 break-words ${palette.badgeText}`}>
                        {v.車輛名稱}
                      </h3>
                      <div className="mt-0.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                        {v.色系標籤}車
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 ml-auto shrink-0">
                    {(() => {
                      const mapUrl = buildGoogleMapsUrl(v.集合地圖連結, v.集合出發地點);
                      const placeText = (v.集合出發地點 || '').trim() || '未填地點';
                      return mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`集合出發：${placeText}（點擊開啟 Google 地圖）`}
                          aria-label={`在 Google 地圖開啟${v.車輛名稱}集合地點：${placeText}`}
                          className="inline-flex min-h-[48px] max-w-[120px] sm:max-w-[200px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-2.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 active:scale-95 transition-all"
                        >
                          <MapPin className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          <span className="truncate">{placeText}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                        </a>
                      ) : (
                        <span className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-2.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                          <MapPin className="h-4 w-4 shrink-0 opacity-70" />
                          <span>{placeText}</span>
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => openEditVehicle(v)}
                      className="icon-btn text-slate-800 dark:text-slate-100"
                      aria-label={`編輯${v.車輛名稱}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteVehicle(v)}
                      className="icon-btn text-rose-700 dark:text-rose-400"
                      aria-label={`刪除${v.車輛名稱}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  {/* 駕駛資訊 */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-600 dark:text-slate-300">主駕：</span>
                    {v.主駕駛ID === CHARTER_DRIVER_ID ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-teal-300 dark:border-teal-700 bg-teal-100 dark:bg-teal-950/70 px-2.5 py-0.5 text-xs font-extrabold text-teal-900 dark:text-teal-200">
                        包車司機
                      </span>
                    ) : (
                      <MemberBadge memberId={v.主駕駛ID} members={members} vehicles={vehicles} />
                    )}
                    <span className="font-bold text-slate-600 dark:text-slate-300 ml-1">副駕：</span>
                    <MemberBadge memberId={v.副駕駛ID} members={members} vehicles={vehicles} fallbackText="無" />
                  </div>

                  {/* 自動計算唯讀區：座位與車資 */}
                  <div className="readonly-surface grid grid-cols-3 gap-2 p-2.5 text-center bg-white/75 dark:bg-slate-950/50">
                    <div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                        搭乘 / 上限
                      </div>
                      <div
                        className={`text-sm font-extrabold ${
                          remainingSeats < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {carMembers.length} / {seatLimit} 人
                      </div>
                      <div
                        className={`text-xs font-bold ${
                          remainingSeats < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : remainingSeats === 0
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {remainingSeats < 0
                          ? `超載 ${Math.abs(remainingSeats)} 位`
                          : remainingSeats === 0
                            ? '已滿座'
                            : `剩餘 ${remainingSeats} 位`}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                        油錢過路停車
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center justify-center gap-1">
                        <Fuel className="h-3.5 w-3.5 opacity-70" />
                        ${totalFare.toLocaleString()}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                        {v.主駕駛ID === CHARTER_DRIVER_ID
                          ? v.車資代付者ID
                            ? `計入 ${members.find((x) => x.人員ID === v.車資代付者ID)?.姓名 || '隊員'} 代付`
                            : totalFare > 0
                              ? '未指定代付隊員'
                              : '包車'
                          : '計入主駕代付'}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                        每人應攤車資
                      </div>
                      <div className="text-sm font-extrabold text-sky-800 dark:text-sky-300">
                        {carMembers.length > 0 ? `$${perPersonFare.toLocaleString()}` : '—'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                        自動計算
                      </div>
                    </div>
                  </div>

                  {/* 車上乘客清單 */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        同車隊員（點名字可編輯）
                      </span>
                      <button
                        type="button"
                        onClick={() => openNewMember(v.車輛ID)}
                        className="text-xs font-bold text-sky-700 dark:text-sky-300 hover:underline"
                      >
                        + 加人到此車
                      </button>
                    </div>
                    {carMembers.length === 0 ? (
                      <div className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300 italic">
                        尚無隊員指派搭乘此車
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {carMembers.map((m) => (
                          <button
                            key={m.人員ID}
                            type="button"
                            onClick={() => openEditMember(m)}
                            className="active:scale-95 transition-transform"
                          >
                            <MemberBadge
                              memberId={m.人員ID}
                              members={members}
                              vehicles={vehicles}
                              size="md"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {v.備註 && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 border-t border-black/10 dark:border-white/10 pt-2">
                      備註：{v.備註}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. 全體隊員名冊 */}
      <section className="editable-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <button
            type="button"
            onClick={() => setShowAllMembers((v) => !v)}
            className="flex items-center gap-2 text-left"
          >
            <Users className="h-5 w-5 text-slate-700 dark:text-sky-400" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              全體隊員名冊（{members.length} 人）
            </h2>
            {showAllMembers ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => openNewMember('')}
            className="btn-secondary py-2 px-3 text-xs"
          >
            <UserPlus className="h-4 w-4" />
            新增隊員
          </button>
        </div>

        {showAllMembers && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {unassignedMembers.length > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/40 px-4 py-2 text-xs font-bold text-amber-900 dark:text-amber-300">
                有 {unassignedMembers.length} 位隊員尚未指派搭乘車輛
              </div>
            )}
            {members.map((m) => (
                <div
                  key={m.人員ID}
                  className="px-4 py-3 space-y-2"
                >
                  {/* 頂部列：姓名徽章 + 編輯／刪除按鈕（手機窄螢幕不錯位） */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <MemberBadge
                          memberId={m.人員ID}
                          members={members}
                          vehicles={vehicles}
                          showCarName
                          size="md"
                        />
                        {m.綽號 && (
                          <span className="inline-flex items-center rounded-full bg-indigo-100 dark:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-700 px-2.5 py-0.5 text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                            綽號：{m.綽號}
                          </span>
                        )}
                        {m.已設PIN && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-700 px-2 py-0.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-200"
                            title="已啟用 4 位數 PIN 保護敏感資料修改（緊急讀取免 PIN）"
                          >
                            <Lock className="h-3 w-3 shrink-0" />
                            PIN 保護
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {m.出發地 || '未填出發地'}
                          {m.性別 ? ` · ${m.性別}` : ''}
                          {m.年紀 ? ` · ${m.年紀}歲` : ''}
                        </span>
                      </div>
                      {m.角色備註 && (
                        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {m.角色備註}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => openEditMember(m)}
                        className="icon-btn text-slate-800 dark:text-slate-100"
                        aria-label={`編輯${m.姓名}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMember(m)}
                        className="icon-btn text-rose-700 dark:text-rose-400"
                        aria-label={`移除${m.姓名}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* 第二列：手機撥號（回原位） + 緊急資訊彈窗按鈕 */}
                  <div className="min-w-0 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {m.手機 ? (
                        <a
                          href={`tel:${m.手機.replace(/[^0-9+]/g, '')}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 font-extrabold text-sky-800 dark:text-sky-200 active:scale-95"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          {m.手機}
                        </a>
                      ) : (
                        <span className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 font-semibold text-slate-500 dark:text-slate-400">
                          <Phone className="h-3.5 w-3.5" />
                          未填手機
                        </span>
                      )}

                      {Boolean(
                        m.緊急聯絡人 ||
                          m.緊急連絡人手機 ||
                          (m.血型同意分享 && (m.血型 || m.藥物過敏 || m.慢性病史)),
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevealModalMedical(false);
                            setEmergencyInfoMember(m);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 font-extrabold text-rose-800 dark:text-rose-200 active:scale-95"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-700 dark:text-rose-400" />
                          <span>緊急資訊</span>
                        </button>
                      )}
                    </div>

                    {/* 匯款帳號（支援換行不截斷） */}
                    {(m.銀行代碼 || m.匯款帳號) && (
                      <div className="inline-flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 break-all">
                        <Landmark className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono">
                          {m.銀行代碼 ? `(${m.銀行代碼}) ` : ''}
                          {m.匯款帳號}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
            ))}
          </div>
        )}
      </section>

      {/* 車輛新增／編輯 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        isDirty={vehicleDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {editingVehicleId ? '編輯車輛資訊' : '新增車輛'}
            </h3>
            <button
              type="button"
              onClick={() => setVehicleModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={saveVehicle}
            onChange={() => setVehicleDirty(true)}
            className="mt-4 space-y-3.5"
          >
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  車輛名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={vehicleDraft.車輛名稱}
                  onChange={(e) => setVehicleDraft({ ...vehicleDraft, 車輛名稱: e.target.value })}
                  placeholder="例：1車・藍鯨休旅"
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  莫蘭迪色系標籤（全 App 連動）
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {CAR_COLOR_OPTIONS.map((tag) => {
                    const p = MORANDI_COLORS[tag];
                    const selected = vehicleDraft.色系標籤 === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setVehicleDraft({ ...vehicleDraft, 色系標籤: tag })}
                        className={`flex flex-col items-center gap-1 rounded-xl border-2 py-2 text-xs font-extrabold transition-all ${
                          selected
                            ? 'border-slate-900 dark:border-white scale-105 shadow-sm'
                            : 'border-transparent bg-slate-100 dark:bg-slate-800 opacity-80'
                        }`}
                      >
                        <span
                          className="h-5 w-5 rounded-full"
                          style={{ backgroundColor: p.swatchHex }}
                        />
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  集合出發地點
                </label>
                <input
                  type="text"
                  value={vehicleDraft.集合出發地點}
                  onChange={(e) =>
                    setVehicleDraft({ ...vehicleDraft, 集合出發地點: e.target.value })
                  }
                  placeholder="例：板橋車站北二門（04:30）"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  集合地點 Google Map 連結（選填，留空則自動搜尋地點）
                </label>
                <input
                  type="url"
                  value={vehicleDraft.集合地圖連結 || ''}
                  onChange={(e) =>
                    setVehicleDraft({ ...vehicleDraft, 集合地圖連結: e.target.value })
                  }
                  placeholder="https://maps.app.goo.gl/..."
                  className="input-field text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    主駕駛
                  </label>
                  <select
                    value={vehicleDraft.主駕駛ID}
                    onChange={(e) => {
                      const nextDriver = e.target.value;
                      setVehicleDraft({
                        ...vehicleDraft,
                        主駕駛ID: nextDriver,
                        車資代付者ID:
                          nextDriver === CHARTER_DRIVER_ID
                            ? vehicleDraft.車資代付者ID || myMemberId || members[0]?.人員ID || ''
                            : '',
                      });
                    }}
                    className="input-field text-sm"
                  >
                    <option value="">— 未指定 —</option>
                    <option value={CHARTER_DRIVER_ID}>包車司機（非隊員）</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    副駕駛
                  </label>
                  <select
                    value={vehicleDraft.副駕駛ID}
                    onChange={(e) =>
                      setVehicleDraft({ ...vehicleDraft, 副駕駛ID: e.target.value })
                    }
                    className="input-field text-sm"
                  >
                    <option value="">— 無 —</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {vehicleDraft.主駕駛ID === CHARTER_DRIVER_ID && (
                <div className="rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50/60 dark:bg-teal-950/30 p-3 space-y-1.5">
                  <label className="block text-xs font-extrabold text-teal-900 dark:text-teal-200">
                    包車車資代付隊員（計入分帳用，選填）
                  </label>
                  <select
                    value={vehicleDraft.車資代付者ID || ''}
                    onChange={(e) =>
                      setVehicleDraft({ ...vehicleDraft, 車資代付者ID: e.target.value })
                    }
                    className="input-field text-sm font-bold"
                  >
                    <option value="">— 暫不計入分帳（或改於分帳頁登錄）—</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    座位上限
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={vehicleDraft.座位上限}
                    onChange={(e) =>
                      setVehicleDraft({ ...vehicleDraft, 座位上限: Number(e.target.value) })
                    }
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    油錢過路停車總計（元）
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={vehicleDraft.油錢過路停車總計}
                    onChange={(e) =>
                      setVehicleDraft({
                        ...vehicleDraft,
                        油錢過路停車總計: Number(e.target.value),
                      })
                    }
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  車輛備註
                </label>
                <input
                  type="text"
                  value={vehicleDraft.備註}
                  onChange={(e) => setVehicleDraft({ ...vehicleDraft, 備註: e.target.value })}
                  placeholder="例：雪鏈、車頂箱空間..."
                  className="input-field text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">
                  儲存車輛
                </button>
                <button
                  type="button"
                  onClick={() => setVehicleModalOpen(false)}
                  className="btn-secondary"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
      </ModalPortal>

      {/* 人員新增／編輯 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        isDirty={memberDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {editingMemberId ? '編輯隊員資料' : '新增隊員'}
            </h3>
            <button
              type="button"
              onClick={() => setMemberModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={saveMember}
            onChange={() => setMemberDirty(true)}
            className="mt-4 space-y-3.5"
          >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    姓名 *
                  </label>
                  <input
                    type="text"
                    required
                    value={memberDraft.姓名}
                    onChange={(e) => setMemberDraft({ ...memberDraft, 姓名: e.target.value })}
                    placeholder="例：阿岳（領隊）"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    綽號
                  </label>
                  <input
                    type="text"
                    value={memberDraft.綽號 || ''}
                    onChange={(e) => setMemberDraft({ ...memberDraft, 綽號: e.target.value })}
                    placeholder="例：岳哥"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    出發地
                  </label>
                  <input
                    type="text"
                    value={memberDraft.出發地}
                    onChange={(e) => setMemberDraft({ ...memberDraft, 出發地: e.target.value })}
                    placeholder="例：台北"
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    搭乘車輛
                  </label>
                  <select
                    value={memberDraft.搭乘車輛ID}
                    onChange={(e) =>
                      setMemberDraft({ ...memberDraft, 搭乘車輛ID: e.target.value })
                    }
                    className="input-field text-sm"
                  >
                    <option value="">— 未分車 —</option>
                    {vehicles.map((v) => (
                      <option key={v.車輛ID} value={v.車輛ID}>
                        [{v.色系標籤}] {v.車輛名稱}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  角色備註
                </label>
                <input
                  type="text"
                  value={memberDraft.角色備註}
                  onChange={(e) => setMemberDraft({ ...memberDraft, 角色備註: e.target.value })}
                  placeholder="例：領隊／裝備官／醫藥官"
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  手機
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={memberDraft.手機}
                  onChange={(e) => setMemberDraft({ ...memberDraft, 手機: e.target.value })}
                  placeholder="0912-345-678"
                  className="input-field text-sm"
                />
              </div>

              <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/20 p-3 space-y-2.5">
                <div className="text-xs font-extrabold text-rose-800 dark:text-rose-300">
                  緊急聯絡人資訊（入園／投保／山難留守用）
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      緊急聯絡人
                    </label>
                    <input
                      type="text"
                      value={memberDraft.緊急聯絡人}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, 緊急聯絡人: e.target.value })
                      }
                      placeholder="例：王大明"
                      className="input-field text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      緊急聯絡人關係
                    </label>
                    <input
                      type="text"
                      value={memberDraft.緊急聯絡人關係}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, 緊急聯絡人關係: e.target.value })
                      }
                      placeholder="例：配偶／父親"
                      className="input-field text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    緊急連絡人手機
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={memberDraft.緊急連絡人手機}
                    onChange={(e) =>
                      setMemberDraft({ ...memberDraft, 緊急連絡人手機: e.target.value })
                    }
                    placeholder="0987-654-321"
                    className="input-field text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 p-3 space-y-2.5">
                <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  分帳收款帳號（選填，轉帳結算可一鍵複製）
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      銀行代碼
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={memberDraft.銀行代碼 || ''}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, 銀行代碼: e.target.value })
                      }
                      placeholder="例：004"
                      className="input-field text-sm font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      匯款帳號
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={memberDraft.匯款帳號 || ''}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, 匯款帳號: e.target.value })
                      }
                      placeholder="方便下山收款用"
                      className="input-field text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 個人基本與緊急應變資料（性別・年齡・血型・藥物過敏・慢性病史） */}
              <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/40 dark:bg-rose-950/20 p-3 space-y-2.5">
                <div className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                  個人基本與緊急應變資料（性別・年齡・血型・過敏・病史）
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      性別
                    </label>
                    <select
                      value={memberDraft.性別 || ''}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, 性別: e.target.value })
                      }
                      className="input-field text-sm font-bold"
                    >
                      <option value="">— 不填寫 —</option>
                      <option value="男">男</option>
                      <option value="女">女</option>
                      <option value="其他">其他</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      年齡（歲）
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      inputMode="numeric"
                      value={memberDraft.年紀 ?? ''}
                      onChange={(e) =>
                        setMemberDraft({ ...memberDraft, 年紀: e.target.value })
                      }
                      placeholder="例：32"
                      className="input-field text-sm"
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(memberDraft.血型同意分享)}
                    onChange={(e) =>
                      setMemberDraft({
                        ...memberDraft,
                        血型同意分享: e.target.checked,
                        血型: e.target.checked ? memberDraft.血型 || '' : '',
                        藥物過敏: e.target.checked ? memberDraft.藥物過敏 || '' : '',
                        慢性病史: e.target.checked ? memberDraft.慢性病史 || '' : '',
                      })
                    }
                    className="mt-0.5 h-5 w-5 accent-rose-700 shrink-0"
                  />
                  <span>
                    已取得隊員本人同意，分享「血型、藥物過敏、慢性病史」供本趟行程緊急救難使用（畫面預設遮蔽、登出時會一併清除本機快取）
                  </span>
                </label>

                {memberDraft.血型同意分享 && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        血型
                      </label>
                      <select
                        value={memberDraft.血型 || ''}
                        onChange={(e) =>
                          setMemberDraft({ ...memberDraft, 血型: e.target.value as BloodType })
                        }
                        className="input-field text-sm font-bold"
                      >
                        <option value="">— 不填寫 —</option>
                        <option value="A">A 型</option>
                        <option value="B">B 型</option>
                        <option value="O">O 型</option>
                        <option value="AB">AB 型</option>
                        <option value="未知">不確定／未知</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        藥物過敏（選填）
                      </label>
                      <input
                        type="text"
                        value={memberDraft.藥物過敏 || ''}
                        onChange={(e) =>
                          setMemberDraft({ ...memberDraft, 藥物過敏: e.target.value })
                        }
                        placeholder="例：無、盤尼西林、NSAIDs 止痛藥..."
                        className="input-field text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        慢性病史（選填）
                      </label>
                      <input
                        type="text"
                        value={memberDraft.慢性病史 || ''}
                        onChange={(e) =>
                          setMemberDraft({ ...memberDraft, 慢性病史: e.target.value })
                        }
                        placeholder="例：無、氣喘、高血壓、心律不整..."
                        className="input-field text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 個人 4 位數 PIN 修改鎖（方案 A：只鎖修改敏感資料，不鎖緊急讀取） */}
              <div className="rounded-xl border-2 border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-950 dark:text-indigo-200">
                  <Lock className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-400" />
                  <span>
                    個人 4 位數 PIN 修改鎖（
                    {editingOriginalMember?.已設PIN ? '已啟用保護' : '選填，防止他人誤改'}）
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                  只鎖「修改」手機、緊急聯絡人、匯款帳號與醫療資料，<strong>不鎖緊急頁讀取</strong>（山難急救免 PIN 即可查看）。忘記 PIN 請領隊於試算表清空「個人PIN雜湊」重設。
                </p>

                {editingOriginalMember?.已設PIN ? (
                  <div className="space-y-2.5">
                    {memberNeedsPinVerify && (
                      <div>
                        <label className="mb-1 block text-xs font-extrabold text-rose-800 dark:text-rose-300">
                          輸入目前 4 位數 PIN 碼驗證 *（本次有修改敏感資料或 PIN）
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          pattern="\d{4}"
                          required
                          value={verifyPinInput}
                          onChange={(e) =>
                            setVerifyPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="請輸入 4 位數字"
                          className="input-field text-sm font-mono tracking-widest"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                          更換新 4 位數 PIN（選填）
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          disabled={clearPinChecked}
                          value={newPinInput}
                          onChange={(e) =>
                            setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="留空維持原 PIN"
                          className="input-field text-sm font-mono tracking-widest disabled:opacity-50"
                        />
                      </div>
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={clearPinChecked}
                          onChange={(e) => {
                            setClearPinChecked(e.target.checked);
                            if (e.target.checked) setNewPinInput('');
                          }}
                          className="h-5 w-5 accent-rose-700 shrink-0"
                        />
                        <span>移除此隊員的 PIN 保護</span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      設定個人 4 位數 PIN 碼（選填）
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={newPinInput}
                      onChange={(e) =>
                        setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="例：2027（留空不設）"
                      className="input-field text-sm font-mono tracking-widest"
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">
                  儲存隊員
                </button>
                <button
                  type="button"
                  onClick={() => setMemberModalOpen(false)}
                  className="btn-secondary"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
      </ModalPortal>

      {/* 隊員緊急資訊彈窗（緊急聯絡人 + 緊急醫療資訊，免 PIN 即可檢視） */}
      <ModalPortal
        isOpen={Boolean(emergencyInfoMember)}
        onClose={() => setEmergencyInfoMember(null)}
      >
        {emergencyInfoMember && (
          <div className="modal-sheet space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-rose-200 dark:border-rose-800 pb-3">
              <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 min-w-0">
                <ShieldAlert className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-black leading-tight truncate">
                    {emergencyInfoMember.姓名} — 緊急資訊
                  </h3>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    山難急救免 PIN 即可查閱（離線可用）
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmergencyInfoMember(null)}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
                aria-label="關閉緊急資訊"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 1. 緊急聯絡人 */}
            <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-900 dark:text-rose-200">
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span>緊急聯絡人</span>
              </div>
              {emergencyInfoMember.緊急聯絡人 || emergencyInfoMember.緊急連絡人手機 ? (
                <div className="space-y-2">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {emergencyInfoMember.緊急聯絡人 || '未填寫姓名'}
                    {emergencyInfoMember.緊急聯絡人關係
                      ? `（${emergencyInfoMember.緊急聯絡人關係}）`
                      : ''}
                  </div>
                  {emergencyInfoMember.緊急連絡人手機 && (
                    <a
                      href={`tel:${emergencyInfoMember.緊急連絡人手機.replace(/[^0-9+]/g, '')}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-sm font-extrabold text-white active:scale-95"
                    >
                      <Phone className="h-4 w-4 shrink-0" />
                      撥打 {emergencyInfoMember.緊急連絡人手機}
                    </a>
                  )}
                </div>
              ) : (
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  尚未填寫緊急聯絡人資料
                </div>
              )}
            </div>

            {/* 2. 緊急醫療資訊（血型、藥物過敏、慢性病史） */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  <Droplets className="h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                  <span>緊急醫療資訊（血型／藥物過敏／慢性病史）</span>
                </div>
                {emergencyInfoMember.血型同意分享 &&
                  (emergencyInfoMember.血型 ||
                    emergencyInfoMember.藥物過敏 ||
                    emergencyInfoMember.慢性病史) && (
                    <button
                      type="button"
                      onClick={() => setRevealModalMedical((v) => !v)}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-slate-800 dark:text-slate-100"
                    >
                      {revealModalMedical ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          隱藏
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          顯示
                        </>
                      )}
                    </button>
                  )}
              </div>

              {emergencyInfoMember.血型同意分享 &&
              (emergencyInfoMember.血型 ||
                emergencyInfoMember.藥物過敏 ||
                emergencyInfoMember.慢性病史) ? (
                revealModalMedical ? (
                  <dl className="space-y-1.5 text-sm">
                    <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-1">
                      <dt className="text-xs font-bold text-slate-600 dark:text-slate-300">血型</dt>
                      <dd className="font-extrabold text-slate-900 dark:text-white">
                        {emergencyInfoMember.血型 ? `${emergencyInfoMember.血型} 型` : '未填寫'}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-1">
                      <dt className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        藥物過敏
                      </dt>
                      <dd className="font-extrabold text-slate-900 dark:text-white text-right">
                        {emergencyInfoMember.藥物過敏 || '無／未填寫'}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <dt className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        慢性病史
                      </dt>
                      <dd className="font-extrabold text-slate-900 dark:text-white text-right">
                        {emergencyInfoMember.慢性病史 || '無／未填寫'}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealModalMedical(true)}
                    className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-xs font-extrabold text-rose-900 dark:text-rose-200"
                  >
                    <Eye className="h-4 w-4" />
                    預設遮蔽，點此檢視血型、藥物過敏與慢性病史
                  </button>
                )
              ) : (
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  此隊員尚未授權分享醫療資訊或尚未填寫
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const target = emergencyInfoMember;
                  setEmergencyInfoMember(null);
                  openEditMember(target);
                }}
                className="btn-secondary flex-1"
              >
                <Edit3 className="h-4 w-4" />
                編輯資料
              </button>
              <button
                type="button"
                onClick={() => setEmergencyInfoMember(null)}
                className="btn-primary flex-1"
              >
                關閉
              </button>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
}
