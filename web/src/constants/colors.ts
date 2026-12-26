import type { CarColorTag } from '../types/schema';

export interface MorandiPalette {
  tag: CarColorTag | '未分車';
  label: string;
  swatchHex: string;
  // 柔和卡片外框與背景（兼顧亮色莫蘭迪與高對比深色模式）
  cardBg: string;
  cardBorder: string;
  headerBg: string;
  accentBar: string;
  // 人員／車輛徽章
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  // 選中頁籤膠囊
  pillActive: string;
  // 進度條顏色
  progressFill: string;
}

export const CAR_COLOR_OPTIONS: CarColorTag[] = ['藍', '綠', '橘', '紫', '粉', '青'];

export const MORANDI_COLORS: Record<CarColorTag, MorandiPalette> = {
  藍: {
    tag: '藍',
    label: '霧霾藍',
    swatchHex: '#7A93AC',
    cardBg: 'bg-[#EEF3F7] dark:bg-[#162230]',
    cardBorder: 'border-[#B6C7D8] dark:border-[#395570]',
    headerBg: 'bg-[#DCE7F0] dark:bg-[#1E3146]',
    accentBar: 'bg-[#64829E] dark:bg-[#7CA7CF]',
    badgeBg: 'bg-[#DCE7F0] dark:bg-[#1F354D]',
    badgeText: 'text-[#28445E] dark:text-[#CBE2F8]',
    badgeBorder: 'border-[#A7BDD3] dark:border-[#496F94]',
    pillActive: 'bg-[#5B7A97] text-white dark:bg-[#6A94BA] dark:text-slate-950',
    progressFill: 'bg-[#5B7A97] dark:bg-[#7CA7CF]',
  },
  綠: {
    tag: '綠',
    label: '鼠尾草綠',
    swatchHex: '#7E9A87',
    cardBg: 'bg-[#EFF5F0] dark:bg-[#16261E]',
    cardBorder: 'border-[#B7CEBF] dark:border-[#3B5E4A]',
    headerBg: 'bg-[#DDEAE1] dark:bg-[#1E3529]',
    accentBar: 'bg-[#63846F] dark:bg-[#82B596]',
    badgeBg: 'bg-[#DDEAE1] dark:bg-[#1F392B]',
    badgeText: 'text-[#274936] dark:text-[#CBEAD7]',
    badgeBorder: 'border-[#A5C3B0] dark:border-[#4B795E]',
    pillActive: 'bg-[#5B7D67] text-white dark:bg-[#77AA8A] dark:text-slate-950',
    progressFill: 'bg-[#5B7D67] dark:bg-[#82B596]',
  },
  橘: {
    tag: '橘',
    label: '陶土暖橘',
    swatchHex: '#C58F73',
    cardBg: 'bg-[#F9F1EC] dark:bg-[#2B1D16]',
    cardBorder: 'border-[#DFBEA9] dark:border-[#6F4B37]',
    headerBg: 'bg-[#F2E2D8] dark:bg-[#3C281E]',
    accentBar: 'bg-[#B37555] dark:bg-[#DCA181]',
    badgeBg: 'bg-[#F2E2D8] dark:bg-[#412A1F]',
    badgeText: 'text-[#63361F] dark:text-[#F8D9C7]',
    badgeBorder: 'border-[#D4AE97] dark:border-[#8B5D44]',
    pillActive: 'bg-[#AD6E4F] text-white dark:bg-[#D59876] dark:text-slate-950',
    progressFill: 'bg-[#AD6E4F] dark:bg-[#DCA181]',
  },
  紫: {
    tag: '紫',
    label: '煙燻藕紫',
    swatchHex: '#9584A4',
    cardBg: 'bg-[#F3F0F7] dark:bg-[#221A2B]',
    cardBorder: 'border-[#C9BDD6] dark:border-[#55426B]',
    headerBg: 'bg-[#E6DFEE] dark:bg-[#30243D]',
    accentBar: 'bg-[#7F6B91] dark:bg-[#B49ECB]',
    badgeBg: 'bg-[#E6DFEE] dark:bg-[#342644]',
    badgeText: 'text-[#423055] dark:text-[#E5D7F5]',
    badgeBorder: 'border-[#B9A9CB] dark:border-[#6E568A]',
    pillActive: 'bg-[#78638A] text-white dark:bg-[#AC96C4] dark:text-slate-950',
    progressFill: 'bg-[#78638A] dark:bg-[#B49ECB]',
  },
  粉: {
    tag: '粉',
    label: '乾燥玫瑰粉',
    swatchHex: '#BF8D96',
    cardBg: 'bg-[#F8F0F2] dark:bg-[#2B191E]',
    cardBorder: 'border-[#DDBBC2] dark:border-[#6E404B]',
    headerBg: 'bg-[#F0DFE3] dark:bg-[#3D232A]',
    accentBar: 'bg-[#AA727D] dark:bg-[#D99DA9]',
    badgeBg: 'bg-[#F0DFE3] dark:bg-[#42252D]',
    badgeText: 'text-[#5E2D38] dark:text-[#F6D5DC]',
    badgeBorder: 'border-[#D1A9B1] dark:border-[#8A505F]',
    pillActive: 'bg-[#A36A75] text-white dark:bg-[#D194A0] dark:text-slate-950',
    progressFill: 'bg-[#A36A75] dark:bg-[#D99DA9]',
  },
  青: {
    tag: '青',
    label: '冰川灰青',
    swatchHex: '#6F9CA0',
    cardBg: 'bg-[#EEF6F6] dark:bg-[#142527]',
    cardBorder: 'border-[#B2CFD1] dark:border-[#365F63]',
    headerBg: 'bg-[#DCEBED] dark:bg-[#1C3437]',
    accentBar: 'bg-[#56868A] dark:bg-[#7DBAC0]',
    badgeBg: 'bg-[#DCEBED] dark:bg-[#1D393D]',
    badgeText: 'text-[#214B4F] dark:text-[#C8ECF0]',
    badgeBorder: 'border-[#9EC2C5] dark:border-[#467A80]',
    pillActive: 'bg-[#4E7E82] text-white dark:bg-[#74B1B7] dark:text-slate-950',
    progressFill: 'bg-[#4E7E82] dark:bg-[#7DBAC0]',
  },
};

export const NEUTRAL_COLOR: MorandiPalette = {
  tag: '未分車',
  label: '未指派',
  swatchHex: '#94A3B8',
  cardBg: 'bg-slate-100 dark:bg-slate-800/70',
  cardBorder: 'border-slate-300 dark:border-slate-700',
  headerBg: 'bg-slate-200/80 dark:bg-slate-800',
  accentBar: 'bg-slate-500 dark:bg-slate-400',
  badgeBg: 'bg-slate-200/90 dark:bg-slate-800',
  badgeText: 'text-slate-700 dark:text-slate-200',
  badgeBorder: 'border-slate-300 dark:border-slate-600',
  pillActive: 'bg-slate-700 text-white dark:bg-slate-300 dark:text-slate-950',
  progressFill: 'bg-slate-600 dark:bg-slate-400',
};

export function getCarPalette(colorTag?: string): MorandiPalette {
  if (!colorTag) return NEUTRAL_COLOR;
  const trimmed = colorTag.trim() as CarColorTag;
  return MORANDI_COLORS[trimmed] || NEUTRAL_COLOR;
}
