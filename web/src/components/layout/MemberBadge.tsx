import { getCarPalette } from '../../constants/colors';
import type { Member, Vehicle } from '../../types/schema';

interface MemberBadgeProps {
  memberId?: string;
  members: Member[];
  vehicles: Vehicle[];
  showCarName?: boolean;
  size?: 'sm' | 'md';
  fallbackText?: string;
}

export function MemberBadge({
  memberId,
  members,
  vehicles,
  showCarName = false,
  size = 'sm',
  fallbackText = '未指派',
}: MemberBadgeProps) {
  const member = members.find((m) => m.人員ID === memberId);
  if (!member) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-normal leading-[1.4] text-slate-600 dark:text-slate-400">
        {fallbackText}
      </span>
    );
  }

  const vehicle = vehicles.find((v) => v.車輛ID === member.搭乘車輛ID);
  const palette = getCarPalette(vehicle?.色系標籤);
  const endsWithFullWidthParen = /[）)]$/.test(member.姓名 || '') && !showCarName;

  // 左側有圓點或尾端有全形括號時，微調右內距以達視覺置中
  const paddingClass =
    size === 'md'
      ? endsWithFullWidthParen
        ? 'pl-3 pr-2 py-1 text-sm'
        : 'pl-3 pr-3 py-1 text-sm'
      : endsWithFullWidthParen
        ? 'pl-2.5 pr-1.5 py-0.5 text-xs'
        : 'pl-2.5 pr-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border font-semibold leading-[1.4] whitespace-nowrap ${palette.badgeBg} ${palette.badgeText} ${palette.badgeBorder} ${paddingClass}`}
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: palette.swatchHex }}
      />
      <span>{member.姓名}</span>
      {showCarName && vehicle && (
        <span className="font-normal opacity-80">{vehicle.色系標籤}車</span>
      )}
    </span>
  );
}
