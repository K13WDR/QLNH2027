import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, ImagePlus, Loader2, X } from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import {
  LAZY_MEDIA_SENTINEL,
  type Expense,
  type RepaymentRecord,
  type RepaymentStatus,
  type SplitMethod,
} from '../../types/schema';
import { formatTaiwanDateTime, getTaiwanTodayString } from '../../utils/date';
import { buildLineTransferSummary } from '../../utils/exportHelpers';
import { generateUniqueId } from '../../utils/id';
import { compressImageForSheet } from '../../utils/imageCompress';
import { buildShortNameMap } from '../../utils/memberName';
import {
  calculateSettlement,
  formatSplitMemberIds,
  parseSplitMemberIds,
  type TransferSuggestion,
} from '../../utils/settlement';
import { InfoButton } from '../common/InfoButton';
import { ModalPortal } from '../common/ModalPortal';

const EXPENSE_CATEGORIES = [
  '伙食',
  '保險',
  '住宿',
  '公裝耗材',
  '交通接駁',
  '慶功宴',
  '入園雜支',
  '其他',
];

export function SplitBillTab() {
  const {
    data,
    myMemberId,
    mediaCacheMap,
    loadMedia,
    mutateRecord,
    showToast,
  } = useApp();

  const members = data.人員;
  const vehicles = data.車輛;
  const expenses = data.分帳明細;
  const repayments = data.還款紀錄;
  const memberOrders = data.訂餐租借;

  const settlement = useMemo(
    () => calculateSettlement(members, vehicles, expenses, repayments, memberOrders),
    [members, vehicles, expenses, repayments, memberOrders],
  );

  // 省略括號職稱，若同名則自動保留完整名稱
  const shortNameMap = useMemo(() => buildShortNameMap(members), [members]);
  const shortName = (memberId: string): string =>
    shortNameMap.get(memberId) ||
    members.find((m) => m.人員ID === memberId)?.姓名 ||
    '未指派';

  // 新增／編輯花費彈窗與收據照片
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDirty, setModalDirty] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [compressingReceipt, setCompressingReceipt] = useState(false);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [lightboxReceipt, setLightboxReceipt] = useState<string | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const [draft, setDraft] = useState<{
    日期: string;
    代付者ID: string;
    項目名稱: string;
    費用類別: string;
    金額: number | '';
    分攤方式: SplitMethod;
    selectedParticipantIds: string[];
    備註: string;
    收據照片: string;
    receiptModified: boolean;
  }>({
    日期: getTaiwanTodayString(),
    代付者ID: '',
    項目名稱: '',
    費用類別: '伙食',
    金額: '',
    分攤方式: '全體均分',
    selectedParticipantIds: [],
    備註: '',
    收據照片: '',
    receiptModified: false,
  });

  function openNewExpense() {
    setModalDirty(false);
    setEditingId(null);
    setDraft({
      日期: getTaiwanTodayString(),
      代付者ID: myMemberId || members[0]?.人員ID || '',
      項目名稱: '',
      費用類別: '伙食',
      金額: '',
      分攤方式: '全體均分',
      selectedParticipantIds: members.map((m) => m.人員ID),
      備註: '',
      收據照片: '',
      receiptModified: false,
    });
    setModalOpen(true);
  }

  function openEditExpense(exp: Expense) {
    setModalDirty(false);
    setEditingId(exp.帳目ID);
    const parsedIds =
      exp.分攤方式 === '指定分攤'
        ? parseSplitMemberIds(exp.指定分攤人員ID清單)
        : members.map((m) => m.人員ID);
    const cachedReceipt = mediaCacheMap[`分帳明細::${exp.帳目ID}`];
    const resolvedReceipt =
      exp.收據照片 === LAZY_MEDIA_SENTINEL
        ? cachedReceipt || LAZY_MEDIA_SENTINEL
        : exp.收據照片 || '';
    setDraft({
      日期: exp.日期 || getTaiwanTodayString(),
      代付者ID: exp.代付者ID,
      項目名稱: exp.項目名稱,
      費用類別: exp.費用類別 || '其他',
      金額: Number(exp.金額) || 0,
      分攤方式: exp.分攤方式 === '指定分攤' ? '指定分攤' : '全體均分',
      selectedParticipantIds: parsedIds,
      備註: exp.備註,
      收據照片: resolvedReceipt,
      receiptModified: false,
    });
    setModalOpen(true);
  }

  async function handlePickReceipt(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingReceipt(true);
    try {
      const res = await compressImageForSheet(file);
      setDraft((prev) => ({ ...prev, 收據照片: res.dataUrl, receiptModified: true }));
      setModalDirty(true);
      showToast(`已壓縮收據照片（約 ${res.sizeKB}KB）`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '收據照片處理失敗');
    } finally {
      setCompressingReceipt(false);
    }
  }

  async function handleOpenReceiptLightbox(exp: Expense) {
    const raw = exp.收據照片;
    if (!raw) return;
    if (raw !== LAZY_MEDIA_SENTINEL) {
      setLightboxReceipt(raw);
      return;
    }
    const cached = mediaCacheMap[`分帳明細::${exp.帳目ID}`];
    if (cached) {
      setLightboxReceipt(cached);
      return;
    }
    setLoadingReceiptId(exp.帳目ID);
    try {
      const img = await loadMedia('分帳明細', exp.帳目ID, raw);
      if (img) setLightboxReceipt(img);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '收據照片載入失敗');
    } finally {
      setLoadingReceiptId(null);
    }
  }

  async function copyLineTransfers() {
    const text = buildLineTransferSummary(
      settlement,
      members,
      vehicles,
      data.行程資訊[0]?.行程名稱,
    );
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製轉帳清單給隊友');
    } catch {
      showToast('瀏覽器不支援自動複製');
    }
  }

  async function copyAccount(accountText: string, ownerName: string) {
    try {
      await navigator.clipboard.writeText(accountText);
      showToast(`已複製 ${ownerName} 的匯款帳號`);
    } catch {
      showToast('無法自動複製帳號');
    }
  }

  function markTransferPaid(t: TransferSuggestion) {
    const repId = generateUniqueId('REP', myMemberId);
    const initialStatus: RepaymentStatus =
      myMemberId && myMemberId === t.toMemberId ? '已確認' : '待收款確認';
    mutateRecord('還款紀錄', 'upsert', repId, {
      付款人ID: t.fromMemberId,
      收款人ID: t.toMemberId,
      金額: t.amount,
      時間: new Date().toISOString(),
      確認狀態: initialStatus,
      備註: '',
    });
    showToast(`已記錄 ${shortName(t.fromMemberId)} 轉給 ${shortName(t.toMemberId)} $${t.amount.toLocaleString()}`);
  }

  function toggleRepaymentConfirm(rep: RepaymentRecord) {
    const nextStatus: RepaymentStatus =
      rep.確認狀態 === '已確認' ? '待收款確認' : '已確認';
    mutateRecord('還款紀錄', 'patch', rep.還款ID, { 確認狀態: nextStatus });
    showToast(nextStatus === '已確認' ? '已標記確認收款' : '已改回待收款確認');
  }

  function removeRepayment(rep: RepaymentRecord) {
    if (
      !window.confirm(
        `確定要取消 ${shortName(rep.付款人ID)} 轉給 ${shortName(rep.收款人ID)} $${Number(rep.金額 || 0).toLocaleString()} 的已轉紀錄嗎？`,
      )
    ) {
      return;
    }
    mutateRecord('還款紀錄', 'delete', rep.還款ID);
    showToast('已取消該筆轉帳紀錄');
  }

  function toggleParticipant(memberId: string) {
    setDraft((prev) => {
      const exists = prev.selectedParticipantIds.includes(memberId);
      return {
        ...prev,
        selectedParticipantIds: exists
          ? prev.selectedParticipantIds.filter((id) => id !== memberId)
          : [...prev.selectedParticipantIds, memberId],
      };
    });
    setModalDirty(true);
  }

  function saveExpense(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Math.round(Number(draft.金額) || 0);
    if (!draft.項目名稱.trim() || numericAmount <= 0 || !draft.代付者ID) return;

    if (draft.分攤方式 === '指定分攤' && draft.selectedParticipantIds.length === 0) {
      showToast('指定分攤請至少勾選一位隊員');
      return;
    }

    const id = editingId || generateUniqueId('E', myMemberId);
    const splitListStr =
      draft.分攤方式 === '指定分攤'
        ? formatSplitMemberIds(draft.selectedParticipantIds)
        : '';

    const payload: Record<string, unknown> = {
      日期: draft.日期,
      代付者ID: draft.代付者ID,
      項目名稱: draft.項目名稱.trim(),
      費用類別: draft.費用類別,
      金額: numericAmount,
      分攤方式: draft.分攤方式,
      指定分攤人員ID清單: splitListStr,
      備註: draft.備註.trim(),
    };
    if (!editingId || draft.receiptModified) {
      payload.收據照片 = draft.收據照片 === LAZY_MEDIA_SENTINEL ? '' : draft.收據照片;
    }

    mutateRecord('分帳明細', editingId ? 'patch' : 'upsert', id, payload);
    setModalDirty(false);
    setModalOpen(false);
    showToast(editingId ? '已更新花費' : '已新增花費');
  }

  function deleteExpense(exp: Expense) {
    if (!window.confirm(`確定要刪除「${exp.項目名稱}（$${exp.金額}）」嗎？`)) return;
    mutateRecord('分帳明細', 'delete', exp.帳目ID);
    setModalDirty(false);
    setModalOpen(false);
    showToast('已刪除花費');
  }

  const sortedRepayments = useMemo(
    () =>
      [...repayments].sort((a, b) =>
        String(b.時間 || '').localeCompare(String(a.時間 || '')),
      ),
    [repayments],
  );

  // 依日期由新到舊分組，同日維持後記的在前
  const expensesByDate = useMemo(() => {
    const groups = new Map<string, Expense[]>();
    for (const exp of [...expenses].reverse()) {
      const key = exp.日期 || '未填日期';
      groups.set(key, [...(groups.get(key) || []), exp]);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [expenses]);

  function carDot(memberId: string) {
    const carId = members.find((m) => m.人員ID === memberId)?.搭乘車輛ID;
    const tag = vehicles.find((v) => v.車輛ID === carId)?.色系標籤;
    return (
      <span
        aria-hidden="true"
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: getCarPalette(tag).swatchHex }}
      />
    );
  }

  const pendingTransferCount = settlement.transfers.length;
  const transferSubtitle =
    pendingTransferCount === 0
      ? sortedRepayments.length > 0
        ? '全部轉完了'
        : '目前沒有需要轉帳的項目'
      : `還有 ${pendingTransferCount} 筆沒轉`;

  return (
    <div className="space-y-5">
      {/* 1. 全隊總花費 */}
      <section className="flex items-end justify-between gap-4 px-1 pt-1">
        <div className="min-w-0">
          <h2 className="ui-sub">全隊總花費</h2>
          <div className="mt-[2px] ui-kpi">
            ${settlement.grandTotal.toLocaleString()}
          </div>
          <div className="mt-[2px] ui-sub tabular-nums">
            含車資 ${settlement.totalCarFareAmount.toLocaleString()}
            {settlement.totalOrderAmount > 0
              ? `、訂餐租睡袋 $${settlement.totalOrderAmount.toLocaleString()}`
              : ''}
          </div>
        </div>
        <button type="button" onClick={openNewExpense} className="ui-btn-primary shrink-0 px-4">
          新增花費
        </button>
      </section>

      {/* 資料異常警示直接顯示，絕不藏在 ⓘ 裡 */}
      {settlement.warnings.length > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border-2 border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 p-4 text-sm font-normal leading-[1.55] text-amber-950 dark:text-amber-200"
        >
          {settlement.warnings.map((w, idx) => (
            <p key={idx}>{w}</p>
          ))}
        </div>
      )}

      {/* 2. 建議轉帳（含已同步之已轉紀錄） */}
      <section>
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <div className="flex items-center">
              <h3 className="ui-title">建議轉帳</h3>
              <InfoButton
                title="建議轉帳"
                description="系統會先算出每個人該收或該付多少，再配對付款人和收款人，盡量減少轉帳次數。新增或修改花費後，建議會重新計算，已記錄的還款仍會保留。勾選「已轉」會同步給隊友，並從剩餘應付扣除。"
              />
            </div>
            <p className="mt-[2px] ui-sub">{transferSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void copyLineTransfers()}
            className="ui-btn-text -mr-2 shrink-0"
          >
            複製給隊友
          </button>
        </div>

        <div className="ui-card ui-divider">
          {pendingTransferCount === 0 && sortedRepayments.length === 0 ? (
            <p className="p-4 ui-body text-slate-600 dark:text-slate-400">
              帳都結清了，沒有人需要轉帳。
            </p>
          ) : (
            <>
              {settlement.transfers.map((t) => {
                const receiver = members.find((m) => m.人員ID === t.toMemberId);
                const fromLabel = shortName(t.fromMemberId);
                const toLabel = shortName(t.toMemberId);
                return (
                  <div key={t.id} className="px-4 pt-3 pb-1">
                    <div
                      role="group"
                      aria-label={`${fromLabel}轉給${toLabel} ${t.amount} 元`}
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap items-center ui-item">
                        <span className="inline-flex items-center gap-2">
                          {carDot(t.fromMemberId)}
                          <span>{fromLabel}</span>
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="mx-2 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                        />
                        <span className="inline-flex items-center gap-2">
                          {carDot(t.toMemberId)}
                          <span>{toLabel}</span>
                        </span>
                      </div>
                      <span className="shrink-0 ui-amount">
                        ${t.amount.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      {receiver?.匯款帳號 ? (
                        <button
                          type="button"
                          onClick={() => void copyAccount(receiver.匯款帳號!, receiver.姓名)}
                          className="min-h-[48px] min-w-0 break-all text-left ui-sub tabular-nums"
                          aria-label={`複製${receiver.姓名}的匯款帳號`}
                        >
                          {receiver.銀行代碼 ? `${receiver.銀行代碼} ` : ''}
                          {receiver.匯款帳號}{' '}
                          <span className="whitespace-nowrap font-semibold text-sky-700 dark:text-sky-400">
                            複製
                          </span>
                        </button>
                      ) : (
                        <span className="ui-sub py-3">還沒填匯款帳號</span>
                      )}

                      <button
                        type="button"
                        onClick={() => markTransferPaid(t)}
                        aria-pressed={false}
                        aria-label={`標記${fromLabel}轉給${toLabel} ${t.amount} 元為已轉`}
                        className="-mr-2 inline-flex min-h-[48px] shrink-0 items-center gap-2 px-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-5 w-5 items-center justify-center rounded border border-slate-500 dark:border-slate-400"
                        />
                        <span>已轉</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* 已記錄的同步還款紀錄（點「已轉」可取消，點狀態可確認收款） */}
              {sortedRepayments.map((rep) => {
                const fromLabel = shortName(rep.付款人ID);
                const toLabel = shortName(rep.收款人ID);
                const amt = Math.round(Number(rep.金額) || 0);
                const confirmed = rep.確認狀態 === '已確認';
                return (
                  <div
                    key={rep.還款ID}
                    className="bg-slate-50/70 dark:bg-slate-950/30 px-4 pt-3 pb-1"
                  >
                    <div
                      role="group"
                      aria-label={`${fromLabel}轉給${toLabel} ${amt} 元，已轉`}
                      className="flex items-center justify-between gap-3"
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap items-center ui-item text-slate-600 dark:text-slate-400">
                        <span className="inline-flex items-center gap-2">
                          {carDot(rep.付款人ID)}
                          <span>{fromLabel}</span>
                        </span>
                        <ArrowRight
                          aria-hidden="true"
                          className="mx-2 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                        />
                        <span className="inline-flex items-center gap-2">
                          {carDot(rep.收款人ID)}
                          <span>{toLabel}</span>
                        </span>
                      </div>
                      <span className="shrink-0 ui-amount text-slate-500 dark:text-slate-400 line-through">
                        ${amt.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleRepaymentConfirm(rep)}
                        className="min-h-[48px] min-w-0 text-left ui-sub"
                      >
                        <span>{formatTaiwanDateTime(rep.時間)}</span>
                        <span> · </span>
                        <span className="font-semibold text-sky-700 dark:text-sky-400">
                          {confirmed ? '收款已確認' : '點此確認收款'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => removeRepayment(rep)}
                        aria-pressed={true}
                        aria-label={`取消${fromLabel}轉給${toLabel} ${amt} 元的已轉紀錄`}
                        className="-mr-2 inline-flex min-h-[48px] shrink-0 items-center gap-2 px-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-5 w-5 items-center justify-center rounded border border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950"
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        <span>已轉</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </section>

      {/* 3. 每人收付 */}
      <section>
        <div className="mb-1.5 flex items-center px-1">
          <h3 className="ui-title">每人收付</h3>
          <InfoButton
            title="每人收付"
            description="先付是你已經代墊的錢，該付是你應分攤的錢，兩者相減就是結算金額。車資與訂餐租睡袋費用也包含在內。"
          />
        </div>

        <div className="ui-card px-4">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-normal text-slate-600 dark:text-slate-400">
                <th className="py-3 text-left font-normal">隊員</th>
                <th className="py-3 text-right font-normal">先付</th>
                <th className="py-3 text-right font-normal">該付</th>
                <th className="py-3 text-right font-normal">結算</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {settlement.memberSummaries.map((row) => (
                <tr key={row.memberId} className="text-slate-600 dark:text-slate-400">
                  <td className="py-3 text-slate-900 dark:text-slate-50">
                    <span className="flex items-center gap-2">
                      {carDot(row.memberId)}
                      <span>{shortName(row.memberId)}</span>
                    </span>
                  </td>
                  <td className="py-3 text-right">{row.totalPaid.toLocaleString()}</td>
                  <td className="py-3 text-right">{row.totalOwed.toLocaleString()}</td>
                  <td className="py-3 text-right font-bold whitespace-nowrap text-slate-900 dark:text-slate-50">
                    {row.net === 0
                      ? '結清'
                      : `${row.net > 0 ? '收' : '付'} ${Math.abs(row.net).toLocaleString()}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {settlement.netChecksum !== 0 && (
            <p
              role="alert"
              className="border-t border-slate-200 dark:border-slate-800 py-3 text-sm font-semibold text-rose-700 dark:text-rose-400"
            >
              收付相差 ${settlement.netChecksum}，請檢查帳目。
            </p>
          )}
        </div>
      </section>

      {/* 4. 花費明細（依日期由新到舊，點擊整筆編輯，車資與訂餐租睡袋各自獨立一組） */}
      <section>
        <h3 className="mb-1.5 px-1 ui-title">花費明細</h3>

        <div className="ui-card">
          {expenses.length === 0 &&
            settlement.autoCarExpenses.length === 0 &&
            settlement.autoOrderExpenses.length === 0 && (
              <p className="p-4 ui-body text-slate-600 dark:text-slate-400">還沒有任何花費。</p>
            )}

          {expensesByDate.map(([date, items]) => (
            <div
              key={date}
              className="border-b border-slate-200 last:border-b-0 dark:border-slate-800"
            >
              <div className="px-4 pt-3 ui-sub tabular-nums">
                {date.replace(/^\d{4}-0?(\d+)-0?(\d+)$/, '$1 月 $2 日')}
              </div>

              {items.map((exp) => {
                const isAll = exp.分攤方式 !== '指定分攤';
                const splitIds = isAll
                  ? members.map((m) => m.人員ID)
                  : parseSplitMemberIds(exp.指定分攤人員ID清單);
                const amount = Number(exp.金額) || 0;
                const perPerson = splitIds.length > 0 ? Math.round(amount / splitIds.length) : 0;
                const cachedImg =
                  exp.收據照片 === LAZY_MEDIA_SENTINEL
                    ? mediaCacheMap[`分帳明細::${exp.帳目ID}`]
                    : exp.收據照片;
                const isLoadingReceipt = loadingReceiptId === exp.帳目ID;

                return (
                  <div key={exp.帳目ID}>
                    <button
                      type="button"
                      onClick={() => openEditExpense(exp)}
                      aria-label={`編輯${exp.項目名稱}`}
                      className="flex min-h-[56px] w-full items-start justify-between gap-4 px-4 py-3 text-left active:bg-slate-50 dark:active:bg-slate-800/70 transition-colors"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block ui-item break-words">{exp.項目名稱}</span>
                        <span className="mt-[2px] block ui-sub">
                          {exp.費用類別 || '其他'}，{shortName(exp.代付者ID)}先付，
                          {isAll ? '全隊均分' : `${splitIds.map(shortName).join('、')}分攤`}
                        </span>
                        {exp.備註 && (
                          <span className="mt-[2px] block ui-sub break-words">{exp.備註}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="block ui-amount">${amount.toLocaleString()}</span>
                        <span className="mt-[2px] block ui-sub">
                          每人 {perPerson.toLocaleString()}
                        </span>
                      </span>
                    </button>

                    {exp.收據照片 && (
                      <div className="px-4 pb-2">
                        <button
                          type="button"
                          disabled={isLoadingReceipt}
                          onClick={() => void handleOpenReceiptLightbox(exp)}
                          className="ui-btn-text -ml-2"
                        >
                          {isLoadingReceipt ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              <span>載入收據中</span>
                            </>
                          ) : cachedImg ? (
                            <>
                              <img
                                src={cachedImg}
                                alt=""
                                className="h-8 w-8 rounded object-cover"
                              />
                              <span>看收據</span>
                            </>
                          ) : (
                            <span>載入收據</span>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          {settlement.autoCarExpenses.length > 0 && (
            <div
              className={
                settlement.autoOrderExpenses.length > 0
                  ? 'border-b border-slate-200 dark:border-slate-800'
                  : ''
              }
            >
              <div className="flex items-center px-4 pt-3">
                <span className="ui-sub">車資（到人車頁修改）</span>
                <InfoButton
                  title="車資"
                  description="車資由同車的人平均分攤，並算成主駕先付。要修改金額，請到人車頁。"
                />
              </div>
              {settlement.autoCarExpenses.map((carExp) => (
                <div
                  key={carExp.id}
                  className="flex items-start justify-between gap-4 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 ui-item">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: getCarPalette(carExp.colorTag).swatchHex }}
                      />
                      <span className="break-words">{carExp.vehicleName}</span>
                    </div>
                    <div className="mt-[2px] ui-sub">
                      {shortName(carExp.payerId)}先付，
                      {carExp.participantIds.map(shortName).join('、')}分攤
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="ui-amount">${carExp.amount.toLocaleString()}</div>
                    <div className="mt-[2px] ui-sub">
                      每人 {carExp.perPerson.toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {settlement.autoOrderExpenses.length > 0 && (
            <div>
              <div className="flex items-center px-4 pt-3">
                <span className="ui-sub">訂餐與租睡袋（到餐食頁修改）</span>
                <InfoButton
                  title="訂餐與租睡袋"
                  description="餐食頁中填寫的訂餐與租睡袋價錢，會直接計入該隊員應付金額，並記成指定付款人先付。要修改金額或付款人，請到餐食頁。"
                />
              </div>
              {settlement.autoOrderExpenses.map((ordExp) => (
                <div
                  key={ordExp.id}
                  className="flex items-start justify-between gap-4 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 ui-item">
                      {carDot(ordExp.memberId)}
                      <span>
                        {shortName(ordExp.memberId)} · {ordExp.kind}
                      </span>
                    </div>
                    <div className="mt-[2px] ui-sub">
                      {shortName(ordExp.payerId)}先付，{shortName(ordExp.memberId)}負擔
                      {ordExp.note ? ` · ${ordExp.note}` : ''}
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="ui-amount">${ordExp.amount.toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 新增／編輯花費視窗（透過 Portal 渲染並支援返回鍵與未儲存確認） */}
      <ModalPortal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        isDirty={modalDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">{editingId ? '編輯花費' : '新增花費'}</h3>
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
            onSubmit={saveExpense}
            onChange={() => setModalDirty(true)}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">日期</label>
                <input
                  type="date"
                  required
                  value={draft.日期}
                  onChange={(e) => setDraft({ ...draft, 日期: e.target.value })}
                  className="ui-input"
                />
              </div>
              <div>
                <label className="ui-label mb-1">類別</label>
                <select
                  value={draft.費用類別}
                  onChange={(e) => setDraft({ ...draft, 費用類別: e.target.value })}
                  className="ui-input"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="ui-label mb-1">項目名稱</label>
              <input
                type="text"
                required
                value={draft.項目名稱}
                onChange={(e) => setDraft({ ...draft, 項目名稱: e.target.value })}
                placeholder="例如：團體晚餐食材、高山瓦斯"
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="ui-label mb-1">金額（元）</label>
                <input
                  type="number"
                  required
                  min={1}
                  inputMode="numeric"
                  value={draft.金額}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      金額: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  placeholder="0"
                  className="ui-input font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="ui-label mb-1">先付的人</label>
                <select
                  required
                  value={draft.代付者ID}
                  onChange={(e) => setDraft({ ...draft, 代付者ID: e.target.value })}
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
              <label className="ui-label mb-1">分攤方式</label>
              <div className="grid grid-cols-2 gap-2">
                {(['全體均分', '指定分攤'] as const).map((method) => {
                  const selected = draft.分攤方式 === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, 分攤方式: method });
                        setModalDirty(true);
                      }}
                      className={`min-h-[48px] rounded-lg px-3 text-sm font-semibold transition-colors ${
                        selected
                          ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                          : 'border border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {method}
                    </button>
                  );
                })}
              </div>
            </div>

            {draft.分攤方式 === '指定分攤' && (
              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="ui-sub">
                    選擇分攤隊員（已選 {draft.selectedParticipantIds.length} 人）
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft({
                        ...draft,
                        selectedParticipantIds:
                          draft.selectedParticipantIds.length === members.length
                            ? []
                            : members.map((m) => m.人員ID),
                      });
                      setModalDirty(true);
                    }}
                    className="ui-btn-text -mr-2"
                  >
                    {draft.selectedParticipantIds.length === members.length ? '全取消' : '全選'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {members.map((m) => {
                    const checked = draft.selectedParticipantIds.includes(m.人員ID);
                    return (
                      <button
                        key={m.人員ID}
                        type="button"
                        onClick={() => toggleParticipant(m.人員ID)}
                        aria-pressed={checked}
                        className={`flex min-h-[48px] items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold transition-colors ${
                          checked
                            ? 'border-2 border-slate-900 bg-slate-100 text-slate-900 dark:border-sky-400 dark:bg-sky-950/50 dark:text-slate-50'
                            : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                              : 'border-slate-400 dark:border-slate-500'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <span className="truncate">{shortName(m.人員ID)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="ui-label mb-1">備註（選填）</label>
              <input
                type="text"
                value={draft.備註}
                onChange={(e) => setDraft({ ...draft, 備註: e.target.value })}
                placeholder="補充說明或店家名稱"
                className="ui-input"
              />
            </div>

            {/* 收據照片 */}
            <div className="space-y-2">
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickReceipt}
                className="hidden"
              />
              {draft.收據照片 ? (
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  {draft.收據照片 === LAZY_MEDIA_SENTINEL ? (
                    <p className="ui-sub">已附雲端收據照片，未更換時會保留原圖。</p>
                  ) : (
                    <img
                      src={draft.收據照片}
                      alt="收據預覽"
                      className="max-h-40 w-full rounded-lg object-contain bg-slate-100 dark:bg-slate-950"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => receiptInputRef.current?.click()}
                      className="ui-btn-text -ml-2"
                    >
                      更換收據照片
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({ ...draft, 收據照片: '', receiptModified: true });
                        setModalDirty(true);
                      }}
                      className="ui-btn-danger-text -mr-2"
                    >
                      移除照片
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={compressingReceipt}
                  onClick={() => receiptInputRef.current?.click()}
                  className="ui-btn-secondary w-full"
                >
                  {compressingReceipt ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>壓縮收據中</span>
                    </>
                  ) : (
                    <>
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <span>附加收據照片（選填）</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={compressingReceipt}
                className="ui-btn-primary flex-1"
              >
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

            {/* 刪除固定放在編輯視窗最下方並保留二次確認 */}
            {editingId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = expenses.find((x) => x.帳目ID === editingId);
                    if (target) deleteExpense(target);
                  }}
                  className="ui-btn-danger-text w-full"
                >
                  刪除這筆花費
                </button>
              </div>
            )}
          </form>
        </div>
      </ModalPortal>

      {/* 收據全螢幕預覽燈箱 */}
      <ModalPortal
        isOpen={Boolean(lightboxReceipt)}
        onClose={() => setLightboxReceipt(null)}
        variant="lightbox"
      >
        {lightboxReceipt && (
          <>
            <button
              type="button"
              onClick={() => setLightboxReceipt(null)}
              style={{ top: 'calc(12px + env(safe-area-inset-top))' }}
              className="fixed right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white"
              aria-label="關閉收據預覽"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
            <img
              src={lightboxReceipt}
              alt="收據放大預覽"
              className="max-h-[82dvh] max-w-full rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </>
        )}
      </ModalPortal>
    </div>
  );
}
