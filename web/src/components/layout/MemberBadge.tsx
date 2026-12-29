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
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-500 dark:text-slate-600 dark:text-slate-300">
        {fallbackText}
      </span>
    );
  }

  const vehicle = vehicles.find((v) => v.車輛ID === member.搭乘車輛ID);
  const palette = getCarPalette(vehicle?.色系標籤);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-bold whitespace-nowrap ${palette.badgeBg} ${palette.badgeText} ${palette.badgeBorder} ${
        size === 'md' ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs'
      }`}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: palette.swatchHex }}
      />
      <span>{member.姓名}</span>
      {showCarName && vehicle && (
        <span className="opacity-75 font-medium">· {vehicle.色系標籤}車</span>
      )}
    </span>
  );
}
