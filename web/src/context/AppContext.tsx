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
  clearSensitiveLocalStorage,
  getSavedGasUrl,
  getSavedMyMemberId,
  getSavedNotificationsEnabled,
  getSavedPasscode,
  getSavedReadMessageIds,
  getSavedRememberIdentity,
  getSavedSettledTransfers,
  getSavedTheme,
  getSavedTripProfiles,
  saveGasUrl,
  saveMyMemberId,
  saveNotificationsEnabled,
  savePasscode,
  saveReadMessageIds,
  saveSettledTransfers,
  saveTheme,
  saveTripProfiles,
  type ThemePreference,
  type TripProfile,
} from '../config';
import { createMockData } from '../constants/mockData';
import { checkMessageMentions } from '../utils/mentions';
import {
  clearAllIDBData,
  getMediaFromIDB,
  getMeta,
  loadAllMediaFromIDB,
  loadAllSheetsFromIDB,
  loadSyncQueue,
  replaceSyncQueue,
  saveAllSheetsToIDB,
  saveMediaToIDB,
  saveSingleSheetToIDB,
  setMeta,
} from '../db/idb';
import {
  checkGasLastUpdated,
  fetchAllSheetsFromGas,
  fetchMediaFromGas,
  GasApiError,
  pushOperationsToGas,
} from '../services/api';
import {
  applyOperationLocally,
  generateOpId,
  mergeOperationIntoQueue,
  replayQueueOnSnapshot,
} from '../services/syncEngine';
import {
  LAZY_MEDIA_SENTINEL,
  type AllSheetsData,
  type BoardMessage,
  type SyncAction,
  type SyncOperation,
  type WritableSheetName,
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
  failedSyncOps: SyncOperation[];
  deletedConflictNotice: string | null;
  syncState: SyncState;
  syncError: string | null;
  lastSyncedAt: string | null;
  myMemberId: string;
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  snowMode: boolean;
  wakeLockActive: boolean;
  wakeLockUnsupported: boolean;
  settledTransfers: Record<string, boolean>;
  toastMessage: string | null;

  // 多行程書籤
  tripProfiles: TripProfile[];

  // 留言板與通知
  unreadBoardCount: number;
  notificationStatus: NotificationSupportStatus;
  notificationsEnabled: boolean;
  incomingBanner: IncomingBoardBanner | null;

  // 圖片懶載入與離線快取（key 格式："留言板::MSG_xxx" 或 "分帳明細::E_xxx"）
  mediaCacheMap: Record<string, string>;
  loadMedia: (
    sheet: '留言板' | '分帳明細',
    keyValue: string,
    inlineVal?: string,
  ) => Promise<string>;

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
    options?: { silent?: boolean; checkFirst?: boolean },
  ) => Promise<boolean>;
  configureBackend: (url: string, code: string, profileName?: string) => Promise<boolean>;
  switchTripProfile: (profile: TripProfile) => Promise<boolean>;
  removeTripProfile: (profileId: string) => void;
  switchToMockMode: () => Promise<boolean>;
  resetMockData: () => Promise<void>;
  discardFailedOp: (opId: string) => void;
  discardAllFailedOps: () => void;
  dismissDeletedConflictNotice: () => void;
  logoutAndClearAllLocalData: (clearProfiles?: boolean) => Promise<void>;
  setMyMemberId: (memberId: string, remember?: boolean) => void;
  dismissIdentityPrompt: () => void;
  openIdentityPicker: () => void;
  toggleTheme: () => void;
  toggleSnowMode: () => Promise<void>;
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
  餐食規劃: [],
  訂餐租借: [],
  還款紀錄: [],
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
    餐食規劃: Array.isArray(raw?.餐食規劃) ? raw.餐食規劃 : [],
    訂餐租借: Array.isArray(raw?.訂餐租借) ? raw.訂餐租借 : [],
    還款紀錄: Array.isArray(raw?.還款紀錄) ? raw.還款紀錄 : [],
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

  const [tripProfiles, setTripProfiles] = useState<TripProfile[]>(() => getSavedTripProfiles());
  const [syncQueue, setSyncQueue] = useState<SyncOperation[]>([]);
  const [deletedConflictNotice, setDeletedConflictNotice] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemePreference>(() => getSavedTheme());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const resolvedTheme: 'light' | 'dark' =
    theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  const [snowMode, setSnowMode] = useState<boolean>(false);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [wakeLockUnsupported, setWakeLockUnsupported] = useState<boolean>(false);
  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(null);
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
  const [mediaCacheMap, setMediaCacheMap] = useState<Record<string, string>>({});
  const mediaCacheRef = useRef<Record<string, string>>({});
  mediaCacheRef.current = mediaCacheMap;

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
  const remoteLastUpdatedRef = useRef<string>('');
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

  const failedSyncOps = useMemo(
    () => syncQueue.filter((op) => Boolean(op.lastError)),
    [syncQueue],
  );

  // 計算未讀留言數（排除自己發的留言）
  const readSet = useMemo(() => new Set(readMessageIds), [readMessageIds]);
  const unreadBoardCount = useMemo(() => {
    return data.留言板.filter(
      (msg) => !readSet.has(msg.留言ID) && msg.發布者ID !== myMemberId,
    ).length;
  }, [data.留言板, readSet, myMemberId]);

  useEffect(() => {
    updateAppBadge(unreadBoardCount);
  }, [unreadBoardCount]);

  // 監聽系統自動夜間模式切換（iOS 日落日出自動深色／Android 系統排程深色）
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    setSystemDark(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
    };
  }, []);

  // 套用亮／暗／跟隨系統模式到 html 根節點，並同步 iOS / Android 狀態列 theme-color
  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#020617');
    } else {
      root.classList.remove('dark');
      if (metaTheme) metaTheme.setAttribute('content', '#ffffff');
    }
    saveTheme(theme);
  }, [theme, resolvedTheme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemePreference =
        prev === 'system' ? 'dark' : prev === 'dark' ? 'light' : 'system';
      const label =
        next === 'system'
          ? '跟隨系統自動日夜模式'
          : next === 'dark'
            ? '深色模式'
            : '淺色模式';
      showToast(`已切換為：${label}`);
      return next;
    });
  }, [showToast]);

  // 首次安裝為 PWA（或首度以主畫面獨立 App 啟動）時即主動索取定位權限；未同意時日後開緊急頁會再次索取
  useEffect(() => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) return;
    const GEO_PROMPT_KEY = 'wm_pwa_geo_prompted';

    const requestGeoOnceForPwa = () => {
      try {
        if (localStorage.getItem(GEO_PROMPT_KEY) === '1') return;
        localStorage.setItem(GEO_PROMPT_KEY, '1');
      } catch {
        // ignore
      }
      navigator.geolocation.getCurrentPosition(
        () => {},
        () => {},
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
      );
    };

    const isStandalone =
      Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

    if (isStandalone) {
      requestGeoOnceForPwa();
    }

    const onInstalled = () => requestGeoOnceForPwa();
    window.addEventListener('appinstalled', onInstalled);
    return () => window.removeEventListener('appinstalled', onInstalled);
  }, []);

  // 雪地操作模式（大按鈕、高對比、Screen Wake Lock 防休眠；不支援 Wake Lock 時主動提醒）
  const acquireWakeLock = useCallback(async (notifyOnUnsupported: boolean) => {
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{
          release: () => Promise<void>;
          addEventListener?: (evt: string, fn: () => void) => void;
        }>;
      };
    };

    if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
      setWakeLockActive(false);
      setWakeLockUnsupported(true);
      if (notifyOnUnsupported) {
        showToast('此瀏覽器不支援防休眠（Wake Lock），已啟用雪地高對比大按鈕，請手動調長螢幕休眠');
      }
      return;
    }

    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockSentinelRef.current = sentinel;
      setWakeLockActive(true);
      setWakeLockUnsupported(false);
      sentinel.addEventListener?.('release', () => {
        setWakeLockActive(false);
      });
    } catch {
      setWakeLockActive(false);
      setWakeLockUnsupported(true);
      if (notifyOnUnsupported) {
        showToast('無法鎖定螢幕常亮（可能受低電量模式限制），已啟用雪地大按鈕高對比模式');
      }
    }
  }, [showToast]);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockSentinelRef.current) {
      try {
        await wakeLockSentinelRef.current.release();
      } catch {
        // ignore
      }
      wakeLockSentinelRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('snow-mode', snowMode);
    if (!snowMode) {
      void releaseWakeLock();
      setWakeLockUnsupported(false);
      return;
    }

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void releaseWakeLock();
    };
  }, [snowMode, acquireWakeLock, releaseWakeLock]);

  const toggleSnowMode = useCallback(async () => {
    if (!snowMode) {
      setSnowMode(true);
      await acquireWakeLock(true);
      if (!wakeLockUnsupported) {
        showToast('已開啟雪地操作模式（大按鈕・高對比・螢幕不休眠）');
      }
    } else {
      setSnowMode(false);
      await releaseWakeLock();
      showToast('已關閉雪地操作模式');
    }
  }, [snowMode, acquireWakeLock, releaseWakeLock, wakeLockUnsupported, showToast]);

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
      showToast('已開啟 App 內通知（提醒：App 關閉或鎖屏時不會收到，需背景推播請設定 ntfy）');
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

  const handleNewMessagesCheck = useCallback((nextData: AllSheetsData) => {
    const incomingMsgs: BoardMessage[] = nextData.留言板 || [];

    if (knownMessageIdsRef.current === null) {
      knownMessageIdsRef.current = new Set(incomingMsgs.map((m) => m.留言ID));
      return;
    }

    const known = knownMessageIdsRef.current;
    const brandNewFromOthers = incomingMsgs.filter(
      (m) => !known.has(m.留言ID) && m.發布者ID !== myMemberIdRef.current,
    );

    for (const m of incomingMsgs) {
      known.add(m.留言ID);
    }

    if (brandNewFromOthers.length === 0) return;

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
      const me = nextData.人員.find((p) => p.人員ID === myMemberIdRef.current);
      const anyMentionsMe = sortedNew.some(
        (m) => checkMessageMentions(m.內容 || '', me, nextData.車輛).mentionsMe,
      );
      const anyMentionsMyCar = sortedNew.some(
        (m) => checkMessageMentions(m.內容 || '', me, nextData.車輛).mentionsMyCar,
      );
      const anyMentionsAll = sortedNew.some(
        (m) => checkMessageMentions(m.內容 || '', me, nextData.車輛).mentionsAll,
      );
      const mentionPrefix = anyMentionsMe
        ? '📣 [提及你] '
        : anyMentionsMyCar
          ? '🚗 [同車通知] '
          : anyMentionsAll
            ? '📢 [@所有人] '
            : '🏔️ ';
      const title =
        brandNewFromOthers.length > 1
          ? `${mentionPrefix}${author} 等 ${brandNewFromOthers.length} 則新留言`
          : `${mentionPrefix}[${latest.類別 || '留言'}] ${author}`;
      void showLocalNotification(title, preview, `wm-board-${latest.留言ID}`);
    }
  }, []);

  /**
   * 與 GAS 雙向同步：
   * - 背景輪詢時可帶 `checkFirst: true`，先打不到 100 bytes 的 `?checkOnly=1`，
   *   若遠端 `lastUpdated` 未變且本機無待同步佇列，直接跳過全表下載省流量省電！
   */
  const syncNow = useCallback(
    async (
      overrideUrl?: string,
      overridePasscode?: string,
      options?: { silent?: boolean; checkFirst?: boolean },
    ): Promise<boolean> => {
      const silent = Boolean(options?.silent);
      const checkFirst = Boolean(options?.checkFirst);
      const targetUrl = (overrideUrl !== undefined ? overrideUrl : gasUrl).trim();
      const targetPasscode = (overridePasscode !== undefined ? overridePasscode : passcode).trim();

      // Mock 模式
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

        // 輕量輪詢檢查：無本地待送異動且已記錄版本戳時，先檢查 ?checkOnly=1
        if (checkFirst && snapshotQueue.length === 0 && remoteLastUpdatedRef.current) {
          const check = await checkGasLastUpdated(targetUrl, targetPasscode);
          if (check.lastUpdated && check.lastUpdated === remoteLastUpdatedRef.current) {
            setLastSyncedAt(check.serverTime);
            return true;
          }
        }

        let remoteData: AllSheetsData | null = null;
        let serverTime = new Date().toISOString();
        let nextLastUpdated = remoteLastUpdatedRef.current;

        let succeededCount = 0;
        let failedCount = 0;
        const deletedSheets: string[] = [];

        if (snapshotQueue.length > 0) {
          // 完整同步開啟 omitMedia=true，避免每次都重複下載所有 base64 照片
          const postRes = await pushOperationsToGas(
            targetUrl,
            targetPasscode,
            snapshotQueue,
            true,
            true,
          );
          serverTime = postRes.serverTime || serverTime;
          if (postRes.lastUpdated) nextLastUpdated = postRes.lastUpdated;
          if (postRes.data) {
            remoteData = normalizeAllSheets(postRes.data);
          }

          // 逐筆檢查後端 results：只有 ok===true 才移出 syncQueue；
          // NOT_FOUND_DELETED 移出佇列並通知「資料已被刪除」；其餘失敗保留佇列並記錄原因供重試
          const resultMap = new Map((postRes.results || []).map((r) => [r.opId, r]));
          const snapshotIdSet = new Set(snapshotQueue.map((o) => o.opId));
          const updatedFailedOps: SyncOperation[] = [];

          for (const op of snapshotQueue) {
            const r = resultMap.get(op.opId);
            if (r && r.ok) {
              succeededCount += 1;
            } else if (r && r.error === 'NOT_FOUND_DELETED') {
              deletedSheets.push(`${op.sheet}(${op.keyValue})`);
            } else {
              failedCount += 1;
              updatedFailedOps.push({
                ...op,
                lastError: r?.message || r?.error || '伺服器未回傳寫入確認',
                errorCode: r?.error || 'SYNC_OP_FAILED',
                failedAt: Date.now(),
              });
            }
          }

          // 保留同步期間使用者新產生的佇列操作，並把失敗項目排在最前
          const newlyAddedDuringSync = queueRef.current.filter((o) => !snapshotIdSet.has(o.opId));
          const remaining = [...updatedFailedOps, ...newlyAddedDuringSync];
          await replaceSyncQueue(remaining);
          setSyncQueue(remaining);
          queueRef.current = remaining;
        }

        if (!remoteData) {
          const getRes = await fetchAllSheetsFromGas(targetUrl, targetPasscode, {
            omitMedia: true,
          });
          remoteData = normalizeAllSheets(getRes.data);
          serverTime = getRes.serverTime;
          if (getRes.lastUpdated) nextLastUpdated = getRes.lastUpdated;
        }

        const merged = normalizeAllSheets(replayQueueOnSnapshot(remoteData, queueRef.current));
        handleNewMessagesCheck(merged);
        setData(merged);
        await saveAllSheetsToIDB(merged);

        remoteLastUpdatedRef.current = nextLastUpdated;
        await setMeta('remoteLastUpdated', nextLastUpdated);
        setLastSyncedAt(serverTime);
        await setMeta('lastSyncedAt', serverTime);
        setNeedsPasscode(false);

        if (deletedSheets.length > 0) {
          setDeletedConflictNotice(
            `以下項目已在雲端被其他隊友刪除，您的修改已略過並刷新最新資料：${deletedSheets.join('、')}`,
          );
        }

        if (failedCount > 0) {
          setSyncState('error');
          setSyncError(`有 ${failedCount} 筆同步失敗，已保留於待同步佇列，請檢視原因並重試`);
          if (!silent) {
            showToast(`完成 ${succeededCount} 筆，另有 ${failedCount} 筆失敗待重試`);
          }
          return false;
        }

        setSyncState('idle');
        setSyncError(null);

        if (!silent && succeededCount > 0) {
          showToast(`已同步 ${succeededCount} 筆異動並更新最新資料`);
        }
        return true;
      } catch (err) {
        if (err instanceof GasApiError && err.code === 'PASSCODE_NOT_CONFIGURED') {
          setNeedsPasscode(true);
          setSyncError(err.message);
        } else if (err instanceof GasApiError && err.code === 'UNAUTHORIZED') {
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

  // 初始化載入 IndexedDB
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const [cachedData, cachedQueue, cachedSyncAt, cachedRemoteUpdated, cachedMedia] =
          await Promise.all([
            loadAllSheetsFromIDB(),
            loadSyncQueue(),
            getMeta<string>('lastSyncedAt'),
            getMeta<string>('remoteLastUpdated'),
            loadAllMediaFromIDB(),
          ]);

        if (cancelled) return;

        setMediaCacheMap(cachedMedia);
        mediaCacheRef.current = cachedMedia;
        setSyncQueue(cachedQueue);
        queueRef.current = cachedQueue;
        if (cachedSyncAt) setLastSyncedAt(cachedSyncAt);
        if (cachedRemoteUpdated) remoteLastUpdatedRef.current = cachedRemoteUpdated;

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

  // 監聽連線事件 + 切回畫面時採輕量 checkFirst 同步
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
        void syncNow(undefined, undefined, { silent: true, checkFirst: true });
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

  // 45 秒輕量輪詢（優先打 ?checkOnly=1，有異動才拉全表）
  useEffect(() => {
    if (!gasUrl || !passcode) return;
    const timer = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible' && !syncingRef.current) {
        void syncNow(undefined, undefined, { silent: true, checkFirst: true });
      }
    }, 45000);
    return () => window.clearInterval(timer);
  }, [gasUrl, passcode, syncNow]);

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

      // 本機上傳照片時同步寫入 mediaCache，之後 omitMedia 同步回傳 sentinel 時仍能離線秒開
      if (op !== 'delete' && patch) {
        const mediaVal =
          sheet === '留言板'
            ? patch.圖片
            : sheet === '分帳明細'
              ? patch.收據照片
              : undefined;
        if (
          typeof mediaVal === 'string' &&
          mediaVal &&
          mediaVal !== LAZY_MEDIA_SENTINEL &&
          (mediaVal.startsWith('data:image/') || mediaVal.startsWith('http'))
        ) {
          const cacheKey = `${sheet}::${keyValue}`;
          setMediaCacheMap((prev) => ({ ...prev, [cacheKey]: mediaVal }));
          mediaCacheRef.current[cacheKey] = mediaVal;
          void saveMediaToIDB(cacheKey, mediaVal);
        }
      }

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

  // 將成功連線的行程自動存入多行程書籤清單
  const upsertProfileLocally = useCallback(
    (url: string, code: string, customName?: string) => {
      if (!url) return;
      const derivedName =
        customName?.trim() ||
        dataRef.current.行程資訊[0]?.行程名稱 ||
        `行程書籤 (${url.slice(-10, -5)})`;

      setTripProfiles((prev) => {
        const idx = prev.findIndex((p) => p.gasUrl === url);
        const entry: TripProfile = {
          id: idx !== -1 ? prev[idx].id : `prof_${Date.now()}`,
          name: derivedName,
          gasUrl: url,
          passcode: code,
          savedAt: new Date().toISOString(),
        };
        const next = idx !== -1 ? prev.map((p, i) => (i === idx ? entry : p)) : [entry, ...prev];
        saveTripProfiles(next);
        return next;
      });
    },
    [],
  );

  const configureBackend = useCallback(
    async (url: string, code: string, profileName?: string): Promise<boolean> => {
      const cleanUrl = url.trim();
      const cleanCode = code.trim();
      const urlChanged = cleanUrl !== gasUrl;

      saveGasUrl(cleanUrl);
      savePasscode(cleanCode);
      setGasUrl(cleanUrl);
      setPasscode(cleanCode);
      knownMessageIdsRef.current = null;
      remoteLastUpdatedRef.current = '';

      if (!cleanUrl) {
        setNeedsPasscode(false);
        return true;
      }

      if (urlChanged) {
        await clearAllIDBData();
        setSyncQueue([]);
        queueRef.current = [];
        saveMyMemberId('', true);
        setMyMemberIdState('');
        setIdentityDismissed(false);
      }

      const ok = await syncNow(cleanUrl, cleanCode);
      if (ok) {
        setNeedsPasscode(false);
        upsertProfileLocally(cleanUrl, cleanCode, profileName);
        showToast('已連線 Google 試算表並載入最新資料');
      }
      return ok;
    },
    [gasUrl, syncNow, upsertProfileLocally, showToast],
  );

  const switchTripProfile = useCallback(
    async (profile: TripProfile): Promise<boolean> => {
      if (queueRef.current.length > 0) {
        const proceed = window.confirm(
          `目前還有 ${queueRef.current.length} 筆未同步異動，切換行程會清除目前暫存佇列，確定要切換到「${profile.name}」嗎？`,
        );
        if (!proceed) return false;
      }
      return configureBackend(profile.gasUrl, profile.passcode, profile.name);
    },
    [configureBackend],
  );

  const removeTripProfile = useCallback(
    (profileId: string) => {
      setTripProfiles((prev) => {
        const next = prev.filter((p) => p.id !== profileId);
        saveTripProfiles(next);
        return next;
      });
      showToast('已移除行程書籤');
    },
    [showToast],
  );

  const switchToMockMode = useCallback(async (): Promise<boolean> => {
    if (queueRef.current.length > 0) {
      const ok = window.confirm(
        `⚠ 目前還有 ${queueRef.current.length} 筆離線資料尚未同步！切換至展示模式將會清除這些暫存異動，確定要繼續嗎？`,
      );
      if (!ok) return false;
    }
    saveGasUrl('');
    setGasUrl('');
    setNeedsPasscode(false);
    setSyncError(null);
    setDeletedConflictNotice(null);
    remoteLastUpdatedRef.current = '';
    const mock = createMockData();
    knownMessageIdsRef.current = new Set(mock.留言板.map((m) => m.留言ID));
    await clearAllIDBData();
    await saveAllSheetsToIDB(mock);
    setData(mock);
    setMediaCacheMap({});
    mediaCacheRef.current = {};
    setSyncQueue([]);
    queueRef.current = [];
    saveMyMemberId('', true);
    setMyMemberIdState('');
    setIdentityDismissed(false);
    showToast('已切換至內建展示模式（Mock Data）');
    return true;
  }, [showToast]);

  const discardFailedOp = useCallback(
    (opId: string) => {
      const next = queueRef.current.filter((o) => o.opId !== opId);
      queueRef.current = next;
      setSyncQueue(next);
      void replaceSyncQueue(next);
      if (!next.some((o) => o.lastError)) {
        setSyncError(null);
        setSyncState('idle');
      }
      showToast('已移除該筆失敗佇列，建議點「同步」拉回最新雲端資料');
    },
    [showToast],
  );

  const discardAllFailedOps = useCallback(() => {
    if (!window.confirm('確定要放棄所有同步失敗的項目並重新拉取雲端資料嗎？')) return;
    const next = queueRef.current.filter((o) => !o.lastError);
    queueRef.current = next;
    setSyncQueue(next);
    void replaceSyncQueue(next);
    setSyncError(null);
    setSyncState('idle');
    showToast('已清除失敗項目');
    if (gasUrl && passcode && navigator.onLine) {
      void syncNow();
    }
  }, [gasUrl, passcode, syncNow, showToast]);

  const dismissDeletedConflictNotice = useCallback(() => {
    setDeletedConflictNotice(null);
  }, []);

  const resetMockData = useCallback(async () => {
    const mock = createMockData();
    knownMessageIdsRef.current = new Set(mock.留言板.map((m) => m.留言ID));
    await clearAllIDBData();
    await saveAllSheetsToIDB(mock);
    setData(mock);
    setMediaCacheMap({});
    mediaCacheRef.current = {};
    setSyncQueue([]);
    queueRef.current = [];
    saveMyMemberId('', true);
    setMyMemberIdState('');
    setIdentityDismissed(false);
    showToast('已重置內建範例資料');
  }, [showToast]);

  /**
   * 下山後／換手機時一鍵登出並清除本機所有個資快取（IndexedDB + 密語 + 身分 + 已讀與轉帳紀錄）
   */
  const logoutAndClearAllLocalData = useCallback(
    async (clearProfiles = false) => {
      await clearAllIDBData();
      clearSensitiveLocalStorage(clearProfiles);
      knownMessageIdsRef.current = null;
      remoteLastUpdatedRef.current = '';
      setData(EMPTY_DATA);
      setMediaCacheMap({});
      mediaCacheRef.current = {};
      setSyncQueue([]);
      queueRef.current = [];
      setPasscode('');
      setMyMemberIdState('');
      setSettledTransfers({});
      setReadMessageIds([]);
      setIncomingBanner(null);
      setLastSyncedAt(null);
      setSyncError(null);
      setIdentityDismissed(false);
      setForceIdentityOpen(false);
      updateAppBadge(0);
      if (clearProfiles) {
        setTripProfiles([]);
      }
      if (gasUrl) {
        setNeedsPasscode(true);
      } else {
        const mock = createMockData();
        setData(mock);
        await saveAllSheetsToIDB(mock);
      }
      showToast('已登出並清除本機所有快取與敏感資料');
    },
    [gasUrl, showToast],
  );

  const loadMedia = useCallback(
    async (
      sheet: '留言板' | '分帳明細',
      keyValue: string,
      inlineVal?: string,
    ): Promise<string> => {
      const cacheKey = `${sheet}::${keyValue}`;

      // 1. 若 inline 已是完整圖片（本地剛上傳或 Mock 模式）
      if (inlineVal && inlineVal !== LAZY_MEDIA_SENTINEL) {
        if (!mediaCacheRef.current[cacheKey]) {
          setMediaCacheMap((prev) => ({ ...prev, [cacheKey]: inlineVal }));
          mediaCacheRef.current[cacheKey] = inlineVal;
          void saveMediaToIDB(cacheKey, inlineVal);
        }
        return inlineVal;
      }

      // 2. 記憶體快取
      if (mediaCacheRef.current[cacheKey]) {
        return mediaCacheRef.current[cacheKey];
      }

      // 3. IndexedDB 離線快取
      const idbHit = await getMediaFromIDB(cacheKey);
      if (idbHit) {
        setMediaCacheMap((prev) => ({ ...prev, [cacheKey]: idbHit }));
        mediaCacheRef.current[cacheKey] = idbHit;
        return idbHit;
      }

      // 4. 線上向 GAS 懶載入單張圖片
      if (!gasUrl || !passcode) {
        showToast('目前為展示模式或未連線，無法下載雲端照片');
        return '';
      }
      if (!navigator.onLine) {
        showToast('離線中且尚未下載過此照片，請待有訊號時點開一次即可離線保存');
        return '';
      }

      const fetched = await fetchMediaFromGas(gasUrl, passcode, sheet, keyValue);
      if (fetched) {
        setMediaCacheMap((prev) => ({ ...prev, [cacheKey]: fetched }));
        mediaCacheRef.current[cacheKey] = fetched;
        await saveMediaToIDB(cacheKey, fetched);
      }
      return fetched;
    },
    [gasUrl, passcode, showToast],
  );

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
        failedSyncOps,
        deletedConflictNotice,
        syncState,
        syncError,
        lastSyncedAt,
        myMemberId,
        theme,
        resolvedTheme,
        snowMode,
        wakeLockActive,
        wakeLockUnsupported,
        settledTransfers,
        toastMessage,
        tripProfiles,
        unreadBoardCount,
        notificationStatus,
        notificationsEnabled,
        incomingBanner,
        mediaCacheMap,
        loadMedia,
        mutateRecord,
        syncNow,
        configureBackend,
        switchTripProfile,
        removeTripProfile,
        switchToMockMode,
        resetMockData,
        discardFailedOp,
        discardAllFailedOps,
        dismissDeletedConflictNotice,
        logoutAndClearAllLocalData,
        setMyMemberId,
        dismissIdentityPrompt,
        openIdentityPicker,
        toggleTheme,
        toggleSnowMode,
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
