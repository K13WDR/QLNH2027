import { useState } from 'react';
import { Mountain } from 'lucide-react';
import { BottomNav } from './components/layout/BottomNav';
import { PasscodeModal } from './components/layout/PasscodeModal';
import { TopStatusBar } from './components/layout/TopStatusBar';
import { GroupGearTab } from './components/tabs/GroupGearTab';
import { PersonalGearTab } from './components/tabs/PersonalGearTab';
import { SplitBillTab } from './components/tabs/SplitBillTab';
import { TripTab } from './components/tabs/TripTab';
import { AppProvider, useApp } from './context/AppContext';
import type { TabKey } from './types/schema';

function AppShell() {
  const { isLoading, needsPasscode, toastMessage } = useApp();
  const [activeTab, setActiveTab] = useState<TabKey>('trip');
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <Mountain className="h-10 w-10 animate-pulse text-sky-600 dark:text-sky-400" />
        <p className="text-sm font-extrabold">正在載入離線資料庫...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 pb-24">
      <TopStatusBar onOpenSettings={() => setSettingsOpen(true)} />

      <main className="mx-auto max-w-2xl px-3 py-4">
        {activeTab === 'trip' && <TripTab />}
        {activeTab === 'personal' && <PersonalGearTab />}
        {activeTab === 'group' && <GroupGearTab />}
        {activeTab === 'split' && <SplitBillTab />}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />

      {/* 首次通關密語或手動開啟設定 */}
      <PasscodeModal
        isOpen={settingsOpen || needsPasscode}
        forceRequired={needsPasscode && !settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />

      {/* 輕量浮動 Toast 提示 */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-40 -translate-x-1/2 rounded-full bg-slate-900/95 dark:bg-sky-500 px-4 py-2 text-xs font-extrabold text-white dark:text-slate-950 shadow-lg whitespace-nowrap"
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
