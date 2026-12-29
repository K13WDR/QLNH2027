/**
 * 台灣當地日期時間工具（固定 Asia/Taipei，避免凌晨 00:00–08:00 用 UTC 導致日期少一天）
 */
export function getTaiwanTodayString(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    // Fallback: UTC+8 手動偏移
    const tw = new Date(date.getTime() + 8 * 60 * 60 * 1000);
    return tw.toISOString().slice(0, 10);
  }
}

export function formatTaiwanDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('zh-TW', {
      timeZone: 'Asia/Taipei',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function formatTaiwanTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('zh-TW', {
      timeZone: 'Asia/Taipei',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return '';
  }
}

/**
 * 依出發與結束日期列出行程每一天（YYYY-MM-DD）
 */
export function getTripDateRange(startDate: string, endDate: string, maxDays = 14): string[] {
  if (!startDate) return [];
  const start = new Date(`${startDate}T00:00:00+08:00`);
  if (isNaN(start.getTime())) return [];
  const end = endDate ? new Date(`${endDate}T00:00:00+08:00`) : start;
  const validEnd = isNaN(end.getTime()) || end < start ? start : end;

  const days: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor <= validEnd && days.length < maxDays) {
    days.push(getTaiwanTodayString(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}
