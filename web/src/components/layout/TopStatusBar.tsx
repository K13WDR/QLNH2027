import {
  ClipboardCheck,
  CloudSun,
  Moon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Snowflake,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';

interface TopStatusBarProps {
  onOpenSettings: () => void;
  onOpenEmergency: () => void;
  onOpenWeather: () => void;
  onOpenPreTrip: () => void;
}

export function TopStatusBar({
  onOpenSettings,
  onOpenEmergency,
  onOpenWeather,
  onOpenPreTrip,
}: TopStatusBarProps) {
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
    snowMode,
    wakeLockActive,
    toggleTheme,
    toggleSnowMode,
    syncNow,
    openIdentityPicker,
  } = useApp();

  const pendingCount = syncQueue.length;
  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : null;

  const me = data.人員.find((m) => m.人員ID === myMemberId);
  const myCar = data.車輛.find((v) => v.車輛ID === me?.搭乘車輛ID);
  const myPalette = getCarPalette(myCar?.色系標籤);
  const endsWithParen = /[）)]$/.test(me?.姓名 || '');

  // 用隊員看得懂的實際狀態取代系統術語
  const statusText = syncError
    ? syncError
    : !isOnline
      ? pendingCount > 0
        ? `離線中，${pendingCount} 筆尚未同步`
        : '離線中，變更會先存在手機'
      : isMockMode
        ? pendingCount > 0
          ? `展示模式，${pendingCount} 筆尚未同步`
          : '展示模式'
        : pendingCount > 0
          ? `${pendingCount} 筆尚未同步`
          : formattedTime
            ? `已同步 ${formattedTime}`
            : '已連線';

  return (
    <header className="sticky top-0 z-30 safe-top border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto max-w-2xl px-4 py-2 space-y-2">
        {/* 第一排：身分選擇 + 同步／深色／設定 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={openIdentityPicker}
            className={`inline-flex min-h-[48px] max-w-full items-center gap-2 rounded-full border text-sm font-semibold leading-[1.4] transition-colors active:opacity-80 ${
              endsWithParen ? 'pl-3 pr-2.5' : 'px-3'
            } ${
              me
                ? `${myPalette.badgeBg} ${myPalette.badgeText} ${myPalette.badgeBorder}`
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
            }`}
            aria-label="切換登入隊員身分"
          >
            {me ? (
              <>
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: myPalette.swatchHex }}
                />
                <span className="truncate max-w-[140px] sm:max-w-[200px]">{me.姓名}</span>
              </>
            ) : (
              <>
                <UserCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>選擇身分</span>
              </>
            )}
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={syncState === 'syncing'}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
                pendingCount > 0
                  ? 'border-2 border-amber-600 dark:border-amber-400 bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200'
                  : 'bg-slate-900 dark:bg-sky-400 text-white dark:text-slate-950 active:bg-slate-700'
              }`}
              aria-label="立即同步"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {syncState === 'syncing'
                  ? '同步中'
                  : pendingCount > 0
                    ? `同步 (${pendingCount})`
                    : '同步'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800"
              aria-label={theme === 'dark' ? '切換為淺色模式' : '切換為深色模式'}
            >
              {theme === 'dark' ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800"
              aria-label="連線與隱私設定"
            >
              <Settings className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 第二排：實際同步狀態 + 快捷工具（緊急／天氣／檢核／雪地模式） */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-normal leading-[1.4]">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full shrink-0 ${
                syncError
                  ? 'bg-rose-600 dark:bg-rose-400'
                  : !isOnline
                    ? 'bg-amber-600 dark:bg-amber-400'
                    : pendingCount > 0
                      ? 'bg-amber-600 dark:bg-amber-400'
                      : 'bg-emerald-600 dark:bg-emerald-400'
              }`}
            />
            <span
              className={
                syncError
                  ? 'font-semibold text-rose-700 dark:text-rose-400'
                  : 'text-slate-600 dark:text-slate-400'
              }
            >
              {statusText}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenEmergency}
            className="inline-flex min-h-[48px] flex-1 min-w-[68px] items-center justify-center gap-1 rounded-lg bg-rose-700 dark:bg-rose-500 px-2 text-sm font-semibold text-white dark:text-slate-950 active:bg-rose-800 transition-colors"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>緊急</span>
          </button>

          <button
            type="button"
            onClick={onOpenWeather}
            className="inline-flex min-h-[48px] flex-1 min-w-[68px] items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-sm font-semibold text-slate-900 dark:text-slate-100 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
          >
            <CloudSun className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span>天氣</span>
          </button>

          <button
            type="button"
            onClick={onOpenPreTrip}
            className="inline-flex min-h-[48px] flex-1 min-w-[68px] items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-sm font-semibold text-slate-900 dark:text-slate-100 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
          >
            <ClipboardCheck className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <span>檢核</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleSnowMode()}
            aria-pressed={snowMode}
            className={`inline-flex min-h-[48px] flex-1 min-w-[68px] items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold transition-colors ${
              snowMode
                ? 'border-2 border-slate-900 dark:border-sky-400 bg-slate-900 dark:bg-sky-400 text-white dark:text-slate-950'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 active:bg-slate-100 dark:active:bg-slate-800'
            }`}
          >
            <Snowflake className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{snowMode && wakeLockActive ? '常亮' : '雪地'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
