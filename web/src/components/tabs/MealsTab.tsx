import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  Car,
  Check,
  Copy,
  Edit3,
  Link2,
  Plus,
  Scale,
  ShoppingBasket,
  Trash2,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { MealMode, MealPlanItem, Member, MemberOrderItem } from '../../types/schema';
import { generateUniqueId } from '../../utils/id';
import { resolveMealBagToggle } from '../../utils/mealBinding';
import { canPerformLeaderAction } from '../../utils/memberPrivacy';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

const DAY_OPTIONS = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5'];
const MEAL_SLOTS = ['早餐', '午餐/行動糧', '晚餐', '宵夜/熱飲', '慶功宴'];
const MEAL_MODES: MealMode[] = ['團體自煮', '山莊訂餐', '個人自理', '外食餐廳'];
const DIET_OPTIONS = ['葷食', '不吃牛', '不吃豬', '蛋奶素', '全素', '鍋邊素'];

const MODE_STYLE: Record<string, string> = {
  團體自煮: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200',
  山莊訂餐: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200',
  個人自理: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  外食餐廳: 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-200',
};

export function MealsTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const members = data.人員;
  const vehicles = data.車輛;
  const mealPlans = data.餐食規劃;
  const memberOrders = data.訂餐租借;
  const trip = data.行程資訊[0];
  const bindMealAndBag = Boolean(trip?.訂餐綁定睡袋);
  const canManageBinding = canPerformLeaderAction(trip, myMemberId);
  const leaderName = trip?.領隊ID
    ? members.find((m) => m.人員ID === trip.領隊ID)?.姓名 || trip.領隊ID
    : '';

  const [subView, setSubView] = useState<'orders' | 'plans'>('orders');
  const [dayFilter, setDayFilter] = useState<string>('ALL');

  // 個人訂餐／租睡袋詳細編輯彈窗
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

  // 批次統一設定訂餐與租睡袋價錢與付款人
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

  // 各餐規劃新增／編輯彈窗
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

  // 建立 人員ID -> MemberOrderItem 查詢表
  const orderMap = useMemo(() => {
    const map = new Map<string, MemberOrderItem>();
    for (const row of memberOrders) {
      map.set(row.人員ID, row);
    }
    return map;
  }, [memberOrders]);

  // 排列隊員：目前登入的「我」置頂，方便單手優先勾選自己的訂餐與睡袋
  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      if (a.人員ID === myMemberId) return -1;
      if (b.人員ID === myMemberId) return 1;
      return 0;
    });
  }, [members, myMemberId]);

  // 訂餐與租睡袋統計（自動計算唯讀）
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

  // 各餐規劃統計與排序
  const availableDays = useMemo(() => {
    const set = new Set<string>();
    for (const mp of mealPlans) {
      if (mp.天數) set.add(mp.天數);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [mealPlans]);

  const filteredMeals = useMemo(() => {
    const slotOrder: Record<string, number> = {
      早餐: 1,
      '午餐/行動糧': 2,
      晚餐: 3,
      '宵夜/熱飲': 4,
      慶功宴: 5,
    };
    const list =
      dayFilter === 'ALL' ? mealPlans : mealPlans.filter((m) => m.天數 === dayFilter);
    return [...list].sort((a, b) => {
      const dayCmp = String(a.天數 || '').localeCompare(String(b.天數 || ''));
      if (dayCmp !== 0) return dayCmp;
      return (slotOrder[a.餐別] ?? 9) - (slotOrder[b.餐別] ?? 9);
    });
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

  // --- 切換「綁定訂餐與睡袋（要訂餐就要訂睡袋）」 ---
  function toggleBindMealAndBag(checked: boolean) {
    if (!canManageBinding) {
      showToast(`此為全隊設定，僅領隊（${leaderName}）可變更`);
      return;
    }
    if (trip) {
      mutateRecord('行程資訊', 'patch', trip.行程ID, { 訂餐綁定睡袋: checked });
    } else {
      mutateRecord('行程資訊', 'upsert', 'T01', { 訂餐綁定睡袋: checked });
    }

    if (checked) {
      let synced = 0;
      for (const m of members) {
        const ord = orderMap.get(m.人員ID);
        if (ord?.是否訂餐 && !ord.是否租睡袋) {
          mutateRecord('訂餐租借', 'patch', m.人員ID, { 是否租睡袋: true });
          synced += 1;
        }
      }
      showToast(
        synced > 0
          ? `已開啟綁定（要訂餐就要訂睡袋），並自動為 ${synced} 位訂餐隊員勾選租睡袋`
          : '已開啟綁定：勾選訂餐將自動勾選租睡袋',
      );
    } else {
      showToast('已取消訂餐與租睡袋綁定，可各自獨立勾選');
    }
  }

  // --- 訂餐／租睡袋一鍵切換（欄位級 patch，不覆蓋他欄） ---
  function toggleOrderField(memberId: string, field: '是否訂餐' | '是否租睡袋') {
    const existing = orderMap.get(memberId);
    const { patch, cancelledBothFromBag } = resolveMealBagToggle(
      existing,
      field,
      bindMealAndBag,
    );

    if (cancelledBothFromBag) {
      showToast('已綁定訂餐與睡袋，已一併取消訂餐與租睡袋');
    }

    if (existing) {
      mutateRecord('訂餐租借', 'patch', memberId, patch);
    } else {
      mutateRecord('訂餐租借', 'upsert', memberId, {
        是否訂餐: Boolean(patch.是否訂餐 ?? false),
        訂餐餐別備註: '',
        飲食習慣: '葷食',
        是否租睡袋: Boolean(patch.是否租睡袋 ?? false),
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
    const finalWantBag =
      bindMealAndBag && orderDraft.是否訂餐 ? true : Boolean(orderDraft.是否租睡袋);
    mutateRecord('訂餐租借', exists ? 'patch' : 'upsert', editingOrderMember.人員ID, {
      ...orderDraft,
      是否租睡袋: finalWantBag,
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
    showToast(`已更新「${editingOrderMember.姓名}」的訂餐與睡袋費用（已自動計入分帳）`);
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
    const mealAmt =
      batchDraft.mealPrice === '' ? null : Math.max(0, Math.round(Number(batchDraft.mealPrice) || 0));
    const bagAmt =
      batchDraft.bagPrice === '' ? null : Math.max(0, Math.round(Number(batchDraft.bagPrice) || 0));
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
    lines.push(`🍱 【${trip?.行程名稱 || '冬季登山'}・山莊訂餐＆租睡袋統計】`);
    if (trip?.出發日期) {
      lines.push(`📅 日期：${trip.出發日期} ~ ${trip.結束日期 || ''}`);
    }
    lines.push(
      `• 訂餐人數：${orderSummary.mealOrderCount} / ${orderSummary.totalMembers} 人${
        orderSummary.dietBreakdown.length > 0
          ? `（${orderSummary.dietBreakdown.map(([d, c]) => `${d} ${c}`).join('、')}）`
          : ''
      }`,
    );
    lines.push(`• 租睡袋人數：${orderSummary.bagRentalCount} / ${orderSummary.totalMembers} 人`);
    lines.push('');
    lines.push('📋 【各隊員明細】');
    for (const m of members) {
      const ord = orderMap.get(m.人員ID);
      const mealPart = ord?.是否訂餐
        ? `訂餐(${ord.飲食習慣 || '葷食'}${ord.訂餐餐別備註 ? `·${ord.訂餐餐別備註}` : ''})`
        : '餐食自理';
      const bagPart = ord?.是否租睡袋
        ? `租睡袋${ord.租借晚數與備註 ? `(${ord.租借晚數與備註})` : ''}`
        : '自備睡袋';
      lines.push(`• ${m.姓名}：${mealPart} ｜ ${bagPart}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('已複製訂餐＆租睡袋統計清單，可直接貼給協作或群組！');
    } catch {
      showToast('瀏覽器不支援自動複製');
    }
  }

  // --- 各餐規劃 CRUD ---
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
    showToast('已刪除該餐規劃');
  }

  return (
    <div className="space-y-4">
      {/* 頂部子視圖切換 */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80 p-1">
        <button
          type="button"
          onClick={() => setSubView('orders')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            subView === 'orders'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-sky-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-600 dark:text-slate-300'
          }`}
        >
          <BedDouble className="h-4 w-4" />
          訂餐與租睡袋
        </button>
        <button
          type="button"
          onClick={() => setSubView('plans')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            subView === 'plans'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-sky-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-600 dark:text-slate-300'
          }`}
        >
          <Utensils className="h-4 w-4" />
          各餐規劃與食材 ({mealPlans.length})
        </button>
      </div>

      {subView === 'orders' ? (
        /* 視圖 1：訂餐與租睡袋統計表 */
        <div className="space-y-4">
          {/* 自動計算唯讀總表 */}
          <section className="readonly-surface p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                山莊訂餐＆租睡袋統計（計入分帳）
              </div>
              <div className="flex items-stretch gap-1.5">
                <button
                  type="button"
                  onClick={openBatchPriceModal}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-sky-600 dark:border-sky-400 bg-sky-50 dark:bg-sky-950/60 px-2.5 py-1.5 text-xs font-extrabold text-sky-900 dark:text-sky-200 active:scale-95"
                >
                  統一設價錢
                </button>
                <button
                  type="button"
                  onClick={() => void copyHutOrderSummary()}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border-2 border-transparent bg-slate-900 dark:bg-sky-500 px-3 py-1.5 text-xs font-extrabold text-white dark:text-slate-950 active:scale-95"
                >
                  <Copy className="h-3.5 w-3.5" />
                  複製協作清單
                </button>
              </div>
            </div>

            {orderSummary.totalOrderFee > 0 && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 px-3 py-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                💰 訂餐與租睡袋費用總計：${orderSummary.totalOrderFee.toLocaleString()}（已自動計入分帳）
              </div>
            )}

            {/* 綁定訂餐與睡袋選項 */}
            <label
              className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 ${
                canManageBinding ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                checked={bindMealAndBag}
                disabled={!canManageBinding}
                onChange={(e) => toggleBindMealAndBag(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-indigo-700 disabled:opacity-60"
              />
              <Link2 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <span>
                綁定訂餐與睡袋（勾選訂餐自動租睡袋，取消訂餐一併取消）
                {!canManageBinding && leaderName ? ` · 僅領隊 ${leaderName} 可調整` : ''}
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Utensils className="h-4 w-4" />
                  總訂餐人數
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                  {orderSummary.mealOrderCount}
                  <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
                    {' '}
                    / {orderSummary.totalMembers} 人
                  </span>
                </div>
                {orderSummary.dietBreakdown.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {orderSummary.dietBreakdown.map(([diet, cnt]) => (
                      <span
                        key={diet}
                        className="rounded-full bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 text-xs font-extrabold text-amber-900 dark:text-amber-200"
                      >
                        {diet} {cnt}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  <BedDouble className="h-4 w-4" />
                  總租睡袋人數
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                  {orderSummary.bagRentalCount}
                  <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
                    {' '}
                    / {orderSummary.totalMembers} 人
                  </span>
                </div>
                <div className="mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                  自備睡袋：{orderSummary.totalMembers - orderSummary.bagRentalCount} 人
                </div>
              </div>
            </div>
          </section>

          {/* 各隊員一鍵勾選與備註卡片 */}
          <div className="space-y-2.5">
            {sortedMembers.map((m) => {
              const ord = orderMap.get(m.人員ID);
              const wantMeal = Boolean(ord?.是否訂餐);
              const wantBag = Boolean(ord?.是否租睡袋);
              const isMe = m.人員ID === myMemberId;

              return (
                <article
                  key={m.人員ID}
                  className={`rounded-2xl border-2 p-3.5 space-y-3 shadow-sm ${
                    isMe
                      ? 'border-sky-400 dark:border-sky-500 bg-sky-50/40 dark:bg-sky-950/20'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-[150px] flex-1">
                      <MemberBadge
                        memberId={m.人員ID}
                        members={members}
                        vehicles={vehicles}
                        showCarName
                        size="md"
                      />
                      {isMe && (
                        <span className="rounded-full bg-sky-600 dark:bg-sky-400 px-2 py-0.5 text-xs font-black text-white dark:text-slate-950">
                          我
                        </span>
                      )}
                      {ord?.飲食習慣 && (
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                          {ord.飲食習慣}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditOrder(m)}
                      className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 active:scale-95"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      費用／詳填
                    </button>
                  </div>

                  {/* 費用與付款人標籤 */}
                  {((wantMeal && Number(ord?.訂餐金額) > 0) ||
                    (wantBag && Number(ord?.租睡袋金額) > 0)) && (
                    <div className="flex flex-wrap gap-1.5 text-xs font-extrabold">
                      {wantMeal && Number(ord?.訂餐金額) > 0 && (
                        <span className="rounded-full bg-amber-100 dark:bg-amber-900/60 px-2.5 py-0.5 text-amber-950 dark:text-amber-200">
                          訂餐 ${Number(ord?.訂餐金額).toLocaleString()}
                          {ord?.訂餐付款人ID
                            ? `（${members.find((x) => x.人員ID === ord.訂餐付款人ID)?.姓名 || ord.訂餐付款人ID}付）`
                            : '（未指定付款人）'}
                        </span>
                      )}
                      {wantBag && Number(ord?.租睡袋金額) > 0 && (
                        <span className="rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-2.5 py-0.5 text-indigo-950 dark:text-indigo-200">
                          睡袋 ${Number(ord?.租睡袋金額).toLocaleString()}
                          {ord?.租睡袋付款人ID
                            ? `（${members.find((x) => x.人員ID === ord.租睡袋付款人ID)?.姓名 || ord.租睡袋付款人ID}付）`
                            : '（未指定付款人）'}
                        </span>
                      )}
                    </div>
                  )}

                  {/* 大顆一鍵切換：是否訂餐 / 是否租睡袋（高對比 ≥ 4.5:1） */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleOrderField(m.人員ID, '是否訂餐')}
                      aria-pressed={wantMeal}
                      className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all active:scale-[0.97] ${
                        wantMeal
                          ? 'border-amber-800 bg-amber-700 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                          : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {wantMeal ? (
                        <Utensils className="h-4 w-4 shrink-0" />
                      ) : (
                        <UtensilsCrossed className="h-4 w-4 shrink-0 opacity-75" />
                      )}
                      <span>{wantMeal ? '✓ 要訂餐' : '餐食自理'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleOrderField(m.人員ID, '是否租睡袋')}
                      aria-pressed={wantBag}
                      className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all active:scale-[0.97] ${
                        wantBag
                          ? 'border-indigo-700 bg-indigo-700 text-white dark:border-indigo-400 dark:bg-indigo-400 dark:text-slate-950 shadow-sm'
                          : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <BedDouble className={`h-4 w-4 shrink-0 ${wantBag ? '' : 'opacity-75'}`} />
                      <span>{wantBag ? '✓ 租睡袋' : '自備睡袋'}</span>
                      {bindMealAndBag && wantMeal && (
                        <Link2 className="h-3.5 w-3.5 shrink-0 opacity-90" aria-label="與訂餐綁定" />
                      )}
                    </button>
                  </div>

                  {/* 訂餐／租借備註摘要 */}
                  {(ord?.訂餐餐別備註 || ord?.租借晚數與備註) && (
                    <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                      {ord?.訂餐餐別備註 && (
                        <div>
                          <span className="font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                            訂餐備註：
                          </span>
                          {ord.訂餐餐別備註}
                        </div>
                      )}
                      {ord?.租借晚數與備註 && (
                        <div>
                          <span className="font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                            睡袋備註：
                          </span>
                          {ord.租借晚數與備註}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        /* 視圖 2：各餐規劃與食材攜帶 */
        <div className="space-y-4">
          {/* 食材總準備度與背負重量（唯讀） */}
          <section className="readonly-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                <ShoppingBasket className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  食材準備進度：{mealStats.ready} / {mealStats.total} 餐
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700">
                <Scale className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                食材總重 {(mealStats.totalWeightG / 1000).toFixed(2)} kg
              </span>
            </div>

            {mealStats.weightByMember.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                  食材背負：
                </span>
                {mealStats.weightByMember.map(([mid, g]) => (
                  <div key={mid} className="inline-flex items-center gap-1">
                    <MemberBadge memberId={mid} members={members} vehicles={vehicles} />
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                      {(g / 1000).toFixed(2)}kg
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 天數篩選 + 新增按鈕 */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setDayFilter('ALL')}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                  dayFilter === 'ALL'
                    ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                全部 ({mealPlans.length})
              </button>
              {availableDays.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setDayFilter(day)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                    dayFilter === day
                      ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={openNewMeal}
              className="btn-primary shrink-0 py-2 px-3 text-xs"
            >
              <Plus className="h-4 w-4" />
              新增餐食
            </button>
          </div>

          {/* 餐食規劃清單 */}
          <div className="space-y-3">
            {filteredMeals.length === 0 ? (
              <div className="readonly-surface p-8 text-center text-sm font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                尚無餐食規劃，點右上角「新增餐食」開始安排菜單與食材分工！
              </div>
            ) : (
              filteredMeals.map((item) => {
                const car = vehicles.find((v) => v.車輛ID === item.攜帶車輛ID);
                const carPalette = getCarPalette(car?.色系標籤);

                return (
                  <article
                    key={item.餐食ID}
                    className={`rounded-2xl border-2 p-3.5 space-y-2.5 shadow-sm transition-colors ${
                      item.已準備
                        ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-[160px] flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-lg bg-slate-900 dark:bg-slate-700 px-2 py-0.5 text-xs font-black text-white">
                            {item.天數} · {item.餐別}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                              MODE_STYLE[item.用餐方式] || MODE_STYLE['個人自理']
                            }`}
                          >
                            {item.用餐方式}
                          </span>
                          {Number(item.預估重量g) > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                              <Scale className="h-3 w-3" />
                              {(Number(item.預估重量g) / 1000).toFixed(2)}kg
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {item.餐點內容}
                        </h4>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => openEditMeal(item)}
                          className="icon-btn text-slate-700 dark:text-slate-200"
                          aria-label={`編輯${item.餐點內容}`}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMeal(item)}
                          className="icon-btn text-rose-700 dark:text-rose-400"
                          aria-label={`刪除${item.餐點內容}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {item.食材清單 && (
                      <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                        <span className="font-extrabold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                          食材／物資：
                        </span>
                        {item.食材清單}
                      </div>
                    )}

                    {/* 攜帶人、車輛與已準備大按鈕 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {item.採買攜帶人ID && (
                          <>
                            <span className="font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                              負責：
                            </span>
                            <MemberBadge
                              memberId={item.採買攜帶人ID}
                              members={members}
                              vehicles={vehicles}
                            />
                          </>
                        )}
                        {car && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-extrabold ${carPalette.badgeBg} ${carPalette.badgeText} ${carPalette.badgeBorder}`}
                          >
                            <Car className="h-3 w-3" />
                            {car.色系標籤}車
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          mutateRecord('餐食規劃', 'patch', item.餐食ID, {
                            已準備: !item.已準備,
                          })
                        }
                        aria-pressed={item.已準備}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
                          item.已準備
                            ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                            : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            item.已準備
                              ? 'border-white/70 bg-white/20'
                              : 'border-slate-400 dark:border-slate-500'
                          }`}
                        >
                          {item.已準備 && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span>{item.已準備 ? '已採買／備妥' : '待準備'}</span>
                      </button>
                    </div>

                    {item.備註 && (
                      <div className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                        備註：{item.備註}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 個人訂餐與租睡袋詳填 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={Boolean(editingOrderMember)}
        onClose={() => setEditingOrderMember(null)}
        isDirty={orderDirty}
      >
        {editingOrderMember && (
          <div className="modal-sheet">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingOrderMember.姓名} — 訂餐與租睡袋
              </h3>
              <button
                type="button"
                onClick={() => setEditingOrderMember(null)}
                className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
                aria-label="關閉"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={saveOrderDetail}
              onChange={() => setOrderDirty(true)}
              className="mt-4 space-y-4"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setOrderDirty(true);
                    setOrderDraft((prev) => {
                      const nextMeal = !prev.是否訂餐;
                      return {
                        ...prev,
                        是否訂餐: nextMeal,
                        是否租睡袋: bindMealAndBag ? nextMeal : prev.是否租睡袋,
                      };
                    });
                  }}
                  className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-extrabold ${
                    orderDraft.是否訂餐
                      ? 'border-amber-800 bg-amber-700 text-white dark:bg-amber-400 dark:text-slate-950'
                      : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <Utensils className="h-4 w-4" />
                  {orderDraft.是否訂餐 ? '✓ 要訂餐' : '餐食自理'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderDirty(true);
                    setOrderDraft((prev) => {
                      const nextBag = !prev.是否租睡袋;
                      if (bindMealAndBag && !nextBag && prev.是否訂餐) {
                        return { ...prev, 是否訂餐: false, 是否租睡袋: false };
                      }
                      return { ...prev, 是否租睡袋: nextBag };
                    });
                  }}
                  className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 text-sm font-extrabold ${
                    orderDraft.是否租睡袋
                      ? 'border-indigo-700 bg-indigo-700 text-white dark:bg-indigo-400 dark:text-slate-950'
                      : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <BedDouble className="h-4 w-4" />
                  {orderDraft.是否租睡袋 ? '✓ 租睡袋' : '自備睡袋'}
                  {bindMealAndBag && orderDraft.是否訂餐 && (
                    <Link2 className="h-3.5 w-3.5 shrink-0 opacity-90" />
                  )}
                </button>
              </div>
              {bindMealAndBag && (
                <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  已啟用「綁定訂餐與睡袋」：勾選或取消訂餐時會一併同步租睡袋。
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  飲食習慣／禁忌
                </label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {DIET_OPTIONS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setOrderDraft({ ...orderDraft, 飲食習慣: d })}
                      className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                        orderDraft.飲食習慣 === d
                          ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={orderDraft.飲食習慣}
                  onChange={(e) => setOrderDraft({ ...orderDraft, 飲食習慣: e.target.value })}
                  placeholder="例：葷食、蛋奶素、不吃蝦蟹..."
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  訂餐餐別備註
                </label>
                <input
                  type="text"
                  value={orderDraft.訂餐餐別備註}
                  onChange={(e) =>
                    setOrderDraft({ ...orderDraft, 訂餐餐別備註: e.target.value })
                  }
                  placeholder="例：D1晚 + D2早早 + D2晚（或全程自理）"
                  className="input-field text-sm"
                />
              </div>

              {/* 訂餐與租睡袋價錢與付款人（計入分帳） */}
              <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25 p-3 space-y-2.5">
                <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                  訂餐＆租睡袋費用與付款人（自動計入分帳）
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      訂餐價錢（元）
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={orderDraft.訂餐金額 || ''}
                      onChange={(e) =>
                        setOrderDraft({ ...orderDraft, 訂餐金額: Number(e.target.value) || 0 })
                      }
                      placeholder="0"
                      className="input-field text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      訂餐付款人
                    </label>
                    <select
                      value={orderDraft.訂餐付款人ID || ''}
                      onChange={(e) =>
                        setOrderDraft({ ...orderDraft, 訂餐付款人ID: e.target.value })
                      }
                      className="input-field text-sm font-bold"
                    >
                      <option value="">— 請選擇 —</option>
                      {members.map((m) => (
                        <option key={m.人員ID} value={m.人員ID}>
                          {m.姓名}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      租睡袋價錢（元）
                    </label>
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={orderDraft.租睡袋金額 || ''}
                      onChange={(e) =>
                        setOrderDraft({ ...orderDraft, 租睡袋金額: Number(e.target.value) || 0 })
                      }
                      placeholder="0"
                      className="input-field text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                      租睡袋付款人
                    </label>
                    <select
                      value={orderDraft.租睡袋付款人ID || ''}
                      onChange={(e) =>
                        setOrderDraft({ ...orderDraft, 租睡袋付款人ID: e.target.value })
                      }
                      className="input-field text-sm font-bold"
                    >
                      <option value="">— 請選擇 —</option>
                      {members.map((m) => (
                        <option key={m.人員ID} value={m.人員ID}>
                          {m.姓名}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  睡袋租借晚數與備註
                </label>
                <input
                  type="text"
                  value={orderDraft.租借晚數與備註}
                  onChange={(e) =>
                    setOrderDraft({ ...orderDraft, 租借晚數與備註: e.target.value })
                  }
                  placeholder="例：租 2 晚（D1、D2），另需加租睡墊"
                  className="input-field text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">
                  儲存需求
                </button>
                <button
                  type="button"
                  onClick={() => setEditingOrderMember(null)}
                  className="btn-secondary"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalPortal>

      {/* 批次統一設定訂餐與租睡袋價錢與付款人 Modal */}
      <ModalPortal isOpen={batchModalOpen} onClose={() => setBatchModalOpen(false)}>
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              統一設定訂餐＆租睡袋價錢
            </h3>
            <button
              type="button"
              onClick={() => setBatchModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={applyBatchPrices} className="mt-4 space-y-3.5">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              會批次套用到所有已勾選「要訂餐」或「租睡袋」的隊員並自動計入分帳；留空表示該項不修改。
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  每人訂餐價錢（元）
                </label>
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
                  placeholder="例：700"
                  className="input-field font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  訂餐付款人
                </label>
                <select
                  value={batchDraft.mealPayerId}
                  onChange={(e) => setBatchDraft({ ...batchDraft, mealPayerId: e.target.value })}
                  className="input-field text-sm font-bold"
                >
                  <option value="">— 請選擇 —</option>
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
                  每人租睡袋價錢（元）
                </label>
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
                  placeholder="例：400"
                  className="input-field font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  租睡袋付款人
                </label>
                <select
                  value={batchDraft.bagPayerId}
                  onChange={(e) => setBatchDraft({ ...batchDraft, bagPayerId: e.target.value })}
                  className="input-field text-sm font-bold"
                >
                  <option value="">— 請選擇 —</option>
                  {members.map((m) => (
                    <option key={m.人員ID} value={m.人員ID}>
                      {m.姓名}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="btn-primary flex-1">
                套用並計入分帳
              </button>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="btn-secondary"
              >
                取消
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* 新增／編輯餐食規劃 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={mealModalOpen}
        onClose={() => setMealModalOpen(false)}
        isDirty={mealDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {editingMealId ? '編輯餐食規劃' : '新增餐食規劃'}
            </h3>
            <button
              type="button"
              onClick={() => setMealModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={saveMeal}
            onChange={() => setMealDirty(true)}
            className="mt-4 space-y-3.5"
          >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    天數
                  </label>
                  <select
                    value={DAY_OPTIONS.includes(mealDraft.天數) ? mealDraft.天數 : 'D1'}
                    onChange={(e) => setMealDraft({ ...mealDraft, 天數: e.target.value })}
                    className="input-field text-sm font-bold"
                  >
                    {DAY_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    餐別
                  </label>
                  <select
                    value={MEAL_SLOTS.includes(mealDraft.餐別) ? mealDraft.餐別 : '晚餐'}
                    onChange={(e) => setMealDraft({ ...mealDraft, 餐別: e.target.value })}
                    className="input-field text-sm font-bold"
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
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  用餐方式
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {MEAL_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setMealDraft({ ...mealDraft, 用餐方式: mode })}
                      className={`rounded-xl border-2 py-2 text-xs font-extrabold ${
                        mealDraft.用餐方式 === mode
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  餐點內容／菜單 *
                </label>
                <input
                  type="text"
                  required
                  value={mealDraft.餐點內容}
                  onChange={(e) => setMealDraft({ ...mealDraft, 餐點內容: e.target.value })}
                  placeholder="例：雪地薑母鴨火鍋、協作熱稀飯..."
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  食材清單／攜帶物資
                </label>
                <textarea
                  rows={2}
                  value={mealDraft.食材清單}
                  onChange={(e) => setMealDraft({ ...mealDraft, 食材清單: e.target.value })}
                  placeholder="例：冷凍肉片 600g、高麗菜半顆、烏龍麵 4 包..."
                  className="input-field text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    採買／攜帶人
                  </label>
                  <select
                    value={mealDraft.採買攜帶人ID}
                    onChange={(e) =>
                      setMealDraft({ ...mealDraft, 採買攜帶人ID: e.target.value })
                    }
                    className="input-field text-xs font-bold"
                  >
                    <option value="">— 無 —</option>
                    {members.map((m) => (
                      <option key={m.人員ID} value={m.人員ID}>
                        {m.姓名}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    攜帶車輛
                  </label>
                  <select
                    value={mealDraft.攜帶車輛ID}
                    onChange={(e) =>
                      setMealDraft({ ...mealDraft, 攜帶車輛ID: e.target.value })
                    }
                    className="input-field text-xs font-bold"
                  >
                    <option value="">— 無 —</option>
                    {vehicles.map((v) => (
                      <option key={v.車輛ID} value={v.車輛ID}>
                        [{v.色系標籤}] {v.車輛名稱}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    預估重量(g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={mealDraft.預估重量g || ''}
                    onChange={(e) =>
                      setMealDraft({
                        ...mealDraft,
                        預估重量g: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    placeholder="0"
                    className="input-field text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  備註（選填）
                </label>
                <input
                  type="text"
                  value={mealDraft.備註}
                  onChange={(e) => setMealDraft({ ...mealDraft, 備註: e.target.value })}
                  placeholder="例：起登前均分背負、需保冷箱..."
                  className="input-field text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">
                  儲存餐食
                </button>
                <button
                  type="button"
                  onClick={() => setMealModalOpen(false)}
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
