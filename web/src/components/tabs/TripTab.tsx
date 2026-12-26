import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Car,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Fuel,
  IdCard,
  Landmark,
  MapPin,
  Phone,
  PhoneCall,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CAR_COLOR_OPTIONS, getCarPalette, MORANDI_COLORS } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { CarColorTag, Member, TripInfo, Vehicle } from '../../types/schema';
import { buildStayBehindReportText, downloadInsuranceCsv } from '../../utils/exportHelpers';
import { generateUniqueId } from '../../utils/id';
import { MemberBadge } from '../layout/MemberBadge';

function computeDays(start: string, end: string): number {
  if (!start || !end) return 1;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 1;
}

function maskIdNumber(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.length <= 4) return s;
  return `${s.slice(0, 3)}****${s.slice(-3)}`;
}

export function TripTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const trip: TripInfo | undefined = data.行程資訊[0];
  const vehicles = data.車輛;
  const members = data.人員;

  // 行程資訊編輯
  const [editingTrip, setEditingTrip] = useState(false);
  const [tripDraft, setTripDraft] = useState<TripInfo>({
    行程ID: 'T01',
    行程名稱: '',
    出發日期: '',
    結束日期: '',
    天數: 1,
    總集合地點: '',
    緊急聯絡人: '',
    備註: '',
  });

  // 車輛新增／編輯彈窗
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehicleDraft, setVehicleDraft] = useState<Omit<Vehicle, '車輛ID'>>({
    車輛名稱: '',
    色系標籤: '藍',
    集合出發地點: '',
    主駕駛ID: '',
    副駕駛ID: '',
    座位上限: 4,
    油錢過路停車總計: 0,
    備註: '',
  });

  // 人員新增／編輯彈窗
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberDraft, setMemberDraft] = useState<Omit<Member, '人員ID'>>({
    姓名: '',
    出發地: '',
    搭乘車輛ID: '',
    角色備註: '',
    手機: '',
    身分證字號: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
    銀行代碼: '',
    匯款帳號: '',
  });
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [showAllMembers, setShowAllMembers] = useState(true);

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
        ? { ...trip }
        : {
            行程ID: 'T01',
            行程名稱: '冬季登山行程',
            出發日期: new Date().toISOString().slice(0, 10),
            結束日期: new Date().toISOString().slice(0, 10),
            天數: 1,
            總集合地點: '',
            緊急聯絡人: '',
            備註: '',
          },
    );
    setEditingTrip(true);
  }

  function saveTrip(e: React.FormEvent) {
    e.preventDefault();
    const key = tripDraft.行程ID || 'T01';
    mutateRecord('行程資訊', 'upsert', key, {
      ...tripDraft,
      天數: Number(tripDraft.天數) || 1,
    });
    setEditingTrip(false);
    showToast('已更新行程資訊');
  }

  // --- 車輛操作 ---
  function openNewVehicle() {
    const usedColors = new Set(vehicles.map((v) => v.色系標籤));
    const suggestedColor: CarColorTag =
      CAR_COLOR_OPTIONS.find((c) => !usedColors.has(c)) || '藍';
    setEditingVehicleId(null);
    setVehicleDraft({
      車輛名稱: `${vehicles.length + 1}車・`,
      色系標籤: suggestedColor,
      集合出發地點: '',
      主駕駛ID: '',
      副駕駛ID: '',
      座位上限: 4,
      油錢過路停車總計: 0,
      備註: '',
    });
    setVehicleModalOpen(true);
  }

  function openEditVehicle(v: Vehicle) {
    setEditingVehicleId(v.車輛ID);
    setVehicleDraft({
      車輛名稱: v.車輛名稱,
      色系標籤: v.色系標籤,
      集合出發地點: v.集合出發地點,
      主駕駛ID: v.主駕駛ID,
      副駕駛ID: v.副駕駛ID,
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
    mutateRecord('車輛', editingVehicleId ? 'patch' : 'upsert', id, {
      ...vehicleDraft,
      車輛名稱: vehicleDraft.車輛名稱.trim(),
      座位上限: Math.max(1, Number(vehicleDraft.座位上限) || 1),
      油錢過路停車總計: Math.max(0, Number(vehicleDraft.油錢過路停車總計) || 0),
    });
    setVehicleModalOpen(false);
    showToast(editingVehicleId ? '已更新車輛資訊' : '已新增車輛');
  }

  function deleteVehicle(v: Vehicle) {
    if (!window.confirm(`確定要刪除「${v.車輛名稱}」嗎？車上隊員會轉為未分車。`)) return;
    mutateRecord('車輛', 'delete', v.車輛ID);
    // 將原本搭乘此車的隊員清為未分車（逐筆 patch）
    for (const m of members) {
      if (m.搭乘車輛ID === v.車輛ID) {
        mutateRecord('人員', 'patch', m.人員ID, { 搭乘車輛ID: '' });
      }
    }
    showToast(`已刪除車輛「${v.車輛名稱}」`);
  }

  // --- 人員操作 ---
  function openNewMember(defaultCarId = '') {
    setEditingMemberId(null);
    setMemberDraft({
      姓名: '',
      出發地: '',
      搭乘車輛ID: defaultCarId,
      角色備註: '',
      手機: '',
      身分證字號: '',
      緊急聯絡人: '',
      緊急聯絡人關係: '',
      緊急連絡人手機: '',
      銀行代碼: '',
      匯款帳號: '',
    });
    setMemberModalOpen(true);
  }

  function openEditMember(m: Member) {
    setEditingMemberId(m.人員ID);
    setMemberDraft({
      姓名: m.姓名 || '',
      出發地: m.出發地 || '',
      搭乘車輛ID: m.搭乘車輛ID || '',
      角色備註: m.角色備註 || '',
      手機: m.手機 || '',
      身分證字號: m.身分證字號 || '',
      緊急聯絡人: m.緊急聯絡人 || '',
      緊急聯絡人關係: m.緊急聯絡人關係 || '',
      緊急連絡人手機: m.緊急連絡人手機 || '',
      銀行代碼: m.銀行代碼 || '',
      匯款帳號: m.匯款帳號 || '',
    });
    setMemberModalOpen(true);
  }

  function saveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!memberDraft.姓名.trim()) return;
    const id = editingMemberId || generateUniqueId('M', myMemberId);
    mutateRecord('人員', editingMemberId ? 'patch' : 'upsert', id, {
      ...memberDraft,
      姓名: memberDraft.姓名.trim(),
      手機: memberDraft.手機.trim(),
      身分證字號: memberDraft.身分證字號.trim().toUpperCase(),
      緊急聯絡人: memberDraft.緊急聯絡人.trim(),
      緊急聯絡人關係: memberDraft.緊急聯絡人關係.trim(),
      緊急連絡人手機: memberDraft.緊急連絡人手機.trim(),
      銀行代碼: (memberDraft.銀行代碼 || '').trim(),
      匯款帳號: (memberDraft.匯款帳號 || '').trim(),
    });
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
    if (!window.confirm(`確定要移除隊員「${m.姓名}」嗎？`)) return;
    mutateRecord('人員', 'delete', m.人員ID);
    showToast(`已移除隊員「${m.姓名}」`);
  }

  const totalSeats = vehicles.reduce((sum, v) => sum + (Number(v.座位上限) || 0), 0);
  const totalCarFares = vehicles.reduce((sum, v) => sum + (Number(v.油錢過路停車總計) || 0), 0);

  return (
    <div className="space-y-5">
      {/* 1. 行程資訊卡片 */}
      <section className="editable-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-800 px-4 py-3 text-white">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              行程總覽
            </div>
            <h1 className="text-lg font-extrabold truncate">
              {trip?.行程名稱 || '尚未建立行程資訊'}
            </h1>
          </div>
          {!editingTrip && (
            <button
              type="button"
              onClick={startEditTrip}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 active:scale-95"
            >
              <Edit3 className="h-3.5 w-3.5" />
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
                行程備註
              </label>
              <textarea
                rows={2}
                value={tripDraft.備註}
                onChange={(e) => setTripDraft({ ...tripDraft, 備註: e.target.value })}
                className="input-field text-sm"
              />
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
                    <span className="ml-2 rounded-full bg-sky-100 dark:bg-sky-900/60 px-2 py-0.5 text-xs font-bold text-sky-800 dark:text-sky-200">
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
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  總集合：{trip?.總集合地點 || '未設定'}
                </span>
              </div>
            </div>

            {trip?.備註 && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-3 py-2 text-xs font-medium text-amber-950 dark:text-amber-200">
                {trip.備註}
              </div>
            )}

            {/* 自動計算唯讀摘要 */}
            <div className="readonly-surface grid grid-cols-3 divide-x divide-slate-300 dark:divide-slate-700 p-2.5 text-center">
              <div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  隊員／總座位
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {members.length} / {totalSeats}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  出車數
                </div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {vehicles.length} 台
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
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
                {/* 莫蘭迪標題列 */}
                <div className={`flex items-center justify-between gap-2 px-4 py-3 ${palette.headerBg}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-4 w-4 rounded-full shrink-0 ring-2 ring-white/80 dark:ring-slate-900"
                      style={{ backgroundColor: palette.swatchHex }}
                    />
                    <div className="min-w-0">
                      <h3 className={`text-base font-extrabold truncate ${palette.badgeText}`}>
                        {v.車輛名稱}
                      </h3>
                      <div className="text-xs font-semibold opacity-80 text-slate-700 dark:text-slate-300">
                        {v.色系標籤}車 · {v.車輛ID}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditVehicle(v)}
                      className="rounded-xl bg-white/75 dark:bg-slate-900/70 p-2 text-slate-700 dark:text-slate-200 active:scale-95"
                      aria-label={`編輯${v.車輛名稱}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteVehicle(v)}
                      className="rounded-xl bg-white/75 dark:bg-slate-900/70 p-2 text-rose-600 dark:text-rose-400 active:scale-95"
                      aria-label={`刪除${v.車輛名稱}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  {/* 集合地點與駕駛 */}
                  <div className="space-y-2 text-sm">
                    <div className="flex items-start gap-2">
                      <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-slate-600 dark:text-slate-300" />
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        集合出發：{v.集合出發地點 || '未填寫'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-600 dark:text-slate-300">主駕：</span>
                      <MemberBadge memberId={v.主駕駛ID} members={members} vehicles={vehicles} />
                      <span className="font-bold text-slate-600 dark:text-slate-300 ml-1">副駕：</span>
                      <MemberBadge memberId={v.副駕駛ID} members={members} vehicles={vehicles} fallbackText="無" />
                    </div>
                  </div>

                  {/* 自動計算唯讀區：座位與車資 */}
                  <div className="readonly-surface grid grid-cols-3 gap-2 p-2.5 text-center bg-white/75 dark:bg-slate-950/50">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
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
                        className={`text-[11px] font-bold ${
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
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        油錢過路停車
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center justify-center gap-1">
                        <Fuel className="h-3.5 w-3.5 opacity-70" />
                        ${totalFare.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        計入主駕代付
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        每人應攤車資
                      </div>
                      <div className="text-sm font-extrabold text-sky-800 dark:text-sky-300">
                        {carMembers.length > 0 ? `$${perPersonFare.toLocaleString()}` : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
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
                      <div className="text-xs text-slate-500 dark:text-slate-400 italic">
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
            {members.map((m) => {
              const idVisible = Boolean(revealedIds[m.人員ID]);
              return (
                <div
                  key={m.人員ID}
                  className="flex items-start justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <MemberBadge
                        memberId={m.人員ID}
                        members={members}
                        vehicles={vehicles}
                        showCarName
                        size="md"
                      />
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {m.人員ID} · {m.出發地 || '未填出發地'}
                      </span>
                    </div>

                    {m.角色備註 && (
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {m.角色備註}
                      </div>
                    )}

                    {/* 手機與身分證字號 */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {m.手機 ? (
                        <a
                          href={`tel:${m.手機.replace(/[^0-9+]/g, '')}`}
                          className="inline-flex items-center gap-1 font-bold text-sky-700 dark:text-sky-300 hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          {m.手機}
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Phone className="h-3.5 w-3.5" />
                          未填手機
                        </span>
                      )}

                      {m.身分證字號 && (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({
                              ...prev,
                              [m.人員ID]: !prev[m.人員ID],
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200"
                          title="點擊顯示／遮罩完整身分證字號"
                        >
                          <IdCard className="h-3.5 w-3.5 text-slate-500" />
                          <span>{idVisible ? m.身分證字號 : maskIdNumber(m.身分證字號)}</span>
                          {idVisible ? (
                            <EyeOff className="h-3 w-3 opacity-70" />
                          ) : (
                            <Eye className="h-3 w-3 opacity-70" />
                          )}
                        </button>
                      )}
                    </div>

                    {/* 緊急聯絡人 */}
                    {(m.緊急聯絡人 || m.緊急連絡人手機) && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-rose-50/80 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-800/60 px-2.5 py-1 text-xs text-rose-900 dark:text-rose-200">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                        <span className="font-bold">
                          緊急聯絡：{m.緊急聯絡人 || '未填'}
                          {m.緊急聯絡人關係 ? `（${m.緊急聯絡人關係}）` : ''}
                        </span>
                        {m.緊急連絡人手機 && (
                          <a
                            href={`tel:${m.緊急連絡人手機.replace(/[^0-9+]/g, '')}`}
                            className="font-extrabold underline"
                          >
                            {m.緊急連絡人手機}
                          </a>
                        )}
                      </div>
                    )}

                    {/* 匯款帳號（選填，自動連動至分帳結算） */}
                    {(m.銀行代碼 || m.匯款帳號) && (
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <Landmark className="h-3 w-3 shrink-0" />
                        <span className="font-mono">
                          {m.銀行代碼 ? `(${m.銀行代碼}) ` : ''}
                          {m.匯款帳號}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditMember(m)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label={`編輯${m.姓名}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMember(m)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      aria-label={`移除${m.姓名}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 車輛新增／編輯 Modal */}
      {vehicleModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-sheet">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingVehicleId ? '編輯車輛資訊' : '新增車輛'}
              </h3>
              <button
                type="button"
                onClick={() => setVehicleModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveVehicle} className="mt-4 space-y-3.5">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    主駕駛（車資代付者）
                  </label>
                  <select
                    value={vehicleDraft.主駕駛ID}
                    onChange={(e) =>
                      setVehicleDraft({ ...vehicleDraft, 主駕駛ID: e.target.value })
                    }
                    className="input-field text-sm"
                  >
                    <option value="">— 未指定 —</option>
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
        </div>
      )}

      {/* 人員新增／編輯 Modal */}
      {memberModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-sheet">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingMemberId ? '編輯隊員資料' : '新增隊員'}
              </h3>
              <button
                type="button"
                onClick={() => setMemberModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveMember} className="mt-4 space-y-3.5">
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

              <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    身分證字號
                  </label>
                  <input
                    type="text"
                    autoCapitalize="characters"
                    value={memberDraft.身分證字號}
                    onChange={(e) =>
                      setMemberDraft({ ...memberDraft, 身分證字號: e.target.value.toUpperCase() })
                    }
                    placeholder="A123456789"
                    className="input-field text-sm font-mono uppercase"
                  />
                </div>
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
        </div>
      )}
    </div>
  );
}
