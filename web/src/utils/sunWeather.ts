import type { TaiwanMountainSpot } from '../constants/taiwanMountains';

export interface DailyForecastItem {
  date: string; // YYYY-MM-DD
  weatherCode: number;
  weatherLabel: string;
  tempMax: number | null;
  tempMin: number | null;
  apparentMin: number | null;
  precipProb: number | null;
  windMaxKmh: number | null;
  snowfallCm: number | null;
}

export interface CachedWeatherForecast {
  mountainName: string;
  lat: number;
  lng: number;
  elevationM: number;
  fetchedAt: string; // ISO string
  dailyMap: Record<string, DailyForecastItem>;
  availableDates: string[];
}

/**
 * 離線 NOAA 太陽演算法：不需連網即可計算指定台灣日期與山區座標的日出與日落時間（UTC+8）
 */
export function calculateSunriseSunsetTaiwan(
  dateStr: string,
  lat: number,
  lng: number,
): { sunrise: string; sunset: string } {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) {
    return { sunrise: '--:--', sunset: '--:--' };
  }
  const [year, month, day] = parts;
  const dateUtc = Date.UTC(year, month - 1, day);
  const startOfYear = Date.UTC(year, 0, 1);
  const dayOfYear = Math.floor((dateUtc - startOfYear) / 86400000) + 1;

  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const zenith = 90.833; // 官方日出日落天頂角（含大氣折射）
  const lngHour = lng / 15;

  function calcEvent(isSunrise: boolean): string {
    const t = dayOfYear + ((isSunrise ? 6 : 18) - lngHour) / 24;
    const M = 0.9856 * t - 3.289;
    let L = M + 1.916 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 282.634;
    L = ((L % 360) + 360) % 360;

    let RA = deg * Math.atan(0.91764 * Math.tan(L * rad));
    RA = ((RA % 360) + 360) % 360;
    const Lquad = Math.floor(L / 90) * 90;
    const RAquad = Math.floor(RA / 90) * 90;
    RA = (RA + (Lquad - RAquad)) / 15;

    const sinDec = 0.39782 * Math.sin(L * rad);
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH =
      (Math.cos(zenith * rad) - sinDec * Math.sin(lat * rad)) /
      (cosDec * Math.cos(lat * rad));

    if (cosH > 1 || cosH < -1) return '--:--';

    let H = isSunrise ? 360 - deg * Math.acos(cosH) : deg * Math.acos(cosH);
    H = H / 15;

    const T = H + RA - 0.06571 * t - 6.622;
    let UT = T - lngHour;
    UT = ((UT % 24) + 24) % 24;

    // 轉換至台灣時間 UTC+8
    let localHours = (UT + 8) % 24;
    if (localHours < 0) localHours += 24;

    const totalMinutes = Math.round(localHours * 60);
    const hh = Math.floor(totalMinutes / 60) % 24;
    const mm = totalMinutes % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  return {
    sunrise: calcEvent(true),
    sunset: calcEvent(false),
  };
}

export function describeWmoWeatherCode(code: number): string {
  if (code === 0) return '晴朗無雲';
  if (code === 1) return '大致晴朗';
  if (code === 2) return '局部多雲';
  if (code === 3) return '陰天多雲';
  if (code === 45 || code === 48) return '山區起霧／凍霧';
  if (code >= 51 && code <= 55) return '毛毛雨';
  if (code === 56 || code === 57) return '凍毛雨（易結冰）';
  if (code >= 61 && code <= 65) return '降雨';
  if (code === 66 || code === 67) return '凍雨（路面結冰警報）';
  if (code >= 71 && code <= 77) return '降雪／雪粒';
  if (code >= 80 && code <= 82) return '陣雨';
  if (code === 85 || code === 86) return '陣雪';
  if (code >= 95) return '雷陣雨（嚴防雷擊）';
  return '多雲時陰';
}

/**
 * 依選定的台灣山區座標與海拔查詢 Open-Meteo 16 天逐日預報（時區 Asia/Taipei）
 */
export async function fetchMountainForecast(
  spot: Pick<TaiwanMountainSpot, 'name' | 'lat' | 'lng' | 'elevationM'>,
): Promise<CachedWeatherForecast> {
  const params = new URLSearchParams({
    latitude: String(spot.lat),
    longitude: String(spot.lng),
    elevation: String(spot.elevationM),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_min',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'snowfall_sum',
    ].join(','),
    timezone: 'Asia/Taipei',
    forecast_days: '16',
  });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 16000);

  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Open-Meteo 氣象服務回應異常 (${res.status})`);
    }
    const json = (await res.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: Array<number | null>;
        temperature_2m_min?: Array<number | null>;
        apparent_temperature_min?: Array<number | null>;
        precipitation_probability_max?: Array<number | null>;
        wind_speed_10m_max?: Array<number | null>;
        snowfall_sum?: Array<number | null>;
      };
    };

    const times = json.daily?.time || [];
    const dailyMap: Record<string, DailyForecastItem> = {};
    for (let i = 0; i < times.length; i++) {
      const date = times[i];
      const code = Number(json.daily?.weather_code?.[i] ?? 3);
      dailyMap[date] = {
        date,
        weatherCode: code,
        weatherLabel: describeWmoWeatherCode(code),
        tempMax: json.daily?.temperature_2m_max?.[i] ?? null,
        tempMin: json.daily?.temperature_2m_min?.[i] ?? null,
        apparentMin: json.daily?.apparent_temperature_min?.[i] ?? null,
        precipProb: json.daily?.precipitation_probability_max?.[i] ?? null,
        windMaxKmh: json.daily?.wind_speed_10m_max?.[i] ?? null,
        snowfallCm: json.daily?.snowfall_sum?.[i] ?? null,
      };
    }

    return {
      mountainName: spot.name,
      lat: spot.lat,
      lng: spot.lng,
      elevationM: spot.elevationM,
      fetchedAt: new Date().toISOString(),
      dailyMap,
      availableDates: times,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('氣象預報查詢逾時（16 秒），請稍後再試');
    }
    throw err instanceof Error ? err : new Error('無法取得 Open-Meteo 氣象資料');
  } finally {
    window.clearTimeout(timer);
  }
}
