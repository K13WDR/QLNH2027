import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, X } from 'lucide-react';
import {
  findMountainSpot,
  TAIWAN_MOUNTAIN_SPOTS,
  type TaiwanMountainSpot,
} from '../../constants/taiwanMountains';
import { useApp } from '../../context/AppContext';
import { getMeta, setMeta } from '../../db/idb';
import { formatTaiwanDateTime, getTaiwanTodayString, getTripDateRange } from '../../utils/date';
import {
  calculateSunriseSunsetTaiwan,
  fetchMountainForecast,
  type CachedWeatherForecast,
} from '../../utils/sunWeather';
import { ModalPortal } from '../common/ModalPortal';

interface TripWeatherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const WEATHER_META_KEY = 'weatherForecastCache';

function isTurnaroundEntry(tag: string, title: string): boolean {
  return /撤退|關門|備案|折返/.test(`${tag} ${title}`);
}

export function TripWeatherModal({ isOpen, onClose }: TripWeatherModalProps) {
  const { data, isOnline, mutateRecord, showToast } = useApp();
  const trip = data.行程資訊[0];
  const logs = data.行程記錄;

  const selectedSpot: TaiwanMountainSpot = useMemo(
    () => findMountainSpot(trip?.山區地點),
    [trip?.山區地點],
  );

  const [cache, setCache] = useState<CachedWeatherForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [spotKeyword, setSpotKeyword] = useState('');

  const tripDates = useMemo(() => {
    if (trip?.出發日期) {
      return getTripDateRange(trip.出發日期, trip.結束日期 || trip.出發日期, 14);
    }
    const today = getTaiwanTodayString();
    const start = new Date(`${today}T00:00:00+08:00`);
    const end = new Date(start.getTime() + 3 * 86400000);
    return getTripDateRange(today, getTaiwanTodayString(end), 4);
  }, [trip?.出發日期, trip?.結束日期]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void getMeta<CachedWeatherForecast>(WEATHER_META_KEY).then((saved) => {
      if (!cancelled && saved) setCache(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const refreshWeather = useCallback(
    async (spot: TaiwanMountainSpot, silent = false) => {
      if (!navigator.onLine) {
        if (!silent) showToast('離線中，顯示上次儲存的天氣與日落時間');
        return;
      }
      setLoading(true);
      setFetchError(null);
      try {
        const result = await fetchMountainForecast(spot);
        setCache(result);
        await setMeta(WEATHER_META_KEY, result);
        if (!silent) showToast(`已更新 ${spot.name} 天氣預報`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '氣象查詢失敗';
        setFetchError(msg);
        if (!silent) showToast(msg);
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (!isOpen || !isOnline) return;
    const isSameSpot = cache && cache.mountainName === selectedSpot.name;
    const ageMs = cache?.fetchedAt ? Date.now() - new Date(cache.fetchedAt).getTime() : Infinity;
    if (!isSameSpot || ageMs > 3 * 60 * 60 * 1000) {
      void refreshWeather(selectedSpot, true);
    }
  }, [isOpen, isOnline, selectedSpot, cache, refreshWeather]);

  function handleSelectMountain(mountainName: string) {
    const spot = findMountainSpot(mountainName);
    if (trip) {
      mutateRecord('行程資訊', 'patch', trip.行程ID, {
        山區地點: spot.name,
        山區緯度: spot.lat,
        山區經度: spot.lng,
      });
    }
    void refreshWeather(spot, false);
  }

  const groupedMountains = useMemo(() => {
    const kw = spotKeyword.trim().toLowerCase();
    const map = new Map<string, TaiwanMountainSpot[]>();
    for (const s of TAIWAN_MOUNTAIN_SPOTS) {
      if (kw && !`${s.group} ${s.name} ${s.elevationM}`.toLowerCase().includes(kw)) continue;
      if (!map.has(s.group)) map.set(s.group, []);
      map.get(s.group)!.push(s);
    }
    return Array.from(map.entries());
  }, [spotKeyword]);

  const itineraryLogs = useMemo(
    () => logs.filter((l) => l.類型 === '行程記錄'),
    [logs],
  );
  const turnaroundLogs = useMemo(
    () => itineraryLogs.filter((l) => isTurnaroundEntry(l.天數或標籤, l.標題)),
    [itineraryLogs],
  );

  const activeCache = cache && cache.mountainName === selectedSpot.name ? cache : null;
  const cacheAgeHours = activeCache?.fetchedAt
    ? (Date.now() - new Date(activeCache.fetchedAt).getTime()) / 3600000
    : null;
  const isStale = cacheAgeHours !== null && cacheAgeHours >= 6;
  const anyTripDateInForecast = tripDates.some((d) => Boolean(activeCache?.dailyMap[d]));

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="ui-sheet space-y-6">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="ui-title">行程天氣與日落</h2>
            <p className="mt-[2px] ui-sub truncate">
              {tripDates[0]} 至 {tripDates[tripDates.length - 1]}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
            aria-label="關閉天氣視窗"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 1. 山區地點選擇與資料時間 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="cwa-mountain-select" className="ui-label">
              台灣山區地點（連動 Open-Meteo）
            </label>
            <button
              type="button"
              disabled={loading || !isOnline}
              onClick={() => void refreshWeather(selectedSpot, false)}
              className="ui-btn-text -mr-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>更新預報</span>
            </button>
          </div>

          <input
            type="search"
            value={spotKeyword}
            onChange={(e) => setSpotKeyword(e.target.value)}
            placeholder="搜尋山岳名稱，例如：奇萊、雪山、玉山"
            className="ui-input"
          />

          <select
            id="cwa-mountain-select"
            value={selectedSpot.name}
            onChange={(e) => handleSelectMountain(e.target.value)}
            className="ui-input"
          >
            {groupedMountains.map(([group, spots]) => (
              <optgroup key={group} label={group}>
                {spots.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}（{s.elevationM}m）
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <div className="flex flex-wrap items-center justify-between gap-2 ui-sub">
            <span className="tabular-nums">
              {selectedSpot.lat.toFixed(4)}, {selectedSpot.lng.toFixed(4)} · 海拔{' '}
              {selectedSpot.elevationM}m
            </span>
            <a
              href="https://www.cwa.gov.tw/V8/C/L/Mountain/Mountain.html?PID=D014"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-700 dark:text-sky-400 underline"
            >
              氣象署官網
            </a>
          </div>

          {/* 明顯標示資料更新時間 */}
          <div
            className={`rounded-xl p-3 text-xs font-normal leading-[1.4] ${
              isStale || !isOnline
                ? 'border-2 border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200'
                : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div>
              {activeCache?.fetchedAt
                ? `天氣資料更新時間：${formatTaiwanDateTime(activeCache.fetchedAt)}`
                : '尚未下載天氣預報，日出日落時間仍可離線計算。'}
            </div>
            {(isStale || !isOnline) && (
              <div className="mt-1 font-semibold">
                {!isOnline
                  ? '目前離線，以上為上次儲存的預報，並非即時天氣。'
                  : `資料已超過 ${Math.floor(cacheAgeHours || 0)} 小時，建議連網更新。`}
              </div>
            )}
          </div>

          {fetchError && (
            <p
              role="alert"
              className="rounded-xl border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/50 p-3 text-sm text-rose-800 dark:text-rose-200"
            >
              {fetchError}
            </p>
          )}
        </section>

        {/* 2. 撤退關門提醒（紅色警示直接顯示） */}
        {turnaroundLogs.length > 0 && (
          <section className="rounded-xl border-2 border-rose-500 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/40 p-4 space-y-2">
            <h3 className="ui-title text-rose-800 dark:text-rose-300">撤退提醒</h3>
            <div className="divide-y divide-rose-200 dark:divide-rose-800/70">
              {turnaroundLogs.map((t) => (
                <div key={t.記錄ID} className="py-2 first:pt-0 last:pb-0">
                  <div className="text-sm font-semibold text-rose-950 dark:text-rose-100">
                    {t.標題}
                  </div>
                  {t.內容說明 && (
                    <p className="mt-1 ui-sub text-rose-900 dark:text-rose-200 whitespace-pre-wrap">
                      {t.內容說明}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 3. 行程逐日預報與日落 */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="ui-title">行程逐日預報（{tripDates.length} 天）</h3>
            <span className="ui-sub">日落為離線計算</span>
          </div>

          {!anyTripDateInForecast && activeCache && (
            <p className="ui-sub">
              出發日距離今日超過 16 天，出發前 16 天內連網會自動顯示行程當日預報；下方先列出日出日落與近期 7 日山區趨勢。
            </p>
          )}

          <div className="ui-card ui-divider">
            {tripDates.map((dateStr, index) => {
              const dayTag = `D${index + 1}`;
              const sun = calculateSunriseSunsetTaiwan(dateStr, selectedSpot.lat, selectedSpot.lng);
              const forecast = activeCache?.dailyMap[dateStr];
              const dayLogs = itineraryLogs.filter(
                (l) =>
                  !isTurnaroundEntry(l.天數或標籤, l.標題) &&
                  String(l.天數或標籤 || '').toUpperCase().includes(dayTag),
              );

              return (
                <div key={dateStr} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="ui-item tabular-nums">
                      {dayTag} · {dateStr}
                    </div>
                    <div className="ui-sub tabular-nums">
                      日出 {sun.sunrise} · 日落 {sun.sunset}
                    </div>
                  </div>

                  {forecast ? (
                    <div className="text-sm font-normal leading-[1.5] text-slate-800 dark:text-slate-200 tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-slate-50">
                        {forecast.weatherLabel}
                      </span>
                      {' · '}
                      {forecast.tempMin !== null ? Math.round(forecast.tempMin) : '--'}° 至{' '}
                      {forecast.tempMax !== null ? Math.round(forecast.tempMax) : '--'}°C
                      {' · '}降雨 {forecast.precipProb ?? '--'}%
                      {' · '}陣風 {forecast.windMaxKmh !== null ? `${Math.round(forecast.windMaxKmh)}km/h` : '--'}
                      {forecast.snowfallCm && forecast.snowfallCm > 0
                        ? ` · 降雪 ${forecast.snowfallCm.toFixed(1)}cm`
                        : ''}
                    </div>
                  ) : (
                    <p className="ui-sub">尚未進入 16 天預報範圍</p>
                  )}

                  {dayLogs.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {dayLogs.map((dl) => (
                        <div key={dl.記錄ID} className="ui-sub text-slate-700 dark:text-slate-300">
                          {dl.標題}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. 近期 7 日趨勢參考（行程超過 16 天時顯示） */}
        {!anyTripDateInForecast && activeCache && activeCache.availableDates.length > 0 && (
          <section className="space-y-2">
            <h3 className="ui-title">近期 7 日山區趨勢（非行程日）</h3>
            <div className="ui-card px-4">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    <th className="py-2 text-left font-normal">日期</th>
                    <th className="py-2 text-left font-normal">天氣</th>
                    <th className="py-2 text-right font-normal">氣溫</th>
                    <th className="py-2 text-right font-normal">降雨</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activeCache.availableDates.slice(0, 7).map((d) => {
                    const f = activeCache.dailyMap[d];
                    if (!f) return null;
                    return (
                      <tr key={d} className="text-slate-700 dark:text-slate-300">
                        <td className="py-2.5 text-slate-900 dark:text-slate-50">
                          {d.slice(5)}
                        </td>
                        <td className="py-2.5">{f.weatherLabel}</td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {f.tempMin !== null ? Math.round(f.tempMin) : '--'}°–
                          {f.tempMax !== null ? Math.round(f.tempMax) : '--'}°
                        </td>
                        <td className="py-2.5 text-right">{f.precipProb ?? '--'}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </ModalPortal>
  );
}
