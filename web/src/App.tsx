import { useEffect, useState } from 'react';
import { BellRing, Mountain, X } from 'lucide-react';
import { BottomNav } from './components/layout/BottomNav';
import { IdentityPickerModal } from './components/layout/IdentityPickerModal';
import { PasscodeModal } from './components/layout/PasscodeModal';
import { TopStatusBar } from './components/layout/TopStatusBar';
import { GroupGearTab } from './components/tabs/GroupGearTab';
import { MealsTab } from './components/tabs/MealsTab';
import { MessageBoardTab } from './components/tabs/MessageBoardTab';
import { PersonalGearTab } from './components/tabs/PersonalGearTab';
import { SplitBillTab } from './components/tabs/SplitBillTab';
import { TripLogTab } from './components/tabs/TripLogTab';
import { TripTab } from './components/tabs/TripTab';
import { AppProvider, useApp } from './context/AppContext';
import type { TabKey } from './types/schema';

function AppShell() {
  const {
    data,
    isLoading,
    needsPasscode,
    toastMessage,
    unreadBoardCount,
    incomingBanner,
    markBoardRead,
    dismissIncomingBanner,
  } = useApp();
  const [activeTab, setActiveTab] = useState<TabKey>('trip');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 進入或停留在留言板頁籤時自動將現有留言標記為已讀
  useEffect(() => {
    if (activeTab === 'board') {
      markBoardRead();
    }
  }, [activeTab, data.留言板.length, markBoardRead]);

  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <Mountain className="h-10 w-10 animate-pulse text-sky-600 dark:text-sky-400" />
        <p className="text-sm font-extrabold">正在載入離線資料庫...</p>
      </div>
    );
  }

  return (
    <div
      className="min-h-[100dvh] bg-slate-100 dark:bg-slate-950"
      style={{ paddingBottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
    >
      <TopStatusBar onOpenSettings={() => setSettingsOpen(true)} />

      {/* App 內新留言即時跳出橫幅（點擊直達留言板） */}
      {incomingBanner && activeTab !== 'board' && (
        <div className="mx-auto max-w-2xl px-3 pt-2.5">
          <div className="flex items-start justify-between gap-2 rounded-2xl border-2 border-sky-400 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/90 p-3 shadow-md">
            <button
              type="button"
              onClick={() => {
                setActiveTab('board');
                dismissIncomingBanner();
              }}
              className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
            >
              <BellRing className="h-5 w-5 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400 animate-bounce" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                  [{incomingBanner.category}] {incomingBanner.authorName}
                  {incomingBanner.count > 1 ? ` 等 ${incomingBanner.count} 則新留言` : ' 發布新留言'}
                </div>
                <div className="mt-0.5 text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                  {incomingBanner.content}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={dismissIncomingBanner}
              className="rounded-lg p-1 text-slate-500 hover:bg-sky-100 dark:hover:bg-sky-900"
              aria-label="關閉新留言提醒"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-3 py-4">
        {activeTab === 'trip' && <TripTab />}
        {activeTab === 'personal' && <PersonalGearTab />}
        {activeTab === 'group' && <GroupGearTab />}
        {activeTab === 'meals' && <MealsTab />}
        {activeTab === 'split' && <SplitBillTab />}
        {activeTab === 'logs' && <TripLogTab />}
        {activeTab === 'board' && <MessageBoardTab />}
      </main>

      <BottomNav
        activeTab={activeTab}
        unreadBoardCount={unreadBoardCount}
        onChange={setActiveTab}
      />

      {/* 首次通關密語或手動開啟設定 */}
      <PasscodeModal
        isOpen={settingsOpen || needsPasscode}
        forceRequired={needsPasscode && !settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      {/* 首次登入或點擊上方姓名時選擇隊員身分（本機記住） */}
      <IdentityPickerModal />

      {/* 輕量浮動 Toast 提示（避開底部導覽列與 iPhone Home Indicator） */}
      {toastMessage && (
        <div
          role="status"
          style={{ bottom: 'calc(4.75rem + env(safe-area-inset-bottom))' }}
          className="fixed left-1/2 z-40 max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-900/95 dark:bg-sky-500 px-4 py-2 text-center text-xs font-extrabold text-white dark:text-slate-950 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
