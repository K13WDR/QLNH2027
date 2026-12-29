import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Car,
  Check,
  ClipboardList,
  Edit3,
  Plus,
  Scale,
  Snowflake,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { GroupGear } from '../../types/schema';
import { generateUniqueId } from '../../utils/id';
import { calculateAllMembersWeights } from '../../utils/weight';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

const STATUS_OPTIONS = ['已確認', '待整備', '充電中', '已購買', '行前採買', '車上常備', '租借中', '缺件'];

export function GroupGearTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const vehicles = data.車輛;
  const members = data.人員;
  const groupGear = data.團體裝備;

  // 預設視圖：「各車載運 Check List」（上山用）
  const [viewMode, setViewMode] = useState<'carChecklist' | 'allAssign'>('carChecklist');
  const [selectedCarFilter, setSelectedCarFilter] = useState<string>('ALL');
  const [assignCarFilter, setAssignCarFilter] = useState<string>('ALL');

  // 新增／編輯公裝彈窗
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDirty, setModalDirty] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Omit<GroupGear, '公裝ID'>>({
    分類: '雪季營帳',
    裝備項目: '',
    雪季必備: true,
    需求數量: 1,
    規格備註: '',
    裝備負責人ID: '',
    攜帶車輛ID: '',
    攜帶狀態: '待整備',
    已帶出: false,
    已帶回: false,
    單件重量g: 0,
  });

  // 公裝的攜帶車輛自動跟隨「裝備負責人」所搭車輛
  const getEffectiveCarId = (item: GroupGear): string => {
    if (item.裝備負責人ID) {
      const owner = members.find((m) => m.人員ID === item.裝備負責人ID);
      if (owner) return owner.搭乘車輛ID || '';
    }
    return item.攜帶車輛ID || '';
  };

  // 各車載運清單與進度統計
  const carStats = useMemo(() => {
    return vehicles.map((v) => {
      const items = groupGear.filter((g) => getEffectiveCarId(g) === v.車輛ID);
      const outCount = items.filter((g) => g.已帶出).length;
      const backCount = items.filter((g) => g.已帶回).length;
      return {
        vehicle: v,
        items,
        total: items.length,
        outCount,
        backCount,
      };
    });
  }, [vehicles, groupGear, members]);

  const unassignedGear = useMemo(
    () =>
      groupGear.filter((g) => {
        const cid = getEffectiveCarId(g);
        return !cid || !vehicles.some((v) => v.車輛ID === cid);
      }),
    [groupGear, vehicles, members],
  );

  // 各員體力配重統計（與個裝頁共用 calculateAllMembersWeights：公裝 + 主裝 + 備用 + 餐食）
  const memberWeightStats = useMemo(
    () =>
      calculateAllMembersWeights(
        members,
        data.個人裝備填寫,
        groupGear,
        data.餐食規劃,
      ),
    [members, data.個人裝備填寫, groupGear, data.餐食規劃],
  );

  const totalOut = groupGear.filter((g) => g.已帶出).length;
  const totalBack = groupGear.filter((g) => g.已帶回).length;

  function toggleOut(item: GroupGear) {
    // 欄位級 patch：僅更新「已帶出」，絕不覆蓋他車或「已帶回」
    mutateRecord('團體裝備', 'patch', item.公裝ID, { 已帶出: !item.已帶出 });
  }

  function toggleBack(item: GroupGear) {
    // 欄位級 patch：僅更新「已帶回」
    mutateRecord('團體裝備', 'patch', item.公裝ID, { 已帶回: !item.已帶回 });
  }

  function openNewModal() {
    setModalDirty(false);
    setEditingId(null);
    setDraft({
      分類: '雪季營帳',
      裝備項目: '',
      雪季必備: true,
      需求數量: 1,
      規格備註: '',
      裝備負責人ID: members[0]?.人員ID || '',
      攜帶車輛ID: vehicles[0]?.車輛ID || '',
      攜帶狀態: '待整備',
      已帶出: false,
      已帶回: false,
      單件重量g: 0,
    });
    setModalOpen(true);
  }

  function openEditModal(item: GroupGear) {
    setModalDirty(false);
    setEditingId(item.公裝ID);
    setDraft({
      分類: item.分類,
      裝備項目: item.裝備項目,
      雪季必備: item.雪季必備,
      需求數量: Number(item.需求數量) || 1,
      規格備註: item.規格備註,
      裝備負責人ID: item.裝備負責人ID,
      攜帶車輛ID: item.攜帶車輛ID,
      攜帶狀態: item.攜帶狀態,
      已帶出: item.已帶出,
      已帶回: item.已帶回,
      單件重量g: Number(item.單件重量g) || 0,
    });
    setModalOpen(true);
  }

  function saveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.裝備項目.trim()) return;
    const id = editingId || generateUniqueId('G', myMemberId);
    const ownerCarId =
      members.find((m) => m.人員ID === draft.裝備負責人ID)?.搭乘車輛ID || '';
    mutateRecord('團體裝備', editingId ? 'patch' : 'upsert', id, {
      ...draft,
      裝備項目: draft.裝備項目.trim(),
      攜帶車輛ID: ownerCarId,
      需求數量: Math.max(1, Number(draft.需求數量) || 1),
      單件重量g: Math.max(0, Number(draft.單件重量g) || 0),
    });
    setModalDirty(false);
    setModalOpen(false);
    showToast(editingId ? '已更新公裝資料' : '已新增團體公裝');
  }

  function deleteItem(item: GroupGear) {
    if (!window.confirm(`確定要刪除公裝「${item.裝備項目}」嗎？`)) return;
    mutateRecord('團體裝備', 'delete', item.公裝ID);
    showToast(`已刪除公裝「${item.裝備項目}」`);
  }

  const visibleCarBlocks =
    selectedCarFilter === 'ALL'
      ? carStats
      : carStats.filter((c) => c.vehicle.車輛ID === selectedCarFilter);

  const filteredAssignGear =
    assignCarFilter === 'ALL'
      ? groupGear
      : assignCarFilter === 'UNASSIGNED'
        ? unassignedGear
        : groupGear.filter((g) => getEffectiveCarId(g) === assignCarFilter);

  return (
    <div className="space-y-4">
      {/* 視圖切換：各車載運 Check List（預設） vs 全部公裝分配 */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80 p-1">
        <button
          type="button"
          onClick={() => setViewMode('carChecklist')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            viewMode === 'carChecklist'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-sky-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-600 dark:text-slate-300'
          }`}
        >
          <Truck className="h-4 w-4" />
          各車載運清單
        </button>
        <button
          type="button"
          onClick={() => setViewMode('allAssign')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            viewMode === 'allAssign'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-sky-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-600 dark:text-slate-300'
          }`}
        >
          <ClipboardList className="h-4 w-4" />
          全部公裝分配 ({groupGear.length})
        </button>
      </div>

      {viewMode === 'carChecklist' ? (
        <>
          {/* 全隊公裝總覽（唯讀區） */}
          <div className="readonly-surface flex items-center justify-between px-4 py-3 text-xs font-extrabold">
            <span className="text-slate-700 dark:text-slate-200">
              全隊公裝總計：{groupGear.length} 項
            </span>
            <div className="flex items-center gap-3">
              <span className="text-sky-700 dark:text-sky-300">
                帶出 {totalOut}/{groupGear.length}
              </span>
              <span className="text-emerald-700 dark:text-emerald-300">
                帶回 {totalBack}/{groupGear.length}
              </span>
            </div>
          </div>

          {/* 車輛色系篩選膠囊 */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCarFilter('ALL')}
              className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-extrabold transition-all ${
                selectedCarFilter === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              全部車輛 ({vehicles.length})
            </button>
            {carStats.map(({ vehicle, outCount, backCount, total }) => {
              const p = getCarPalette(vehicle.色系標籤);
              const active = selectedCarFilter === vehicle.車輛ID;
              return (
                <button
                  key={vehicle.車輛ID}
                  type="button"
                  onClick={() => setSelectedCarFilter(vehicle.車輛ID)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                    active
                      ? `${p.pillActive} border-transparent shadow-sm`
                      : `${p.badgeBg} ${p.badgeText} ${p.badgeBorder}`
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: active ? 'currentColor' : p.swatchHex }}
                  />
                  <span>{vehicle.色系標籤}車</span>
                  <span className="opacity-80">
                    出{outCount}/{total} · 回{backCount}/{total}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 各車專屬莫蘭迪色系 Check List 卡片 */}
          <div className="space-y-4">
            {visibleCarBlocks.map(({ vehicle, items, total, outCount, backCount }) => {
              const palette = getCarPalette(vehicle.色系標籤);
              const outPct = total > 0 ? Math.round((outCount / total) * 100) : 0;
              const backPct = total > 0 ? Math.round((backCount / total) * 100) : 0;

              return (
                <section
                  key={vehicle.車輛ID}
                  className={`overflow-hidden rounded-2xl border-2 shadow-sm ${palette.cardBg} ${palette.cardBorder}`}
                >
                  {/* 車輛頂部進度摘要 */}
                  <div className={`px-4 py-3 space-y-2 ${palette.headerBg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <Car className={`h-5 w-5 mt-0.5 shrink-0 ${palette.badgeText}`} />
                        <h3 className={`text-base font-extrabold leading-snug line-clamp-2 break-words ${palette.badgeText}`}>
                          {vehicle.車輛名稱}
                        </h3>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/85 dark:bg-slate-900/80 px-2.5 py-0.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        共 {total} 件
                      </span>
                    </div>

                    {/* 即時顯示該車「帶出 X/Y」與「帶回 X/Y」 */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-white/80 dark:bg-slate-950/60 px-3 py-2">
                        <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-100">
                          <span className="inline-flex items-center gap-1">
                            <ArrowUpRight className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                            帶出（上車）
                          </span>
                          <span>
                            {outCount}/{total}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-sky-600 dark:bg-sky-400 transition-all"
                            style={{ width: `${outPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="rounded-xl bg-white/80 dark:bg-slate-950/60 px-3 py-2">
                        <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-100">
                          <span className="inline-flex items-center gap-1">
                            <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            帶回（歸還）
                          </span>
                          <span>
                            {backCount}/{total}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all"
                            style={{ width: `${backPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 該車公裝 Check List */}
                  <div className="p-3 space-y-2.5">
                    {items.length === 0 ? (
                      <div className="rounded-xl bg-white/70 dark:bg-slate-900/60 p-4 text-center text-xs font-semibold text-slate-500">
                        此車目前未指派公裝
                      </div>
                    ) : (
                      items.map((item) => (
                        <div
                          key={item.公裝ID}
                          className="rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-sm space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                  {item.公裝ID}
                                </span>
                                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                                  {item.分類}
                                </span>
                                {item.雪季必備 && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-sky-100 dark:bg-sky-900/70 px-1.5 py-0.5 text-xs font-extrabold text-sky-800 dark:text-sky-200">
                                    <Snowflake className="h-3 w-3" />
                                    必備
                                  </span>
                                )}
                                <span className="rounded bg-amber-100 dark:bg-amber-900/50 px-1.5 py-0.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                                  x{item.需求數量}
                                </span>
                              </div>
                              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                                {item.裝備項目}
                              </h4>
                              {item.規格備註 && (
                                <p className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                                  {item.規格備註}
                                </p>
                              )}
                            </div>

                            <div className="shrink-0 flex flex-col items-end gap-1">
                              <MemberBadge
                                memberId={item.裝備負責人ID}
                                members={members}
                                vehicles={vehicles}
                              />
                              <span className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                                {item.攜帶狀態 || '未標註'}
                              </span>
                            </div>
                          </div>

                          {/* 大顆一鍵切換「帶出（上車）」與「帶回（歸還）」 */}
                          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => toggleOut(item)}
                              aria-pressed={item.已帶出}
                              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-extrabold transition-all active:scale-[0.97] ${
                                item.已帶出
                                  ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950 shadow-sm'
                                  : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                  item.已帶出
                                    ? 'border-white/70 bg-white/20'
                                    : 'border-slate-400 dark:border-slate-500'
                                }`}
                              >
                                {item.已帶出 && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                              </span>
                              <span>帶出（上車）</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleBack(item)}
                              aria-pressed={item.已帶回}
                              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-extrabold transition-all active:scale-[0.97] ${
                                item.已帶回
                                  ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950 shadow-sm'
                                  : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                                  item.已帶回
                                    ? 'border-white/70 bg-white/20'
                                    : 'border-slate-400 dark:border-slate-500'
                                }`}
                              >
                                {item.已帶回 && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                              </span>
                              <span>帶回（歸還）</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              );
            })}

            {unassignedGear.length > 0 && selectedCarFilter === 'ALL' && (
              <section className="rounded-2xl border-2 border-dashed border-amber-400 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
                <div className="text-sm font-extrabold text-amber-900 dark:text-amber-300">
                  ⚠ 尚未指派車輛的公裝（{unassignedGear.length} 項）
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-200/80">
                  請切換至「全部公裝分配」為以下裝備指派攜帶車輛：
                  {unassignedGear.map((u) => u.裝備項目).join('、')}
                </p>
              </section>
            )}
          </div>
        </>
      ) : (
        /* 視圖 B：全部公裝分配（行前用） */
        <div className="space-y-4">
          {/* 自動計算唯讀摘要：各車與各員負責件數 */}
          <section className="readonly-surface p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                公裝負擔統計（自動計算唯讀）
              </span>
              <button
                type="button"
                onClick={openNewModal}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                新增公裝
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                各車載運件數
              </div>
              <div className="flex flex-wrap gap-1.5">
                {carStats.map(({ vehicle, total }) => {
                  const p = getCarPalette(vehicle.色系標籤);
                  return (
                    <span
                      key={vehicle.車輛ID}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${p.badgeBg} ${p.badgeText} ${p.badgeBorder}`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: p.swatchHex }}
                      />
                      {vehicle.色系標籤}車：{total} 件
                    </span>
                  );
                })}
                {unassignedGear.length > 0 && (
                  <span className="inline-flex items-center rounded-full border border-amber-400 bg-amber-100 dark:bg-amber-900/50 px-2.5 py-1 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                    未指派車：{unassignedGear.length} 件
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <Scale className="h-3.5 w-3.5" />
                  全隊體力配重（公裝 + 個人裝備 + 餐食）
                </span>
                <span>總負重</span>
              </div>
              <div className="space-y-2">
                {memberWeightStats.list.map(
                  ({
                    member,
                    groupGearCount,
                    groupWeightG,
                    primaryWeightG,
                    backupWeightG,
                    mealWeightG,
                    totalWeightG,
                  }) => {
                    const pct = Math.round((totalWeightG / memberWeightStats.maxWeightG) * 100);
                    return (
                      <div
                        key={member.人員ID}
                        className="rounded-xl bg-white/80 dark:bg-slate-950/50 p-2.5 space-y-1.5 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <MemberBadge
                              memberId={member.人員ID}
                              members={members}
                              vehicles={vehicles}
                            />
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                              公裝 {groupGearCount} 件
                            </span>
                          </div>
                          <div className="text-right font-extrabold text-slate-900 dark:text-white shrink-0 tabular-nums">
                            {(totalWeightG / 1000).toFixed(2)} kg
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-sky-600 dark:bg-sky-400 transition-all"
                            style={{ width: `${totalWeightG > 0 ? Math.max(6, pct) : 0}%` }}
                          />
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          <span>公裝 {(groupWeightG / 1000).toFixed(2)} kg</span>
                          <span>主裝 {(primaryWeightG / 1000).toFixed(2)} kg</span>
                          <span>備用 {(backupWeightG / 1000).toFixed(2)} kg</span>
                          <span className="text-amber-800 dark:text-amber-300">
                            餐食 {(mealWeightG / 1000).toFixed(2)} kg
                          </span>
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          </section>

          {/* 篩選車輛 */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setAssignCarFilter('ALL')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                assignCarFilter === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              全部 ({groupGear.length})
            </button>
            {vehicles.map((v) => {
              const p = getCarPalette(v.色系標籤);
              const active = assignCarFilter === v.車輛ID;
              return (
                <button
                  key={v.車輛ID}
                  type="button"
                  onClick={() => setAssignCarFilter(v.車輛ID)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold ${
                    active
                      ? `${p.pillActive} border-transparent`
                      : `${p.badgeBg} ${p.badgeText} ${p.badgeBorder}`
                  }`}
                >
                  {v.色系標籤}車
                </button>
              );
            })}
            {unassignedGear.length > 0 && (
              <button
                type="button"
                onClick={() => setAssignCarFilter('UNASSIGNED')}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                  assignCarFilter === 'UNASSIGNED'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                }`}
              >
                未分車 ({unassignedGear.length})
              </button>
            )}
          </div>

          {/* 全部公裝快速指派列表 */}
          <div className="space-y-2.5">
            {filteredAssignGear.map((item) => {
              const car = vehicles.find((v) => v.車輛ID === item.攜帶車輛ID);
              const p = getCarPalette(car?.色系標籤);

              return (
                <article
                  key={item.公裝ID}
                  className={`rounded-2xl border-2 bg-white dark:bg-slate-900 p-3.5 space-y-3 shadow-sm ${p.cardBorder}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{item.公裝ID}</span>
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                          {item.分類}
                        </span>
                        {item.雪季必備 && (
                          <span className="rounded bg-sky-100 dark:bg-sky-900/70 px-1.5 py-0.5 text-xs font-extrabold text-sky-800 dark:text-sky-200">
                            ★ 必備
                          </span>
                        )}
                        <span className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
                          需求 x{item.需求數量}
                        </span>
                        {Number(item.單件重量g) > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                            <Scale className="h-3 w-3" />
                            {(
                              ((Number(item.單件重量g) || 0) * Math.max(1, Number(item.需求數量) || 1)) /
                              1000
                            ).toFixed(2)}
                            kg
                          </span>
                        )}
                      </div>
                      <h4 className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">
                        {item.裝備項目}
                      </h4>
                      {item.規格備註 && (
                        <p className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                          {item.規格備註}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="icon-btn text-slate-700 dark:text-slate-200"
                        aria-label={`編輯${item.裝備項目}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteItem(item)}
                        className="icon-btn text-rose-700 dark:text-rose-400"
                        aria-label={`刪除${item.裝備項目}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* 行前快速指派（攜帶車輛自動跟隨裝備負責人） */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        裝備負責人（車輛自動跟隨：
                        {(() => {
                          const cid = getEffectiveCarId(item);
                          const v = vehicles.find((x) => x.車輛ID === cid);
                          return v ? `${v.色系標籤}車` : '未分車';
                        })()}
                        ）
                      </label>
                      <select
                        value={item.裝備負責人ID}
                        onChange={(e) => {
                          const nextOwnerId = e.target.value;
                          const nextCarId =
                            members.find((m) => m.人員ID === nextOwnerId)?.搭乘車輛ID || '';
                          mutateRecord('團體裝備', 'patch', item.公裝ID, {
                            裝備負責人ID: nextOwnerId,
                            攜帶車輛ID: nextCarId,
                          });
                        }}
                        className="input-field py-2 text-xs font-bold"
                      >
                        <option value="">— 未指派 —</option>
                        {members.map((m) => {
                          const v = vehicles.find((x) => x.車輛ID === m.搭乘車輛ID);
                          return (
                            <option key={m.人員ID} value={m.人員ID}>
                              {m.姓名}
                              {v ? `（${v.色系標籤}車）` : '（未分車）'}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                        攜帶狀態
                      </label>
                      <select
                        value={STATUS_OPTIONS.includes(item.攜帶狀態) ? item.攜帶狀態 : '待整備'}
                        onChange={(e) =>
                          mutateRecord('團體裝備', 'patch', item.公裝ID, {
                            攜帶狀態: e.target.value,
                          })
                        }
                        className="input-field py-2 text-xs font-bold"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 新增／編輯公裝 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        isDirty={modalDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {editingId ? '編輯團體公裝' : '新增團體公裝'}
            </h3>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={saveModal}
            onChange={() => setModalDirty(true)}
            className="mt-4 space-y-3"
          >
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    分類
                  </label>
                  <input
                    type="text"
                    value={draft.分類}
                    onChange={(e) => setDraft({ ...draft, 分類: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    需求數量
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={draft.需求數量}
                    onChange={(e) => setDraft({ ...draft, 需求數量: Number(e.target.value) })}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    單件重量(g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={draft.單件重量g || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, 單件重量g: Math.max(0, Number(e.target.value) || 0) })
                    }
                    placeholder="0"
                    className="input-field text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  裝備項目 *
                </label>
                <input
                  type="text"
                  required
                  value={draft.裝備項目}
                  onChange={(e) => setDraft({ ...draft, 裝備項目: e.target.value })}
                  className="input-field"
                />
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={draft.雪季必備}
                  onChange={(e) => setDraft({ ...draft, 雪季必備: e.target.checked })}
                  className="h-4 w-4 accent-sky-600"
                />
                <span>標記為 ★ 雪季必備</span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  規格備註
                </label>
                <input
                  type="text"
                  value={draft.規格備註}
                  onChange={(e) => setDraft({ ...draft, 規格備註: e.target.value })}
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  裝備負責人（攜帶車輛自動跟隨負責人：
                  {(() => {
                    const cid =
                      members.find((m) => m.人員ID === draft.裝備負責人ID)?.搭乘車輛ID || '';
                    const v = vehicles.find((x) => x.車輛ID === cid);
                    return v ? `${v.色系標籤}車` : '未分車';
                  })()}
                  ）
                </label>
                <select
                  value={draft.裝備負責人ID}
                  onChange={(e) => {
                    const nextOwnerId = e.target.value;
                    const nextCarId =
                      members.find((m) => m.人員ID === nextOwnerId)?.搭乘車輛ID || '';
                    setDraft({
                      ...draft,
                      裝備負責人ID: nextOwnerId,
                      攜帶車輛ID: nextCarId,
                    });
                  }}
                  className="input-field text-sm"
                >
                  <option value="">— 未指派 —</option>
                  {members.map((m) => {
                    const v = vehicles.find((x) => x.車輛ID === m.搭乘車輛ID);
                    return (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                        {v ? `（${v.色系標籤}車）` : '（未分車）'}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  攜帶狀態
                </label>
                <select
                  value={STATUS_OPTIONS.includes(draft.攜帶狀態) ? draft.攜帶狀態 : '待整備'}
                  onChange={(e) => setDraft({ ...draft, 攜帶狀態: e.target.value })}
                  className="input-field text-sm"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">
                  儲存公裝
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
      </ModalPortal>
    </div>
  );
}
