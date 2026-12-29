import type { AllSheetsData, SyncOperation, WritableSheetName } from '../types/schema';
import { PRIMARY_KEYS } from '../types/schema';

export function generateOpId(): string {
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 將新操作合併入現有 syncQueue：
 * - 同一張表 + 同一主鍵的連續 patch / upsert 會合併欄位（只保留最新異動欄位，不影響未改動欄位）
 * - 若新操作為 delete，會覆蓋掉先前的 patch / upsert
 * - 維持操作間的先後順序
 */
export function mergeOperationIntoQueue(
  queue: SyncOperation[],
  incoming: SyncOperation,
): SyncOperation[] {
  const next = [...queue];
  const existingIdx = next.findIndex(
    (item) => item.sheet === incoming.sheet && item.keyValue === incoming.keyValue,
  );

  if (existingIdx === -1) {
    next.push(incoming);
    return next;
  }

  const prev = next[existingIdx];

  if (incoming.op === 'delete') {
    next[existingIdx] = incoming;
    return next;
  }

  if (prev.op === 'delete') {
    // 刪除後又同主鍵重建
    next[existingIdx] = {
      ...incoming,
      op: 'upsert',
    };
    return next;
  }

  // 兩筆皆為 patch / upsert：欄位級合併，絕不覆蓋未觸及的欄位
  const mergedOp = prev.op === 'upsert' || incoming.op === 'upsert' ? 'upsert' : 'patch';
  next[existingIdx] = {
    opId: incoming.opId,
    sheet: incoming.sheet,
    op: mergedOp,
    keyValue: incoming.keyValue,
    data: {
      ...(prev.data || {}),
      ...(incoming.data || {}),
    },
    createdAt: incoming.createdAt,
  };

  return next;
}

function sanitizeLocalData(
  sheet: WritableSheetName,
  rawData: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!rawData) return {};
  if (sheet !== '人員') return rawData;

  const cleaned: Record<string, unknown> = { ...rawData };
  const newPin = typeof cleaned._newPin === 'string' ? cleaned._newPin.trim() : '';
  const clearPin = Boolean(cleaned._clearPin);

  delete cleaned._verifyPin;
  delete cleaned._newPin;
  delete cleaned._clearPin;
  delete cleaned['個人PIN雜湊'];

  if (clearPin) {
    cleaned['已設PIN'] = false;
  } else if (/^\d{4}$/.test(newPin)) {
    cleaned['已設PIN'] = true;
  }
  return cleaned;
}

/**
 * 將單筆操作即時套用到本機記憶體資料（Optimistic UI）
 */
export function applyOperationLocally(
  current: AllSheetsData,
  op: SyncOperation,
): AllSheetsData {
  const sheet = op.sheet as WritableSheetName;
  const pkField = PRIMARY_KEYS[sheet];
  const rows = [...(current[sheet] as unknown as Record<string, unknown>[])];
  const idx = rows.findIndex((r) => String(r[pkField] ?? '').trim() === op.keyValue);
  const safeData = sanitizeLocalData(sheet, op.data);

  if (op.op === 'delete') {
    if (idx !== -1) {
      rows.splice(idx, 1);
    }
  } else if (idx !== -1) {
    rows[idx] = {
      ...rows[idx],
      ...safeData,
      [pkField]: op.keyValue,
    };
  } else {
    rows.push({
      ...safeData,
      [pkField]: op.keyValue,
    });
  }

  return {
    ...current,
    [sheet]: rows,
  };
}

/**
 * 將尚未送出（仍在佇列中）的本機異動重播覆蓋至伺服器快照上，
 * 避免同步或重整時遺失剛輸入的欄位。
 */
export function replayQueueOnSnapshot(
  snapshot: AllSheetsData,
  pendingOps: SyncOperation[],
): AllSheetsData {
  return pendingOps.reduce((acc, op) => applyOperationLocally(acc, op), snapshot);
}
