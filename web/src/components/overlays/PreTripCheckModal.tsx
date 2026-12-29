import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getMeta } from '../../db/idb';
import type { TabKey } from '../../types/schema';
import type { CachedWeatherForecast } from '../../utils/sunWeather';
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
  }, [isOpen]);

  const members = data.人員;
  const vehicles = data.車輛;
  const catalog = data.個人裝備目錄;
  const entries = data.個人裝備填寫;
  const groupGear = data.團體裝備;

  const snowCatalog = useMemo(() => catalog.filter((c) => c.雪季必備), [catalog]);

  const activeMemberId = myMemberId || members[0]?.人員ID || '';
  const activeMemberName =
    members.find((m) => m.人員ID === activeMemberId)?.姓名 || '目前隊員';

  const myUnpackedSnow = useMemo(() => {
    if (!activeMemberId) return [];
    const packedIds = new Set(
      entries
        .filter((e) => e.人員ID === activeMemberId && e.已打包確認)
        .map((e) => e.目錄ID),
    );
    return snowCatalog.filter((c) => !packedIds.has(c.目錄ID));
  }, [activeMemberId, entries, snowCatalog]);

  const teamSnowMissing = useMemo(() => {
    return members.map((m) => {
      const packedIds = new Set(
        entries.filter((e) => e.人員ID === m.人員ID && e.已打包確認).map((e) => e.目錄ID),
      );
      const missingCount = snowCatalog.filter((c) => !packedIds.has(c.目錄ID)).length;
      return { member: m, missingCount };
    });
  }, [members, entries, snowCatalog]);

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

  function jumpTo(tab: TabKey) {
    onClose();
    onNavigateTab(tab);
  }

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="ui-sheet space-y-6">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="ui-title">出發前檢核</h2>
            <p className="mt-[2px] ui-sub">上山前確認裝備、公裝指派與手機離線存檔</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
            aria-label="關閉出發前檢核"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 1. 未打包的必備個人裝備 */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ui-title">
              必備裝備未打包（{myUnpackedSnow.length} / {snowCatalog.length}）
            </h3>
            <button
              type="button"
              onClick={() => jumpTo('personal')}
              className="ui-btn-text -mr-2"
            >
              看個裝
            </button>
          </div>

          <div className="ui-card p-4 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {activeMemberName}
            </div>
            {myUnpackedSnow.length === 0 ? (
              <p className="ui-body">全部 {snowCatalog.length} 項雪季必備裝備都已打勾。</p>
            ) : (
              <p className="ui-body text-rose-700 dark:text-rose-400">
                尚未打包：{myUnpackedSnow.map((item) => item.裝備項目.split('（')[0]).join('、')}
              </p>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 ui-sub">
              全隊缺漏：
              {teamSnowMissing
                .map(({ member, missingCount }) =>
                  `${member.姓名.replace(/[（(][^）)]*[）)]$/, '')} ${missingCount === 0 ? '已完成' : `缺 ${missingCount} 項`}`,
                )
                .join('、')}
            </div>
          </div>
        </section>

        {/* 2. 公裝指派 */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ui-title">公裝指派</h3>
            <button
              type="button"
              onClick={() => jumpTo('group')}
              className="ui-btn-text -mr-2"
            >
              看公裝
            </button>
          </div>

          <div className="ui-card p-4 space-y-2 text-sm">
            {unassignedOwnerGear.length === 0 && unassignedCarGear.length === 0 ? (
              <p className="ui-body">全部 {groupGear.length} 項公裝都已指派負責人和車輛。</p>
            ) : (
              <>
                {unassignedOwnerGear.length > 0 && (
                  <p className="text-rose-700 dark:text-rose-400">
                    無人負責（{unassignedOwnerGear.length} 項）：
                    {unassignedOwnerGear.map((g) => g.裝備項目).join('、')}
                  </p>
                )}
                {unassignedCarGear.length > 0 && (
                  <p className="text-amber-800 dark:text-amber-300">
                    未指派車輛（{unassignedCarGear.length} 項）：
                    {unassignedCarGear.map((g) => g.裝備項目).join('、')}
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* 3. 同步與離線狀態 */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ui-title">手機離線與同步</h3>
            {isOnline && !isMockMode && (
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={() => void syncNow()}
                className="ui-btn-text -mr-2"
              >
                <RefreshCw
                  className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>立即同步</span>
              </button>
            )}
          </div>

          <div className="ui-card ui-divider text-sm">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="text-slate-600 dark:text-slate-400">尚未同步</span>
              <span
                className={`font-semibold ${
                  syncQueue.length > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-50'
                }`}
              >
                {syncQueue.length === 0
                  ? '0 筆'
                  : `${syncQueue.length} 筆${failedSyncOps.length > 0 ? `（${failedSyncOps.length} 筆失敗）` : ''}`}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="text-slate-600 dark:text-slate-400">手機離線資料</span>
              <span className="font-semibold text-slate-900 dark:text-slate-50">
                {isOfflineDataReady ? `已存 ${offlineRecordsCount} 筆` : '尚未下載完整'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="text-slate-600 dark:text-slate-400">斷網開啟 App</span>
              <span className="font-semibold text-slate-900 dark:text-slate-50">
                {swActive ? '已就緒' : '重新整理後啟用'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className="text-slate-600 dark:text-slate-400">山區天氣存檔</span>
              <span className="font-semibold text-slate-900 dark:text-slate-50">
                {hasWeatherCache ? '已存檔' : '尚未開啟天氣頁'}
              </span>
            </div>
          </div>

          {lastSyncedAt && (
            <p className="px-1 ui-sub">
              最後同步：{new Date(lastSyncedAt).toLocaleString('zh-TW')}
            </p>
          )}
        </section>
      </div>
    </ModalPortal>
  );
}
