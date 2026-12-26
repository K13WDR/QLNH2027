import type { AllSheetsData, SyncOperation } from '../types/schema';

export class GasApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'GasApiError';
  }
}

export interface GasGetResponse {
  ok: boolean;
  serverTime?: string;
  data?: AllSheetsData;
  error?: string;
  message?: string;
}

export interface GasPostResponse {
  ok: boolean;
  serverTime?: string;
  results?: Array<{
    opId: string;
    ok: boolean;
    action?: string;
    error?: string;
  }>;
  data?: AllSheetsData;
  error?: string;
  message?: string;
}

/**
 * 透過 GET 讀取 GAS 完整 7 張表
 */
export async function fetchAllSheetsFromGas(
  gasUrl: string,
  passcode: string,
): Promise<{ data: AllSheetsData; serverTime: string }> {
  const separator = gasUrl.includes('?') ? '&' : '?';
  const url = `${gasUrl}${separator}passcode=${encodeURIComponent(passcode)}&_ts=${Date.now()}`;

  const res = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new GasApiError('HTTP_ERROR', `伺服器回應異常 (${res.status})`);
  }

  const json = (await res.json()) as GasGetResponse;
  if (!json.ok) {
    throw new GasApiError(json.error || 'UNKNOWN', json.message || '讀取失敗');
  }

  if (!json.data) {
    throw new GasApiError('EMPTY_DATA', '試算表回傳資料為空');
  }

  return {
    data: json.data,
    serverTime: json.serverTime || new Date().toISOString(),
  };
}

/**
 * 透過 POST 批次送出列級／欄位級異動
 * 避坑規範：
 * - 必須使用 Content-Type: text/plain;charset=utf-8，避免瀏覽器觸發 CORS OPTIONS preflight 導致 GAS 報錯
 * - 必須加上 redirect: 'follow' 以跟隨 GAS 302 轉址
 */
export async function pushOperationsToGas(
  gasUrl: string,
  passcode: string,
  operations: SyncOperation[],
  includeSnapshot = true,
): Promise<GasPostResponse> {
  const body = JSON.stringify({
    passcode,
    includeSnapshot,
    operations,
  });

  const res = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body,
  });

  if (!res.ok) {
    throw new GasApiError('HTTP_ERROR', `同步寫入失敗 (${res.status})`);
  }

  const json = (await res.json()) as GasPostResponse;
  if (!json.ok) {
    throw new GasApiError(json.error || 'UNKNOWN', json.message || '同步寫入失敗');
  }

  return json;
}
