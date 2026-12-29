import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ListChecks,
  UserCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { TabKey } from '../../types/schema';
import { buildPersonalTodoItems } from '../../utils/todoSummary';

interface MyTodoCardProps {
  onNavigateTab: (tab: TabKey) => void;
}

export function MyTodoCard({ onNavigateTab }: MyTodoCardProps) {
  const { data, myMemberId, openIdentityPicker } = useApp();
  const [collapsed, setCollapsed] = useState(false);

  const me = useMemo(
    () => data.人員.find((m) => m.人員ID === myMemberId),
    [data.人員, myMemberId],
  );

  const todos = useMemo(
    () => (myMemberId ? buildPersonalTodoItems(myMemberId, data) : []),
    [myMemberId, data],
  );

  if (!me) {
    return (
      <section className="mb-4 rounded-2xl border-2 border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/40 p-3.5 shadow-sm">
        <button
          type="button"
          onClick={openIdentityPicker}
          className="flex min-h-[48px] w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <UserCircle2 className="h-6 w-6 shrink-0 text-amber-800 dark:text-amber-300" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                先選擇你的隊員身分
              </div>
              <div className="text-xs font-semibold text-amber-900/90 dark:text-amber-200/90">
                選好後會自動顯示你的個人待辦（個裝、公裝、訂餐與分帳）
              </div>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-amber-800 dark:text-amber-300" />
        </button>
      </section>
    );
  }

  if (todos.length === 0) {
    return (
      <section className="mb-4 flex items-center gap-2 rounded-2xl border-2 border-emerald-400 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-200 shadow-sm">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <span>{me.姓名} 的個人待辦（聯絡資料、必備個裝、公裝、訂餐與轉帳）皆已完成！</span>
      </section>
    );
  }

  return (
    <section className="mb-4 overflow-hidden rounded-2xl border-2 border-sky-400 dark:border-sky-600 bg-white dark:bg-slate-900 shadow-sm">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 bg-sky-50/90 dark:bg-sky-950/50 px-3.5 py-2.5 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <ListChecks className="h-5 w-5 shrink-0 text-sky-700 dark:text-sky-400" />
          <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
            {me.姓名} 的待辦事項
          </span>
          <span className="shrink-0 rounded-full bg-sky-700 dark:bg-sky-400 px-2 py-0.5 text-xs font-black text-white dark:text-slate-950">
            {todos.length} 項
          </span>
        </div>
        {collapsed ? (
          <ChevronDown className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
        ) : (
          <ChevronUp className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
        )}
      </button>

      {!collapsed && (
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {todos.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigateTab(item.targetTab)}
              className="flex min-h-[52px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 active:bg-slate-100 dark:active:bg-slate-800"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      item.urgent ? 'bg-rose-600 dark:bg-rose-400' : 'bg-sky-600 dark:bg-sky-400'
                    }`}
                  />
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white break-words">
                    {item.label}
                  </span>
                </div>
                <div className="mt-0.5 pl-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {item.detail}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
