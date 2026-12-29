import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, BellRing, Loader2, Mountain, RefreshCw, Snowflake, Trash2, X } from 'lucide-react';
import { BottomNav } from './components/layout/BottomNav';
import { IdentityPickerModal } from './components/layout/IdentityPickerModal';
import { MyTodoCard } from './components/layout/MyTodoCard';
import { PasscodeModal } from './components/layout/PasscodeModal';
import { TopStatusBar } from './components/layout/TopStatusBar';
import { AppProvider, useApp } from './context/AppContext';
import { BackNavigationProvider, useBackNavigation } from './context/BackNavigationContext';
import { useKeyboardOpen } from './hooks/useKeyboardOpen';
import type { TabKey } from './types/schema';

// 依頁籤與彈窗拆分程式碼，降低首次載入體積
const TripTab = lazy(() =>
  import('./components/tabs/TripTab').then((m) => ({ default: m.TripTab })),
);
const PersonalGearTab = lazy(() =>
  import('./components/tabs/PersonalGearTab').then((m) => ({ default: m.PersonalGearTab })),
);
const GroupGearTab = lazy(() =>
  import('./components/tabs/GroupGearTab').then((m) => ({ default: m.GroupGearTab })),
);
const MealsTab = lazy(() =>
  import('./components/tabs/MealsTab').then((m) => ({ default: m.MealsTab })),
);
const SplitBillTab = lazy(() =>
  import('./components/tabs/SplitBillTab').then((m) => ({ default: m.SplitBillTab })),
);
const TripLogTab = lazy(() =>
  import('./components/tabs/TripLogTab').then((m) => ({ default: m.TripLogTab })),
);
const MessageBoardTab = lazy(() =>
  import('./components/tabs/MessageBoardTab').then((m) => ({ default: m.MessageBoardTab })),
);
const EmergencyDrawer = lazy(() =>
  import('./components/overlays/EmergencyDrawer').then((m) => ({ default: m.EmergencyDrawer })),
);
const TripWeatherModal = lazy(() =>
  import('./components/overlays/TripWeatherModal').then((m) => ({ default: m.TripWeatherModal })),
);
const PreTripCheckModal = lazy(() =>
  import('./components/overlays/PreTripCheckModal').then((m) => ({
    default: m.PreTripCheckModal,
  })),
);

function TabLoadingFallback() {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-slate-600 dark:text-slate-300">
      <Loader2 className="h-7 w-7 animate-spin text-sky-700 dark:text-sky-400" />
      <span className="text-xs font-bold">載入頁面中...</span>
    </div>
  );
}

function AppShell() {
  const {
    data,
    isLoading,
    needsPasscode,
    toastMessage,
    unreadBoardCount,
    incomingBanner,
    failedSyncOps,
    deletedConflictNotice,
    syncState,
    snowMode,
    wakeLockUnsupported,
    syncNow,
    discardFailedOp,
    discardAllFailedOps,
    dismissDeletedConflictNotice,
    markBoardRead,
    dismissIncomingBanner,
  } = useApp();

  const { pushTabHistory, setTabBackHandler } = useBackNavigation();
  const keyboardOpen = useKeyboardOpen();

  const [activeTab, setActiveTab] = useState<TabKey>('trip');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [preTripOpen, setPreTripOpen] = useState(false);

  const activeTabRef = useRef<TabKey>(activeTab);
  activeTabRef.current = activeTab;
  const tabHistoryRef = useRef<TabKey[]>([]);
  const scrollPositionsRef = useRef<Partial<Record<TabKey, number>>>({});

  const navigateToTab = useCallback(
    (nextTab: TabKey) => {
      const current = activeTabRef.current;
      if (nextTab === current) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      // 儲存目前頁籤捲動位置，切換新頁籤時回到頂端
      scrollPositionsRef.current[current] = window.scrollY;
      tabHistoryRef.current.push(current);
      if (tabHistoryRef.current.length > 20) {
        tabHistoryRef.current.shift();
      }
      pushTabHistory();
      setActiveTab(nextTab);
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
    },
    [pushTabHistory],
  );

  // 註冊安卓返回鍵：回到上一個頁籤並恢復原捲動位置
  useEffect(() => {
    setTabBackHandler(() => {
      const prevTab = tabHistoryRef.current.pop();
      if (!prevTab) return false;
      scrollPositionsRef.current[activeTabRef.current] = window.scrollY;
      setActiveTab(prevTab);
      const savedY = scrollPositionsRef.current[prevTab] ?? 0;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: 'auto' });
      });
      return true;
    });
    return () => setTabBackHandler(null);
  }, [setTabBackHandler]);

  // 進入或停留在留言板頁籤時自動將現有留言標記為已讀
  useEffect(() => {
    if (activeTab === 'board') {
      markBoardRead();
    }
  }, [activeTab, data.留言板.length, markBoardRead]);

  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <Mountain className="h-10 w-10 animate-pulse text-sky-700 dark:text-sky-400" />
        <p className="text-base font-extrabold">正在載入離線資料庫...</p>
      </div>
    );
  }

  return (
    <div
      className="min-h-[100dvh] bg-slate-100 dark:bg-slate-950"
      style={{
        paddingBottom: keyboardOpen
          ? '1.5rem'
          : 'calc(5.75rem + env(safe-area-inset-bottom))',
      }}
    >
      <TopStatusBar
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenEmergency={() => setEmergencyOpen(true)}
        onOpenWeather={() => setWeatherOpen(true)}
        onOpenPreTrip={() => setPreTripOpen(true)}
      />

      {/* 雪地模式 Wake Lock 不支援提示 */}
      {snowMode && wakeLockUnsupported && (
        <div className="mx-auto max-w-2xl px-3 pt-2">
          <div className="flex items-center gap-2 rounded-xl border-2 border-sky-500 bg-sky-50 dark:bg-sky-950/70 px-3 py-2 text-xs font-extrabold text-sky-950 dark:text-sky-200">
            <Snowflake className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
            <span>
              雪地大按鈕高對比已啟用，但此裝置／瀏覽器不支援 Wake Lock 防休眠，請於手機設定延長螢幕自動鎖定時間。
            </span>
          </div>
        </div>
      )}

      {/* 同步失敗佇列提示與重試區 */}
      {failedSyncOps.length > 0 && (
        <div className="mx-auto max-w-2xl px-3 pt-2.5">
          <div className="rounded-2xl border-2 border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/80 p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-start gap-2 text-rose-900 dark:text-rose-200">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-rose-700 dark:text-rose-400" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold">
                  有 {failedSyncOps.length} 筆異動同步失敗（已安全保留於本機）
                </div>
                <ul className="mt-1.5 space-y-1.5 text-xs font-semibold">
                  {failedSyncOps.map((op) => (
                    <li key={op.opId} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="break-words">
                        • {op.sheet}（{op.keyValue}）：{op.lastError}
                      </span>
                      <button
                        type="button"
                        onClick={() => discardFailedOp(op.opId)}
                        className="shrink-0 min-h-[44px] rounded-lg px-2.5 py-1 text-xs font-extrabold text-rose-800 dark:text-rose-300 underline"
                      >
                        略過此筆
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={() => void syncNow()}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-sm font-extrabold text-white active:scale-95 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                立即重試同步
              </button>
              <button
                type="button"
                onClick={discardAllFailedOps}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-bold text-rose-800 dark:text-rose-200 active:scale-95"
              >
                <Trash2 className="h-4 w-4" />
                放棄全部並刷新
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 已被其他隊友刪除的衝突通知 */}
      {deletedConflictNotice && (
        <div className="mx-auto max-w-2xl px-3 pt-2.5">
          <div className="flex items-start justify-between gap-2 rounded-2xl border-2 border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/75 p-3.5 text-amber-950 dark:text-amber-200 shadow-sm">
            <div className="flex items-start gap-2 text-sm font-bold leading-relaxed">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-amber-800 dark:text-amber-400" />
              <span>{deletedConflictNotice}</span>
            </div>
            <button
              type="button"
              onClick={dismissDeletedConflictNotice}
              className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl text-amber-900 dark:text-amber-300"
              aria-label="關閉刪除衝突提示"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* App 內新留言即時跳出橫幅（點擊直達留言板） */}
      {incomingBanner && activeTab !== 'board' && (
        <div className="mx-auto max-w-2xl px-3 pt-2.5">
          <div className="flex items-start justify-between gap-2 rounded-2xl border-2 border-sky-500 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/90 p-3 shadow-md">
            <button
              type="button"
              onClick={() => {
                navigateToTab('board');
                dismissIncomingBanner();
              }}
              className="flex min-h-[48px] min-w-0 flex-1 items-start gap-2.5 text-left"
            >
              <BellRing className="h-5 w-5 shrink-0 mt-0.5 text-sky-700 dark:text-sky-400 animate-bounce" />
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-sky-950 dark:text-sky-200">
                  [{incomingBanner.category}] {incomingBanner.authorName}
                  {incomingBanner.count > 1 ? ` 等 ${incomingBanner.count} 則新留言` : ' 發布新留言'}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-slate-700 dark:text-slate-200 line-clamp-2">
                  {incomingBanner.content}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={dismissIncomingBanner}
              className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-sky-100 dark:hover:bg-sky-900"
              aria-label="關閉新留言提醒"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-3 py-4">
        {activeTab === 'trip' && <MyTodoCard onNavigateTab={navigateToTab} />}
        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'trip' && <TripTab />}
          {activeTab === 'personal' && <PersonalGearTab />}
          {activeTab === 'group' && <GroupGearTab />}
          {activeTab === 'meals' && <MealsTab />}
          {activeTab === 'split' && <SplitBillTab />}
          {activeTab === 'logs' && <TripLogTab />}
          {activeTab === 'board' && <MessageBoardTab />}
        </Suspense>
      </main>

      {!keyboardOpen && (
        <BottomNav
          activeTab={activeTab}
          unreadBoardCount={unreadBoardCount}
          onChange={navigateToTab}
        />
      )}

      {/* 首次通關密語或手動開啟設定 */}
      <PasscodeModal
        isOpen={settingsOpen || needsPasscode}
        forceRequired={needsPasscode && !settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      {/* 首次登入或點擊上方姓名時選擇隊員身分（本機記住） */}
      <IdentityPickerModal />

      {/* Stage D 頂部入口功能彈窗（按需懶載入，皆使用 ModalPortal 支援安卓返回鍵與離線開啟） */}
      <Suspense fallback={null}>
        {emergencyOpen && (
          <EmergencyDrawer isOpen={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
        )}
        {weatherOpen && (
          <TripWeatherModal isOpen={weatherOpen} onClose={() => setWeatherOpen(false)} />
        )}
        {preTripOpen && (
          <PreTripCheckModal
            isOpen={preTripOpen}
            onClose={() => setPreTripOpen(false)}
            onNavigateTab={navigateToTab}
          />
        )}
      </Suspense>

      {/* 輕量浮動 Toast 提示（避開底部導覽列與 iPhone Home Indicator） */}
      {toastMessage && (
        <div
          role="status"
          style={{
            bottom: keyboardOpen
              ? '1rem'
              : 'calc(5rem + env(safe-area-inset-bottom))',
          }}
          className="fixed left-1/2 z-40 max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-900/95 dark:bg-sky-400 px-4 py-2.5 text-center text-sm font-extrabold text-white dark:text-slate-950 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <BackNavigationProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BackNavigationProvider>
  );
}
