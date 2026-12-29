import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { GroupGear } from '../../types/schema';
import { generateUniqueId } from '../../utils/id';
import { buildShortNameMap } from '../../utils/memberName';
import { calculateAllMembersWeights } from '../../utils/weight';
import { InfoButton } from '../common/InfoButton';
import { ModalPortal } from '../common/ModalPortal';

const STATUS_OPTIONS = ['已確認', '待整備', '充電中', '已購買', '行前採買', '車上常備', '租借中', '缺件'];

export function GroupGearTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const vehicles = data.車輛;
  const members = data.人員;
  const groupGear = data.團體裝備;

  const shortNameMap = useMemo(() => buildShortNameMap(members), [members]);
  const shortName = (id?: string) => (id ? shortNameMap.get(id) || id : '未指派');

  const [viewMode, setViewMode] = useState<'carChecklist' | 'allAssign'>('carChecklist');
  const [selectedCarFilter, setSelectedCarFilter] = useState<string>('ALL');
  const [assignCarFilter, setAssignCarFilter] = useState<string>('ALL');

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

  // 公裝的攜帶車輛一律跟隨「裝備負責人」搭乘的車輛（若未指派負責人則退回原欄位）
  const getEffectiveCarId = (item: GroupGear): string => {
    if (item.裝備負責人ID) {
      const owner = members.find((m) => m.人員ID === item.裝備負責人ID);
      if (owner) return owner.搭乘車輛ID || '';
    }
    return item.攜帶車輛ID || '';
  };

  const carStats = useMemo(() => {
    return vehicles.map((v) => {
      const items = groupGear.filter((g) => getEffectiveCarId(g) === v.車輛ID);
      const outCount = items.filter((g) => g.已帶出).length;
      const backCount = items.filter((g) => g.已帶回).length;
      return { vehicle: v, items, total: items.length, outCount, backCount };
    });
  }, [vehicles, groupGear, members]);

  const unassignedGear = useMemo(
    () =>
      groupGear.filter((g) => {
        const carId = getEffectiveCarId(g);
        return !carId || !vehicles.some((v) => v.車輛ID === carId);
      }),
    [groupGear, vehicles, members],
  );

  const memberWeightStats = useMemo(
    () =>
      calculateAllMembersWeights(members, data.個人裝備填寫, groupGear, data.餐食規劃),
    [members, data.個人裝備填寫, groupGear, data.餐食規劃],
  );

  const totalOut = groupGear.filter((g) => g.已帶出).length;
  const totalBack = groupGear.filter((g) => g.已帶回).length;

  function toggleOut(item: GroupGear) {
    mutateRecord('團體裝備', 'patch', item.公裝ID, { 已帶出: !item.已帶出 });
  }

  function toggleBack(item: GroupGear) {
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
    showToast(editingId ? '已更新公裝' : '已新增公裝');
  }

  function deleteItem(item: GroupGear) {
    if (!window.confirm(`確定要刪除公裝「${item.裝備項目}」嗎？`)) return;
    mutateRecord('團體裝備', 'delete', item.公裝ID);
    setModalDirty(false);
    setModalOpen(false);
    showToast(`已刪除 ${item.裝備項目}`);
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
    <div className="space-y-5">
      {/* 視圖切換 */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { key: 'carChecklist', label: '各車載運清單' },
            { key: 'allAssign', label: `全部公裝 (${groupGear.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setViewMode(tab.key)}
            className={`min-h-[48px] rounded-lg text-sm font-semibold transition-colors ${
              viewMode === tab.key
                ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {viewMode === 'carChecklist' ? (
        <>
          {/* 總進度 + 車輛篩選 */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
              <div className="min-w-0">
                <div className="ui-sub">全隊公裝帶出進度</div>
                <div className="mt-[2px] ui-kpi">
                  {totalOut} / {groupGear.length}
                </div>
                <div className="mt-[2px] ui-sub tabular-nums">
                  已帶回 {totalBack} / {groupGear.length} 項
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCarFilter('ALL')}
                className={selectedCarFilter === 'ALL' ? 'ui-pill-active' : 'ui-pill'}
              >
                全部車輛
              </button>
              {carStats.map(({ vehicle, outCount, total }) => {
                const p = getCarPalette(vehicle.色系標籤);
                const active = selectedCarFilter === vehicle.車輛ID;
                return (
                  <button
                    key={vehicle.車輛ID}
                    type="button"
                    onClick={() => setSelectedCarFilter(vehicle.車輛ID)}
                    className={active ? 'ui-pill-active pl-3 pr-3' : 'ui-pill pl-3 pr-3'}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? 'currentColor' : p.swatchHex }}
                    />
                    <span>
                      {vehicle.色系標籤}車 {outCount}/{total}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 各車清單（保留大顆 48px「帶出／帶回」按鈕） */}
          <div className="space-y-6">
            {visibleCarBlocks.map(({ vehicle, items, total, outCount, backCount }) => {
              const palette = getCarPalette(vehicle.色系標籤);
              return (
                <section key={vehicle.車輛ID}>
                  <div className="mb-2 flex items-start justify-between gap-2 px-1">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: palette.swatchHex }}
                        />
                        <h3 className="ui-title line-clamp-2 break-words">
                          {vehicle.車輛名稱}
                        </h3>
                      </div>
                      <p className="mt-[2px] ui-sub tabular-nums">
                        帶出 {outCount}/{total} · 帶回 {backCount}/{total}
                      </p>
                    </div>
                  </div>

                  <div className="ui-card ui-divider">
                    {items.length === 0 ? (
                      <p className="p-4 ui-body text-slate-600 dark:text-slate-400">
                        這台車目前沒有指派公裝。
                      </p>
                    ) : (
                      items.map((item) => (
                        <div key={item.公裝ID} className="p-4 space-y-3">
                          <div>
                            <div className="ui-item break-words">{item.裝備項目}</div>
                            <div className="mt-[2px] ui-sub">
                              {[
                                item.分類,
                                item.雪季必備 ? '必備' : '',
                                `數量 ${item.需求數量}`,
                                `${shortName(item.裝備負責人ID)}負責`,
                                item.攜帶狀態,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                            {item.規格備註 && (
                              <div className="mt-[2px] ui-sub">{item.規格備註}</div>
                            )}
                          </div>

                          {/* 保留「帶出／帶回」大按鈕 */}
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => toggleOut(item)}
                              aria-pressed={item.已帶出}
                              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                                item.已帶出
                                  ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                                  : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`flex h-4 w-4 items-center justify-center rounded border ${
                                  item.已帶出
                                    ? 'border-white/70 bg-white/20 dark:border-slate-950/60'
                                    : 'border-slate-500 dark:border-slate-400'
                                }`}
                              >
                                {item.已帶出 && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                              <span>帶出</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleBack(item)}
                              aria-pressed={item.已帶回}
                              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                                item.已帶回
                                  ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                                  : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`flex h-4 w-4 items-center justify-center rounded border ${
                                  item.已帶回
                                    ? 'border-white/70 bg-white/20 dark:border-slate-950/60'
                                    : 'border-slate-500 dark:border-slate-400'
                                }`}
                              >
                                {item.已帶回 && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                              <span>帶回</span>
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
              <div
                role="alert"
                className="rounded-xl border-2 border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 p-4 text-sm text-amber-950 dark:text-amber-200"
              >
                有 {unassignedGear.length} 項公裝尚未分車：
                {unassignedGear.map((u) => u.裝備項目).join('、')}
              </div>
            )}
          </div>
        </>
      ) : (
        /* 全部公裝分配視圖 */
        <div className="space-y-6">
          {/* 全隊體力配重表（表格形式） */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center">
                <h3 className="ui-title">全隊配重</h3>
                <InfoButton
                  title="全隊配重"
                  description="每位隊員的總負重包含個人主裝備、備用裝備、負責攜帶的團體公裝，以及負責背負的餐食食材，與個人裝備頁的計算方式一致。"
                />
              </div>
              <button type="button" onClick={openNewModal} className="ui-btn-text -mr-2">
                新增公裝
              </button>
            </div>

            <div className="ui-card px-4">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    <th className="py-3 text-left font-normal">隊員</th>
                    <th className="py-3 text-right font-normal">公裝</th>
                    <th className="py-3 text-right font-normal">個裝</th>
                    <th className="py-3 text-right font-normal">餐食</th>
                    <th className="py-3 text-right font-normal">總重</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {memberWeightStats.list.map(
                    ({
                      member,
                      groupWeightG,
                      primaryWeightG,
                      backupWeightG,
                      mealWeightG,
                      totalWeightG,
                    }) => {
                      const car = vehicles.find((v) => v.車輛ID === member.搭乘車輛ID);
                      const p = getCarPalette(car?.色系標籤);
                      return (
                        <tr key={member.人員ID} className="text-slate-600 dark:text-slate-400">
                          <td className="py-3 text-slate-900 dark:text-slate-50">
                            <span className="inline-flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: p.swatchHex }}
                              />
                              <span>{shortName(member.人員ID)}</span>
                            </span>
                          </td>
                          <td className="py-3 text-right">{(groupWeightG / 1000).toFixed(1)}</td>
                          <td className="py-3 text-right">
                            {((primaryWeightG + backupWeightG) / 1000).toFixed(1)}
                          </td>
                          <td className="py-3 text-right">{(mealWeightG / 1000).toFixed(1)}</td>
                          <td className="py-3 text-right font-bold whitespace-nowrap text-slate-900 dark:text-slate-50">
                            {(totalWeightG / 1000).toFixed(2)} kg
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 篩選與分配列表 */}
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAssignCarFilter('ALL')}
                className={assignCarFilter === 'ALL' ? 'ui-pill-active' : 'ui-pill'}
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
                    className={active ? 'ui-pill-active pl-3 pr-3' : 'ui-pill pl-3 pr-3'}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? 'currentColor' : p.swatchHex }}
                    />
                    <span>{v.色系標籤}車</span>
                  </button>
                );
              })}
              {unassignedGear.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAssignCarFilter('UNASSIGNED')}
                  className={assignCarFilter === 'UNASSIGNED' ? 'ui-pill-active' : 'ui-pill'}
                >
                  未分車 ({unassignedGear.length})
                </button>
              )}
            </div>

            <div className="ui-card ui-divider">
              {filteredAssignGear.map((item) => {
                const totalKg =
                  ((Number(item.單件重量g) || 0) * Math.max(1, Number(item.需求數量) || 1)) / 1000;
                return (
                  <div key={item.公裝ID} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="ui-item break-words">{item.裝備項目}</div>
                        <div className="mt-[2px] ui-sub tabular-nums">
                          {[
                            item.分類,
                            item.雪季必備 ? '必備' : '',
                            `數量 ${item.需求數量}`,
                            totalKg > 0 ? `${totalKg.toFixed(2)} kg` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                        {item.規格備註 && (
                          <div className="mt-[2px] ui-sub">{item.規格備註}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="ui-btn-text -mr-2 -mt-2 shrink-0"
                      >
                        編輯
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="ui-label mb-1">
                          負責人（車輛自動跟隨
                          {(() => {
                            const cid = getEffectiveCarId(item);
                            const v = vehicles.find((car) => car.車輛ID === cid);
                            return v ? `：${v.色系標籤}車` : '：未分車';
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
                          className="ui-input"
                        >
                          <option value="">未指派</option>
                          {members.map((m) => {
                            const v = vehicles.find((car) => car.車輛ID === m.搭乘車輛ID);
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
                        <label className="ui-label mb-1">狀態</label>
                        <select
                          value={STATUS_OPTIONS.includes(item.攜帶狀態) ? item.攜帶狀態 : '待整備'}
                          onChange={(e) =>
                            mutateRecord('團體裝備', 'patch', item.公裝ID, {
                              攜帶狀態: e.target.value,
                            })
                          }
                          className="ui-input"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* 新增／編輯公裝 Modal */}
      <ModalPortal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        isDirty={modalDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">{editingId ? '編輯公裝' : '新增公裝'}</h3>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={saveModal}
            onChange={() => setModalDirty(true)}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="ui-label mb-1">分類</label>
                <input
                  type="text"
                  value={draft.分類}
                  onChange={(e) => setDraft({ ...draft, 分類: e.target.value })}
                  className="ui-input"
                />
              </div>
              <div>
                <label className="ui-label mb-1">數量</label>
                <input
                  type="number"
                  min={1}
                  value={draft.需求數量}
                  onChange={(e) => setDraft({ ...draft, 需求數量: Number(e.target.value) })}
                  className="ui-input tabular-nums"
                />
              </div>
              <div>
                <label className="ui-label mb-1">單件克重 (g)</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={draft.單件重量g || ''}
                  onChange={(e) => setDraft({ ...draft, 單件重量g: Number(e.target.value) })}
                  placeholder="0"
                  className="ui-input tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">裝備名稱</label>
              <input
                type="text"
                required
                value={draft.裝備項目}
                onChange={(e) => setDraft({ ...draft, 裝備項目: e.target.value })}
                placeholder="例如：四季防風雪帳"
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">
                負責人（攜帶車輛自動跟隨負責人
                {(() => {
                  const ownerCarId =
                    members.find((m) => m.人員ID === draft.裝備負責人ID)?.搭乘車輛ID || '';
                  const car = vehicles.find((v) => v.車輛ID === ownerCarId);
                  return car ? `：${car.色系標籤}車` : '：未分車';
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
                className="ui-input"
              >
                <option value="">未指派</option>
                {members.map((m) => {
                  const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
                  return (
                    <option key={m.人員ID} value={m.人員ID}>
                      {m.姓名}
                      {car ? `（${car.色系標籤}車）` : '（未分車）'}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="ui-label mb-1">規格備註</label>
              <input
                type="text"
                value={draft.規格備註}
                onChange={(e) => setDraft({ ...draft, 規格備註: e.target.value })}
                className="ui-input"
              />
            </div>

            <label className="flex min-h-[48px] items-center gap-2 text-sm text-slate-900 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.雪季必備}
                onChange={(e) => setDraft({ ...draft, 雪季必備: e.target.checked })}
                className="h-5 w-5 accent-slate-900 dark:accent-sky-400"
              />
              <span>列為雪季必備公裝</span>
            </label>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                儲存
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>

            {editingId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = groupGear.find((x) => x.公裝ID === editingId);
                    if (target) deleteItem(target);
                  }}
                  className="ui-btn-danger-text w-full"
                >
                  刪除這項公裝
                </button>
              </div>
            )}
          </form>
        </div>
      </ModalPortal>
    </div>
  );
}
