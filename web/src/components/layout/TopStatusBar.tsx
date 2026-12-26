import { Cloud, CloudOff, Moon, RefreshCw, Settings, Sun, Wifi, WifiOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface TopStatusBarProps {
  onOpenSettings: () => void;
}

export function TopStatusBar({ onOpenSettings }: TopStatusBarProps) {
  const {
    isOnline,
    isMockMode,
    syncQueue,
    syncState,
    syncError,
    lastSyncedAt,
    theme,
    toggleTheme,
    syncNow,
  } = useApp();

  const pendingCount = syncQueue.length;
  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-300 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2.5">
        {/* 左側：連線與同步狀態 */}
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
              isOnline
                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                : 'bg-amber-100 text-amber-950 dark:bg-amber-950/90 dark:text-amber-300 border border-amber-400 dark:border-amber-700'
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span>{isOnline ? '線上' : '離線'}</span>
          </div>

          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
              {isMockMode ? (
                <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300">
                  <CloudOff className="h-3.5 w-3.5 shrink-0" />
                  展示模式
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  Google 試算表
                </span>
              )}
              {pendingCount > 0 && (
                <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white dark:text-slate-950">
                  待同步 {pendingCount}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {syncError
                ? syncError
                : formattedTime
                  ? `上次同步 ${formattedTime}`
                  : isMockMode
                    ? '本機 IndexedDB 離線運作中'
                    : '尚未同步'}
            </div>
          </div>
        </div>

        {/* 右側：同步、主題切換、設定 */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncState === 'syncing'}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition-all active:scale-95 ${
              pendingCount > 0
                ? 'bg-amber-500 text-white dark:text-slate-950 shadow-sm hover:bg-amber-600'
                : 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 hover:bg-slate-800'
            } disabled:opacity-60`}
            aria-label="立即同步"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
            <span>{syncState === 'syncing' ? '同步中' : '同步'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-amber-300 active:scale-95"
            aria-label="切換深色／高對比模式"
            title={theme === 'dark' ? '切換為清爽亮色模式' : '切換為高對比深色模式'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
            aria-label="後端與通關密語設定"
            title="GAS 連線與通關密語設定"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
