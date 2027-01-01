import { CHARTER_DRIVER_ID, type AllSheetsData, type Member, type Vehicle } from '../types/schema';
import type { SettlementResult } from './settlement';

/**
 * 產出可直接貼進 LINE 留守群組的完整留守計畫文字
 */
export function buildStayBehindReportText(data: AllSheetsData): string {
  const trip = data.行程資訊[0];
  const vehicles = data.車輛;
  const members = data.人員;
  const dailyLogs = data.行程記錄
    .filter((l) => l.類型 === '行程記錄')
    .sort((a, b) => String(a.天數或標籤 || '').localeCompare(String(b.天數或標籤 || '')));

  const lines: string[] = [];
  lines.push(`🏔️ 【登山留守計畫】${trip?.行程名稱 || '冬季登山行程'}`);
  if (trip) {
    lines.push(`📅 日期：${trip.出發日期 || '未定'} ~ ${trip.結束日期 || '未定'}（共 ${trip.天數 || 1} 天）`);
    if (trip.總集合地點) lines.push(`📍 總集合：${trip.總集合地點}`);
    if (trip.緊急聯絡人) lines.push(`☎️ 隊伍留守人：${trip.緊急聯絡人}`);
    if (trip.備註) lines.push(`📝 備註：${trip.備註}`);
  }

  if (vehicles.length > 0) {
    lines.push('');
    lines.push(`🚗 【車輛編組（共 ${vehicles.length} 車）】`);
    for (const v of vehicles) {
      const driver =
        v.主駕駛ID === CHARTER_DRIVER_ID
          ? '包車司機'
          : members.find((m) => m.人員ID === v.主駕駛ID)?.姓名 || '未指定';
      const riders = members
        .filter((m) => m.搭乘車輛ID === v.車輛ID)
        .map((m) => m.姓名)
        .join('、');
      lines.push(
        `• ${v.車輛名稱}｜主駕：${driver}｜出發：${v.集合出發地點 || '未填'}｜乘客：${riders || '無'}`,
      );
    }
  }

  lines.push('');
  lines.push(`👥 【隊員與緊急聯絡人（共 ${members.length} 人）】`);
  for (const m of members) {
    const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID)?.色系標籤;
    const emerg = [
      m.緊急聯絡人 || '未填',
      m.緊急聯絡人關係 ? `(${m.緊急聯絡人關係})` : '',
      m.緊急連絡人手機 || '',
    ]
      .filter(Boolean)
      .join(' ');
    lines.push(
      `• ${m.姓名}${car ? `[${car}車]` : ''}｜手機：${m.手機 || '未填'}｜緊急聯絡：${emerg}`,
    );
  }

  if (dailyLogs.length > 0) {
    lines.push('');
    lines.push('🗺️ 【預計每日行程與撤退備案】');
    for (const log of dailyLogs) {
      lines.push(`• ${log.天數或標籤 ? `[${log.天數或標籤}] ` : ''}${log.標題}`);
      if (log.內容說明) lines.push(`  ${log.內容說明.replace(/\n/g, '\n  ')}`);
    }
  }

  return lines.join('\n');
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * 下載保險／入園申請專用名冊（含 UTF-8 BOM，Excel 開啟中文不亂碼）
 */
export function downloadInsuranceCsv(data: AllSheetsData): void {
  const tripName = (data.行程資訊[0]?.行程名稱 || '登山隊伍').replace(/[\\/:*?"<>|]/g, '_');
  const vehicles = data.車輛;
  const headers = [
    '人員ID',
    '姓名',
    '綽號',
    '性別',
    '年紀',
    '手機',
    '緊急聯絡人',
    '緊急聯絡人關係',
    '緊急連絡人手機',
    '出發地',
    '搭乘車輛',
    '角色備註',
  ];

  const rows = data.人員.map((m) => {
    const carName = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID)?.車輛名稱 || '';
    return [
      m.人員ID,
      m.姓名,
      m.綽號 || '',
      m.性別 || '',
      m.年紀 || '',
      m.手機 ? `\t${m.手機}` : '', // 前置 tab 提示 Excel 保留開頭 0
      m.緊急聯絡人 || '',
      m.緊急聯絡人關係 || '',
      m.緊急連絡人手機 ? `\t${m.緊急連絡人手機}` : '',
      m.出發地 || '',
      carName,
      m.角色備註 || '',
    ].map(escapeCsvCell);
  });

  const csvBody = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join(
    '\r\n',
  );
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${tripName}_保險入園名冊.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 產出可直接貼進 LINE 群組的分帳與匯款帳號清單
 */
export function buildLineTransferSummary(
  settlement: SettlementResult,
  members: Member[],
  vehicles: Vehicle[],
  tripName?: string,
): string {
  const lines: string[] = [];
  lines.push(`💰 【${tripName || '登山行程'}・分帳結算】`);
  const extraParts = [
    `一般 $${settlement.totalExpenseAmount.toLocaleString()}`,
    `車資 $${settlement.totalCarFareAmount.toLocaleString()}`,
    settlement.totalOrderAmount > 0
      ? `訂餐租睡袋 $${settlement.totalOrderAmount.toLocaleString()}`
      : '',
  ].filter(Boolean);
  lines.push(`總花費：$${settlement.grandTotal.toLocaleString()}（${extraParts.join(' + ')}）`);
  if (settlement.totalRepaidAmount > 0) {
    lines.push(`已記錄還款：$${settlement.totalRepaidAmount.toLocaleString()}（以下為剩餘應轉帳清單）`);
  }
  lines.push('');

  if (settlement.transfers.length === 0) {
    lines.push('✅ 目前全員帳目已結清，無需轉帳！');
    return lines.join('\n');
  }

  lines.push(`🔁 【剩餘最少次數轉帳清單（共 ${settlement.transfers.length} 筆）】`);
  const receiverIds = new Set<string>();
  for (const t of settlement.transfers) {
    const fromName = members.find((m) => m.人員ID === t.fromMemberId)?.姓名 || t.fromMemberId;
    const toName = members.find((m) => m.人員ID === t.toMemberId)?.姓名 || t.toMemberId;
    receiverIds.add(t.toMemberId);
    lines.push(`• ${fromName} ➜ ${toName}：$${t.amount.toLocaleString()}`);
  }

  // 列出收款人已填寫的匯款帳號
  const bankLines: string[] = [];
  for (const rid of receiverIds) {
    const rec = members.find((m) => m.人員ID === rid);
    if (rec && (rec.銀行代碼 || rec.匯款帳號)) {
      const carTag = vehicles.find((v) => v.車輛ID === rec.搭乘車輛ID)?.色系標籤;
      bankLines.push(
        `• ${rec.姓名}${carTag ? `[${carTag}車]` : ''}：${rec.銀行代碼 ? `(${rec.銀行代碼}) ` : ''}${rec.匯款帳號 || ''}`,
      );
    }
  }

  if (bankLines.length > 0) {
    lines.push('');
    lines.push('🏦 【收款人匯款帳號】');
    lines.push(...bankLines);
  }

  return lines.join('\n');
}
