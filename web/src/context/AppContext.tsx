import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getSavedGasUrl,
  getSavedMyMemberId,
  getSavedPasscode,
  getSavedSettledTransfers,
  getSavedTheme,
  saveGasUrl,
  saveMyMemberId,
  savePasscode,
  saveSettledTransfers,
  saveTheme,
} from '../config';
import { createMockData } from '../constants/mockData';
import {
  clearAllIDBData,
  getMeta,
  loadAllSheetsFromIDB,
  loadSyncQueue,
  replaceSyncQueue,
  saveAllSheetsToIDB,
  saveSingleSheetToIDB,
  setMeta,
} from '../db/idb';
import { fetchAllSheetsFromGas, GasApiError, pushOperationsToGas } from '../services/api';
import {
  applyOperationLocally,
  generateOpId,
  mergeOperationIntoQueue,
  replayQueueOnSnapshot,
} from '../services/syncEngine';
import type {
  AllSheetsData,
  SyncAction,
  SyncOperation,
  WritableSheetName,
} from '../types/schema';

export type SyncState = 'idle' | 'syncing' | 'error';

interface AppContextValue {
  data: AllSheetsData;
  isLoading: boolean;
  isOnline: boolean;
  isMockMode: boolean;
  gasUrl: string;
  passcode: string;
  needsPasscode: boolean;
  syncQueue: SyncOperation[];
  syncState: SyncState;
  syncError: string | null;
  lastSyncedAt: string | null;
  myMemberId: string;
  theme: 'light' | 'dark';
  settledTransfers: Record<string, boolean>;
  toastMessage: string | null;

  // Actions
  mutateRecord: (
    sheet: WritableSheetName,
    op: SyncAction,
    keyValue: string,
    patch?: Record<string, unknown>,
  ) => void;
  syncNow: (overrideUrl?: string, overridePasscode?: string) => Promise<boolean>;
  configureBackend: (url: string, code: string) => Promise<boolean>;
  switchToMockMode: () => Promise<void>;
  resetMockData: () => Promise<void>;
  setMyMemberId: (memberId: string) => void;
  toggleTheme: () => void;
  toggleSettledTransfer: (transferId: string) => void;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const EMPTY_DATA: AllSheetsData = {
  行程資訊: [],
  車輛: [],
  人員: [],
  團體裝備: [],
  個人裝備目錄: [],
  個人裝備填寫: [],
  分帳明細: [],
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AllSheetsData>(EMPTY_DATA);
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [passcode, setPasscode] = useState<string>(() => getSavedPasscode());
  const [needsPasscode, setNeedsPasscode] = useState<boolean>(false);
  const [syncQueue, setSyncQueue] = useState<SyncOperation[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [myMemberId, setMyMemberIdState] = useState<string>(() => getSavedMyMemberId());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme());
  const [settledTransfers, setSettledTransfers] = useState<Record<string, boolean>>(() =>
    getSavedSettledTransfers(),
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isMockMode = !gasUrl;
  const dataRef = useRef(data);
  dataRef.current = data;
  const queueRef = useRef(syncQueue);
  queueRef.current = syncQueue;
  const syncingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2800);
  }, []);

  // 套用亮／暗模式到 html 根節點
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setMyMemberId = useCallback((memberId: string) => {
    setMyMemberIdState(memberId);
    saveMyMemberId(memberId);
  }, []);

  const toggleSettledTransfer = useCallback((transferId: string) => {
    setSettledTransfers((prev) => {
      const next = { ...prev, [transferId]: !prev[transferId] };
      saveSettledTransfers(next);
      return next;
    });
  }, []);

  /**
   * 與 GAS 雙向同步（先依序送出 syncQueue，再拉回最新試算表並重播同步期間新增的佇列）
   */
  const syncNow = useCallback(
    async (overrideUrl?: string, overridePasscode?: string): Promise<boolean> => {
      const targetUrl = (overrideUrl !== undefined ? overrideUrl : gasUrl).trim();
      const targetPasscode = (overridePasscode !== undefined ? overridePasscode : passcode).trim();

      // Mock 模式：直接模擬上線送出並清空佇列
      if (!targetUrl) {
        if (!navigator.onLine) {
          showToast('目前處於離線狀態，變更已安全暫存於本機');
          return false;
        }
        const pendingCount = queueRef.current.length;
        setSyncState('syncing');
        await new Promise((r) => setTimeout(r, 320));
        await replaceSyncQueue([]);
        setSyncQueue([]);
        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);
        await setMeta('lastSyncedAt', nowIso);
        setSyncState('idle');
        setSyncError(null);
        showToast(
          pendingCount > 0
            ? `展示模式：已模擬同步 ${pendingCount} 筆變更`
            : '展示模式：本機資料已是最新',
        );
        return true;
      }

      if (!targetPasscode) {
        setNeedsPasscode(true);
        return false;
      }

      if (!navigator.onLine) {
        setSyncError('目前離線中，待恢復連線後將自動同步');
        return false;
      }

      if (syncingRef.current) return false;
      syncingRef.current = true;
      setSyncState('syncing');
      setSyncError(null);

      try {
        const snapshotQueue = [...queueRef.current];
        let remoteData: AllSheetsData | null = null;
        let serverTime = new Date().toISOString();

        if (snapshotQueue.length > 0) {
          const postRes = await pushOperationsToGas(targetUrl, targetPasscode, snapshotQueue, true);
          serverTime = postRes.serverTime || serverTime;
          if (postRes.data) {
            remoteData = postRes.data;
          }

          // 移除已成功送出的 ops（保留同步期間使用者又新操作的 ops）
          const sentIds = new Set(snapshotQueue.map((o) => o.opId));
          const remaining = queueRef.current.filter((o) => !sentIds.has(o.opId));
          await replaceSyncQueue(remaining);
          setSyncQueue(remaining);
          queueRef.current = remaining;
        }

        if (!remoteData) {
          const getRes = await fetchAllSheetsFromGas(targetUrl, targetPasscode);
          remoteData = getRes.data;
          serverTime = getRes.serverTime;
        }

        // 若同步過程中又有新操作入列，重播至遠端快照上避免 UI 回跳
        const merged = replayQueueOnSnapshot(remoteData, queueRef.current);
        setData(merged);
        await saveAllSheetsToIDB(merged);
        setLastSyncedAt(serverTime);
        await setMeta('lastSyncedAt', serverTime);
        setNeedsPasscode(false);
        setSyncState('idle');
        setSyncError(null);

        if (snapshotQueue.length > 0) {
          showToast(`已同步 ${snapshotQueue.length} 筆異動並更新最新資料`);
        }
        return true;
      } catch (err) {
        if (err instanceof GasApiError && err.code === 'UNAUTHORIZED') {
          setNeedsPasscode(true);
          setSyncError('通關密語錯誤，請重新輸入');
        } else {
          const msg = err instanceof Error ? err.message : '同步失敗，請稍後再試';
          setSyncError(msg);
        }
        setSyncState('error');
        return false;
      } finally {
        syncingRef.current = false;
      }
    },
    [gasUrl, passcode, showToast],
  );

  // 初始化載入 IndexedDB（離線優先：立即顯示本機快取，再背景同步）
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const [cachedData, cachedQueue, cachedSyncAt] = await Promise.all([
          loadAllSheetsFromIDB(),
          loadSyncQueue(),
          getMeta<string>('lastSyncedAt'),
        ]);

        if (cancelled) return;

        setSyncQueue(cachedQueue);
        queueRef.current = cachedQueue;
        if (cachedSyncAt) setLastSyncedAt(cachedSyncAt);

        const initialUrl = getSavedGasUrl();
        const initialPass = getSavedPasscode();

        if (cachedData) {
          const hydrated = replayQueueOnSnapshot(cachedData, cachedQueue);
          setData(hydrated);
          if (!getSavedMyMemberId() && hydrated.人員.length > 0) {
            setMyMemberId(hydrated.人員[0].人員ID);
          }
          setIsLoading(false);
        } else if (!initialUrl) {
          // 尚未設定 GAS URL -> 自動載入 Mock 資料並寫入 IndexedDB
          const mock = createMockData();
          setData(mock);
          await saveAllSheetsToIDB(mock);
          if (!getSavedMyMemberId() && mock.人員.length > 0) {
            setMyMemberId(mock.人員[0].人員ID);
          }
          setIsLoading(false);
        } else {
          // 有設定 GAS URL 但本機尚無快取
          if (!initialPass) {
            setNeedsPasscode(true);
            setIsLoading(false);
            return;
          }
          setIsLoading(false);
        }

        // 若有 GAS URL 且線上，自動背景拉取／同步最新資料
        if (initialUrl) {
          if (!initialPass) {
            setNeedsPasscode(true);
          } else if (navigator.onLine) {
            void syncNow(initialUrl, initialPass);
          }
        }
      } catch (err) {
        console.error('IndexedDB boot error:', err);
        const fallback = createMockData();
        if (!cancelled) {
          setData(fallback);
          setIsLoading(false);
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 監聽瀏覽器連線／離線事件，恢復連線時自動送出待同步佇列
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      showToast('已恢復網路連線');
      if (gasUrl && passcode) {
        void syncNow();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      showToast('已切換為離線模式，變更將暫存本機');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [gasUrl, passcode, syncNow, showToast]);

  // 離線優先寫入核心：Optimistic UI + 寫入 IndexedDB + 入列 syncQueue（列級／欄位級更新）
  const mutateRecord = useCallback(
    (
      sheet: WritableSheetName,
      op: SyncAction,
      keyValue: string,
      patch?: Record<string, unknown>,
    ) => {
      const operation: SyncOperation = {
        opId: generateOpId(),
        sheet,
        op,
        keyValue,
        data: patch,
        createdAt: Date.now(),
      };

      // 1. 立即更新本機畫面狀態（Optimistic UI）
      const nextData = applyOperationLocally(dataRef.current, operation);
      dataRef.current = nextData;
      setData(nextData);

      // 2. 合併進入待同步佇列並持久化至 IndexedDB
      const nextQueue = mergeOperationIntoQueue(queueRef.current, operation);
      queueRef.current = nextQueue;
      setSyncQueue(nextQueue);

      void saveSingleSheetToIDB(sheet, nextData[sheet]);
      void replaceSyncQueue(nextQueue);
    },
    [],
  );

  // 設定 GAS URL 與通關密語並立即驗證連線
  const configureBackend = useCallback(
    async (url: string, code: string): Promise<boolean> => {
      const cleanUrl = url.trim();
      const cleanCode = code.trim();
      saveGasUrl(cleanUrl);
      savePasscode(cleanCode);
      setGasUrl(cleanUrl);
      setPasscode(cleanCode);

      if (!cleanUrl) {
        setNeedsPasscode(false);
        return true;
      }

      const ok = await syncNow(cleanUrl, cleanCode);
      if (ok) {
        setNeedsPasscode(false);
        showToast('已連線 Google 試算表並載入最新資料');
      }
      return ok;
    },
    [syncNow, showToast],
  );

  const switchToMockMode = useCallback(async () => {
    saveGasUrl('');
    setGasUrl('');
    setNeedsPasscode(false);
    setSyncError(null);
    const mock = createMockData();
    await clearAllIDBData();
    await saveAllSheetsToIDB(mock);
    setData(mock);
    setSyncQueue([]);
    queueRef.current = [];
    if (mock.人員.length > 0) setMyMemberId(mock.人員[0].人員ID);
    showToast('已切換至內建展示模式（Mock Data）');
  }, [setMyMemberId, showToast]);

  const resetMockData = useCallback(async () => {
    const mock = createMockData();
    await clearAllIDBData();
    await saveAllSheetsToIDB(mock);
    setData(mock);
    setSyncQueue([]);
    queueRef.current = [];
    if (mock.人員.length > 0) setMyMemberId(mock.人員[0].人員ID);
    showToast('已重置內建範例資料');
  }, [setMyMemberId, showToast]);

  return (
    <AppContext.Provider
      value={{
        data,
        isLoading,
        isOnline,
        isMockMode,
        gasUrl,
        passcode,
        needsPasscode,
        syncQueue,
        syncState,
        syncError,
        lastSyncedAt,
        myMemberId,
        theme,
        settledTransfers,
        toastMessage,
        mutateRecord,
        syncNow,
        configureBackend,
        switchToMockMode,
        resetMockData,
        setMyMemberId,
        toggleTheme,
        toggleSettledTransfer,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp 必須在 AppProvider 內使用');
  return ctx;
}
