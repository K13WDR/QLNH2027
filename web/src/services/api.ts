import type { AllSheetsData, SyncOperation } from '../types/schema';

export class GasApiError extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.name = 'GasApiError';
  }
}

export interface GasCheckResponse {
  ok: boolean;
  checkOnly?: boolean;
  lastUpdated?: string;
  serverTime?: string;
  error?: string;
  message?: string;
}

export interface GasGetResponse {
  ok: boolean;
  lastUpdated?: string;
  serverTime?: string;
  data?: AllSheetsData;
  error?: string;
  message?: string;
}

export interface GasOpResult {
  opId: string;
  ok: boolean;
  action?: string;
  error?: string;
  message?: string;
  sheet?: string;
  keyValue?: string;
  deduplicated?: boolean;
}

export interface GasPostResponse {
  ok: boolean;
  lastUpdated?: string;
  serverTime?: string;
  results?: GasOpResult[];
  data?: AllSheetsData;
  error?: string;
  message?: string;
}

const DEFAULT_TIMEOUT_MS = 18000;
const MAX_RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 帶逾時（18 秒）與指數退避重試（最多 2 次）的 fetch 包裝器。
 * - 重試期間 POST 帶入相同 opId，後端以 CacheService 冪等去重，絕不重複寫入或重複推播。
 * - 遇到 4xx / UNAUTHORIZED / PASSCODE_NOT_CONFIGURED 不重試。
 */
async function fetchJsonWithRetry<T extends { ok: boolean; error?: string; message?: string }>(
  url: string,
  init: RequestInit,
  options?: { timeoutMs?: number; maxRetries?: number },
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options?.maxRetries ?? MAX_RETRIES;

  let lastErr: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (!res.ok) {
        const retryable = res.status >= 500 || res.status === 429 || res.status === 408;
        throw new GasApiError('HTTP_ERROR', `伺服器回應異常 (${res.status})`, retryable);
      }

      const json = (await res.json()) as T;
      if (!json.ok) {
        const code = json.error || 'UNKNOWN';
        const nonRetryable =
          code === 'UNAUTHORIZED' ||
          code === 'PASSCODE_NOT_CONFIGURED' ||
          code === 'BAD_REQUEST';
        throw new GasApiError(code, json.message || '伺服器處理失敗', !nonRetryable);
      }

      return json;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        lastErr = new GasApiError('TIMEOUT', '連線逾時（超過 18 秒），請確認山區訊號後重試', true);
      } else if (err instanceof GasApiError) {
        lastErr = err;
        if (!err.retryable) throw err;
      } else {
        lastErr = new GasApiError(
          'NETWORK_ERROR',
          err instanceof Error ? `網路連線失敗：${err.message}` : '網路連線失敗',
          true,
        );
      }

      if (attempt < maxRetries) {
        const backoff = Math.round(1200 * Math.pow(2, attempt) + Math.random() * 400);
        await sleep(backoff);
      }
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new GasApiError('NETWORK_ERROR', '連線失敗，請稍後重試');
}

/**
 * 極輕量變更檢查（?checkOnly=1，回應不到 100 bytes）
 */
export async function checkGasLastUpdated(
  gasUrl: string,
  passcode: string,
): Promise<{ lastUpdated: string; serverTime: string }> {
  const separator = gasUrl.includes('?') ? '&' : '?';
  const url = `${gasUrl}${separator}passcode=${encodeURIComponent(passcode)}&checkOnly=1&_ts=${Date.now()}`;

  const json = await fetchJsonWithRetry<GasCheckResponse>(
    url,
    { method: 'GET', redirect: 'follow' },
    { timeoutMs: 15000, maxRetries: 1 },
  );

  return {
    lastUpdated: json.lastUpdated || '',
    serverTime: json.serverTime || new Date().toISOString(),
  };
}

export interface GasMediaResponse {
  ok: boolean;
  sheet?: string;
  keyValue?: string;
  media?: string;
  serverTime?: string;
  error?: string;
  message?: string;
}

/**
 * 單張照片懶載入（點開才抓取並寫入本機 IndexedDB mediaCache，離線後仍可看）
 */
export async function fetchMediaFromGas(
  gasUrl: string,
  passcode: string,
  sheet: '留言板' | '分帳明細',
  keyValue: string,
): Promise<string> {
  const separator = gasUrl.includes('?') ? '&' : '?';
  const url = `${gasUrl}${separator}passcode=${encodeURIComponent(passcode)}&action=media&sheet=${encodeURIComponent(sheet)}&keyValue=${encodeURIComponent(keyValue)}&_ts=${Date.now()}`;

  const json = await fetchJsonWithRetry<GasMediaResponse>(
    url,
    { method: 'GET', redirect: 'follow' },
    { timeoutMs: 20000, maxRetries: 2 },
  );

  return json.media || '';
}

/**
 * 透過 GET 讀取 GAS 完整試算表資料
 */
export async function fetchAllSheetsFromGas(
  gasUrl: string,
  passcode: string,
  options?: { omitMedia?: boolean },
): Promise<{ data: AllSheetsData; serverTime: string; lastUpdated: string }> {
  const separator = gasUrl.includes('?') ? '&' : '?';
  const mediaParam = options?.omitMedia ? '&omitMedia=1' : '';
  const url = `${gasUrl}${separator}passcode=${encodeURIComponent(passcode)}${mediaParam}&_ts=${Date.now()}`;

  const json = await fetchJsonWithRetry<GasGetResponse>(
    url,
    { method: 'GET', redirect: 'follow' },
    { timeoutMs: 20000, maxRetries: 2 },
  );

  if (!json.data) {
    throw new GasApiError('EMPTY_DATA', '試算表回傳資料為空');
  }

  return {
    data: json.data,
    serverTime: json.serverTime || new Date().toISOString(),
    lastUpdated: json.lastUpdated || '',
  };
}

/**
 * 透過 POST 批次送出列級／欄位級異動
 * 避坑規範：
 * - 必須使用 Content-Type: text/plain;charset=utf-8，避免瀏覽器觸發 CORS OPTIONS preflight
 * - 必須加上 redirect: 'follow' 以跟隨 GAS 302 轉址
 */
export async function pushOperationsToGas(
  gasUrl: string,
  passcode: string,
  operations: SyncOperation[],
  includeSnapshot = true,
  omitMedia = false,
): Promise<GasPostResponse> {
  // 只傳送 GAS 需要的欄位（剔除前端本地 lastError/errorCode）
  const cleanOps = operations.map((o) => ({
    opId: o.opId,
    sheet: o.sheet,
    op: o.op,
    keyValue: o.keyValue,
    data: o.data,
    createdAt: o.createdAt,
  }));

  const body = JSON.stringify({
    passcode,
    includeSnapshot,
    omitMedia,
    operations: cleanOps,
  });

  return fetchJsonWithRetry<GasPostResponse>(
    gasUrl,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      redirect: 'follow',
      body,
    },
    { timeoutMs: 20000, maxRetries: 2 },
  );
}
