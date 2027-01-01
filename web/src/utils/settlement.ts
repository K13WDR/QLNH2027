import {
  CHARTER_DRIVER_ID,
  type Expense,
  type Member,
  type MemberOrderItem,
  type RepaymentRecord,
  type Vehicle,
} from '../types/schema';

export interface AutoCarExpense {
  id: string;
  vehicleId: string;
  vehicleName: string;
  colorTag: string;
  payerId: string;
  amount: number;
  participantIds: string[];
  perPerson: number;
}

export interface AutoOrderExpense {
  id: string;
  kind: '訂餐' | '租睡袋';
  memberId: string;
  payerId: string;
  amount: number;
  note: string;
}

export interface MemberSettlement {
  memberId: string;
  name: string;
  vehicleId: string;
  totalPaid: number;
  totalOwed: number;
  exactOwed: number;
  /** 扣除還款前之原始淨額（> 0 應收，< 0 應付） */
  originalNet: number;
  /** 已記錄還款（付款人已轉出） */
  repaidOut: number;
  /** 已記錄收款（收款人已收到） */
  repaidIn: number;
  /** 納入還款紀錄後的剩餘淨額（> 0 尚待收款，< 0 尚待付款） */
  net: number;
}

export interface TransferSuggestion {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
}

export interface SettlementResult {
  autoCarExpenses: AutoCarExpense[];
  autoOrderExpenses: AutoOrderExpense[];
  memberSummaries: MemberSettlement[];
  /** 納入已記錄還款後之剩餘轉帳建議 */
  transfers: TransferSuggestion[];
  totalExpenseAmount: number;
  totalCarFareAmount: number;
  totalOrderAmount: number;
  grandTotal: number;
  totalRepaidAmount: number;
  netChecksum: number; // 驗算總和，恆為 0
  warnings: string[];
}

export function parseSplitMemberIds(raw: string): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      list.push(trimmed);
    }
  }
  return list;
}

export function formatSplitMemberIds(ids: string[]): string {
  const unique = Array.from(new Set(ids.map((s) => s.trim()).filter(Boolean)));
  return unique.join(' , ');
}

function roundToExactTotal(
  entries: Array<{ id: string; exact: number }>,
  targetTotal: number,
): Map<string, number> {
  const result = new Map<string, number>();
  if (entries.length === 0) return result;

  const floors = entries.map((e) => {
    const floored = Math.floor(e.exact);
    return {
      id: e.id,
      floored,
      remainder: e.exact - floored,
    };
  });

  const floorSum = floors.reduce((sum, item) => sum + item.floored, 0);
  let diff = Math.round(targetTotal) - floorSum;

  if (diff > 0) {
    const sorted = [...floors].sort((a, b) =>
      b.remainder !== a.remainder ? b.remainder - a.remainder : a.id.localeCompare(b.id),
    );
    for (let i = 0; i < sorted.length && diff > 0; i++) {
      sorted[i].floored += 1;
      diff -= 1;
    }
  } else if (diff < 0) {
    const sorted = [...floors].sort((a, b) =>
      a.remainder !== b.remainder ? a.remainder - b.remainder : a.id.localeCompare(b.id),
    );
    for (let i = 0; i < sorted.length && diff < 0; i++) {
      sorted[i].floored -= 1;
      diff += 1;
    }
  }

  for (const item of floors) {
    result.set(item.id, item.floored);
  }
  return result;
}

/**
 * 計算整合車資、訂餐租睡袋與「同步還款紀錄」後的個人剩餘淨額總表與最少次數剩餘轉帳建議
 */
export function calculateSettlement(
  members: Member[],
  vehicles: Vehicle[],
  expenses: Expense[],
  repayments: RepaymentRecord[] = [],
  memberOrders: MemberOrderItem[] = [],
): SettlementResult {
  const memberMap = new Map<string, Member>();
  for (const m of members) {
    memberMap.set(m.人員ID, m);
  }

  const paidMap = new Map<string, number>();
  const exactOwedMap = new Map<string, number>();
  const repaidOutMap = new Map<string, number>();
  const repaidInMap = new Map<string, number>();
  for (const m of members) {
    paidMap.set(m.人員ID, 0);
    exactOwedMap.set(m.人員ID, 0);
    repaidOutMap.set(m.人員ID, 0);
    repaidInMap.set(m.人員ID, 0);
  }

  const warnings: string[] = [];
  const autoCarExpenses: AutoCarExpense[] = [];
  const autoOrderExpenses: AutoOrderExpense[] = [];
  let totalCarFareAmount = 0;
  let totalExpenseAmount = 0;
  let totalOrderAmount = 0;

  // 1. 自動整合每台車的油錢過路停車總計（支援「包車司機」並由指定隊員代付）
  for (const v of vehicles) {
    const fare = Math.round(Number(v.油錢過路停車總計) || 0);
    if (fare <= 0) continue;

    const passengers = members.filter((m) => m.搭乘車輛ID === v.車輛ID);
    const isCharter = v.主駕駛ID === CHARTER_DRIVER_ID;
    const payerId = isCharter ? (v.車資代付者ID || '') : (v.主駕駛ID || '');
    const hasValidPayer = Boolean(payerId && memberMap.has(payerId));

    if (!hasValidPayer) {
      warnings.push(
        isCharter
          ? `車輛「${v.車輛名稱}」為包車且有車資 $${fare.toLocaleString()}，尚未指定代付隊員，暫未計入分帳。`
          : `車輛「${v.車輛名稱}」有車資 $${fare.toLocaleString()}，但尚未指定有效主駕駛，暫未計入分帳。`,
      );
      continue;
    }
    if (passengers.length === 0) {
      warnings.push(
        `車輛「${v.車輛名稱}」有車資 $${fare.toLocaleString()}，但目前無搭乘人員，暫未計入分帳。`,
      );
      continue;
    }

    const participantIds = passengers.map((p) => p.人員ID);
    const share = fare / participantIds.length;

    paidMap.set(payerId, (paidMap.get(payerId) || 0) + fare);
    for (const pid of participantIds) {
      exactOwedMap.set(pid, (exactOwedMap.get(pid) || 0) + share);
    }

    totalCarFareAmount += fare;
    autoCarExpenses.push({
      id: `AUTO_CAR_${v.車輛ID}`,
      vehicleId: v.車輛ID,
      vehicleName: v.車輛名稱,
      colorTag: v.色系標籤,
      payerId,
      amount: fare,
      participantIds,
      perPerson: Math.round(share),
    });
  }

  // 2. 計算一般分帳明細
  for (const exp of expenses) {
    const amount = Math.round(Number(exp.金額) || 0);
    if (amount <= 0) continue;

    if (!exp.代付者ID || !memberMap.has(exp.代付者ID)) {
      warnings.push(`帳目「${exp.項目名稱}」的代付者不存在，暫未計入結算。`);
      continue;
    }

    let participants: string[];
    if (exp.分攤方式 === '指定分攤') {
      participants = parseSplitMemberIds(exp.指定分攤人員ID清單).filter((id) =>
        memberMap.has(id),
      );
    } else {
      participants = members.map((m) => m.人員ID);
    }

    if (participants.length === 0) {
      warnings.push(`帳目「${exp.項目名稱}」未指定任何有效分攤隊員，暫未計入結算。`);
      continue;
    }

    const share = amount / participants.length;
    paidMap.set(exp.代付者ID, (paidMap.get(exp.代付者ID) || 0) + amount);
    for (const pid of participants) {
      exactOwedMap.set(pid, (exactOwedMap.get(pid) || 0) + share);
    }
    totalExpenseAmount += amount;
  }

  // 2.5 自動整合餐食頁的「訂餐」與「租睡袋」費用（由指定付款人先付、該隊員應付）
  for (const ord of memberOrders) {
    if (!ord.人員ID || !memberMap.has(ord.人員ID)) continue;
    const ownerName = memberMap.get(ord.人員ID)?.姓名 || ord.人員ID;

    if (ord.是否訂餐) {
      const mealAmt = Math.round(Number(ord.訂餐金額) || 0);
      if (mealAmt > 0) {
        const payerId = ord.訂餐付款人ID || '';
        if (!payerId || !memberMap.has(payerId)) {
          warnings.push(`「${ownerName}」的訂餐金額 $${mealAmt.toLocaleString()} 尚未指定付款人，暫未計入分帳。`);
        } else {
          paidMap.set(payerId, (paidMap.get(payerId) || 0) + mealAmt);
          exactOwedMap.set(ord.人員ID, (exactOwedMap.get(ord.人員ID) || 0) + mealAmt);
          totalOrderAmount += mealAmt;
          autoOrderExpenses.push({
            id: `AUTO_ORDER_MEAL_${ord.人員ID}`,
            kind: '訂餐',
            memberId: ord.人員ID,
            payerId,
            amount: mealAmt,
            note: [ord.飲食習慣, ord.訂餐餐別備註].filter(Boolean).join(' · '),
          });
        }
      }
    }

    if (ord.是否租睡袋) {
      const bagAmt = Math.round(Number(ord.租睡袋金額) || 0);
      if (bagAmt > 0) {
        const payerId = ord.租睡袋付款人ID || '';
        if (!payerId || !memberMap.has(payerId)) {
          warnings.push(`「${ownerName}」的租睡袋金額 $${bagAmt.toLocaleString()} 尚未指定付款人，暫未計入分帳。`);
        } else {
          paidMap.set(payerId, (paidMap.get(payerId) || 0) + bagAmt);
          exactOwedMap.set(ord.人員ID, (exactOwedMap.get(ord.人員ID) || 0) + bagAmt);
          totalOrderAmount += bagAmt;
          autoOrderExpenses.push({
            id: `AUTO_ORDER_BAG_${ord.人員ID}`,
            kind: '租睡袋',
            memberId: ord.人員ID,
            payerId,
            amount: bagAmt,
            note: ord.租借晚數與備註 || '',
          });
        }
      }
    }
  }

  // 3. 納入同步還款紀錄（帳目變動後仍永久保留，並即時扣除剩餘應付）
  let totalRepaidAmount = 0;
  for (const rep of repayments) {
    const amt = Math.round(Number(rep.金額) || 0);
    if (amt <= 0) continue;
    if (!memberMap.has(rep.付款人ID) || !memberMap.has(rep.收款人ID)) continue;
    if (rep.付款人ID === rep.收款人ID) continue;

    repaidOutMap.set(rep.付款人ID, (repaidOutMap.get(rep.付款人ID) || 0) + amt);
    repaidInMap.set(rep.收款人ID, (repaidInMap.get(rep.收款人ID) || 0) + amt);
    totalRepaidAmount += amt;
  }

  const grandTotal = totalCarFareAmount + totalExpenseAmount + totalOrderAmount;

  const roundedOwedMap = roundToExactTotal(
    members.map((m) => ({
      id: m.人員ID,
      exact: exactOwedMap.get(m.人員ID) || 0,
    })),
    grandTotal,
  );

  const memberSummaries: MemberSettlement[] = members.map((m) => {
    const totalPaid = paidMap.get(m.人員ID) || 0;
    const totalOwed = roundedOwedMap.get(m.人員ID) || 0;
    const exactOwed = exactOwedMap.get(m.人員ID) || 0;
    const originalNet = totalPaid - totalOwed;
    const repaidOut = repaidOutMap.get(m.人員ID) || 0;
    const repaidIn = repaidInMap.get(m.人員ID) || 0;
    // 付款人轉出後負債減少 (+repaidOut)；收款人收到後應收減少 (-repaidIn)
    const net = originalNet + repaidOut - repaidIn;
    return {
      memberId: m.人員ID,
      name: m.姓名,
      vehicleId: m.搭乘車輛ID,
      totalPaid,
      totalOwed,
      exactOwed,
      originalNet,
      repaidOut,
      repaidIn,
      net,
    };
  });

  const netChecksum = memberSummaries.reduce((acc, row) => acc + row.net, 0);

  // 4. 貪婪配對演算法：計算剩餘最少筆數轉帳清單
  const creditors = memberSummaries
    .filter((s) => s.net > 0)
    .map((s) => ({ memberId: s.memberId, remaining: s.net }));
  const debtors = memberSummaries
    .filter((s) => s.net < 0)
    .map((s) => ({ memberId: s.memberId, remaining: -s.net }));

  const transfers: TransferSuggestion[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    let cIdx = 0;
    let dIdx = 0;
    let foundExact = false;

    for (let i = 0; i < debtors.length && !foundExact; i++) {
      for (let j = 0; j < creditors.length; j++) {
        if (debtors[i].remaining === creditors[j].remaining) {
          dIdx = i;
          cIdx = j;
          foundExact = true;
          break;
        }
      }
    }

    if (!foundExact) {
      creditors.sort((a, b) =>
        b.remaining !== a.remaining
          ? b.remaining - a.remaining
          : a.memberId.localeCompare(b.memberId),
      );
      debtors.sort((a, b) =>
        b.remaining !== a.remaining
          ? b.remaining - a.remaining
          : a.memberId.localeCompare(b.memberId),
      );
      cIdx = 0;
      dIdx = 0;
    }

    const creditor = creditors[cIdx];
    const debtor = debtors[dIdx];
    const amount = Math.min(creditor.remaining, debtor.remaining);

    if (amount > 0) {
      transfers.push({
        id: `${debtor.memberId}->${creditor.memberId}:${amount}`,
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amount,
      });
    }

    creditor.remaining -= amount;
    debtor.remaining -= amount;

    if (creditor.remaining <= 0) creditors.splice(cIdx, 1);
    if (debtor.remaining <= 0) debtors.splice(dIdx, 1);
  }

  return {
    autoCarExpenses,
    autoOrderExpenses,
    memberSummaries,
    transfers,
    totalExpenseAmount,
    totalCarFareAmount,
    totalOrderAmount,
    grandTotal,
    totalRepaidAmount,
    netChecksum,
    warnings,
  };
}
