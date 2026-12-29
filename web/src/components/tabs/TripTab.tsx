import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Phone, X } from 'lucide-react';
import { CAR_COLOR_OPTIONS, getCarPalette, MORANDI_COLORS } from '../../constants/colors';
import { findMountainSpot, TAIWAN_MOUNTAIN_SPOTS } from '../../constants/taiwanMountains';
import { useApp } from '../../context/AppContext';
import type {
  BloodType,
  CarColorTag,
  Member,
  SafetyCheckInStatus,
  TripInfo,
  Vehicle,
} from '../../types/schema';
import { formatTaiwanDateTime, getTaiwanTodayString } from '../../utils/date';
import { buildStayBehindReportText, downloadInsuranceCsv } from '../../utils/exportHelpers';
import { generateUniqueId } from '../../utils/id';
import { InfoButton } from '../common/InfoButton';
import { ModalPortal } from '../common/ModalPortal';

function computeDays(start: string, end: string): number {
  if (!start || !end) return 1;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 1;
}

export function TripTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const trip: TripInfo | undefined = data.行程資訊[0];
  const vehicles = data.車輛;
  const members = data.人員;

  // 行程編輯彈窗
  const [tripModalOpen, setTripModalOpen] = useState(false);
  const [tripDirty, setTripDirty] = useState(false);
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
  const [vehicleDirty, setVehicleDirty] = useState(false);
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
  const [memberDirty, setMemberDirty] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberDraft, setMemberDraft] = useState<Omit<Member, '人員ID'>>({
    姓名: '',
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
    性別: '',
    年紀: '',
  });

  const [showAllMembers, setShowAllMembers] = useState(true);
  const [revealedBloodIds, setRevealedBloodIds] = useState<Record<string, boolean>>({});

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
    () =>
      members.filter(
        (m) => !m.搭乘車輛ID || !vehicles.some((v) => v.車輛ID === m.搭乘車輛ID),
      ),
    [members, vehicles],
  );

  // --- 行程操作 ---
  function openEditTrip() {
    setTripDirty(false);
    setTripDraft(
      trip
        ? { ...trip }
        : {
            行程ID: 'T01',
            行程名稱: '冬季登山行程',
            出發日期: getTaiwanTodayString(),
            結束日期: getTaiwanTodayString(),
            天數: 1,
            總集合地點: '',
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
          },
    );
    setTripModalOpen(true);
  }

  function saveTrip(e: React.FormEvent) {
    e.preventDefault();
    const key = tripDraft.行程ID || 'T01';
    const spot = findMountainSpot(tripDraft.山區地點);
    mutateRecord('行程資訊', 'upsert', key, {
      ...tripDraft,
      天數: Number(tripDraft.天數) || 1,
      留守寬限分鐘: Math.max(0, Number(tripDraft.留守寬限分鐘 ?? 60)),
      留守逾時已通知:
        tripDraft.預計下山時間 !== trip?.預計下山時間 ||
        tripDraft.平安報備狀態 === '已平安下山'
          ? false
          : Boolean(tripDraft.留守逾時已通知),
      山區地點: spot.name,
      山區緯度: spot.lat,
      山區經度: spot.lng,
    });
    setTripDirty(false);
    setTripModalOpen(false);
    showToast('已更新行程資訊');
  }

  function handleQuickSafetyStatus(status: SafetyCheckInStatus) {
    if (!trip) return;
    if (
      status === '已平安下山' &&
      !window.confirm('確定要回報全員已平安下山，並停止留守逾時通知嗎？')
    ) {
      return;
    }
    mutateRecord('行程資訊', 'patch', trip.行程ID, {
      平安報備狀態: status,
      平安報備時間: status === '已平安下山' ? new Date().toISOString() : '',
      留守逾時已通知: false,
    });
    showToast(
      status === '已平安下山' ? '已回報全員平安下山' : `已改為${status}`,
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
      主駕駛ID: '',
      副駕駛ID: '',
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
      座位上限: Math.max(1, Number(vehicleDraft.座位上限) || 4),
      油錢過路停車總計: Math.max(0, Number(vehicleDraft.油錢過路停車總計) || 0),
    });
    setVehicleDirty(false);
    setVehicleModalOpen(false);
    showToast(editingVehicleId ? '已更新車輛' : '已新增車輛');
  }

  function deleteVehicle(v: Vehicle) {
    if (!window.confirm(`確定要刪除「${v.車輛名稱}」嗎？車上隊員會轉為未分車。`)) return;
    mutateRecord('車輛', 'delete', v.車輛ID);
    const affectedMemberIds = new Set<string>();
    for (const m of members) {
      if (m.搭乘車輛ID === v.車輛ID) {
        affectedMemberIds.add(m.人員ID);
        mutateRecord('人員', 'patch', m.人員ID, { 搭乘車輛ID: '' });
      }
    }
    // 連動更新跟隨負責人的公裝車輛
    for (const g of data.團體裝備) {
      if (g.攜帶車輛ID === v.車輛ID || affectedMemberIds.has(g.裝備負責人ID)) {
        mutateRecord('團體裝備', 'patch', g.公裝ID, { 攜帶車輛ID: '' });
      }
    }
    setVehicleDirty(false);
    setVehicleModalOpen(false);
    showToast(`已刪除 ${v.車輛名稱}`);
  }

  // --- 人員操作 ---
  function openNewMember(defaultCarId = '') {
    setMemberDirty(false);
    setEditingMemberId(null);
    setMemberDraft({
      姓名: '',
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
      性別: '',
      年紀: '',
    });
    setMemberModalOpen(true);
  }

  function openEditMember(m: Member) {
    setMemberDirty(false);
    setEditingMemberId(m.人員ID);
    setMemberDraft({
      姓名: m.姓名 || '',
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
      性別: m.性別 || '',
      年紀: m.年紀 || '',
    });
    setMemberModalOpen(true);
  }

  function saveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!memberDraft.姓名.trim()) return;
    const id = editingMemberId || generateUniqueId('M', myMemberId);
    const prevCarId = editingMemberId
      ? members.find((m) => m.人員ID === editingMemberId)?.搭乘車輛ID || ''
      : '';
    const consentBlood = Boolean(memberDraft.血型同意分享);
    mutateRecord('人員', editingMemberId ? 'patch' : 'upsert', id, {
      ...memberDraft,
      姓名: memberDraft.姓名.trim(),
      手機: memberDraft.手機.trim(),
      緊急聯絡人: memberDraft.緊急聯絡人.trim(),
      緊急聯絡人關係: memberDraft.緊急聯絡人關係.trim(),
      緊急連絡人手機: memberDraft.緊急連絡人手機.trim(),
      銀行代碼: (memberDraft.銀行代碼 || '').trim(),
      匯款帳號: (memberDraft.匯款帳號 || '').trim(),
      血型同意分享: consentBlood,
      血型: consentBlood ? String(memberDraft.血型 || '').trim() : '',
      性別: (memberDraft.性別 || '').trim(),
      年紀: (memberDraft.年紀 || '').trim(),
    });
    // 若隊員更換車輛，自動同步更新該員負責公裝的攜帶車輛
    if (editingMemberId && memberDraft.搭乘車輛ID !== prevCarId) {
      for (const g of data.團體裝備) {
        if (g.裝備負責人ID === id) {
          mutateRecord('團體裝備', 'patch', g.公裝ID, {
            攜帶車輛ID: memberDraft.搭乘車輛ID,
          });
        }
      }
    }
    setMemberDirty(false);
    setMemberModalOpen(false);
    showToast(editingMemberId ? '已更新隊員資料' : '已新增隊員');
  }

  function deleteMember(m: Member) {
    if (!window.confirm(`確定要移除隊員「${m.姓名}」嗎？`)) return;
    mutateRecord('人員', 'delete', m.人員ID);
    setMemberDirty(false);
    setMemberModalOpen(false);
    showToast(`已移除 ${m.姓名}`);
  }

  async function handleCopyStayBehind() {
    const text = buildStayBehindReportText(data);
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製留守計畫，可直接貼給留守人');
    } catch {
      showToast('瀏覽器不支援自動複製，請改用下載名冊');
    }
  }

  const totalSeats = vehicles.reduce((sum, v) => sum + (Number(v.座位上限) || 0), 0);
  const totalCarFares = vehicles.reduce((sum, v) => sum + (Number(v.油錢過路停車總計) || 0), 0);
  const memberNameById = (id?: string) =>
    members.find((m) => m.人員ID === id)?.姓名 || '未指定';

  return (
    <div className="space-y-5">
      {/* 1. 行程摘要 */}
      <section className="space-y-2">
        <div className="flex items-start justify-between gap-2 px-1">
          <div className="min-w-0 flex-1">
            <h1 className="ui-title [text-wrap:balance] line-clamp-2 break-words">
              {trip?.行程名稱 || '尚未建立行程'}
            </h1>
            <p className="mt-[2px] ui-sub tabular-nums">
              <span className="whitespace-nowrap">
                {trip?.出發日期 || '未定'} 至 {trip?.結束日期 || '未定'}
              </span>
              {trip?.天數 ? (
                <span className="whitespace-nowrap"> · 共 {trip.天數} 天</span>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            onClick={openEditTrip}
            className="ui-btn-text -mr-2 -mt-1 shrink-0"
          >
            編輯行程
          </button>
        </div>

        <div className="ui-card ui-divider">
          <div className="p-4 space-y-1.5 text-sm leading-[1.45]">
            <div>
              <span className="text-slate-600 dark:text-slate-400">總集合地點：</span>
              <span className="text-slate-900 dark:text-slate-50">
                {trip?.總集合地點 || '尚未填寫'}
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400">隊伍留守人：</span>
              <span className="text-slate-900 dark:text-slate-50">
                {trip?.緊急聯絡人 || '尚未填寫'}
              </span>
            </div>
            {trip?.備註 && (
              <p className="text-slate-600 dark:text-slate-400 pt-0.5">{trip.備註}</p>
            )}
          </div>

          {/* 隊員數、出車數、總車資 */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-800 py-3 text-center tabular-nums">
            <div>
              <div className="ui-sub">隊員 / 座位</div>
              <div className="mt-[2px] ui-amount">
                {members.length} / {totalSeats}
              </div>
            </div>
            <div>
              <div className="ui-sub">出車</div>
              <div className="mt-[2px] ui-amount">{vehicles.length} 台</div>
            </div>
            <div>
              <div className="ui-sub">車資總計</div>
              <div className="mt-[2px] ui-amount">${totalCarFares.toLocaleString()}</div>
            </div>
          </div>

          {/* 留守計畫與保險名冊匯出 */}
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800">
            <button
              type="button"
              onClick={() => void handleCopyStayBehind()}
              className="min-h-[48px] text-sm font-semibold text-sky-700 dark:text-sky-400 active:bg-slate-50 dark:active:bg-slate-800"
            >
              複製留守計畫
            </button>
            <button
              type="button"
              onClick={() => {
                downloadInsuranceCsv(data);
                showToast('已下載保險名冊 CSV');
              }}
              className="min-h-[48px] text-sm font-semibold text-sky-700 dark:text-sky-400 active:bg-slate-50 dark:active:bg-slate-800"
            >
              下載名冊 CSV
            </button>
          </div>
        </div>
      </section>

      {/* 1.5 留守平安報備 */}
      {trip && (
        <section>
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <div className="flex items-center">
              <h2 className="ui-title">留守報平安</h2>
              <InfoButton
                title="留守逾時提醒"
                description="設定預計下山時間與寬限分鐘後，若超過時間仍未按回報平安，系統會透過已設定的推播通知留守人。按下回報全員平安下山後即停止通知。"
              />
            </div>
            <span className="ui-sub">{trip.平安報備狀態 || '尚未出發'}</span>
          </div>

          <div className="ui-card p-4 space-y-3">
            <div className="ui-sub tabular-nums">
              {trip.預計下山時間
                ? `預計下山：${trip.預計下山時間.replace('T', ' ')}（寬限 ${trip.留守寬限分鐘 ?? 60} 分鐘）`
                : '尚未設定預計下山時間，點右上「編輯行程」可補填。'}
            </div>

            {trip.平安報備狀態 === '已平安下山' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  已回報全員平安下山
                  {trip.平安報備時間 ? `（${formatTaiwanDateTime(trip.平安報備時間)}）` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => handleQuickSafetyStatus('行程中')}
                  className="ui-btn-text -mr-2"
                >
                  改回行程中
                </button>
              </div>
            ) : (
              <>
                <p className="ui-sub">
                  沒有訊號時報平安會延遲送達；若接近逾時請優先改用電話或衛星聯絡留守人。
                </p>
                <button
                  type="button"
                  onClick={() => handleQuickSafetyStatus('已平安下山')}
                  className="ui-btn-primary w-full"
                >
                  回報全員平安下山
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* 2. 車輛編組 */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="ui-title">車輛編組（{vehicles.length} 台）</h2>
          <button type="button" onClick={openNewVehicle} className="ui-btn-text -mr-2">
            新增車輛
          </button>
        </div>

        <div className="space-y-3">
          {vehicles.map((v) => {
            const palette = getCarPalette(v.色系標籤);
            const carMembers = passengersByCar.get(v.車輛ID) || [];
            const seatLimit = Number(v.座位上限) || 0;
            const isOverloaded = carMembers.length > seatLimit;
            const remainingSeats = seatLimit - carMembers.length;
            const totalFare = Number(v.油錢過路停車總計) || 0;
            const perPersonFare =
              carMembers.length > 0 ? Math.round(totalFare / carMembers.length) : 0;

            return (
              <article
                key={v.車輛ID}
                className={
                  isOverloaded
                    ? 'overflow-hidden rounded-xl border-2 border-rose-500 dark:border-rose-500 bg-white dark:bg-slate-900'
                    : 'ui-card'
                }
              >
                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: palette.swatchHex }}
                        />
                        <h3 className="ui-item line-clamp-2 break-words">{v.車輛名稱}</h3>
                      </div>
                      <p className="mt-[2px] ui-sub">
                        {v.色系標籤}車 · {carMembers.length}/{seatLimit} 人
                        {isOverloaded ? (
                          <span className="font-semibold text-rose-700 dark:text-rose-400">
                            （超載 {carMembers.length - seatLimit} 人）
                          </span>
                        ) : (
                          `（剩 ${remainingSeats} 位）`
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditVehicle(v)}
                      className="ui-btn-text -mr-2 -mt-1 shrink-0"
                    >
                      編輯
                    </button>
                  </div>

                  {/* 車輛資訊欄位標題與內文統一為 14px，以顏色分主次 */}
                  <div className="space-y-1 text-sm leading-[1.45] text-slate-900 dark:text-slate-50">
                    <div>
                      <span className="text-slate-600 dark:text-slate-400">集合出發：</span>
                      <span>{v.集合出發地點 || '尚未填寫'}</span>
                    </div>
                    <div>
                      <span className="text-slate-600 dark:text-slate-400">駕駛：</span>
                      <span>
                        主駕 {memberNameById(v.主駕駛ID)}
                        {v.副駕駛ID ? ` · 副駕 ${memberNameById(v.副駕駛ID)}` : ''}
                      </span>
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-600 dark:text-slate-400">油錢過路停車：</span>
                      <span className="font-semibold">${totalFare.toLocaleString()}</span>
                      {carMembers.length > 0 && (
                        <span className="text-slate-600 dark:text-slate-400">
                          （每人約 ${perPersonFare.toLocaleString()}）
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-600 dark:text-slate-400">乘客：</span>
                      <span>
                        {carMembers.length > 0
                          ? carMembers.map((m) => m.姓名).join('、')
                          : '尚未安排乘客'}
                      </span>
                    </div>
                    {v.備註 && (
                      <div className="text-slate-600 dark:text-slate-400 pt-0.5">
                        備註：{v.備註}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. 全體隊員名冊（人車頁保留完整姓名與職稱，手機與緊急聯絡人同為 14px 且行距緊湊） */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => setShowAllMembers((v) => !v)}
            className="-ml-2 inline-flex min-h-[36px] items-center gap-1 px-2 py-1 text-left"
          >
            <h2 className="ui-title">隊員名冊（{members.length} 人）</h2>
            {showAllMembers ? (
              <ChevronUp className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-600 dark:text-slate-400" aria-hidden="true" />
            )}
          </button>

          <button type="button" onClick={() => openNewMember('')} className="ui-btn-text -mr-2">
            新增隊員
          </button>
        </div>

        {showAllMembers && (
          <div className="ui-card ui-divider">
            {unassignedMembers.length > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-sm text-amber-950 dark:text-amber-200">
                有 {unassignedMembers.length} 位隊員尚未分車
              </div>
            )}

            {members.map((m) => {
              const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
              const palette = getCarPalette(car?.色系標籤);
              const bloodRevealed = Boolean(revealedBloodIds[m.人員ID]);
              const memberMeta = [
                car ? `${car.色系標籤}車` : '未分車',
                m.性別 || '',
                m.年紀 ? `${m.年紀}歲` : '',
                m.出發地 || '',
                m.角色備註 || '',
              ].filter(Boolean);

              return (
                <div key={m.人員ID} className="px-4 py-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: palette.swatchHex }}
                        />
                        <span className="ui-item break-words">{m.姓名}</span>
                      </div>
                      <p className="mt-[2px] ui-sub">{memberMeta.join(' · ')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditMember(m)}
                      className="ui-btn-text -mr-2 -mt-1 shrink-0"
                    >
                      編輯
                    </button>
                  </div>

                  {/* 隊員手機、緊急聯絡人、匯款帳號統一 14px 且行距緊湊一致 */}
                  <div className="space-y-1 text-sm leading-[1.45] text-slate-900 dark:text-slate-50">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="text-slate-600 dark:text-slate-400">手機：</span>
                      {m.手機 ? (
                        <a
                          href={`tel:${m.手機.replace(/[^0-9+]/g, '')}`}
                          className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-sky-700 dark:text-sky-400 tabular-nums py-0.5"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{m.手機}</span>
                        </a>
                      ) : (
                        <span className="text-slate-600 dark:text-slate-400">未填</span>
                      )}
                    </div>

                    {(m.緊急聯絡人 || m.緊急連絡人手機) && (
                      <div className="flex flex-wrap items-center gap-x-2">
                        <span className="text-slate-600 dark:text-slate-400">緊急聯絡：</span>
                        <span>
                          {m.緊急聯絡人 || '未填'}
                          {m.緊急聯絡人關係 ? `（${m.緊急聯絡人關係}）` : ''}
                        </span>
                        {m.緊急連絡人手機 && (
                          <a
                            href={`tel:${m.緊急連絡人手機.replace(/[^0-9+]/g, '')}`}
                            className="inline-flex items-center whitespace-nowrap font-semibold text-sky-700 dark:text-sky-400 tabular-nums py-0.5"
                          >
                            {m.緊急連絡人手機}
                          </a>
                        )}
                      </div>
                    )}

                    {(m.銀行代碼 || m.匯款帳號) && (
                      <div className="tabular-nums break-all">
                        <span className="text-slate-600 dark:text-slate-400">匯款帳號：</span>
                        <span>
                          {m.銀行代碼 ? `${m.銀行代碼} ` : ''}
                          {m.匯款帳號}
                        </span>
                      </div>
                    )}

                    {m.血型同意分享 && m.血型 && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedBloodIds((prev) => ({
                              ...prev,
                              [m.人員ID]: !prev[m.人員ID],
                            }))
                          }
                          className="inline-flex items-center gap-1.5 py-0.5 text-sm font-semibold text-slate-700 dark:text-slate-300"
                        >
                          <span className="font-normal text-slate-600 dark:text-slate-400">
                            血型：
                          </span>
                          <span>{bloodRevealed ? `${m.血型} 型` : '●●（點按檢視）'}</span>
                          {bloodRevealed ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 編輯行程 Modal */}
      <ModalPortal
        isOpen={tripModalOpen}
        onClose={() => setTripModalOpen(false)}
        isDirty={tripDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">編輯行程</h3>
            <button
              type="button"
              onClick={() => setTripModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={saveTrip}
            onChange={() => setTripDirty(true)}
            className="mt-4 space-y-4"
          >
            <div>
              <label className="ui-label mb-1">行程名稱</label>
              <input
                type="text"
                required
                value={tripDraft.行程名稱}
                onChange={(e) => setTripDraft({ ...tripDraft, 行程名稱: e.target.value })}
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">出發日期</label>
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
                  className="ui-input"
                />
              </div>
              <div>
                <label className="ui-label mb-1">結束日期</label>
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
                  className="ui-input"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="ui-label mb-1">天數</label>
                <input
                  type="number"
                  min={1}
                  value={tripDraft.天數}
                  onChange={(e) => setTripDraft({ ...tripDraft, 天數: Number(e.target.value) })}
                  className="ui-input tabular-nums"
                />
              </div>
              <div className="col-span-2">
                <label className="ui-label mb-1">隊伍留守人</label>
                <input
                  type="text"
                  value={tripDraft.緊急聯絡人}
                  onChange={(e) => setTripDraft({ ...tripDraft, 緊急聯絡人: e.target.value })}
                  className="ui-input"
                />
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">總集合地點</label>
              <input
                type="text"
                value={tripDraft.總集合地點}
                onChange={(e) => setTripDraft({ ...tripDraft, 總集合地點: e.target.value })}
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div>
                <label className="ui-label mb-1">預計下山時間（台灣時間）</label>
                <input
                  type="datetime-local"
                  value={tripDraft.預計下山時間 || ''}
                  onChange={(e) => setTripDraft({ ...tripDraft, 預計下山時間: e.target.value })}
                  className="ui-input"
                />
              </div>
              <div>
                <label className="ui-label mb-1">留守寬限時間（分鐘）</label>
                <input
                  type="number"
                  min={0}
                  max={720}
                  step={15}
                  value={tripDraft.留守寬限分鐘 ?? 60}
                  onChange={(e) =>
                    setTripDraft({ ...tripDraft, 留守寬限分鐘: Number(e.target.value) })
                  }
                  className="ui-input tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">天氣預報山區地點</label>
              <select
                value={tripDraft.山區地點 || '奇萊主山南峰'}
                onChange={(e) => setTripDraft({ ...tripDraft, 山區地點: e.target.value })}
                className="ui-input"
              >
                {TAIWAN_MOUNTAIN_SPOTS.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}（{s.elevationM}m）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="ui-label mb-1">行程備註</label>
              <textarea
                rows={2}
                value={tripDraft.備註}
                onChange={(e) => setTripDraft({ ...tripDraft, 備註: e.target.value })}
                className="ui-input"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                儲存
              </button>
              <button
                type="button"
                onClick={() => setTripModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* 車輛新增／編輯 Modal */}
      <ModalPortal
        isOpen={vehicleModalOpen}
        onClose={() => setVehicleModalOpen(false)}
        isDirty={vehicleDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">{editingVehicleId ? '編輯車輛' : '新增車輛'}</h3>
            <button
              type="button"
              onClick={() => setVehicleModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={saveVehicle}
            onChange={() => setVehicleDirty(true)}
            className="mt-4 space-y-4"
          >
            <div>
              <label className="ui-label mb-1">車輛名稱</label>
              <input
                type="text"
                required
                value={vehicleDraft.車輛名稱}
                onChange={(e) => setVehicleDraft({ ...vehicleDraft, 車輛名稱: e.target.value })}
                placeholder="例如：1車・Forester"
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">車輛代表色</label>
              <div className="grid grid-cols-3 gap-2">
                {CAR_COLOR_OPTIONS.map((tag) => {
                  const p = MORANDI_COLORS[tag];
                  const active = vehicleDraft.色系標籤 === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setVehicleDraft({ ...vehicleDraft, 色系標籤: tag });
                        setVehicleDirty(true);
                      }}
                      className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                        active
                          ? 'border-2 border-slate-900 dark:border-sky-400 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                          : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: p.swatchHex }}
                      />
                      <span>{tag}車</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">集合出發地點</label>
              <input
                type="text"
                value={vehicleDraft.集合出發地點}
                onChange={(e) =>
                  setVehicleDraft({ ...vehicleDraft, 集合出發地點: e.target.value })
                }
                placeholder="例如：板橋高鐵站北二門 04:30"
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">主駕駛</label>
                <select
                  value={vehicleDraft.主駕駛ID}
                  onChange={(e) => setVehicleDraft({ ...vehicleDraft, 主駕駛ID: e.target.value })}
                  className="ui-input"
                >
                  <option value="">未指定</option>
                  {members.map((m) => (
                    <option key={m.人員ID} value={m.人員ID}>
                      {m.姓名}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ui-label mb-1">副駕駛</label>
                <select
                  value={vehicleDraft.副駕駛ID}
                  onChange={(e) => setVehicleDraft({ ...vehicleDraft, 副駕駛ID: e.target.value })}
                  className="ui-input"
                >
                  <option value="">無</option>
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
                <label className="ui-label mb-1">座位上限</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={vehicleDraft.座位上限}
                  onChange={(e) =>
                    setVehicleDraft({ ...vehicleDraft, 座位上限: Number(e.target.value) })
                  }
                  className="ui-input tabular-nums"
                />
              </div>
              <div>
                <label className="ui-label mb-1">油錢過路停車（元）</label>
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
                  className="ui-input tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">備註</label>
              <input
                type="text"
                value={vehicleDraft.備註}
                onChange={(e) => setVehicleDraft({ ...vehicleDraft, 備註: e.target.value })}
                placeholder="例如：備妥雪鏈與車頂箱"
                className="ui-input"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                儲存
              </button>
              <button
                type="button"
                onClick={() => setVehicleModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>

            {editingVehicleId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = vehicles.find((x) => x.車輛ID === editingVehicleId);
                    if (target) deleteVehicle(target);
                  }}
                  className="ui-btn-danger-text w-full"
                >
                  刪除這台車
                </button>
              </div>
            )}
          </form>
        </div>
      </ModalPortal>

      {/* 人員新增／編輯 Modal */}
      <ModalPortal
        isOpen={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        isDirty={memberDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">{editingMemberId ? '編輯隊員' : '新增隊員'}</h3>
            <button
              type="button"
              onClick={() => setMemberModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={saveMember}
            onChange={() => setMemberDirty(true)}
            className="mt-4 space-y-4"
          >
            <div>
              <label className="ui-label mb-1">姓名（可附職稱）</label>
              <input
                type="text"
                required
                value={memberDraft.姓名}
                onChange={(e) => setMemberDraft({ ...memberDraft, 姓名: e.target.value })}
                placeholder="例如：阿岳（領隊）"
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">性別</label>
                <select
                  value={memberDraft.性別 || ''}
                  onChange={(e) => setMemberDraft({ ...memberDraft, 性別: e.target.value })}
                  className="ui-input"
                >
                  <option value="">不填寫</option>
                  <option value="男">男</option>
                  <option value="女">女</option>
                  <option value="其他">其他</option>
                </select>
              </div>
              <div>
                <label className="ui-label mb-1">年紀</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  inputMode="numeric"
                  value={memberDraft.年紀 || ''}
                  onChange={(e) => setMemberDraft({ ...memberDraft, 年紀: e.target.value })}
                  placeholder="例如：32"
                  className="ui-input tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">出發地</label>
                <input
                  type="text"
                  value={memberDraft.出發地}
                  onChange={(e) => setMemberDraft({ ...memberDraft, 出發地: e.target.value })}
                  placeholder="例如：台北"
                  className="ui-input"
                />
              </div>
              <div>
                <label className="ui-label mb-1">搭乘車輛</label>
                <select
                  value={memberDraft.搭乘車輛ID}
                  onChange={(e) =>
                    setMemberDraft({ ...memberDraft, 搭乘車輛ID: e.target.value })
                  }
                  className="ui-input"
                >
                  <option value="">未分車</option>
                  {vehicles.map((v) => (
                    <option key={v.車輛ID} value={v.車輛ID}>
                      {v.色系標籤}車 · {v.車輛名稱}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">角色備註</label>
              <input
                type="text"
                value={memberDraft.角色備註}
                onChange={(e) => setMemberDraft({ ...memberDraft, 角色備註: e.target.value })}
                placeholder="例如：領隊、裝備官"
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">手機</label>
              <input
                type="tel"
                inputMode="tel"
                value={memberDraft.手機}
                onChange={(e) => setMemberDraft({ ...memberDraft, 手機: e.target.value })}
                placeholder="0912-345-678"
                className="ui-input tabular-nums"
              />
            </div>

            {/* 緊急聯絡人 */}
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="ui-label">緊急聯絡人（留守與保險用）</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="ui-label mb-1">姓名</label>
                  <input
                    type="text"
                    value={memberDraft.緊急聯絡人}
                    onChange={(e) =>
                      setMemberDraft({ ...memberDraft, 緊急聯絡人: e.target.value })
                    }
                    className="ui-input"
                  />
                </div>
                <div>
                  <label className="ui-label mb-1">關係</label>
                  <input
                    type="text"
                    value={memberDraft.緊急聯絡人關係}
                    onChange={(e) =>
                      setMemberDraft({ ...memberDraft, 緊急聯絡人關係: e.target.value })
                    }
                    placeholder="配偶、父母"
                    className="ui-input"
                  />
                </div>
              </div>
              <div>
                <label className="ui-label mb-1">緊急聯絡人手機</label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={memberDraft.緊急連絡人手機}
                  onChange={(e) =>
                    setMemberDraft({ ...memberDraft, 緊急連絡人手機: e.target.value })
                  }
                  className="ui-input tabular-nums"
                />
              </div>
            </div>

            {/* 收款帳號 */}
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="ui-label">收款帳號（選填，分帳頁可複製）</div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="ui-label mb-1">銀行代碼</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={memberDraft.銀行代碼 || ''}
                    onChange={(e) => setMemberDraft({ ...memberDraft, 銀行代碼: e.target.value })}
                    placeholder="004"
                    className="ui-input tabular-nums"
                  />
                </div>
                <div className="col-span-2">
                  <label className="ui-label mb-1">帳號</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={memberDraft.匯款帳號 || ''}
                    onChange={(e) => setMemberDraft({ ...memberDraft, 匯款帳號: e.target.value })}
                    className="ui-input tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* 緊急血型（僅保留血型、本人同意、預設遮蔽） */}
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              <label className="flex items-start gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(memberDraft.血型同意分享)}
                  onChange={(e) => {
                    setMemberDraft({
                      ...memberDraft,
                      血型同意分享: e.target.checked,
                      血型: e.target.checked ? memberDraft.血型 || '' : '',
                    });
                    setMemberDirty(true);
                  }}
                  className="mt-1 h-5 w-5 accent-slate-900 dark:accent-sky-400 shrink-0"
                />
                <span>已取得本人同意，分享血型供本趟緊急救難使用（畫面預設遮蔽，登出即清除）</span>
              </label>

              {memberDraft.血型同意分享 && (
                <div>
                  <label className="ui-label mb-1">血型</label>
                  <select
                    value={memberDraft.血型 || ''}
                    onChange={(e) =>
                      setMemberDraft({ ...memberDraft, 血型: e.target.value as BloodType })
                    }
                    className="ui-input"
                  >
                    <option value="">不填寫</option>
                    <option value="A">A 型</option>
                    <option value="B">B 型</option>
                    <option value="O">O 型</option>
                    <option value="AB">AB 型</option>
                    <option value="未知">不確定</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                儲存
              </button>
              <button
                type="button"
                onClick={() => setMemberModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>

            {editingMemberId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = members.find((x) => x.人員ID === editingMemberId);
                    if (target) deleteMember(target);
                  }}
                  className="ui-btn-danger-text w-full"
                >
                  移除這位隊員
                </button>
              </div>
            )}
          </form>
        </div>
      </ModalPortal>
    </div>
  );
}
