import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  History,
  Image as ImageIcon,
  ImagePlus,
  Landmark,
  Loader2,
  Plus,
  Receipt,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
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
import {
  calculateSettlement,
  formatSplitMemberIds,
  parseSplitMemberIds,
  type TransferSuggestion,
} from '../../utils/settlement';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

const EXPENSE_CATEGORIES = ['伙食', '保險', '住宿', '公裝耗材', '交通接駁', '慶功宴', '入園雜支', '其他'];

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

  // 即時計算車資整合、訂餐租睡袋與同步還款扣除後之個人剩餘淨額總表與最少次數轉帳建議
  const settlement = useMemo(
    () => calculateSettlement(members, vehicles, expenses, repayments, memberOrders),
    [members, vehicles, expenses, repayments, memberOrders],
  );

  // 新增／編輯花費彈窗與收據照片
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDirty, setModalDirty] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [compressingReceipt, setCompressingReceipt] = useState(false);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [lightboxReceipt, setLightboxReceipt] = useState<string | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  // 自訂還款紀錄彈窗
  const [repayModalOpen, setRepayModalOpen] = useState(false);
  const [repayModalDirty, setRepayModalDirty] = useState(false);
  const [repayDraft, setRepayDraft] = useState<{
    付款人ID: string;
    收款人ID: string;
    金額: number | '';
    確認狀態: RepaymentStatus;
    備註: string;
  }>({
    付款人ID: '',
    收款人ID: '',
    金額: '',
    確認狀態: '待收款確認',
    備註: '',
  });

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
      if (img) {
        setLightboxReceipt(img);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '收據照片載入失敗');
    } finally {
      setLoadingReceiptId(null);
    }
  }

  function recordSuggestedRepayment(t: TransferSuggestion) {
    const fromName = members.find((m) => m.人員ID === t.fromMemberId)?.姓名 || t.fromMemberId;
    const toName = members.find((m) => m.人員ID === t.toMemberId)?.姓名 || t.toMemberId;
    if (
      !window.confirm(
        `確定要新增同步還款紀錄：\n${fromName} → ${toName} $${t.amount.toLocaleString()} 嗎？\n（送出後將扣除剩餘應付金額，未來新增帳目也會永久保留此筆紀錄）`,
      )
    ) {
      return;
    }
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
    showToast(
      initialStatus === '已確認'
        ? `已記錄並確認收款 $${t.amount.toLocaleString()}`
        : `已記錄轉帳 $${t.amount.toLocaleString()}（待收款人確認）`,
    );
  }

  function openCustomRepayModal() {
    setRepayModalDirty(false);
    const defaultFrom =
      settlement.transfers[0]?.fromMemberId || myMemberId || members[0]?.人員ID || '';
    const defaultTo =
      settlement.transfers[0]?.toMemberId ||
      members.find((m) => m.人員ID !== defaultFrom)?.人員ID ||
      '';
    setRepayDraft({
      付款人ID: defaultFrom,
      收款人ID: defaultTo,
      金額: settlement.transfers[0]?.amount || '',
      確認狀態: myMemberId && myMemberId === defaultTo ? '已確認' : '待收款確認',
      備註: '',
    });
    setRepayModalOpen(true);
  }

  function saveCustomRepayment(e: React.FormEvent) {
    e.preventDefault();
    const amt = Math.round(Number(repayDraft.金額) || 0);
    if (!repayDraft.付款人ID || !repayDraft.收款人ID || amt <= 0) return;
    if (repayDraft.付款人ID === repayDraft.收款人ID) {
      showToast('付款人與收款人不可為同一人');
      return;
    }
    const repId = generateUniqueId('REP', myMemberId);
    mutateRecord('還款紀錄', 'upsert', repId, {
      付款人ID: repayDraft.付款人ID,
      收款人ID: repayDraft.收款人ID,
      金額: amt,
      時間: new Date().toISOString(),
      確認狀態: repayDraft.確認狀態,
      備註: repayDraft.備註.trim(),
    });
    setRepayModalDirty(false);
    setRepayModalOpen(false);
    showToast(`已新增還款紀錄 $${amt.toLocaleString()}`);
  }

  function toggleRepaymentStatus(rep: RepaymentRecord) {
    const nextStatus: RepaymentStatus =
      rep.確認狀態 === '已確認' ? '待收款確認' : '已確認';
    mutateRecord('還款紀錄', 'patch', rep.還款ID, { 確認狀態: nextStatus });
    showToast(nextStatus === '已確認' ? '已標記確認收款' : '已改回待收款確認');
  }

  function deleteRepayment(rep: RepaymentRecord) {
    if (!window.confirm(`確定要刪除這筆 $${Number(rep.金額 || 0).toLocaleString()} 的還款紀錄嗎？`)) {
      return;
    }
    mutateRecord('還款紀錄', 'delete', rep.還款ID);
    showToast('已刪除還款紀錄並重算剩餘應付');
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
      showToast('已複製 LINE 轉帳總表（含收款帳號）！');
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
    // 編輯既有帳目時，若未更換或移除收據照片，絕不送出 LAZY_MEDIA_SENTINEL 覆蓋雲端原圖
    if (!editingId || draft.receiptModified) {
      payload.收據照片 = draft.收據照片 === LAZY_MEDIA_SENTINEL ? '' : draft.收據照片;
    }

    mutateRecord('分帳明細', editingId ? 'patch' : 'upsert', id, payload);

    setModalDirty(false);
    setModalOpen(false);
    showToast(editingId ? '已更新花費帳目' : '已新增一筆花費');
  }

  function deleteExpense(exp: Expense) {
    if (!window.confirm(`確定要刪除「${exp.項目名稱} ($${exp.金額})」嗎？`)) return;
    mutateRecord('分帳明細', 'delete', exp.帳目ID);
    showToast('已刪除帳目');
  }

  const sortedRepayments = useMemo(
    () =>
      [...repayments].sort((a, b) =>
        String(b.時間 || '').localeCompare(String(a.時間 || '')),
      ),
    [repayments],
  );
  const confirmedRepayCount = repayments.filter((r) => r.確認狀態 === '已確認').length;

  return (
    <div className="space-y-5">
      {/* 1. 總花費概覽（自動計算唯讀區） */}
      <section className="readonly-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              行程費用結算總覽
            </h2>
          </div>
          <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            自動計算唯讀
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">一般花費</div>
            <div className="text-base font-extrabold text-slate-900 dark:text-white">
              ${settlement.totalExpenseAmount.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">各車車資</div>
            <div className="text-base font-extrabold text-sky-700 dark:text-sky-300">
              ${settlement.totalCarFareAmount.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">訂餐租睡袋</div>
            <div className="text-base font-extrabold text-amber-800 dark:text-amber-300">
              ${settlement.totalOrderAmount.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900 dark:bg-sky-500 p-2.5 text-white dark:text-slate-950">
            <div className="text-xs font-bold opacity-80">行程總計</div>
            <div className="text-base font-extrabold">
              ${settlement.grandTotal.toLocaleString()}
            </div>
          </div>
        </div>

        {settlement.warnings.length > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-3 space-y-1">
            {settlement.warnings.map((w, idx) => (
              <div
                key={idx}
                className="flex items-start gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. 剩餘最少次數轉帳配對建議（自動扣除已同步還款紀錄） */}
      <section className="editable-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-900 dark:bg-slate-800 px-4 py-3 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Wallet className="h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <h3 className="text-sm font-extrabold">剩餘最少次數轉帳建議</h3>
              <div className="text-xs text-slate-300">
                已自動扣除同步還款 ${settlement.totalRepaidAmount.toLocaleString()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-extrabold">
              尚餘 {settlement.transfers.length} 筆
            </span>
            <button
              type="button"
              onClick={() => void copyLineTransfers()}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 active:scale-95"
              title="複製成 LINE 群組轉帳清單"
            >
              <Copy className="h-3.5 w-3.5" />
              複製總表
            </button>
          </div>
        </div>

        <div className="p-3.5 space-y-2.5">
          {settlement.transfers.length === 0 ? (
            <div className="py-6 text-center text-sm font-bold text-emerald-700 dark:text-emerald-400">
              ✓ 目前全員剩餘帳目已結清，無需再轉帳！
            </div>
          ) : (
            settlement.transfers.map((t) => {
              const receiver = members.find((m) => m.人員ID === t.toMemberId);
              const hasBank = Boolean(receiver?.銀行代碼 || receiver?.匯款帳號);
              return (
                <div
                  key={t.id}
                  className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2 transition-all"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <MemberBadge
                        memberId={t.fromMemberId}
                        members={members}
                        vehicles={vehicles}
                        size="md"
                      />
                      <ArrowRight className="h-4 w-4 text-slate-600 dark:text-slate-300 shrink-0" />
                      <MemberBadge
                        memberId={t.toMemberId}
                        members={members}
                        vehicles={vehicles}
                        size="md"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                      <span className="text-lg font-black tabular-nums text-slate-900 dark:text-white">
                        ${t.amount.toLocaleString()}
                      </span>

                      <button
                        type="button"
                        onClick={() => recordSuggestedRepayment(t)}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-emerald-700 bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-slate-950 transition-all active:scale-95"
                      >
                        <Check className="h-4 w-4 stroke-[3]" />
                        記錄已轉帳
                      </button>
                    </div>
                  </div>

                  {/* 收款人匯款帳號（一鍵複製，130% 放大字體時換行不截斷） */}
                  {hasBank && receiver && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-800 dark:text-slate-100 break-all">
                        <Landmark className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
                        {receiver.銀行代碼 ? `(${receiver.銀行代碼}) ` : ''}
                        {receiver.匯款帳號}
                      </span>
                      {receiver.匯款帳號 && (
                        <button
                          type="button"
                          onClick={() =>
                            void copyAccount(receiver.匯款帳號!, receiver.姓名)
                          }
                          className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-extrabold text-sky-800 dark:text-sky-300 active:scale-95"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          複製帳號
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 2.5 同步還款紀錄（寫入雲端「還款紀錄」表，日後新增或修改帳目仍完整保留） */}
      <section className="editable-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-sky-700 dark:text-sky-400" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                同步還款紀錄（{repayments.length} 筆 · 已確認 {confirmedRepayCount}）
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                跨裝置同步並納入剩餘應付，事後加減帳目也不會遺失
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCustomRepayModal}
            className="btn-secondary min-h-[48px] py-2 px-3 text-xs"
          >
            <Plus className="h-4 w-4" />
            記錄自訂還款
          </button>
        </div>

        <div className="p-3.5 space-y-2.5">
          {sortedRepayments.length === 0 ? (
            <div className="py-4 text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
              尚無還款紀錄；點上方轉帳建議的「記錄已轉帳」或右上「記錄自訂還款」即可建立同步憑證。
            </div>
          ) : (
            sortedRepayments.map((rep) => {
              const isConfirmed = rep.確認狀態 === '已確認';
              return (
                <article
                  key={rep.還款ID}
                  className={`rounded-2xl border-2 p-3 space-y-2 ${
                    isConfirmed
                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/20'
                      : 'border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <MemberBadge
                        memberId={rep.付款人ID}
                        members={members}
                        vehicles={vehicles}
                      />
                      <ArrowRight className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
                      <MemberBadge
                        memberId={rep.收款人ID}
                        members={members}
                        vehicles={vehicles}
                      />
                    </div>
                    <div className="text-base font-black tabular-nums text-slate-900 dark:text-white">
                      ${Number(rep.金額 || 0).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          isConfirmed
                            ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-slate-950'
                            : 'bg-amber-700 text-white dark:bg-amber-400 dark:text-slate-950'
                        }`}
                      >
                        {isConfirmed ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                        {rep.確認狀態}
                      </span>
                      <span className="font-semibold">{formatTaiwanDateTime(rep.時間)}</span>
                      {rep.備註 && <span className="break-words">· {rep.備註}</span>}
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto">
                      <button
                        type="button"
                        onClick={() => toggleRepaymentStatus(rep)}
                        className="inline-flex min-h-[48px] items-center gap-1 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 active:scale-95"
                      >
                        {isConfirmed ? '改待確認' : '確認收款'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRepayment(rep)}
                        className="icon-btn text-rose-700 dark:text-rose-400"
                        aria-label="刪除還款紀錄"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 3. 個人淨額總表（自動計算唯讀區，底部驗算淨額總和 = 0） */}
      <section className="readonly-surface overflow-hidden">
        <div className="border-b border-slate-300 dark:border-slate-700 px-4 py-3 flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            個人淨額總表（含車資）
          </h3>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
            正數收款 / 負數付款
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-200/60 dark:bg-slate-800/80 text-xs text-slate-600 dark:text-slate-300">
                <th className="py-2.5 pl-4 pr-2 text-left font-extrabold">隊員</th>
                <th className="px-2 py-2.5 text-right font-extrabold">總代付</th>
                <th className="px-2 py-2.5 text-right font-extrabold">總應攤</th>
                <th className="py-2.5 pl-2 pr-4 text-right font-extrabold">淨額</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white/80 dark:bg-slate-950/40">
              {settlement.memberSummaries.map((row) => (
                <tr key={row.memberId}>
                  <td className="py-2.5 pl-4 pr-2">
                    <MemberBadge
                      memberId={row.memberId}
                      members={members}
                      vehicles={vehicles}
                    />
                  </td>
                  <td className="px-2 py-2.5 text-right font-bold tabular-nums text-slate-800 dark:text-slate-200">
                    ${row.totalPaid.toLocaleString()}
                  </td>
                  <td className="px-2 py-2.5 text-right font-bold tabular-nums text-slate-600 dark:text-slate-300">
                    ${row.totalOwed.toLocaleString()}
                  </td>
                  <td
                    className={`py-2.5 pl-2 pr-4 text-right font-black tabular-nums ${
                      row.net > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.net < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div>
                      {row.net > 0
                        ? `+$${row.net.toLocaleString()}`
                        : row.net < 0
                          ? `-$${Math.abs(row.net).toLocaleString()}`
                          : '$0'}
                    </div>
                    {(row.repaidOut > 0 || row.repaidIn > 0) && (
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {row.repaidOut > 0 ? `已付$${row.repaidOut.toLocaleString()}` : ''}
                        {row.repaidOut > 0 && row.repaidIn > 0 ? ' ' : ''}
                        {row.repaidIn > 0 ? `已收$${row.repaidIn.toLocaleString()}` : ''}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 font-extrabold">
                <td className="py-2.5 pl-4 pr-2 text-xs text-slate-700 dark:text-slate-200">
                  總計 / 驗算
                </td>
                <td className="px-2 py-2.5 text-right text-xs tabular-nums text-slate-900 dark:text-white">
                  ${settlement.grandTotal.toLocaleString()}
                </td>
                <td className="px-2 py-2.5 text-right text-xs tabular-nums text-slate-900 dark:text-white">
                  ${settlement.grandTotal.toLocaleString()}
                </td>
                <td className="py-2.5 pl-2 pr-4 text-right text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    總和 ${settlement.netChecksum}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 4. 花費明細（含自動整合車資唯讀列 + 一般可編輯明細） */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-slate-700 dark:text-sky-400" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              分帳明細（{expenses.length + settlement.autoCarExpenses.length + settlement.autoOrderExpenses.length} 筆）
            </h3>
          </div>
          <button type="button" onClick={openNewExpense} className="btn-primary py-2 px-3.5 text-sm">
            <Plus className="h-4 w-4" />
            新增花費
          </button>
        </div>

        {/* 自動整合車資唯讀列 */}
        {settlement.autoCarExpenses.length > 0 && (
          <div className="space-y-2">
            {settlement.autoCarExpenses.map((carExp) => {
              const p = getCarPalette(carExp.colorTag);
              return (
                <div
                  key={carExp.id}
                  className={`rounded-2xl border-2 border-dashed p-3.5 space-y-2 ${p.cardBg} ${p.cardBorder}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/80 dark:bg-slate-900/80 px-2 py-0.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                          <Car className="h-3 w-3" />
                          自動整合車資（唯讀）
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {carExp.vehicleName} — 油錢過路停車
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-black tabular-nums text-slate-900 dark:text-white">
                        ${carExp.amount.toLocaleString()}
                      </div>
                      <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        約 ${carExp.perPerson}/人
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-bold text-slate-600 dark:text-slate-300">主駕代付：</span>
                    <MemberBadge memberId={carExp.payerId} members={members} vehicles={vehicles} />
                    <span className="font-bold text-slate-600 dark:text-slate-300 ml-1">
                      同車均分（{carExp.participantIds.length} 人）：
                    </span>
                    {carExp.participantIds.map((pid) => (
                      <MemberBadge key={pid} memberId={pid} members={members} vehicles={vehicles} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 自動整合訂餐與租睡袋唯讀列 */}
        {settlement.autoOrderExpenses.length > 0 && (
          <div className="space-y-2">
            {settlement.autoOrderExpenses.map((ordExp) => (
              <div
                key={ordExp.id}
                className="rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <span className="inline-flex items-center rounded-full bg-white/90 dark:bg-slate-900/80 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                      自動整合{ordExp.kind}（請至餐食頁修改）
                    </span>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {members.find((m) => m.人員ID === ordExp.memberId)?.姓名 || ordExp.memberId}{' '}
                      — {ordExp.kind}
                      {ordExp.note ? `（${ordExp.note}）` : ''}
                    </div>
                  </div>
                  <div className="text-base font-black tabular-nums text-slate-900 dark:text-white shrink-0">
                    ${ordExp.amount.toLocaleString()}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-bold text-slate-600 dark:text-slate-300">付款人代付：</span>
                  <MemberBadge memberId={ordExp.payerId} members={members} vehicles={vehicles} />
                  <span className="font-bold text-slate-600 dark:text-slate-300 ml-1">個人負擔：</span>
                  <MemberBadge memberId={ordExp.memberId} members={members} vehicles={vehicles} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 一般花費明細（可編輯刪除） */}
        <div className="space-y-2.5">
          {expenses.length === 0 ? (
            <div className="editable-surface p-6 text-center text-sm text-slate-500 dark:text-slate-600 dark:text-slate-300">
              尚未新增任何花費，點右上角「新增花費」開始記帳。
            </div>
          ) : (
            [...expenses].reverse().map((exp) => {
              const splitIds =
                exp.分攤方式 === '指定分攤'
                  ? parseSplitMemberIds(exp.指定分攤人員ID清單)
                  : members.map((m) => m.人員ID);
              const perPerson =
                splitIds.length > 0 ? Math.round((Number(exp.金額) || 0) / splitIds.length) : 0;

              return (
                <article key={exp.帳目ID} className="editable-surface p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-bold text-slate-600 dark:text-slate-300">
                          {exp.日期}
                        </span>
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                          {exp.費用類別 || '其他'}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-extrabold ${
                            exp.分攤方式 === '指定分攤'
                              ? 'bg-purple-100 text-purple-900 dark:bg-purple-900/60 dark:text-purple-200'
                              : 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-200'
                          }`}
                        >
                          {exp.分攤方式}
                        </span>
                      </div>
                      <h4 className="text-base font-extrabold text-slate-900 dark:text-white break-words">
                        {exp.項目名稱}
                      </h4>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-base font-black tabular-nums text-slate-900 dark:text-white">
                        ${(Number(exp.金額) || 0).toLocaleString()}
                      </div>
                      <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        約 ${perPerson.toLocaleString()}/人
                      </div>
                    </div>
                  </div>

                  {/* 編輯與刪除按鈕拉開安全間距並達 ≥ 48×48px */}
                  <div className="flex items-center justify-end gap-3 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openEditExpense(exp)}
                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 active:scale-95"
                      aria-label={`編輯${exp.項目名稱}`}
                    >
                      <Edit3 className="h-4 w-4" />
                      編輯
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp)}
                      className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-extrabold text-rose-800 dark:text-rose-200 active:scale-95"
                      aria-label={`刪除${exp.項目名稱}`}
                    >
                      <Trash2 className="h-4 w-4" />
                      刪除
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                    <span className="font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">代付：</span>
                    <MemberBadge memberId={exp.代付者ID} members={members} vehicles={vehicles} />
                    <span className="font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300 ml-1">
                      分攤：
                    </span>
                    {exp.分攤方式 === '全體均分' ? (
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        全體 {members.length} 人均分
                      </span>
                    ) : (
                      splitIds.map((pid) => (
                        <MemberBadge key={pid} memberId={pid} members={members} vehicles={vehicles} />
                      ))
                    )}
                  </div>

                  {exp.備註 && (
                    <div className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                      備註：{exp.備註}
                    </div>
                  )}

                  {exp.收據照片 && (() => {
                    const cachedImg =
                      exp.收據照片 === LAZY_MEDIA_SENTINEL
                        ? mediaCacheMap[`分帳明細::${exp.帳目ID}`]
                        : exp.收據照片;
                    const isLoadingThis = loadingReceiptId === exp.帳目ID;
                    return (
                      <button
                        type="button"
                        disabled={isLoadingThis}
                        onClick={() => void handleOpenReceiptLightbox(exp)}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 text-xs font-extrabold text-sky-800 dark:text-sky-300 active:scale-95 disabled:opacity-60"
                      >
                        {isLoadingThis ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>載入收據中...</span>
                          </>
                        ) : cachedImg ? (
                          <>
                            <img
                              src={cachedImg}
                              alt="收據縮圖"
                              className="h-9 w-9 rounded-lg object-cover"
                            />
                            <span>檢視收據照片（離線已存）</span>
                          </>
                        ) : (
                          <>
                            <ImageIcon className="h-4 w-4" />
                            <span>點擊載入收據（載入後離線可看）</span>
                          </>
                        )}
                      </button>
                    );
                  })()}
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 新增／編輯花費 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        isDirty={modalDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {editingId ? '編輯花費帳目' : '新增花費'}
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
            onSubmit={saveExpense}
            onChange={() => setModalDirty(true)}
            className="mt-4 space-y-3.5"
          >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    日期
                  </label>
                  <input
                    type="date"
                    required
                    value={draft.日期}
                    onChange={(e) => setDraft({ ...draft, 日期: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    費用類別
                  </label>
                  <select
                    value={draft.費用類別}
                    onChange={(e) => setDraft({ ...draft, 費用類別: e.target.value })}
                    className="input-field text-sm"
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
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  項目名稱 *
                </label>
                <input
                  type="text"
                  required
                  value={draft.項目名稱}
                  onChange={(e) => setDraft({ ...draft, 項目名稱: e.target.value })}
                  placeholder="例：團體晚餐火鍋食材、高山瓦斯..."
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    金額（台幣元）*
                  </label>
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
                    className="input-field font-extrabold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    代付者 *
                  </label>
                  <select
                    required
                    value={draft.代付者ID}
                    onChange={(e) => setDraft({ ...draft, 代付者ID: e.target.value })}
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

              {/* 分攤方式切換 */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  分攤方式
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['全體均分', '指定分攤'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setDraft({ ...draft, 分攤方式: method })}
                      className={`rounded-xl border-2 py-2.5 text-sm font-extrabold transition-all ${
                        draft.分攤方式 === method
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {/* 指定分攤隊員多選 */}
              {draft.分攤方式 === '指定分攤' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      勾選參與分攤的隊員（已選 {draft.selectedParticipantIds.length} 人）
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          selectedParticipantIds:
                            draft.selectedParticipantIds.length === members.length
                              ? []
                              : members.map((m) => m.人員ID),
                        })
                      }
                      className="text-xs font-bold text-sky-600 dark:text-sky-400"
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
                          className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-xs font-extrabold transition-all ${
                            checked
                              ? 'border-sky-600 bg-sky-50 text-sky-900 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-200'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-sky-600 bg-sky-600 text-white'
                                : 'border-slate-400'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span className="truncate">{m.姓名}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  備註（選填）
                </label>
                <input
                  type="text"
                  value={draft.備註}
                  onChange={(e) => setDraft({ ...draft, 備註: e.target.value })}
                  placeholder="補充說明、收據資訊..."
                  className="input-field text-sm"
                />
              </div>

              {/* 收據照片上傳（選填，自動壓縮存表） */}
              <div className="space-y-2">
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickReceipt}
                  className="hidden"
                />
                {draft.收據照片 ? (
                  <div className="rounded-xl border-2 border-sky-300 dark:border-sky-700 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-2">
                    {draft.收據照片 === LAZY_MEDIA_SENTINEL ? (
                      <div className="py-3 text-center text-xs font-bold text-slate-700 dark:text-slate-200">
                        雲端已附收據照片（未修改時會保留原圖）
                      </div>
                    ) : (
                      <img
                        src={draft.收據照片}
                        alt="收據預覽"
                        className="max-h-40 w-full rounded-lg object-contain"
                      />
                    )}
                    <div className="flex justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => receiptInputRef.current?.click()}
                        className="min-h-[44px] px-2 text-xs font-extrabold text-sky-700 dark:text-sky-400"
                      >
                        更換收據照片
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft({ ...draft, 收據照片: '', receiptModified: true });
                          setModalDirty(true);
                        }}
                        className="min-h-[44px] px-2 text-xs font-extrabold text-rose-700 dark:text-rose-400"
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
                    className="btn-secondary w-full py-2 text-xs"
                  >
                    {compressingReceipt ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        壓縮收據中...
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                        附加收據／發票照片（選填，離線可看）
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" disabled={compressingReceipt} className="btn-primary flex-1">
                  儲存花費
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

      {/* 自訂還款紀錄 Modal（支援部分還款與跨裝置同步） */}
      <ModalPortal
        isOpen={repayModalOpen}
        onClose={() => setRepayModalOpen(false)}
        isDirty={repayModalDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              記錄還款（雲端同步）
            </h3>
            <button
              type="button"
              onClick={() => setRepayModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={saveCustomRepayment}
            onChange={() => setRepayModalDirty(true)}
            className="mt-4 space-y-3.5"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  付款人 *
                </label>
                <select
                  required
                  value={repayDraft.付款人ID}
                  onChange={(e) => setRepayDraft({ ...repayDraft, 付款人ID: e.target.value })}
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
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  收款人 *
                </label>
                <select
                  required
                  value={repayDraft.收款人ID}
                  onChange={(e) => setRepayDraft({ ...repayDraft, 收款人ID: e.target.value })}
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
                  還款金額（元）*
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  inputMode="numeric"
                  value={repayDraft.金額}
                  onChange={(e) =>
                    setRepayDraft({
                      ...repayDraft,
                      金額: e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }
                  placeholder="0"
                  className="input-field font-extrabold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  確認狀態
                </label>
                <select
                  value={repayDraft.確認狀態}
                  onChange={(e) =>
                    setRepayDraft({
                      ...repayDraft,
                      確認狀態: e.target.value as RepaymentStatus,
                    })
                  }
                  className="input-field text-sm font-bold"
                >
                  <option value="待收款確認">待收款確認</option>
                  <option value="已確認">已確認</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                備註（選填，例如帳號後五碼）
              </label>
              <input
                type="text"
                value={repayDraft.備註}
                onChange={(e) => setRepayDraft({ ...repayDraft, 備註: e.target.value })}
                placeholder="例：轉帳後五碼 12345"
                className="input-field text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="btn-primary flex-1">
                儲存還款紀錄
              </button>
              <button
                type="button"
                onClick={() => setRepayModalOpen(false)}
                className="btn-secondary"
              >
                取消
              </button>
            </div>
          </form>
        </div>
      </ModalPortal>

      {/* 收據全螢幕預覽燈箱（透過 Portal 並支援安卓返回鍵） */}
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
              style={{ top: 'calc(0.75rem + env(safe-area-inset-top))' }}
              className="fixed right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/25 text-white"
              aria-label="關閉收據預覽"
            >
              <X className="h-6 w-6" />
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
