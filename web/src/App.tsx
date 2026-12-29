import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { BottomNav } from './components/layout/BottomNav';
import { IdentityPickerModal } from './components/layout/IdentityPickerModal';
import { PasscodeModal } from './components/layout/PasscodeModal';
import { TopStatusBar } from './components/layout/TopStatusBar';
import { EmergencyDrawer } from './components/overlays/EmergencyDrawer';
import { PreTripCheckModal } from './components/overlays/PreTripCheckModal';
import { TripWeatherModal } from './components/overlays/TripWeatherModal';
import { GroupGearTab } from './components/tabs/GroupGearTab';
import { MealsTab } from './components/tabs/MealsTab';
import { MessageBoardTab } from './components/tabs/MessageBoardTab';
import { PersonalGearTab } from './components/tabs/PersonalGearTab';
import { SplitBillTab } from './components/tabs/SplitBillTab';
import { TripLogTab } from './components/tabs/TripLogTab';
import { TripTab } from './components/tabs/TripTab';
import { AppProvider, useApp } from './context/AppContext';
import { BackNavigationProvider, useBackNavigation } from './context/BackNavigationContext';
import { useKeyboardOpen } from './hooks/useKeyboardOpen';
import type { TabKey } from './types/schema';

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

  useEffect(() => {
    if (activeTab === 'board') {
      markBoardRead();
    }
  }, [activeTab, data.留言板.length, markBoardRead]);

  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-slate-100 dark:bg-slate-950 px-4 text-slate-700 dark:text-slate-200">
        <p className="text-base font-semibold">正在載入資料...</p>
      </div>
    );
  }

  return (
    <div
      className="min-h-[100dvh] bg-slate-100 dark:bg-slate-950"
      style={{
        paddingBottom: keyboardOpen
          ? '24px'
          : 'calc(76px + env(safe-area-inset-bottom))',
      }}
    >
      <TopStatusBar
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenEmergency={() => setEmergencyOpen(true)}
        onOpenWeather={() => setWeatherOpen(true)}
        onOpenPreTrip={() => setPreTripOpen(true)}
      />

      {/* 雪地模式防休眠不支援提示 */}
      {snowMode && wakeLockUnsupported && (
        <div className="mx-auto max-w-2xl px-4 pt-3">
          <div className="rounded-xl border-2 border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 p-3 text-xs font-normal leading-[1.4] text-amber-950 dark:text-amber-200">
            雪地模式已開啟，但這支手機不支援自動防休眠，請於系統設定延長螢幕鎖定時間。
          </div>
        </div>
      )}

      {/* 同步失敗警示（直接顯示，絕不藏在 ⓘ 裡） */}
      {failedSyncOps.length > 0 && (
        <div className="mx-auto max-w-2xl px-4 pt-3">
          <div
            role="alert"
            className="rounded-xl border-2 border-rose-500 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/70 p-4 space-y-3"
          >
            <div>
              <div className="text-base font-bold leading-[1.25] text-rose-900 dark:text-rose-200">
                有 {failedSyncOps.length} 筆尚未同步成功
              </div>
              <ul className="mt-2 space-y-1 text-sm font-normal leading-[1.5] text-rose-900 dark:text-rose-200">
                {failedSyncOps.map((op) => (
                  <li key={op.opId} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-words">
                      {op.sheet}（{op.keyValue}）：{op.lastError}
                    </span>
                    <button
                      type="button"
                      onClick={() => discardFailedOp(op.opId)}
                      className="ui-btn-danger-text -mr-2"
                    >
                      略過這筆
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={() => void syncNow()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white active:bg-rose-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>重試同步</span>
              </button>
              <button
                type="button"
                onClick={discardAllFailedOps}
                className="ui-btn-secondary"
              >
                放棄全部並重新整理
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 已被隊友刪除的衝突通知 */}
      {deletedConflictNotice && (
        <div className="mx-auto max-w-2xl px-4 pt-3">
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-xl border-2 border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 p-4 text-sm font-normal leading-[1.55] text-amber-950 dark:text-amber-200"
          >
            <span>{deletedConflictNotice}</span>
            <button
              type="button"
              onClick={dismissDeletedConflictNotice}
              className="-my-2 -mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-amber-900 dark:text-amber-200"
              aria-label="關閉提示"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* 新留言橫幅 */}
      {incomingBanner && activeTab !== 'board' && (
        <div className="mx-auto max-w-2xl px-4 pt-3">
          <div className="flex items-start justify-between gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
            <button
              type="button"
              onClick={() => {
                navigateToTab('board');
                dismissIncomingBanner();
              }}
              className="min-h-[48px] min-w-0 flex-1 text-left"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                {incomingBanner.authorName}
                {incomingBanner.count > 1 ? ` 等 ${incomingBanner.count} 則新留言` : ' 發了新留言'}
              </div>
              <div className="mt-[2px] ui-sub line-clamp-2">{incomingBanner.content}</div>
            </button>
            <button
              type="button"
              onClick={dismissIncomingBanner}
              className="-mr-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉新留言通知"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 py-4">
        {activeTab === 'trip' && <TripTab />}
        {activeTab === 'personal' && <PersonalGearTab />}
        {activeTab === 'group' && <GroupGearTab />}
        {activeTab === 'meals' && <MealsTab />}
        {activeTab === 'split' && <SplitBillTab />}
        {activeTab === 'logs' && <TripLogTab />}
        {activeTab === 'board' && <MessageBoardTab />}
      </main>

      {!keyboardOpen && (
        <BottomNav
          activeTab={activeTab}
          unreadBoardCount={unreadBoardCount}
          onChange={navigateToTab}
        />
      )}

      <PasscodeModal
        isOpen={settingsOpen || needsPasscode}
        forceRequired={needsPasscode && !settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      <IdentityPickerModal />

      <EmergencyDrawer isOpen={emergencyOpen} onClose={() => setEmergencyOpen(false)} />
      <TripWeatherModal isOpen={weatherOpen} onClose={() => setWeatherOpen(false)} />
      <PreTripCheckModal
        isOpen={preTripOpen}
        onClose={() => setPreTripOpen(false)}
        onNavigateTab={navigateToTab}
      />

      {toastMessage && (
        <div
          role="status"
          style={{
            bottom: keyboardOpen
              ? '16px'
              : 'calc(72px + env(safe-area-inset-bottom))',
          }}
          className="fixed left-1/2 z-40 max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-900 dark:bg-sky-400 px-4 py-2.5 text-center text-sm font-semibold text-white dark:text-slate-950 shadow-lg"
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
