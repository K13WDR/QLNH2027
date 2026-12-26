import { Backpack, Car, PackageCheck, Receipt } from 'lucide-react';
import type { TabKey } from '../../types/schema';

interface BottomNavProps {
  activeTab: TabKey;
  onChange: (tab: TabKey) => void;
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Car }> = [
  { key: 'trip', label: '行程人車', icon: Car },
  { key: 'personal', label: '個人裝備', icon: Backpack },
  { key: 'group', label: '團體公裝', icon: PackageCheck },
  { key: 'split', label: '分帳結算', icon: Receipt },
];

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="主導覽列"
      className="fixed bottom-0 left-0 right-0 z-30 border-t-2 border-slate-300 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-4">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 py-2 transition-colors active:bg-slate-100 dark:active:bg-slate-800 ${
                isActive
                  ? 'text-sky-700 dark:text-sky-300'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <div
                className={`flex items-center justify-center rounded-2xl px-4 py-1 transition-all ${
                  isActive
                    ? 'bg-sky-100 dark:bg-sky-900/60 ring-1 ring-sky-300 dark:ring-sky-600'
                    : ''
                }`}
              >
                <Icon className="h-5 w-5 stroke-[2.2]" />
              </div>
              <span className={`text-xs ${isActive ? 'font-extrabold' : 'font-semibold'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
