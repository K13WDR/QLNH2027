import {
  Backpack,
  Car,
  Compass,
  MessageSquareText,
  PackageCheck,
  Receipt,
  Utensils,
} from 'lucide-react';
import type { TabKey } from '../../types/schema';

interface BottomNavProps {
  activeTab: TabKey;
  unreadBoardCount: number;
  onChange: (tab: TabKey) => void;
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Car }> = [
  { key: 'trip', label: '人車', icon: Car },
  { key: 'personal', label: '個裝', icon: Backpack },
  { key: 'group', label: '公裝', icon: PackageCheck },
  { key: 'meals', label: '餐食', icon: Utensils },
  { key: 'split', label: '分帳', icon: Receipt },
  { key: 'logs', label: '紀錄', icon: Compass },
  { key: 'board', label: '留言', icon: MessageSquareText },
];

export function BottomNav({ activeTab, unreadBoardCount, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="主導覽列"
      className="fixed bottom-0 left-0 right-0 z-30 safe-bottom border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-2xl overflow-x-auto no-scrollbar">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key;
          const showBadge = key === 'board' && unreadBoardCount > 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[56px] min-w-[44px] flex-1 flex-col items-center justify-center gap-1 px-0.5 py-2 transition-colors active:bg-slate-100 dark:active:bg-slate-800 ${
                isActive
                  ? 'text-sky-700 dark:text-sky-400'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Icon
                  className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                  aria-hidden="true"
                />
                {showBadge && (
                  <span className="absolute -right-2.5 -top-1.5 flex min-w-[16px] items-center justify-center rounded-full bg-rose-700 dark:bg-rose-500 px-1 text-xs font-bold leading-[1.2] text-white dark:text-slate-950">
                    {unreadBoardCount > 99 ? '99+' : unreadBoardCount}
                  </span>
                )}
              </span>
              <span
                className={`text-xs leading-[1.2] whitespace-nowrap ${
                  isActive ? 'font-semibold' : 'font-normal'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
