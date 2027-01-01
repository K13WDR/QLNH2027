import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  HardDrive,
  Map as MapIcon,
  RefreshCw,
  Snowflake,
  Truck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getMeta } from '../../db/idb';
import type { TabKey } from '../../types/schema';
import type { CachedWeatherForecast } from '../../utils/sunWeather';
import { getMemberSnowGearCheck } from '../../utils/todoSummary';
import { ModalPortal } from '../common/ModalPortal';

interface PreTripCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: TabKey) => void;
}

export function PreTripCheckModal({
  isOpen,
  onClose,
  onNavigateTab,
}: PreTripCheckModalProps) {
  const {
    data,
    myMemberId,
    isOnline,
    isMockMode,
    syncQueue,
    failedSyncOps,
    lastSyncedAt,
    syncState,
    syncNow,
  } = useApp();

  const [swActive, setSwActive] = useState<boolean>(false);
  const [hasWeatherCache, setHasWeatherCache] = useState<boolean>(false);
  const tripId = data.行程資訊[0]?.行程ID || 'T01';
  const gpxStorageKey = `wm_gpx_downloaded_${tripId}`;
  const [gpxDownloaded, setGpxDownloaded] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setSwActive(
      typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        Boolean(navigator.serviceWorker.controller),
    );
    void getMeta<CachedWeatherForecast>('weatherForecastCache').then((w) => {
      setHasWeatherCache(Boolean(w && w.fetchedAt));
    });
    try {
      setGpxDownloaded(localStorage.getItem(gpxStorageKey) === 'true');
    } catch {
      setGpxDownloaded(false);
    }
  }, [isOpen, gpxStorageKey]);

  function toggleGpxDownloaded(checked: boolean) {
    setGpxDownloaded(checked);
    try {
      localStorage.setItem(gpxStorageKey, String(checked));
    } catch {
      // ignore
    }
  }

  const members = data.人員;
  const vehicles = data.車輛;
  const groupGear = data.團體裝備;

  // 1. 個人未打包的 ★雪季必備裝備（沿用 getMemberSnowGearCheck，尊重「不攜帶」標記）
  const activeMemberId = myMemberId || members[0]?.人員ID || '';
  const activeMemberName =
    members.find((m) => m.人員ID === activeMemberId)?.姓名 || '目前隊員';

  const mySnowCheck = useMemo(
    () => getMemberSnowGearCheck(activeMemberId, data),
    [activeMemberId, data],
  );
  const myUnpackedSnow = mySnowCheck.unpackedSnowItems;

  // 全隊各員必備裝備缺漏概況
  const teamSnowMissing = useMemo(() => {
    return members.map((m) => {
      const check = getMemberSnowGearCheck(m.人員ID, data);
      return { member: m, missingCount: check.unpackedSnowItems.length };
    });
  }, [members, data]);

  // 2. 無人負責或未分車的團體公裝
  const unassignedOwnerGear = useMemo(
    () =>
      groupGear.filter(
        (g) => !g.裝備負責人ID || !members.some((m) => m.人員ID === g.裝備負責人ID),
      ),
    [groupGear, members],
  );
  const unassignedCarGear = useMemo(
    () =>
      groupGear.filter(
        (g) => !g.攜帶車輛ID || !vehicles.some((v) => v.車輛ID === g.攜帶車輛ID),
      ),
    [groupGear, vehicles],
  );

  // 3. 離線資料庫狀態檢查
  const offlineRecordsCount =
    data.行程資訊.length +
    data.車輛.length +
    data.人員.length +
    data.團體裝備.length +
    data.個人裝備目錄.length +
    data.個人裝備填寫.length +
    data.分帳明細.length +
    data.行程記錄.length +
    data.餐食規劃.length;

  const isOfflineDataReady =
    data.個人裝備目錄.length > 0 && data.人員.length > 0 && data.團體裝備.length > 0;

  const allChecksGreen =
    myUnpackedSnow.length === 0 &&
    unassignedOwnerGear.length === 0 &&
    unassignedCarGear.length === 0 &&
    syncQueue.length === 0 &&
    isOfflineDataReady &&
    gpxDownloaded;

  function jumpTo(tab: TabKey) {
    onClose();
    onNavigateTab(tab);
  }

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="modal-sheet space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-sky-700 dark:text-sky-400 shrink-0" />
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                出發前安全檢核清單
              </h2>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                起登前最後確認：必備裝備・公裝分配・離線地圖・離線快取
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200"
            aria-label="關閉出發檢核"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* 總體狀態橫幅 */}
        <div
          className={`flex items-center gap-2.5 rounded-2xl border-2 p-3.5 text-sm font-extrabold ${
            allChecksGreen
              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200'
              : 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200'
          }`}
        >
          {allChecksGreen ? (
            <>
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <span>太棒了！您的雪季必備裝備、公裝指派、雲端同步與離線快取皆已就緒。</span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-6 w-6 shrink-0 text-amber-800 dark:text-amber-400" />
              <span>出發前仍有以下項目建議完成確認，避免入山後漏裝備或離線缺資料。</span>
            </>
          )}
        </div>

        {/* 1. 未打包的 ★雪季必備個人裝備 */}
        <section className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Snowflake className="h-5 w-5 text-sky-700 dark:text-sky-400 shrink-0" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {activeMemberName} 未打包雪季必備（{myUnpackedSnow.length} / {mySnowCheck.requiredSnowTotal}）
              </h3>
            </div>
            <button
              type="button"
              onClick={() => jumpTo('personal')}
              className="min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-extrabold text-sky-800 dark:text-sky-300"
            >
              前往個裝頁
            </button>
          </div>

          {myUnpackedSnow.length === 0 ? (
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              ✓ 所有需攜帶的 {mySnowCheck.requiredSnowTotal} 項雪季必備裝備皆已勾選打包確認！
              {mySnowCheck.skippedSnowCount > 0 ? `（另標記不帶 ${mySnowCheck.skippedSnowCount} 項）` : ''}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {myUnpackedSnow.map((item) => (
                <span
                  key={item.目錄ID}
                  className="rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-2 py-1 text-xs font-bold text-rose-900 dark:text-rose-200"
                >
                  {item.裝備項目.split('（')[0]}
                </span>
              ))}
            </div>
          )}

          {/* 全隊必備缺漏簡表 */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              全隊必備裝備未打包數：
            </div>
            <div className="flex flex-wrap gap-1.5">
              {teamSnowMissing.map(({ member, missingCount }) => (
                <span
                  key={member.人員ID}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                    missingCount === 0
                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200'
                      : 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {member.姓名}：{missingCount === 0 ? '已完成 ✓' : `缺 ${missingCount} 項`}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 2. 無人負責或未分車的團體公裝 */}
        <section className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-indigo-700 dark:text-indigo-400 shrink-0" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                公裝責任與車輛指派
              </h3>
            </div>
            <button
              type="button"
              onClick={() => jumpTo('group')}
              className="min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-extrabold text-sky-800 dark:text-sky-300"
            >
              前往公裝頁
            </button>
          </div>

          {unassignedOwnerGear.length === 0 && unassignedCarGear.length === 0 ? (
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              ✓ 全部 {groupGear.length} 項團體公裝皆已指派負責人與載運車輛！
            </div>
          ) : (
            <div className="space-y-1.5 text-xs font-bold">
              {unassignedOwnerGear.length > 0 && (
                <div className="text-rose-800 dark:text-rose-300">
                  • 無人負責的公裝（{unassignedOwnerGear.length} 項）：
                  {unassignedOwnerGear.map((g) => g.裝備項目).join('、')}
                </div>
              )}
              {unassignedCarGear.length > 0 && (
                <div className="text-amber-900 dark:text-amber-300">
                  • 尚未分車的公裝（{unassignedCarGear.length} 項）：
                  {unassignedCarGear.map((g) => g.裝備項目).join('、')}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 3. 離線地圖軌跡確認（優先級高於離線快取與雲端同步檢查） */}
        <section className="rounded-2xl border-2 border-teal-300 dark:border-teal-700 bg-teal-50/50 dark:bg-teal-950/25 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapIcon className="h-5 w-5 text-teal-700 dark:text-teal-400 shrink-0" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                離線地圖軌跡確認
              </h3>
            </div>
            <button
              type="button"
              onClick={() => jumpTo('logs')}
              className="min-h-[44px] rounded-xl bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 px-3 py-1.5 text-xs font-extrabold text-teal-800 dark:text-teal-300"
            >
              地圖下載連結
            </button>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 p-3 text-xs font-extrabold text-slate-800 dark:text-slate-100">
            <input
              type="checkbox"
              checked={gpxDownloaded}
              onChange={(e) => toggleGpxDownloaded(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-teal-700"
            />
            <span>
              我已將本趟 GPX 軌跡下載到手機的離線地圖 App（如魯地圖、Hikingbook、Gaia GPS），入山無訊號也能導航
            </span>
          </label>
        </section>

        {/* 4. 待同步佇列與離線資料就緒狀態 */}
        <section className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                離線快取與雲端同步檢查
              </h3>
            </div>
            {isOnline && !isMockMode && (
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={() => void syncNow()}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-slate-900 dark:bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-white dark:text-slate-950 active:scale-95 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                立即同步
              </button>
            )}
          </div>

          <ul className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Backpack className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                未同步異動佇列
              </span>
              <span
                className={
                  syncQueue.length === 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-800 dark:text-amber-300'
                }
              >
                {syncQueue.length === 0
                  ? '0 筆（已全數同步 ✓）'
                  : `${syncQueue.length} 筆待同步${
                      failedSyncOps.length > 0 ? `（含 ${failedSyncOps.length} 筆失敗）` : ''
                    }`}
              </span>
            </li>

            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                IndexedDB 離線資料
              </span>
              <span
                className={
                  isOfflineDataReady
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-300'
                }
              >
                {isOfflineDataReady
                  ? `已快取 ${offlineRecordsCount} 筆紀錄 ✓`
                  : '資料尚未完整下載'}
              </span>
            </li>

            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <CloudOff className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                PWA 離線程式快取（Service Worker）
              </span>
              <span
                className={
                  swActive
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-800 dark:text-amber-300'
                }
              >
                {swActive ? '已啟用（斷網可開頁 ✓）' : '尚未接管（正式部署版自動啟用）'}
              </span>
            </li>

            <li className="flex items-center justify-between gap-2">
              <span>山區天氣預報離線快取</span>
              <span
                className={
                  hasWeatherCache
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-600 dark:text-slate-300'
                }
              >
                {hasWeatherCache ? '已快取 ✓' : '尚未點開「行程天氣」下載'}
              </span>
            </li>

            {lastSyncedAt && (
              <li className="text-slate-600 dark:text-slate-300 font-semibold pt-1">
                最後雲端同步：{new Date(lastSyncedAt).toLocaleString('zh-TW')}
              </li>
            )}
          </ul>
        </section>
      </div>
    </ModalPortal>
  );
}
