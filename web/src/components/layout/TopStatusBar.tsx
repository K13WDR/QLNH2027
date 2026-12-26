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
    <header className="sticky top-0 z-30 safe-top border-b border-slate-300/90 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md shadow-sm">
      <div className="mx-auto max-w-2xl px-3.5 pt-2.5 pb-2 space-y-1.5">
        {/* 第一排：登入身分膠囊 + 右側操作群（全部位於動態島安全區域下方） */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={openIdentityPicker}
              className={`flex min-h-[38px] min-w-0 items-center gap-1.5 rounded-full border-2 px-3 py-1 text-xs font-extrabold transition-transform active:scale-95 ${
                me
                  ? `${myPalette.badgeBg} ${myPalette.badgeText} ${myPalette.badgeBorder}`
                  : 'border-amber-400 bg-amber-100 text-amber-950 dark:bg-amber-900/50 dark:text-amber-200'
              }`}
              title="點擊切換登入隊員身分"
            >
              {me ? (
                <>
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: myPalette.swatchHex }}
                  />
                  <span className="truncate max-w-[115px] sm:max-w-[170px]">{me.姓名}</span>
                </>
              ) : (
                <>
                  <UserCircle2 className="h-4 w-4 shrink-0" />
                  <span>選擇身分</span>
                </>
              )}
            </button>

            {pendingCount > 0 && (
              <span className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-white dark:text-slate-950 shadow-sm">
                待同步 {pendingCount}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={syncState === 'syncing'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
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
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-amber-300 active:scale-95"
              aria-label="切換深色／高對比模式"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 active:scale-95"
              aria-label="後端與通關密語設定"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 第二排：精簡連線與同步狀態條 */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                isOnline
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-950 dark:bg-amber-950/90 dark:text-amber-300'
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? '線上' : '離線'}
            </span>

            <span className="inline-flex items-center gap-1 font-semibold truncate">
              {isMockMode ? (
                <>
                  <CloudOff className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
                  展示模式
                </>
              ) : (
                <>
                  <Cloud className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  試算表同步
                </>
              )}
            </span>
          </div>

          <span className="truncate">
            {syncError ? (
              <span className="font-bold text-rose-600 dark:text-rose-400">{syncError}</span>
            ) : formattedTime ? (
              `上次同步 ${formattedTime}`
            ) : (
              '離線優先就緒'
            )}
          </span>
        </div>
      </div>
    </header>
  );
}
