import type { Member, TripInfo } from '../types/schema';

/**
 * 方案 A：個人 4 位數 PIN 保護的敏感欄位清單（只鎖寫入，不鎖緊急讀取）
 */
export const SENSITIVE_MEMBER_FIELDS = [
  '手機',
  '緊急聯絡人',
  '緊急聯絡人關係',
  '緊急連絡人手機',
  '銀行代碼',
  '匯款帳號',
  '血型同意分享',
  '血型',
  '藥物過敏',
  '慢性病史',
] as const;

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test((pin || '').trim());
}

/**
 * 判斷本次隊員編輯是否修改到任一敏感欄位（未改敏感欄位，例如僅改車次或備註，不需輸入 PIN）
 */
export function hasSensitiveMemberChanges(
  existing: Member | undefined,
  next: Partial<Member>,
): boolean {
  if (!existing) return false;
  for (const field of SENSITIVE_MEMBER_FIELDS) {
    if (!(field in next)) continue;
    const prevVal = existing[field];
    const nextVal = next[field];
    if (field === '血型同意分享') {
      if (Boolean(prevVal) !== Boolean(nextVal)) return true;
    } else {
      if (String(prevVal ?? '').trim() !== String(nextVal ?? '').trim()) return true;
    }
  }
  return false;
}

/**
 * 領隊管理權限檢查：若尚未指定「領隊ID」則全員皆可操作；指定後僅該領隊身分可操作關鍵全隊設定
 */
export function canPerformLeaderAction(
  trip: TripInfo | undefined,
  myMemberId: string,
): boolean {
  const leaderId = (trip?.領隊ID || '').trim();
  if (!leaderId) return true;
  return Boolean(myMemberId) && myMemberId === leaderId;
}

/**
 * 取得行程設定的個資自動清除天數（預設 30 天；0 表示停用）
 */
export function getEffectivePurgeDays(trip: TripInfo | undefined): number {
  if (trip?.個資清除天數 === undefined || trip?.個資清除天數 === null) return 30;
  const n = Number(trip.個資清除天數);
  if (isNaN(n) || n < 0) return 30;
  return Math.floor(n);
}
