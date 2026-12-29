import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { MealMode, MealPlanItem, Member, MemberOrderItem } from '../../types/schema';
import { generateUniqueId } from '../../utils/id';
import { buildShortNameMap } from '../../utils/memberName';
import { ModalPortal } from '../common/ModalPortal';

const DAY_OPTIONS = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5'];
const MEAL_SLOTS = ['早餐', '午餐/行動糧', '晚餐', '宵夜/熱飲', '慶功宴'];
const MEAL_MODES: MealMode[] = ['團體自煮', '山莊訂餐', '個人自理', '外食餐廳'];
const DIET_OPTIONS = ['葷食', '不吃牛', '不吃豬', '蛋奶素', '全素', '鍋邊素'];

export function MealsTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const members = data.人員;
  const vehicles = data.車輛;
  const mealPlans = data.餐食規劃;
  const memberOrders = data.訂餐租借;

  const shortNameMap = useMemo(() => buildShortNameMap(members), [members]);
  const shortName = (id?: string) => (id ? shortNameMap.get(id) || id : '未指派');

  const [subView, setSubView] = useState<'orders' | 'plans'>('orders');
  const [dayFilter, setDayFilter] = useState<string>('ALL');

  const [editingOrderMember, setEditingOrderMember] = useState<Member | null>(null);
  const [orderDirty, setOrderDirty] = useState(false);
  const [orderDraft, setOrderDraft] = useState<Omit<MemberOrderItem, '人員ID'>>({
    是否訂餐: false,
    訂餐餐別備註: '',
    飲食習慣: '葷食',
    是否租睡袋: false,
    租借晚數與備註: '',
    訂餐金額: 0,
    訂餐付款人ID: '',
    租睡袋金額: 0,
    租睡袋付款人ID: '',
  });

  // 統一套用訂餐／租睡袋單價與付款人彈窗
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchDraft, setBatchDraft] = useState<{
    mealPrice: number | '';
    mealPayerId: string;
    bagPrice: number | '';
    bagPayerId: string;
  }>({
    mealPrice: '',
    mealPayerId: '',
    bagPrice: '',
    bagPayerId: '',
  });

  const [mealModalOpen, setMealModalOpen] = useState(false);
  const [mealDirty, setMealDirty] = useState(false);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [mealDraft, setMealDraft] = useState<Omit<MealPlanItem, '餐食ID'>>({
    天數: 'D1',
    餐別: '晚餐',
    用餐方式: '團體自煮',
    餐點內容: '',
    食材清單: '',
    採買攜帶人ID: '',
    攜帶車輛ID: '',
    預估重量g: 0,
    已準備: false,
    備註: '',
  });

  const orderMap = useMemo(() => {
    const map = new Map<string, MemberOrderItem>();
    for (const row of memberOrders) map.set(row.人員ID, row);
    return map;
  }, [memberOrders]);

  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      if (a.人員ID === myMemberId) return -1;
      if (b.人員ID === myMemberId) return 1;
      return 0;
    });
  }, [members, myMemberId]);

  const orderSummary = useMemo(() => {
    let mealOrderCount = 0;
    let bagRentalCount = 0;
    let totalOrderFee = 0;
    const dietCounts = new Map<string, number>();

    for (const m of members) {
      const ord = orderMap.get(m.人員ID);
      if (ord?.是否訂餐) {
        mealOrderCount++;
        totalOrderFee += Math.max(0, Math.round(Number(ord.訂餐金額) || 0));
        const diet = (ord.飲食習慣 || '葷食').trim() || '葷食';
        dietCounts.set(diet, (dietCounts.get(diet) || 0) + 1);
      }
      if (ord?.是否租睡袋) {
        bagRentalCount++;
        totalOrderFee += Math.max(0, Math.round(Number(ord.租睡袋金額) || 0));
      }
    }

    return {
      totalMembers: members.length,
      mealOrderCount,
      bagRentalCount,
      totalOrderFee,
      dietBreakdown: Array.from(dietCounts.entries()),
    };
  }, [members, orderMap]);

  const availableDays = useMemo(() => {
    const set = new Set<string>();
    for (const mp of mealPlans) if (mp.天數) set.add(mp.天數);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [mealPlans]);

  const mealsByDay = useMemo(() => {
    const slotOrder: Record<string, number> = {
      早餐: 1,
      '午餐/行動糧': 2,
      晚餐: 3,
      '宵夜/熱飲': 4,
      慶功宴: 5,
    };
    const list =
      dayFilter === 'ALL' ? mealPlans : mealPlans.filter((m) => m.天數 === dayFilter);
    const sorted = [...list].sort((a, b) => {
      const dayCmp = String(a.天數 || '').localeCompare(String(b.天數 || ''));
      if (dayCmp !== 0) return dayCmp;
      return (slotOrder[a.餐別] ?? 9) - (slotOrder[b.餐別] ?? 9);
    });
    const groups = new Map<string, MealPlanItem[]>();
    for (const item of sorted) {
      const key = item.天數 || '未分天數';
      groups.set(key, [...(groups.get(key) || []), item]);
    }
    return Array.from(groups.entries());
  }, [mealPlans, dayFilter]);

  const mealStats = useMemo(() => {
    const total = mealPlans.length;
    const ready = mealPlans.filter((m) => m.已準備).length;
    let totalWeightG = 0;
    const weightByMember = new Map<string, number>();
    for (const mp of mealPlans) {
      const w = Number(mp.預估重量g) || 0;
      totalWeightG += w;
      if (mp.採買攜帶人ID && w > 0) {
        weightByMember.set(mp.採買攜帶人ID, (weightByMember.get(mp.採買攜帶人ID) || 0) + w);
      }
    }
    return {
      total,
      ready,
      totalWeightG,
      weightByMember: Array.from(weightByMember.entries()),
    };
  }, [mealPlans]);

  function toggleOrderField(memberId: string, field: '是否訂餐' | '是否租睡袋') {
    const existing = orderMap.get(memberId);
    const nextVal = !Boolean(existing?.[field]);

    if (existing) {
      mutateRecord('訂餐租借', 'patch', memberId, { [field]: nextVal });
    } else {
      mutateRecord('訂餐租借', 'upsert', memberId, {
        是否訂餐: field === '是否訂餐' ? nextVal : false,
        訂餐餐別備註: '',
        飲食習慣: '葷食',
        是否租睡袋: field === '是否租睡袋' ? nextVal : false,
        租借晚數與備註: '',
      });
    }
  }

  function openEditOrder(member: Member) {
    const existing = orderMap.get(member.人員ID);
    const defaultPayer = myMemberId || members[0]?.人員ID || member.人員ID;
    setOrderDirty(false);
    setEditingOrderMember(member);
    setOrderDraft({
      是否訂餐: Boolean(existing?.是否訂餐),
      訂餐餐別備註: existing?.訂餐餐別備註 || '',
      飲食習慣: existing?.飲食習慣 || '葷食',
      是否租睡袋: Boolean(existing?.是否租睡袋),
      租借晚數與備註: existing?.租借晚數與備註 || '',
      訂餐金額: Number(existing?.訂餐金額) || 0,
      訂餐付款人ID: existing?.訂餐付款人ID || defaultPayer,
      租睡袋金額: Number(existing?.租睡袋金額) || 0,
      租睡袋付款人ID: existing?.租睡袋付款人ID || defaultPayer,
    });
  }

  function saveOrderDetail(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOrderMember) return;
    const exists = orderMap.has(editingOrderMember.人員ID);
    const mealAmt = Math.max(0, Math.round(Number(orderDraft.訂餐金額) || 0));
    const bagAmt = Math.max(0, Math.round(Number(orderDraft.租睡袋金額) || 0));
    mutateRecord('訂餐租借', exists ? 'patch' : 'upsert', editingOrderMember.人員ID, {
      ...orderDraft,
      訂餐餐別備註: orderDraft.訂餐餐別備註.trim(),
      飲食習慣: orderDraft.飲食習慣.trim() || '葷食',
      租借晚數與備註: orderDraft.租借晚數與備註.trim(),
      訂餐金額: mealAmt,
      訂餐付款人ID: mealAmt > 0 ? orderDraft.訂餐付款人ID || '' : '',
      租睡袋金額: bagAmt,
      租睡袋付款人ID: bagAmt > 0 ? orderDraft.租睡袋付款人ID || '' : '',
    });
    setOrderDirty(false);
    setEditingOrderMember(null);
    showToast(`已更新 ${shortName(editingOrderMember.人員ID)} 的訂餐與睡袋費用`);
  }

  function openBatchPriceModal() {
    const firstMeal = memberOrders.find((o) => o.是否訂餐 && Number(o.訂餐金額) > 0);
    const firstBag = memberOrders.find((o) => o.是否租睡袋 && Number(o.租睡袋金額) > 0);
    const fallbackPayer = myMemberId || members[0]?.人員ID || '';
    setBatchDraft({
      mealPrice: firstMeal ? Number(firstMeal.訂餐金額) : '',
      mealPayerId: firstMeal?.訂餐付款人ID || fallbackPayer,
      bagPrice: firstBag ? Number(firstBag.租睡袋金額) : '',
      bagPayerId: firstBag?.租睡袋付款人ID || fallbackPayer,
    });
    setBatchModalOpen(true);
  }

  function applyBatchPrices(e: React.FormEvent) {
    e.preventDefault();
    const mealAmt = batchDraft.mealPrice === '' ? null : Math.max(0, Math.round(Number(batchDraft.mealPrice) || 0));
    const bagAmt = batchDraft.bagPrice === '' ? null : Math.max(0, Math.round(Number(batchDraft.bagPrice) || 0));
    let updated = 0;

    for (const m of members) {
      const ord = orderMap.get(m.人員ID);
      if (!ord) continue;
      const patch: Record<string, unknown> = {};
      if (ord.是否訂餐 && mealAmt !== null) {
        patch.訂餐金額 = mealAmt;
        patch.訂餐付款人ID = mealAmt > 0 ? batchDraft.mealPayerId : '';
      }
      if (ord.是否租睡袋 && bagAmt !== null) {
        patch.租睡袋金額 = bagAmt;
        patch.租睡袋付款人ID = bagAmt > 0 ? batchDraft.bagPayerId : '';
      }
      if (Object.keys(patch).length > 0) {
        mutateRecord('訂餐租借', 'patch', m.人員ID, patch);
        updated += 1;
      }
    }

    setBatchModalOpen(false);
    showToast(updated > 0 ? `已套用至 ${updated} 位隊員並自動計入分帳` : '沒有已勾選訂餐或租睡袋的隊員');
  }

  async function copyHutOrderSummary() {
    const trip = data.行程資訊[0];
    const lines: string[] = [];
    lines.push(`【${trip?.行程名稱 || '冬季登山'}・山莊訂餐與租睡袋統計】`);
    if (trip?.出發日期) {
      lines.push(`日期：${trip.出發日期} ~ ${trip.結束日期 || ''}`);
    }
    lines.push(
      `訂餐人數：${orderSummary.mealOrderCount} / ${orderSummary.totalMembers} 人${
        orderSummary.dietBreakdown.length > 0
          ? `（${orderSummary.dietBreakdown.map(([d, c]) => `${d} ${c}`).join('、')}）`
          : ''
      }`,
    );
    lines.push(`租睡袋人數：${orderSummary.bagRentalCount} / ${orderSummary.totalMembers} 人`);
    lines.push('');
    for (const m of members) {
      const ord = orderMap.get(m.人員ID);
      const mealPart = ord?.是否訂餐
        ? `訂餐（${ord.飲食習慣 || '葷食'}${ord.訂餐餐別備註 ? `・${ord.訂餐餐別備註}` : ''}）`
        : '自理';
      const bagPart = ord?.是否租睡袋
        ? `租睡袋${ord.租借晚數與備註 ? `（${ord.租借晚數與備註}）` : ''}`
        : '自備睡袋';
      lines.push(`- ${m.姓名}：${mealPart} / ${bagPart}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('已複製統計清單');
    } catch {
      showToast('瀏覽器不支援自動複製');
    }
  }

  function openNewMeal() {
    setMealDirty(false);
    setEditingMealId(null);
    setMealDraft({
      天數: dayFilter !== 'ALL' ? dayFilter : 'D1',
      餐別: '晚餐',
      用餐方式: '團體自煮',
      餐點內容: '',
      食材清單: '',
      採買攜帶人ID: myMemberId || members[0]?.人員ID || '',
      攜帶車輛ID: '',
      預估重量g: 0,
      已準備: false,
      備註: '',
    });
    setMealModalOpen(true);
  }

  function openEditMeal(item: MealPlanItem) {
    setMealDirty(false);
    setEditingMealId(item.餐食ID);
    setMealDraft({
      天數: item.天數 || 'D1',
      餐別: item.餐別 || '晚餐',
      用餐方式: item.用餐方式 || '團體自煮',
      餐點內容: item.餐點內容 || '',
      食材清單: item.食材清單 || '',
      採買攜帶人ID: item.採買攜帶人ID || '',
      攜帶車輛ID: item.攜帶車輛ID || '',
      預估重量g: Number(item.預估重量g) || 0,
      已準備: Boolean(item.已準備),
      備註: item.備註 || '',
    });
    setMealModalOpen(true);
  }

  function saveMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!mealDraft.餐點內容.trim()) return;
    const id = editingMealId || generateUniqueId('MEAL', myMemberId);
    mutateRecord('餐食規劃', editingMealId ? 'patch' : 'upsert', id, {
      ...mealDraft,
      餐點內容: mealDraft.餐點內容.trim(),
      食材清單: mealDraft.食材清單.trim(),
      預估重量g: Math.max(0, Number(mealDraft.預估重量g) || 0),
      備註: mealDraft.備註.trim(),
    });
    setMealDirty(false);
    setMealModalOpen(false);
    showToast(editingMealId ? '已更新餐食規劃' : '已新增餐食規劃');
  }

  function deleteMeal(item: MealPlanItem) {
    if (!window.confirm(`確定要刪除「${item.天數} ${item.餐別}：${item.餐點內容}」嗎？`)) return;
    mutateRecord('餐食規劃', 'delete', item.餐食ID);
    setMealDirty(false);
    setMealModalOpen(false);
    showToast('已刪除該餐規劃');
  }

  return (
    <div className="space-y-5">
      {/* 子視圖切換 */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { key: 'orders', label: '訂餐與租睡袋' },
            { key: 'plans', label: `各餐與食材 (${mealPlans.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSubView(tab.key)}
            className={`min-h-[48px] rounded-lg text-sm font-semibold transition-colors ${
              subView === tab.key
                ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subView === 'orders' ? (
        <div className="space-y-4">
          {/* 統計總覽 */}
          <section className="flex flex-wrap items-end justify-between gap-3 px-1">
            <div className="min-w-0">
              <div className="ui-sub">山莊訂餐人數</div>
              <div className="mt-[2px] ui-kpi">
                {orderSummary.mealOrderCount} / {orderSummary.totalMembers} 人
              </div>
              <div className="mt-[2px] ui-sub tabular-nums">
                租睡袋 {orderSummary.bagRentalCount} 人
                {orderSummary.totalOrderFee > 0
                  ? ` · 費用 $${orderSummary.totalOrderFee.toLocaleString()}（已計入分帳）`
                  : ''}
                {orderSummary.dietBreakdown.length > 0
                  ? ` · ${orderSummary.dietBreakdown.map(([d, c]) => `${d} ${c}`).join('、')}`
                  : ''}
              </div>
            </div>
            <div className="flex items-center gap-2 -mr-2">
              <button type="button" onClick={openBatchPriceModal} className="ui-btn-text">
                統一設價錢
              </button>
              <button
                type="button"
                onClick={() => void copyHutOrderSummary()}
                className="ui-btn-text"
              >
                複製給協作
              </button>
            </div>
          </section>

          {/* 隊員訂餐與租睡袋清單 */}
          <section className="ui-card ui-divider">
            {sortedMembers.map((m) => {
              const ord = orderMap.get(m.人員ID);
              const wantMeal = Boolean(ord?.是否訂餐);
              const wantBag = Boolean(ord?.是否租睡袋);
              const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
              const palette = getCarPalette(car?.色系標籤);
              const mealFeeText =
                wantMeal && Number(ord?.訂餐金額) > 0
                  ? `訂餐 $${Number(ord?.訂餐金額).toLocaleString()}${
                      ord?.訂餐付款人ID ? `（${shortName(ord.訂餐付款人ID)}付）` : '（未選付款人）'
                    }`
                  : '';
              const bagFeeText =
                wantBag && Number(ord?.租睡袋金額) > 0
                  ? `睡袋 $${Number(ord?.租睡袋金額).toLocaleString()}${
                      ord?.租睡袋付款人ID ? `（${shortName(ord.租睡袋付款人ID)}付）` : '（未選付款人）'
                    }`
                  : '';

              return (
                <div key={m.人員ID} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 ui-item">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: palette.swatchHex }}
                        />
                        <span>{shortName(m.人員ID)}</span>
                        {m.人員ID === myMemberId && <span className="ui-sub">（我）</span>}
                      </div>
                      <div className="mt-[2px] ui-sub tabular-nums">
                        {[
                          ord?.飲食習慣 || '葷食',
                          mealFeeText,
                          bagFeeText,
                          ord?.訂餐餐別備註,
                          ord?.租借晚數與備註,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditOrder(m)}
                      className="ui-btn-text -mr-2 -mt-1 shrink-0"
                    >
                      費用／備註
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => toggleOrderField(m.人員ID, '是否訂餐')}
                      aria-pressed={wantMeal}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                        wantMeal
                          ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                          : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          wantMeal
                            ? 'border-white/70 bg-white/20 dark:border-slate-950/60'
                            : 'border-slate-500 dark:border-slate-400'
                        }`}
                      >
                        {wantMeal && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span>{wantMeal ? '要訂餐' : '餐食自理'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleOrderField(m.人員ID, '是否租睡袋')}
                      aria-pressed={wantBag}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors ${
                        wantBag
                          ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                          : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          wantBag
                            ? 'border-white/70 bg-white/20 dark:border-slate-950/60'
                            : 'border-slate-500 dark:border-slate-400'
                        }`}
                      >
                        {wantBag && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span>{wantBag ? '租睡袋' : '自備睡袋'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 食材總重與新增 */}
          <section className="flex items-end justify-between gap-4 px-1">
            <div className="min-w-0">
              <div className="ui-sub">食材總重量</div>
              <div className="mt-[2px] ui-kpi">
                {(mealStats.totalWeightG / 1000).toFixed(2)} kg
              </div>
              <div className="mt-[2px] ui-sub tabular-nums">
                已準備 {mealStats.ready} / {mealStats.total} 餐
                {mealStats.weightByMember.length > 0
                  ? ` · ${mealStats.weightByMember
                      .map(([mid, g]) => `${shortName(mid)} ${(g / 1000).toFixed(2)}kg`)
                      .join('、')}`
                  : ''}
              </div>
            </div>
            <button type="button" onClick={openNewMeal} className="ui-btn-primary shrink-0">
              新增餐食
            </button>
          </section>

          {/* 天數篩選 */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDayFilter('ALL')}
              className={dayFilter === 'ALL' ? 'ui-pill-active' : 'ui-pill'}
            >
              全部 ({mealPlans.length})
            </button>
            {availableDays.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => setDayFilter(day)}
                className={dayFilter === day ? 'ui-pill-active' : 'ui-pill'}
              >
                {day}
              </button>
            ))}
          </div>

          {/* 依天數分組的餐食清單（點整列編輯，右側 48x48 勾選已準備） */}
          <div className="ui-card">
            {mealsByDay.length === 0 ? (
              <p className="p-4 ui-body text-slate-600 dark:text-slate-400">
                還沒有餐食規劃。
              </p>
            ) : (
              mealsByDay.map(([day, items]) => (
                <div
                  key={day}
                  className="border-b border-slate-200 last:border-b-0 dark:border-slate-800"
                >
                  <div className="px-4 pt-3 ui-sub font-semibold text-slate-900 dark:text-slate-200">
                    {day}
                  </div>
                  {items.map((item) => {
                    const car = vehicles.find((v) => v.車輛ID === item.攜帶車輛ID);
                    const meta = [
                      item.餐別,
                      item.用餐方式,
                      item.採買攜帶人ID ? `${shortName(item.採買攜帶人ID)}攜帶` : '',
                      car ? `${car.色系標籤}車` : '',
                      Number(item.預估重量g) > 0
                        ? `${(Number(item.預估重量g) / 1000).toFixed(2)}kg`
                        : '',
                    ].filter(Boolean);

                    return (
                      <div
                        key={item.餐食ID}
                        className="flex items-start justify-between gap-2 px-4 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => openEditMeal(item)}
                          aria-label={`編輯 ${item.天數} ${item.餐別} ${item.餐點內容}`}
                          className="min-h-[56px] min-w-0 flex-1 py-2 text-left active:opacity-75"
                        >
                          <div className="ui-item break-words">{item.餐點內容}</div>
                          <div className="mt-[2px] ui-sub tabular-nums">{meta.join(' · ')}</div>
                          {item.食材清單 && (
                            <div className="mt-1 ui-sub whitespace-pre-wrap break-words">
                              食材：{item.食材清單}
                            </div>
                          )}
                          {item.備註 && <div className="mt-[2px] ui-sub">{item.備註}</div>}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            mutateRecord('餐食規劃', 'patch', item.餐食ID, {
                              已準備: !item.已準備,
                            })
                          }
                          aria-pressed={item.已準備}
                          aria-label={`${item.餐點內容}：${item.已準備 ? '已備妥' : '未準備'}`}
                          className="-mr-2 mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg active:bg-slate-100 dark:active:bg-slate-800"
                        >
                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 items-center justify-center rounded border ${
                              item.已準備
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                                : 'border-slate-500 dark:border-slate-400'
                            }`}
                          >
                            {item.已準備 && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 個人訂餐與租睡袋詳填 Modal */}
      <ModalPortal
        isOpen={Boolean(editingOrderMember)}
        onClose={() => setEditingOrderMember(null)}
        isDirty={orderDirty}
      >
        {editingOrderMember && (
          <div className="ui-sheet">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="ui-title">{shortName(editingOrderMember.人員ID)} · 訂餐與租睡袋</h3>
              <button
                type="button"
                onClick={() => setEditingOrderMember(null)}
                className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
                aria-label="關閉"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={saveOrderDetail}
              onChange={() => setOrderDirty(true)}
              className="mt-4 space-y-4"
            >
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOrderDirty(true);
                    setOrderDraft((prev) => ({ ...prev, 是否訂餐: !prev.是否訂餐 }));
                  }}
                  className={`min-h-[48px] rounded-lg text-sm font-semibold ${
                    orderDraft.是否訂餐
                      ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                      : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {orderDraft.是否訂餐 ? '要訂餐' : '餐食自理'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderDirty(true);
                    setOrderDraft((prev) => ({ ...prev, 是否租睡袋: !prev.是否租睡袋 }));
                  }}
                  className={`min-h-[48px] rounded-lg text-sm font-semibold ${
                    orderDraft.是否租睡袋
                      ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                      : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {orderDraft.是否租睡袋 ? '租睡袋' : '自備睡袋'}
                </button>
              </div>

              <div>
                <label className="ui-label mb-2">飲食習慣</label>
                <div className="mb-2 flex flex-wrap gap-2">
                  {DIET_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setOrderDraft({ ...orderDraft, 飲食習慣: d });
                        setOrderDirty(true);
                      }}
                      className={orderDraft.飲食習慣 === d ? 'ui-pill-active' : 'ui-pill'}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={orderDraft.飲食習慣}
                  onChange={(e) => setOrderDraft({ ...orderDraft, 飲食習慣: e.target.value })}
                  className="ui-input"
                />
              </div>

              <div>
                <label className="ui-label mb-1">訂餐餐別備註</label>
                <input
                  type="text"
                  value={orderDraft.訂餐餐別備註}
                  onChange={(e) => setOrderDraft({ ...orderDraft, 訂餐餐別備註: e.target.value })}
                  placeholder="例如：D2 早早 + D2 晚"
                  className="ui-input"
                />
              </div>

              {/* 訂餐費用與付款人（自動計入分帳） */}
              <div className="grid grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-800 pt-3">
                <div>
                  <label className="ui-label mb-1">訂餐價錢（元）</label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={orderDraft.訂餐金額 || ''}
                    onChange={(e) =>
                      setOrderDraft({ ...orderDraft, 訂餐金額: Number(e.target.value) || 0 })
                    }
                    placeholder="0"
                    className="ui-input tabular-nums"
                  />
                </div>
                <div>
                  <label className="ui-label mb-1">訂餐付款人</label>
                  <select
                    value={orderDraft.訂餐付款人ID || ''}
                    onChange={(e) =>
                      setOrderDraft({ ...orderDraft, 訂餐付款人ID: e.target.value })
                    }
                    className="ui-input"
                  >
                    <option value="">請選擇</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 租睡袋費用與付款人（自動計入分帳） */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="ui-label mb-1">租睡袋價錢（元）</label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={orderDraft.租睡袋金額 || ''}
                    onChange={(e) =>
                      setOrderDraft({ ...orderDraft, 租睡袋金額: Number(e.target.value) || 0 })
                    }
                    placeholder="0"
                    className="ui-input tabular-nums"
                  />
                </div>
                <div>
                  <label className="ui-label mb-1">租睡袋付款人</label>
                  <select
                    value={orderDraft.租睡袋付款人ID || ''}
                    onChange={(e) =>
                      setOrderDraft({ ...orderDraft, 租睡袋付款人ID: e.target.value })
                    }
                    className="ui-input"
                  >
                    <option value="">請選擇</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="ui-label mb-1">睡袋租借晚數與備註</label>
                <input
                  type="text"
                  value={orderDraft.租借晚數與備註}
                  onChange={(e) =>
                    setOrderDraft({ ...orderDraft, 租借晚數與備註: e.target.value })
                  }
                  placeholder="例如：租 2 晚（D1、D2）"
                  className="ui-input"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="ui-btn-primary flex-1">
                  儲存
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOrderMember(null)}
                  className="ui-btn-secondary"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalPortal>

      {/* 統一設定訂餐與租睡袋單價與付款人 Modal */}
      <ModalPortal isOpen={batchModalOpen} onClose={() => setBatchModalOpen(false)}>
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">統一設定價錢與付款人</h3>
            <button
              type="button"
              onClick={() => setBatchModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={applyBatchPrices} className="mt-4 space-y-4">
            <p className="ui-sub">
              會批次套用到所有已勾選「要訂餐」或「租睡袋」的隊員，並自動計入分帳；留空表示該項不修改。
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">每人訂餐價錢（元）</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={batchDraft.mealPrice}
                  onChange={(e) =>
                    setBatchDraft({
                      ...batchDraft,
                      mealPrice: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  placeholder="例如：700"
                  className="ui-input tabular-nums"
                />
              </div>
              <div>
                <label className="ui-label mb-1">訂餐付款人</label>
                <select
                  value={batchDraft.mealPayerId}
                  onChange={(e) => setBatchDraft({ ...batchDraft, mealPayerId: e.target.value })}
                  className="ui-input"
                >
                  <option value="">請選擇</option>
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
                <label className="ui-label mb-1">每人租睡袋價錢（元）</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={batchDraft.bagPrice}
                  onChange={(e) =>
                    setBatchDraft({
                      ...batchDraft,
                      bagPrice: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  placeholder="例如：400"
                  className="ui-input tabular-nums"
                />
              </div>
              <div>
                <label className="ui-label mb-1">租睡袋付款人</label>
                <select
                  value={batchDraft.bagPayerId}
                  onChange={(e) => setBatchDraft({ ...batchDraft, bagPayerId: e.target.value })}
                  className="ui-input"
                >
                  <option value="">請選擇</option>
                  {members.map((m) => (
                    <option key={m.人員ID} value={m.人員ID}>
                      {m.姓名}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                套用並計入分帳
              </button>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* 各餐規劃新增／編輯 Modal */}
      <ModalPortal
        isOpen={mealModalOpen}
        onClose={() => setMealModalOpen(false)}
        isDirty={mealDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">{editingMealId ? '編輯餐食' : '新增餐食'}</h3>
            <button
              type="button"
              onClick={() => setMealModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={saveMeal}
            onChange={() => setMealDirty(true)}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">天數</label>
                <select
                  value={mealDraft.天數}
                  onChange={(e) => setMealDraft({ ...mealDraft, 天數: e.target.value })}
                  className="ui-input"
                >
                  {DAY_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ui-label mb-1">餐別</label>
                <select
                  value={mealDraft.餐別}
                  onChange={(e) => setMealDraft({ ...mealDraft, 餐別: e.target.value })}
                  className="ui-input"
                >
                  {MEAL_SLOTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">用餐方式</label>
              <select
                value={mealDraft.用餐方式}
                onChange={(e) => setMealDraft({ ...mealDraft, 用餐方式: e.target.value })}
                className="ui-input"
              >
                {MEAL_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="ui-label mb-1">餐點內容</label>
              <input
                type="text"
                required
                value={mealDraft.餐點內容}
                onChange={(e) => setMealDraft({ ...mealDraft, 餐點內容: e.target.value })}
                placeholder="例如：薑母鴨火鍋配烏龍麵"
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">食材清單</label>
              <textarea
                rows={2}
                value={mealDraft.食材清單}
                onChange={(e) => setMealDraft({ ...mealDraft, 食材清單: e.target.value })}
                placeholder="列出採買品項與份量"
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">採買與攜帶人</label>
                <select
                  value={mealDraft.採買攜帶人ID}
                  onChange={(e) => setMealDraft({ ...mealDraft, 採買攜帶人ID: e.target.value })}
                  className="ui-input"
                >
                  <option value="">未指派</option>
                  {members.map((m) => (
                    <option key={m.人員ID} value={m.人員ID}>
                      {m.姓名}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="ui-label mb-1">攜帶車輛</label>
                <select
                  value={mealDraft.攜帶車輛ID}
                  onChange={(e) => setMealDraft({ ...mealDraft, 攜帶車輛ID: e.target.value })}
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">預估重量 (g)</label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={mealDraft.預估重量g || ''}
                  onChange={(e) => setMealDraft({ ...mealDraft, 預估重量g: Number(e.target.value) })}
                  placeholder="0"
                  className="ui-input tabular-nums"
                />
              </div>
              <div>
                <label className="ui-label mb-1">備註</label>
                <input
                  type="text"
                  value={mealDraft.備註}
                  onChange={(e) => setMealDraft({ ...mealDraft, 備註: e.target.value })}
                  className="ui-input"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                儲存
              </button>
              <button
                type="button"
                onClick={() => setMealModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>

            {editingMealId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = mealPlans.find((x) => x.餐食ID === editingMealId);
                    if (target) deleteMeal(target);
                  }}
                  className="ui-btn-danger-text w-full"
                >
                  刪除這餐
                </button>
              </div>
            )}
          </form>
        </div>
      </ModalPortal>
    </div>
  );
}
