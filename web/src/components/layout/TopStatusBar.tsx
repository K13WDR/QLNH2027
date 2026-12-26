import {
  Cloud,
  CloudOff,
  Moon,
  RefreshCw,
  Settings,
  Sun,
  UserCircle2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';

interface TopStatusBarProps {
  onOpenSettings: () => void;
}

export function TopStatusBar({ onOpenSettings }: TopStatusBarProps) {
  const {
    data,
    myMemberId,
    isOnline,
    isMockMode,
    syncQueue,
    syncState,
    syncError,
    lastSyncedAt,
    theme,
    toggleTheme,
    syncNow,
    openIdentityPicker,
  } = useApp();

  const pendingCount = syncQueue.length;
  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const me = data.人員.find((m) => m.人員ID === myMemberId);
  const myCar = data.車輛.find((v) => v.車輛ID === me?.搭乘車輛ID);
  const myPalette = getCarPalette(myCar?.色系標籤);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-300 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3 py-2">
        {/* 左側：連線狀態 + 登入身分快速切換 */}
        <div className="flex min-w-0 items-center gap-1.5">
          <div
            className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${
              isOnline
                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                : 'bg-amber-100 text-amber-950 dark:bg-amber-950/90 dark:text-amber-300 border border-amber-400 dark:border-amber-700'
            }`}
          >
            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            <span>{isOnline ? '線上' : '離線'}</span>
          </div>

          <button
            type="button"
            onClick={openIdentityPicker}
            className={`flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold transition-transform active:scale-95 ${
              me
                ? `${myPalette.badgeBg} ${myPalette.badgeText} ${myPalette.badgeBorder}`
                : 'border-amber-400 bg-amber-100 text-amber-950 dark:bg-amber-900/50 dark:text-amber-200'
            }`}
            title="點擊切換登入隊員身分"
          >
            {me ? (
              <>
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: myPalette.swatchHex }}
                />
                <span className="truncate max-w-[96px] sm:max-w-[140px]">{me.姓名}</span>
              </>
            ) : (
              <>
                <UserCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>選身分</span>
              </>
            )}
          </button>

          {pendingCount > 0 && (
            <span className="shrink-0 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white dark:text-slate-950">
              待同步 {pendingCount}
            </span>
          )}
        </div>

        {/* 右側：同步、主題切換、設定 */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncState === 'syncing'}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-extrabold transition-all active:scale-95 ${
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
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
            aria-label="後端與通關密語設定"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 次要狀態微列 */}
      <div className="mx-auto flex max-w-2xl items-center justify-between px-3 pb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1 font-semibold truncate">
          {isMockMode ? (
            <>
              <CloudOff className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
              展示模式（本機 IndexedDB）
            </>
          ) : (
            <>
              <Cloud className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Google 試算表同步
            </>
          )}
        </span>
        <span className="truncate ml-2">
          {syncError ? (
            <span className="font-bold text-rose-600 dark:text-rose-400">{syncError}</span>
          ) : formattedTime ? (
            `上次同步 ${formattedTime}`
          ) : (
            '離線優先就緒'
          )}
        </span>
      </div>
    </header>
  );
}
