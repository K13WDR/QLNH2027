import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  Cloud,
  CloudOff,
  CloudSun,
  Moon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Snowflake,
  Sun,
  SunMoon,
  UserCircle2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';

interface TopStatusBarProps {
  onOpenSettings: () => void;
  onOpenEmergency: () => void;
  onOpenWeather: () => void;
  onOpenPreTrip: () => void;
}

function formatRelativeSyncTime(iso: string | null, nowMs: number): {
  label: string;
  isStale: boolean;
} {
  if (!iso) return { label: '尚未與試算表同步', isStale: false };
  const t = new Date(iso).getTime();
  if (isNaN(t)) return { label: '尚未與試算表同步', isStale: false };
  const diffMs = Math.max(0, nowMs - t);
  const mins = Math.floor(diffMs / 60000);
  const isStale = diffMs >= 2 * 60 * 60 * 1000; // 超過 2 小時顯示警示色
  if (mins < 1) return { label: '最後同步：剛剛', isStale: false };
  if (mins < 60) return { label: `最後同步：${mins} 分鐘前`, isStale: false };
  const hours = Math.floor(mins / 60);
  if (hours < 24) return { label: `最後同步：${hours} 小時前`, isStale };
  const days = Math.floor(hours / 24);
  return { label: `最後同步：${days} 天前`, isStale: true };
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

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const pendingCount = syncQueue.length;
  const syncAge = formatRelativeSyncTime(lastSyncedAt, nowMs);

  const me = data.人員.find((m) => m.人員ID === myMemberId);
  const myCar = data.車輛.find((v) => v.車輛ID === me?.搭乘車輛ID);
  const myPalette = getCarPalette(myCar?.色系標籤);

  return (
    <header className="sticky top-0 z-30 safe-top border-b border-slate-300/90 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md shadow-sm">
      <div className="mx-auto max-w-2xl px-3 pt-2 pb-2 space-y-1.5">
        {/* 第一排：登入身分膠囊 + 右側主要按鈕（支援 130% 放大換行不擠壓，皆達 ≥ 48px 觸控） */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={openIdentityPicker}
              className={`flex min-h-[48px] min-w-0 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-sm font-extrabold transition-transform active:scale-95 ${
                me
                  ? `${myPalette.badgeBg} ${myPalette.badgeText} ${myPalette.badgeBorder}`
                  : 'border-amber-600 bg-amber-100 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100'
              }`}
              title="點擊切換登入隊員身分"
            >
              {me ? (
                <>
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: myPalette.swatchHex }}
                  />
                  <span className="truncate max-w-[120px] sm:max-w-[180px]">{me.姓名}</span>
                </>
              ) : (
                <>
                  <UserCircle2 className="h-4 w-4 shrink-0" />
                  <span>選擇身分</span>
                </>
              )}
            </button>

            {pendingCount > 0 && (
              <span className="shrink-0 rounded-full bg-amber-700 dark:bg-amber-400 px-2.5 py-1 text-xs font-extrabold text-white dark:text-slate-950 shadow-sm">
                待同步 {pendingCount}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={syncState === 'syncing'}
              className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold transition-all active:scale-95 ${
                pendingCount > 0
                  ? 'bg-amber-700 text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm hover:bg-amber-800'
                  : 'bg-slate-900 text-white dark:bg-sky-400 dark:text-slate-950 hover:bg-slate-800'
              } disabled:opacity-60`}
              aria-label="立即同步"
            >
              <RefreshCw className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              <span>{syncState === 'syncing' ? '同步中' : '同步'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-amber-300 active:scale-95"
              title={
                theme === 'system'
                  ? '目前：跟隨系統自動日夜（點擊切換深色）'
                  : theme === 'dark'
                    ? '目前：深色模式（點擊切換淺色）'
                    : '目前：淺色模式（點擊改回跟隨系統）'
              }
              aria-label="切換外觀主題（跟隨系統／深色／淺色）"
            >
              {theme === 'system' ? (
                <SunMoon className="h-5 w-5" />
              ) : theme === 'dark' ? (
                <Moon className="h-5 w-5" />
              ) : (
                <Sun className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 active:scale-95"
              aria-label="後端與通關密語設定"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 第二排：精簡連線與同步狀態條（字體 ≥ 12px，對比 ≥ 4.5:1） */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                isOnline
                  ? 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950/90 dark:text-emerald-200'
                  : 'bg-amber-100 text-amber-950 dark:bg-amber-950/90 dark:text-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? '線上' : '離線'}
            </span>

            <span className="inline-flex items-center gap-1 font-bold truncate">
              {isMockMode ? (
                <>
                  <CloudOff className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                  展示模式
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  試算表同步
                </>
              )}
            </span>
          </div>

          <span className="font-semibold">
            {syncError ? (
              <span className="font-bold text-rose-700 dark:text-rose-300">{syncError}</span>
            ) : syncAge.isStale ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/90 px-2 py-0.5 text-xs font-extrabold text-amber-950 dark:text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                {syncAge.label}
              </span>
            ) : (
              syncAge.label
            )}
          </span>
        </div>

        {/* 第三排：頂部快捷工具列（緊急 / 行程天氣 / 出發檢核 / 雪地模式 — 不佔用第 8 個底部頁籤） */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onOpenEmergency}
            className="inline-flex min-h-[44px] flex-1 min-w-[72px] items-center justify-center gap-1 rounded-xl bg-rose-700 px-2.5 py-1.5 text-xs font-black text-white shadow-sm active:scale-95"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>緊急</span>
          </button>

          <button
            type="button"
            onClick={onOpenWeather}
            className="inline-flex min-h-[44px] flex-1 min-w-[82px] items-center justify-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-extrabold text-slate-900 dark:text-slate-100 active:scale-95"
          >
            <CloudSun className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
            <span>行程天氣</span>
          </button>

          <button
            type="button"
            onClick={onOpenPreTrip}
            className="inline-flex min-h-[44px] flex-1 min-w-[82px] items-center justify-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-extrabold text-slate-900 dark:text-slate-100 active:scale-95"
          >
            <ClipboardCheck className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>出發檢核</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleSnowMode()}
            aria-pressed={snowMode}
            className={`inline-flex min-h-[44px] flex-1 min-w-[82px] items-center justify-center gap-1 rounded-xl border-2 px-2.5 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
              snowMode
                ? 'border-sky-700 bg-sky-700 text-white dark:border-sky-300 dark:bg-sky-400 dark:text-slate-950 shadow-sm'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100'
            }`}
          >
            <Snowflake className="h-4 w-4 shrink-0" />
            <span>{snowMode ? (wakeLockActive ? '雪地常亮' : '雪地模式') : '雪地模式'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
