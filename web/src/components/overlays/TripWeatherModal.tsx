import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  CloudSnow,
  CloudSun,
  Loader2,
  MapPin,
  Mountain,
  RefreshCw,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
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
  const hay = `${tag} ${title}`;
  return /撤退|關門|備案|折返/.test(hay);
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

  // 鎖定行程日期範圍（若尚未填出發日，則暫列未來 4 天台灣日期）
  const tripDates = useMemo(() => {
    if (trip?.出發日期) {
      return getTripDateRange(trip.出發日期, trip.結束日期 || trip.出發日期, 14);
    }
    const today = getTaiwanTodayString();
    const start = new Date(`${today}T00:00:00+08:00`);
    const end = new Date(start.getTime() + 3 * 86400000);
    return getTripDateRange(today, getTaiwanTodayString(end), 4);
  }, [trip?.出發日期, trip?.結束日期]);

  // 載入 IndexedDB 離線氣象快取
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
        if (!silent) showToast('目前離線中，顯示上次快取天氣與離線日落時間');
        return;
      }
      setLoading(true);
      setFetchError(null);
      try {
        const result = await fetchMountainForecast(spot);
        setCache(result);
        await setMeta(WEATHER_META_KEY, result);
        if (!silent) showToast(`已更新「${spot.name}」Open-Meteo 山區預報`);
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

  // 開啟時若尚無此山區快取或快取超過 3 小時且在線上，自動抓取一次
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

  // 分組後的 CWA 台灣山區選單（支援關鍵字篩選）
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

  // 行程紀錄與撤退提醒
  const itineraryLogs = useMemo(
    () => logs.filter((l) => l.類型 === '行程記錄'),
    [logs],
  );
  const turnaroundLogs = useMemo(
    () => itineraryLogs.filter((l) => isTurnaroundEntry(l.天數或標籤, l.標題)),
    [itineraryLogs],
  );

  // 判斷目前快取是否吻合當前山區且檢查新舊程度
  const activeCache = cache && cache.mountainName === selectedSpot.name ? cache : null;
  const cacheAgeHours = activeCache?.fetchedAt
    ? (Date.now() - new Date(activeCache.fetchedAt).getTime()) / 3600000
    : null;
  const isStale = cacheAgeHours !== null && cacheAgeHours >= 6;

  // 檢查行程日期是否已有對應的 Open-Meteo 預報（Open-Meteo 最多預報未來 16 天）
  const anyTripDateInForecast = tripDates.some((d) => Boolean(activeCache?.dailyMap[d]));

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="modal-sheet space-y-4">
        {/* 頂部標題 */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <CloudSun className="h-6 w-6 shrink-0 text-sky-700 dark:text-sky-400" />
            <div className="min-w-0">
              <h2 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                行程日期天氣・日落・撤退
              </h2>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">
                {trip?.行程名稱 || '尚未設定行程'}（{tripDates[0]} ~ {tripDates[tripDates.length - 1]}）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200"
            aria-label="關閉行程天氣頁"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* 1. CWA 台灣山區下拉選單 + 連動 Open-Meteo */}
        <section className="rounded-2xl border-2 border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/30 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="cwa-mountain-select"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-950 dark:text-sky-200"
            >
              <Mountain className="h-4 w-4" />
              台灣山區氣象地點（參照中央氣象署選單）
            </label>
            <button
              type="button"
              disabled={loading || !isOnline}
              onClick={() => void refreshWeather(selectedSpot, false)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-700 dark:bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-white dark:text-slate-950 active:scale-95 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              更新預報
            </button>
          </div>

          <input
            type="search"
            value={spotKeyword}
            onChange={(e) => setSpotKeyword(e.target.value)}
            placeholder="快速篩選山岳（例：奇萊、雪山、玉山、合歡、嘉明湖）..."
            className="input-field py-2 text-sm"
          />

          <select
            id="cwa-mountain-select"
            value={selectedSpot.name}
            onChange={(e) => handleSelectMountain(e.target.value)}
            className="input-field text-sm font-extrabold"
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

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
              Open-Meteo 座標：{selectedSpot.lat.toFixed(4)}, {selectedSpot.lng.toFixed(4)} · 海拔{' '}
              {selectedSpot.elevationM}m
            </span>
            <a
              href="https://www.cwa.gov.tw/V8/C/L/Mountain/Mountain.html?PID=D014"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-800 dark:text-sky-300 underline"
            >
              氣象署官網對照
            </a>
          </div>

          {/* 明顯標示氣象資料更新時間，避免將離線舊快取當成即時天氣 */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-extrabold ${
              isStale || !isOnline
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-950 dark:text-amber-200 border border-amber-400 dark:border-amber-700'
                : 'bg-white/90 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 shrink-0" />
              {activeCache?.fetchedAt
                ? `氣象資料更新時間：${formatTaiwanDateTime(activeCache.fetchedAt)}`
                : '尚未下載 Open-Meteo 預報（日落時間仍可離線計算）'}
            </span>
            {(isStale || !isOnline) && (
              <span>
                {!isOnline
                  ? '離線快取・非即時觀測'
                  : `已過 ${Math.floor(cacheAgeHours || 0)} 小時・建議連網更新`}
              </span>
            )}
          </div>

          {fetchError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 px-3 py-2 text-xs font-bold text-rose-900 dark:text-rose-200">
              ⚠ {fetchError}
            </div>
          )}
        </section>

        {/* 2. 全行程紅色撤退關門提醒總覽 */}
        {turnaroundLogs.length > 0 && (
          <section className="rounded-2xl border-2 border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/45 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-black text-rose-900 dark:text-rose-200">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
              撤退備案與關門時間提醒
            </div>
            {turnaroundLogs.map((t) => (
              <div
                key={t.記錄ID}
                className="rounded-xl bg-white/85 dark:bg-slate-900/75 p-2.5 text-xs space-y-1 border border-rose-200 dark:border-rose-800"
              >
                <div className="font-extrabold text-rose-950 dark:text-rose-200">
                  [{t.天數或標籤 || '撤退'}] {t.標題}
                </div>
                {t.內容說明 && (
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {t.內容說明}
                  </p>
                )}
              </div>
            ))}
          </section>
        )}

        {/* 3. 鎖定行程日期：每日天氣預報 + 離線日出日落 + 當天行程 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              行程逐日預報與日落（共 {tripDates.length} 天）
            </h3>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              日出日落為離線精算
            </span>
          </div>

          {!anyTripDateInForecast && activeCache && (
            <div className="rounded-xl border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs font-bold text-amber-950 dark:text-amber-200 leading-relaxed">
              📅 本趟行程日期（{tripDates[0]} 起）距離今日超過 Open-Meteo 16 天預報視窗，待出發前 16 天內開啟此頁將自動帶入行程當日預報！下方仍先為您精算行程當日的日出日落時間，並於最下方提供「未來 7 天該山區參考天氣」。
            </div>
          )}

          {tripDates.map((dateStr, index) => {
            const dayTag = `D${index + 1}`;
            const sun = calculateSunriseSunsetTaiwan(dateStr, selectedSpot.lat, selectedSpot.lng);
            const forecast = activeCache?.dailyMap[dateStr];
            const dayLogs = itineraryLogs.filter(
              (l) =>
                !isTurnaroundEntry(l.天數或標籤, l.標題) &&
                String(l.天數或標籤 || '')
                  .toUpperCase()
                  .includes(dayTag),
            );

            return (
              <article
                key={dateStr}
                className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-900 dark:bg-sky-400 px-2.5 py-1 text-xs font-black text-white dark:text-slate-950">
                      {dayTag}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {dateStr}
                    </span>
                  </div>

                  {/* 離線日出日落 */}
                  <div className="flex items-center gap-3 text-xs font-extrabold">
                    <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                      <Sunrise className="h-4 w-4" />
                      {sun.sunrise}
                    </span>
                    <span className="inline-flex items-center gap-1 text-indigo-800 dark:text-indigo-300">
                      <Sunset className="h-4 w-4" />
                      日落 {sun.sunset}
                    </span>
                  </div>
                </div>

                {/* 對應行程日預報 */}
                {forecast ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 p-2.5 text-xs">
                    <div>
                      <div className="font-bold text-slate-600 dark:text-slate-300">天氣現象</div>
                      <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white">
                        {forecast.weatherLabel}
                      </div>
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                        <Thermometer className="h-3.5 w-3.5" />
                        高／低溫
                      </div>
                      <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {forecast.tempMin !== null ? `${Math.round(forecast.tempMin)}°` : '--'} ~{' '}
                        {forecast.tempMax !== null ? `${Math.round(forecast.tempMax)}°C` : '--'}
                      </div>
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                        <Wind className="h-3.5 w-3.5" />
                        強風／降雨
                      </div>
                      <div className="mt-0.5 font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {forecast.windMaxKmh !== null ? `${Math.round(forecast.windMaxKmh)}km/h` : '--'} ·{' '}
                        {forecast.precipProb !== null ? `${forecast.precipProb}%` : '--'}
                      </div>
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                        <CloudSnow className="h-3.5 w-3.5" />
                        預估降雪
                      </div>
                      <div className="mt-0.5 font-extrabold text-sky-800 dark:text-sky-300 tabular-nums">
                        {forecast.snowfallCm !== null && forecast.snowfallCm > 0
                          ? `${forecast.snowfallCm.toFixed(1)} cm`
                          : '0 cm'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-slate-100 dark:bg-slate-800/60 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    尚未進入 16 天氣象預報期（出發前 16 天內連網將自動顯示該日預報）
                  </div>
                )}

                {/* 對應當日行程記錄 */}
                {dayLogs.length > 0 && (
                  <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-2">
                    {dayLogs.map((dl) => (
                      <div key={dl.記錄ID} className="text-xs space-y-0.5">
                        <div className="font-extrabold text-slate-900 dark:text-white">
                          • {dl.標題}
                        </div>
                        {dl.內容說明 && (
                          <p className="pl-3 text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {dl.內容說明}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* 4. 當行程日期尚未進入 16 天內時，提供該山區未來 7 日參考趨勢 */}
        {!anyTripDateInForecast && activeCache && activeCache.availableDates.length > 0 && (
          <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <h3 className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
              近期山區趨勢參考：{selectedSpot.name} 未來 7 日（非行程日）
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeCache.availableDates.slice(0, 7).map((d) => {
                const f = activeCache.dailyMap[d];
                if (!f) return null;
                return (
                  <div
                    key={d}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-extrabold text-slate-900 dark:text-white">{d}</div>
                      <div className="font-semibold text-slate-600 dark:text-slate-300">
                        {f.weatherLabel}
                      </div>
                    </div>
                    <div className="text-right font-extrabold tabular-nums">
                      <div className="text-slate-900 dark:text-white">
                        {f.tempMin !== null ? Math.round(f.tempMin) : '--'}° ~{' '}
                        {f.tempMax !== null ? Math.round(f.tempMax) : '--'}°C
                      </div>
                      <div className="text-sky-800 dark:text-sky-300">
                        雨 {f.precipProb ?? '--'}%
                        {f.snowfallCm && f.snowfallCm > 0 ? ` · 雪 ${f.snowfallCm.toFixed(1)}cm` : ''}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </ModalPortal>
  );
}
