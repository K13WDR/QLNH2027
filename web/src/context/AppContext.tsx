import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getSavedGasUrl,
  getSavedMyMemberId,
  getSavedNotificationsEnabled,
  getSavedPasscode,
  getSavedReadMessageIds,
  getSavedRememberIdentity,
  getSavedSettledTransfers,
  getSavedTheme,
  saveGasUrl,
  saveMyMemberId,
  saveNotificationsEnabled,
  savePasscode,
  saveReadMessageIds,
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
  BoardMessage,
  SyncAction,
  SyncOperation,
  WritableSheetName,
} from '../types/schema';
import {
  getNotificationSupportStatus,
  requestNotificationPermission,
  showLocalNotification,
  updateAppBadge,
  type NotificationSupportStatus,
} from '../utils/notifications';

export type SyncState = 'idle' | 'syncing' | 'error';

export interface IncomingBoardBanner {
  id: string;
  authorName: string;
  category: string;
  content: string;
  count: number;
}

interface AppContextValue {
  data: AllSheetsData;
  isLoading: boolean;
  isOnline: boolean;
  isMockMode: boolean;
  gasUrl: string;
  passcode: string;
  needsPasscode: boolean;
  needsIdentity: boolean;
  rememberIdentity: boolean;
  syncQueue: SyncOperation[];
  syncState: SyncState;
  syncError: string | null;
  lastSyncedAt: string | null;
  myMemberId: string;
  theme: 'light' | 'dark';
  settledTransfers: Record<string, boolean>;
  toastMessage: string | null;

  // 留言板與通知
  unreadBoardCount: number;
  notificationStatus: NotificationSupportStatus;
  notificationsEnabled: boolean;
  incomingBanner: IncomingBoardBanner | null;

  // Actions
  mutateRecord: (
    sheet: WritableSheetName,
    op: SyncAction,
    keyValue: string,
    patch?: Record<string, unknown>,
  ) => void;
  syncNow: (
    overrideUrl?: string,
    overridePasscode?: string,
    options?: { silent?: boolean },
  ) => Promise<boolean>;
  configureBackend: (url: string, code: string) => Promise<boolean>;
  switchToMockMode: () => Promise<void>;
  resetMockData: () => Promise<void>;
  setMyMemberId: (memberId: string, remember?: boolean) => void;
  dismissIdentityPrompt: () => void;
  openIdentityPicker: () => void;
  toggleTheme: () => void;
  toggleSettledTransfer: (transferId: string) => void;
  showToast: (msg: string) => void;
  markBoardRead: () => void;
  enableNotifications: () => Promise<boolean>;
  disableNotifications: () => void;
  sendTestNotification: () => Promise<void>;
  dismissIncomingBanner: () => void;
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
  留言板: [],
  行程記錄: [],
};

function normalizeAllSheets(raw: Partial<AllSheetsData> | null | undefined): AllSheetsData {
  return {
    行程資訊: Array.isArray(raw?.行程資訊) ? raw.行程資訊 : [],
    車輛: Array.isArray(raw?.車輛) ? raw.車輛 : [],
    人員: Array.isArray(raw?.人員) ? raw.人員 : [],
    團體裝備: Array.isArray(raw?.團體裝備) ? raw.團體裝備 : [],
    個人裝備目錄: Array.isArray(raw?.個人裝備目錄) ? raw.個人裝備目錄 : [],
    個人裝備填寫: Array.isArray(raw?.個人裝備填寫) ? raw.個人裝備填寫 : [],
    分帳明細: Array.isArray(raw?.分帳明細) ? raw.分帳明細 : [],
    留言板: Array.isArray(raw?.留言板) ? raw.留言板 : [],
    行程記錄: Array.isArray(raw?.行程記錄) ? raw.行程記錄 : [],
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AllSheetsData>(EMPTY_DATA);
  const [isLoading, setIsLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [passcode, setPasscode] = useState<string>(() => getSavedPasscode());
  const [needsPasscode, setNeedsPasscode] = useState<boolean>(false);
  const [myMemberId, setMyMemberIdState] = useState<string>(() => getSavedMyMemberId());
  const [rememberIdentity, setRememberIdentity] = useState<boolean>(() =>
    getSavedRememberIdentity(),
  );
  const [identityDismissed, setIdentityDismissed] = useState<boolean>(false);
  const [forceIdentityOpen, setForceIdentityOpen] = useState<boolean>(false);

  const [syncQueue, setSyncQueue] = useState<SyncOperation[]>([]);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme());
  const [settledTransfers, setSettledTransfers] = useState<Record<string, boolean>>(() =>
    getSavedSettledTransfers(),
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // 留言板已讀與手機通知狀態
  const [readMessageIds, setReadMessageIds] = useState<string[]>(() => getSavedReadMessageIds());
  const [notificationStatus, setNotificationStatus] = useState<NotificationSupportStatus>(() =>
    getNotificationSupportStatus(),
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    () => getSavedNotificationsEnabled() && getNotificationSupportStatus() === 'granted',
  );
  const [incomingBanner, setIncomingBanner] = useState<IncomingBoardBanner | null>(null);

  const isMockMode = !gasUrl;
  const dataRef = useRef(data);
  dataRef.current = data;
  const queueRef = useRef(syncQueue);
  queueRef.current = syncQueue;
  const myMemberIdRef = useRef(myMemberId);
  myMemberIdRef.current = myMemberId;
  const notificationsEnabledRef = useRef(notificationsEnabled);
  notificationsEnabledRef.current = notificationsEnabled;
  const knownMessageIdsRef = useRef<Set<string> | null>(null);
  const syncingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2800);
  }, []);

  // 是否需要彈出登入身分選擇視窗
  const hasValidIdentity = useMemo(
    () => Boolean(myMemberId && data.人員.some((m) => m.人員ID === myMemberId)),
    [myMemberId, data.人員],
  );

  const needsIdentity =
    !isLoading &&
    !needsPasscode &&
    data.人員.length > 0 &&
    (forceIdentityOpen || (!hasValidIdentity && !identityDismissed));

  // 計算未讀留言數（排除自己發的留言）
  const readSet = useMemo(() => new Set(readMessageIds), [readMessageIds]);
  const unreadBoardCount = useMemo(() => {
    return data.留言板.filter(
      (msg) => !readSet.has(msg.留言ID) && msg.發布者ID !== myMemberId,
    ).length;
  }, [data.留言板, readSet, myMemberId]);

  // 同步更新 PWA 主畫面圖示未讀紅點數字
  useEffect(() => {
    updateAppBadge(unreadBoardCount);
  }, [unreadBoardCount]);

  // 套用亮／暗模式到 html 根節點，並同步 iOS / Android 狀態列 theme-color
  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (theme === 'dark') {
      root.classList.add('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#020617');
    } else {
      root.classList.remove('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#ffffff');
    }
    saveTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setMyMemberId = useCallback((memberId: string, remember = true) => {
    setMyMemberIdState(memberId);
    setRememberIdentity(remember);
    setForceIdentityOpen(false);
    setIdentityDismissed(false);
    saveMyMemberId(memberId, remember);
  }, []);

  const dismissIdentityPrompt = useCallback(() => {
    setIdentityDismissed(true);
    setForceIdentityOpen(false);
  }, []);

  const openIdentityPicker = useCallback(() => {
    setForceIdentityOpen(true);
  }, []);

  const toggleSettledTransfer = useCallback((transferId: string) => {
    setSettledTransfers((prev) => {
      const next = { ...prev, [transferId]: !prev[transferId] };
      saveSettledTransfers(next);
      return next;
    });
  }, []);

  const markBoardRead = useCallback(() => {
    const currentMsgs = dataRef.current.留言板;
    if (currentMsgs.length === 0) return;
    setReadMessageIds((prev) => {
      const nextSet = new Set(prev);
      let changed = false;
      for (const m of currentMsgs) {
        if (!nextSet.has(m.留言ID)) {
          nextSet.add(m.留言ID);
          changed = true;
        }
      }
      if (!changed) return prev;
      const arr = Array.from(nextSet);
      saveReadMessageIds(arr);
      return arr;
    });
    setIncomingBanner(null);
  }, []);

  const dismissIncomingBanner = useCallback(() => {
    setIncomingBanner(null);
  }, []);

  const enableNotifications = useCallback(async (): Promise<boolean> => {
    const status = await requestNotificationPermission();
    setNotificationStatus(status);
    if (status === 'granted') {
      setNotificationsEnabled(true);
      saveNotificationsEnabled(true);
      showToast('已開啟手機留言通知！');
      return true;
    }
    setNotificationsEnabled(false);
    saveNotificationsEnabled(false);
    if (status === 'ios-needs-install') {
      showToast('iPhone 請先按分享 →「加入主畫面」後再開啟通知');
    } else if (status === 'denied') {
      showToast('瀏覽器已封鎖通知，請至手機／網站設定允許通知');
    } else {
      showToast('此瀏覽器不支援系統通知');
    }
    return false;
  }, [showToast]);

  const disableNotifications = useCallback(() => {
    setNotificationsEnabled(false);
    saveNotificationsEnabled(false);
    showToast('已暫停手機留言通知');
  }, [showToast]);

  const sendTestNotification = useCallback(async () => {
    const status = getNotificationSupportStatus();
    setNotificationStatus(status);
    if (status !== 'granted') {
      const ok = await enableNotifications();
      if (!ok) return;
    }
    const sent = await showLocalNotification(
      '🏔️ 冬季登山留言板測試',
      '通知運作正常！隊友發布新留言且背景同步到時，手機會即時跳出提醒。',
      'wm-board-test',
    );
    if (sent) {
      showToast('已發送測試通知，請查看手機通知列');
    } else {
      showToast('目前無法觸發系統通知，請確認系統權限');
    }
  }, [enableNotifications, showToast]);

  // 偵測新進留言並觸發手機系統通知 + App 內橫幅
  const handleNewMessagesCheck = useCallback((nextData: AllSheetsData) => {
    const incomingMsgs: BoardMessage[] = nextData.留言板 || [];

    // 首次建立已知清單，避免首次打開 App 對歷史舊留言狂跳通知
    if (knownMessageIdsRef.current === null) {
      knownMessageIdsRef.current = new Set(incomingMsgs.map((m) => m.留言ID));
      return;
    }

    const known = knownMessageIdsRef.current;
    const brandNewFromOthers = incomingMsgs.filter(
      (m) => !known.has(m.留言ID) && m.發布者ID !== myMemberIdRef.current,
    );

    // 更新已知清單
    for (const m of incomingMsgs) {
      known.add(m.留言ID);
    }

    if (brandNewFromOthers.length === 0) return;

    // 取最新一則作為通知摘要
    const sortedNew = [...brandNewFromOthers].sort((a, b) =>
      String(b.時間 || '').localeCompare(String(a.時間 || '')),
    );
    const latest = sortedNew[0];
    const author =
      nextData.人員.find((p) => p.人員ID === latest.發布者ID)?.姓名 || '隊友';
    const preview =
      latest.內容.length > 60 ? `${latest.內容.slice(0, 60)}…` : latest.內容;

    setIncomingBanner({
      id: latest.留言ID,
      authorName: author,
      category: latest.類別 || '留言',
      content: preview,
      count: brandNewFromOthers.length,
    });

    if (notificationsEnabledRef.current) {
      const title =
        brandNewFromOthers.length > 1
          ? `🏔️ ${author} 等 ${brandNewFromOthers.length} 則新留言`
          : `🏔️ [${latest.類別 || '留言'}] ${author}`;
      void showLocalNotification(title, preview, `wm-board-${latest.留言ID}`);
    }
  }, []);

  /**
   * 與 GAS 雙向同步（先依序送出 syncQueue，再拉回最新試算表並重播同步期間新增的佇列）
   */
  const syncNow = useCallback(
    async (
      overrideUrl?: string,
      overridePasscode?: string,
      options?: { silent?: boolean },
    ): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      const targetUrl = (overrideUrl !== undefined ? overrideUrl : gasUrl).trim();
      const targetPasscode = (overridePasscode !== undefined ? overridePasscode : passcode).trim();

      // Mock 模式：直接模擬上線送出並清空佇列
      if (!targetUrl) {
        if (silent) return true;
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
        if (!silent) setSyncError('目前離線中，待恢復連線後將自動同步');
        return false;
      }

      if (syncingRef.current) return false;
      syncingRef.current = true;
      if (!silent) setSyncState('syncing');
      setSyncError(null);

      try {
        const snapshotQueue = [...queueRef.current];
        let remoteData: AllSheetsData | null = null;
        let serverTime = new Date().toISOString();

        if (snapshotQueue.length > 0) {
          const postRes = await pushOperationsToGas(targetUrl, targetPasscode, snapshotQueue, true);
          serverTime = postRes.serverTime || serverTime;
          if (postRes.data) {
            remoteData = normalizeAllSheets(postRes.data);
          }

          const sentIds = new Set(snapshotQueue.map((o) => o.opId));
          const remaining = queueRef.current.filter((o) => !sentIds.has(o.opId));
          await replaceSyncQueue(remaining);
          setSyncQueue(remaining);
          queueRef.current = remaining;
        }

        if (!remoteData) {
          const getRes = await fetchAllSheetsFromGas(targetUrl, targetPasscode);
          remoteData = normalizeAllSheets(getRes.data);
          serverTime = getRes.serverTime;
        }

        const merged = normalizeAllSheets(replayQueueOnSnapshot(remoteData, queueRef.current));
        handleNewMessagesCheck(merged);
        setData(merged);
        await saveAllSheetsToIDB(merged);
        setLastSyncedAt(serverTime);
        await setMeta('lastSyncedAt', serverTime);
        setNeedsPasscode(false);
        setSyncState('idle');
        setSyncError(null);

        if (!silent && snapshotQueue.length > 0) {
          showToast(`已同步 ${snapshotQueue.length} 筆異動並更新最新資料`);
        }
        return true;
      } catch (err) {
        if (err instanceof GasApiError && err.code === 'UNAUTHORIZED') {
          setNeedsPasscode(true);
          setSyncError('通關密語錯誤，請重新輸入');
        } else if (!silent) {
          const msg = err instanceof Error ? err.message : '同步失敗，請稍後再試';
          setSyncError(msg);
        }
        if (!silent) setSyncState('error');
        return false;
      } finally {
        syncingRef.current = false;
      }
    },
    [gasUrl, passcode, showToast, handleNewMessagesCheck],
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
          const hydrated = normalizeAllSheets(replayQueueOnSnapshot(cachedData, cachedQueue));
          knownMessageIdsRef.current = new Set(hydrated.留言板.map((m) => m.留言ID));
          setData(hydrated);
          setIsLoading(false);
        } else if (!initialUrl) {
          const mock = createMockData();
          knownMessageIdsRef.current = new Set(mock.留言板.map((m) => m.留言ID));
          setData(mock);
          await saveAllSheetsToIDB(mock);
          setIsLoading(false);
        } else {
          if (!initialPass) {
            setNeedsPasscode(true);
            setIsLoading(false);
            return;
          }
          setIsLoading(false);
        }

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
          knownMessageIdsRef.current = new Set(fallback.留言板.map((m) => m.留言ID));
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

  // 監聽連線事件 + 切換回分頁時靜默同步（讓手機即時抓到新留言並跳通知）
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
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && gasUrl && passcode) {
        void syncNow(undefined, undefined, { silent: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [gasUrl, passcode, syncNow, showToast]);

  // 背景定時靜默輪詢（每 45 秒檢查一次最新留言與裝備同步）
  useEffect(() => {
    if (!gasUrl || !passcode) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible' && !syncingRef.current) {
        void syncNow(undefined, undefined, { silent: true });
      }
    }, 45000);
    return () => window.clearInterval(timer);
  }, [gasUrl, passcode, syncNow]);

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

      const nextData = normalizeAllSheets(applyOperationLocally(dataRef.current, operation));
      dataRef.current = nextData;
      setData(nextData);

      // 若是自己剛新增留言，立刻記為已知與已讀，避免自己收到自己的通知
      if (sheet === '留言板' && op !== 'delete') {
        if (!knownMessageIdsRef.current) knownMessageIdsRef.current = new Set();
        knownMessageIdsRef.current.add(keyValue);
        setReadMessageIds((prev) => {
          if (prev.includes(keyValue)) return prev;
          const next = [...prev, keyValue];
          saveReadMessageIds(next);
          return next;
        });
      }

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
      knownMessageIdsRef.current = null;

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
    knownMessageIdsRef.current = new Set(mock.留言板.map((m) => m.留言ID));
    await clearAllIDBData();
    await saveAllSheetsToIDB(mock);
    setData(mock);
    setSyncQueue([]);
    queueRef.current = [];
    saveMyMemberId('', true);
    setMyMemberIdState('');
    setIdentityDismissed(false);
    showToast('已切換至內建展示模式（Mock Data）');
  }, [showToast]);

  const resetMockData = useCallback(async () => {
    const mock = createMockData();
    knownMessageIdsRef.current = new Set(mock.留言板.map((m) => m.留言ID));
    await clearAllIDBData();
    await saveAllSheetsToIDB(mock);
    setData(mock);
    setSyncQueue([]);
    queueRef.current = [];
    saveMyMemberId('', true);
    setMyMemberIdState('');
    setIdentityDismissed(false);
    showToast('已重置內建範例資料');
  }, [showToast]);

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
        needsIdentity,
        rememberIdentity,
        syncQueue,
        syncState,
        syncError,
        lastSyncedAt,
        myMemberId,
        theme,
        settledTransfers,
        toastMessage,
        unreadBoardCount,
        notificationStatus,
        notificationsEnabled,
        incomingBanner,
        mutateRecord,
        syncNow,
        configureBackend,
        switchToMockMode,
        resetMockData,
        setMyMemberId,
        dismissIdentityPrompt,
        openIdentityPicker,
        toggleTheme,
        toggleSettledTransfer,
        showToast,
        markBoardRead,
        enableNotifications,
        disableNotifications,
        sendTestNotification,
        dismissIncomingBanner,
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
