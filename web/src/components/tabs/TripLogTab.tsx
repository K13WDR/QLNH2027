import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BookOpen,
  Compass,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Map as MapIcon,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { TripLogItem, TripLogType } from '../../types/schema';
import { generateUniqueId } from '../../utils/id';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

type FilterType = 'ALL' | TripLogType;

const LOG_TYPE_META: Record<
  TripLogType,
  {
    label: string;
    shortLabel: string;
    tagPlaceholder: string;
    titlePlaceholder: string;
    descPlaceholder: string;
    urlPlaceholder: string;
    presetTags: string[];
    badgeClass: string;
    cardBorder: string;
    cardBg: string;
  }
> = {
  離線地圖: {
    label: '地圖下載連結',
    shortLabel: '地圖下載連結',
    tagPlaceholder: '例：魯地圖 / GPX / Hikingbook',
    titlePlaceholder: '例：奇萊南華 GPX 主線軌跡載點',
    descPlaceholder: '填寫下載步驟、圖資版本、撤退點或水源標記說明（請務必於出發前先下載至手機地圖 App）...',
    urlPlaceholder: 'https://...（Google Drive GPX、魯地圖、健行筆記軌跡等）',
    presetTags: ['GPX 軌跡', '魯地圖', 'Hikingbook', 'Gaia GPS', '離線圖資'],
    badgeClass: 'bg-teal-100 text-teal-900 dark:bg-teal-900/70 dark:text-teal-200',
    cardBorder: 'border-teal-300 dark:border-teal-700',
    cardBg: 'bg-teal-50/50 dark:bg-teal-950/20',
  },
  參考文章: {
    label: '參考文章與路況',
    shortLabel: '參考文章',
    tagPlaceholder: '例：雪季攻略 / 遊記 / 氣象',
    titlePlaceholder: '例：奇萊南華冬季雪攀路況與注意事項',
    descPlaceholder: '重點摘要、最近雪況回報、水源或營地建議...',
    urlPlaceholder: 'https://...（健行筆記、部落格、中央氣象署等）',
    presetTags: ['雪季攻略', '近期遊記', '雪況回報', '氣象預報', '水源營地'],
    badgeClass: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/70 dark:text-indigo-200',
    cardBorder: 'border-indigo-300 dark:border-indigo-700',
    cardBg: 'bg-indigo-50/45 dark:bg-indigo-950/20',
  },
  行程記錄: {
    label: '每日行程與現場紀錄',
    shortLabel: '行程記錄',
    tagPlaceholder: '例：D1 / D2 / 營地水源 / 撤退備案',
    titlePlaceholder: '例：D1 屯原登山口 → 雲海保線所 → 天池山莊',
    descPlaceholder: '記錄時間節點、休息點、水源、結冰雪線高度或撤退判準...',
    urlPlaceholder: '選填：相關參考連結或相簿網址',
    presetTags: ['D0', 'D1', 'D2', 'D3', 'D4', '水源營地', '撤退備案'],
    badgeClass: 'bg-sky-100 text-sky-900 dark:bg-sky-900/70 dark:text-sky-200',
    cardBorder: 'border-slate-300 dark:border-slate-700',
    cardBg: 'bg-white dark:bg-slate-900',
  },
};

function normalizeSafeUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function formatDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

export function TripLogTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const logs = data.行程記錄;
  const members = data.人員;
  const vehicles = data.車輛;

  const [filter, setFilter] = useState<FilterType>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDirty, setModalDirty] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    類型: TripLogType;
    天數或標籤: string;
    標題: string;
    內容說明: string;
    連結網址: string;
  }>({
    類型: '行程記錄',
    天數或標籤: 'D1',
    標題: '',
    內容說明: '',
    連結網址: '',
  });

  const counts = useMemo(() => {
    return {
      all: logs.length,
      行程記錄: logs.filter((x) => x.類型 === '行程記錄').length,
      參考文章: logs.filter((x) => x.類型 === '參考文章').length,
      離線地圖: logs.filter((x) => x.類型 === '離線地圖').length,
    };
  }, [logs]);

  // 依照類型分區或篩選排序（離線地圖 → 參考文章 → 行程記錄，同類依天數/標籤與時間排序）
  const visibleItems = useMemo(() => {
    const list = filter === 'ALL' ? logs : logs.filter((x) => x.類型 === filter);
    const typeOrder: Record<string, number> = { 離線地圖: 0, 參考文章: 1, 行程記錄: 2 };
    return [...list].sort((a, b) => {
      const oa = typeOrder[a.類型] ?? 9;
      const ob = typeOrder[b.類型] ?? 9;
      if (oa !== ob) return oa - ob;
      if (a.類型 === '行程記錄' && b.類型 === '行程記錄') {
        const tagCmp = String(a.天數或標籤 || '').localeCompare(String(b.天數或標籤 || ''));
        if (tagCmp !== 0) return tagCmp;
      }
      return String(b.更新時間 || '').localeCompare(String(a.更新時間 || ''));
    });
  }, [logs, filter]);

  // 篩出所有「撤退」／「撤退備案」關鍵安全提醒，置頂高亮顯示
  const retreatAlerts = useMemo(
    () =>
      logs.filter(
        (x) =>
          String(x.天數或標籤 || '').includes('撤退') ||
          String(x.標題 || '').includes('撤退'),
      ),
    [logs],
  );

  function openNew(defaultType: TripLogType, presetTag?: string) {
    setModalDirty(false);
    setEditingId(null);
    setDraft({
      類型: defaultType,
      天數或標籤: presetTag || LOG_TYPE_META[defaultType].presetTags[0],
      標題: '',
      內容說明: '',
      連結網址: '',
    });
    setModalOpen(true);
  }

  function openEdit(item: TripLogItem) {
    setModalDirty(false);
    const validType: TripLogType =
      item.類型 === '離線地圖' || item.類型 === '參考文章' || item.類型 === '行程記錄'
        ? item.類型
        : '行程記錄';
    setEditingId(item.記錄ID);
    setDraft({
      類型: validType,
      天數或標籤: item.天數或標籤 || '',
      標題: item.標題 || '',
      內容說明: item.內容說明 || '',
      連結網址: item.連結網址 || '',
    });
    setModalOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.標題.trim()) return;

    const id = editingId || generateUniqueId('LOG', myMemberId);
    const cleanUrl = draft.連結網址.trim() ? normalizeSafeUrl(draft.連結網址) : '';

    const payload: Record<string, unknown> = {
      類型: draft.類型,
      天數或標籤: draft.天數或標籤.trim(),
      標題: draft.標題.trim(),
      內容說明: draft.內容說明.trim(),
      連結網址: cleanUrl,
      更新時間: new Date().toISOString(),
    };
    if (!editingId) {
      payload.建立者ID = myMemberId || members[0]?.人員ID || '';
    }

    mutateRecord('行程記錄', editingId ? 'patch' : 'upsert', id, payload);

    setModalDirty(false);
    setModalOpen(false);
    showToast(editingId ? '已更新行程資料' : `已新增${LOG_TYPE_META[draft.類型].shortLabel}`);
  }

  function handleDelete(item: TripLogItem) {
    if (!window.confirm(`確定要刪除「${item.標題}」嗎？`)) return;
    mutateRecord('行程記錄', 'delete', item.記錄ID);
    showToast('已刪除該筆資料');
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      showToast('已複製連結網址');
    } catch {
      showToast('無法自動複製，請長按連結複製');
    }
  }

  const activeMeta = LOG_TYPE_META[draft.類型];

  return (
    <div className="space-y-4">
      {/* 0. 撤退時間檢查提醒（Turnaround Time 安全警示橫幅） */}
      <section className="rounded-2xl border-2 border-rose-300 dark:border-rose-700 bg-rose-50/85 dark:bg-rose-950/35 p-3.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-extrabold text-rose-900 dark:text-rose-200 min-w-[160px] flex-1">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>撤退時間與安全判準（離線置頂提醒）</span>
          </div>
          <button
            type="button"
            onClick={() => openNew('行程記錄', '撤退備案')}
            className="ml-auto shrink-0 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white active:scale-95"
          >
            + 設撤退點
          </button>
        </div>

        {retreatAlerts.length === 0 ? (
          <p className="text-xs font-medium text-rose-800/80 dark:text-rose-200/80">
            尚未設定撤退關門時間（例：攻頂若超過 08:30 仍未登頂即折返），建議出發前由領隊補上。
          </p>
        ) : (
          <div className="space-y-1.5">
            {retreatAlerts.map((item) => (
              <div
                key={`retreat_${item.記錄ID}`}
                className="rounded-xl bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-xs space-y-0.5"
              >
                <div className="font-extrabold text-rose-900 dark:text-rose-200">
                  {item.標題}
                </div>
                {item.內容說明 && (
                  <div className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                    {item.內容說明}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 1. 頂部快速新增入口（三類一鍵新增） */}
      <section className="editable-surface p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                行程記錄、參考文章與地圖下載連結
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                集中整理每日時間節點、GPX 軌跡連結與行前雪況攻略（連結請於出發前先下載至離線地圖 App）
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => openNew('離線地圖')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-teal-300 dark:border-teal-700 bg-teal-50 dark:bg-teal-950/40 px-2 py-2.5 text-xs font-extrabold text-teal-900 dark:text-teal-200 active:scale-95 transition-transform"
          >
            <MapIcon className="h-4 w-4" />
            <span>+ 地圖連結</span>
          </button>

          <button
            type="button"
            onClick={() => openNew('參考文章')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-2.5 text-xs font-extrabold text-indigo-900 dark:text-indigo-200 active:scale-95 transition-transform"
          >
            <BookOpen className="h-4 w-4" />
            <span>+ 參考文章</span>
          </button>

          <button
            type="button"
            onClick={() => openNew('行程記錄')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 px-2 py-2.5 text-xs font-extrabold text-sky-900 dark:text-sky-200 active:scale-95 transition-transform"
          >
            <FileText className="h-4 w-4" />
            <span>+ 行程紀錄</span>
          </button>
        </div>
      </section>

      {/* 2. 分類篩選列 */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { key: 'ALL', label: `全部 (${counts.all})` },
            { key: '離線地圖', label: `地圖下載連結 (${counts.離線地圖})` },
            { key: '參考文章', label: `參考文章 (${counts.參考文章})` },
            { key: '行程記錄', label: `每日紀錄 (${counts.行程記錄})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-extrabold transition-all ${
              filter === tab.key
                ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. 資料卡片列表 */}
      <div className="space-y-3">
        {visibleItems.length === 0 ? (
          <div className="readonly-surface p-8 text-center space-y-2">
            <Compass className="mx-auto h-8 w-8 text-slate-600 dark:text-slate-300" />
            <p className="text-sm font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
              此分類目前尚無資料，點擊上方按鈕即可新增！
            </p>
          </div>
        ) : (
          visibleItems.map((item) => {
            const typeKey: TripLogType =
              item.類型 === '離線地圖' || item.類型 === '參考文章' || item.類型 === '行程記錄'
                ? item.類型
                : '行程記錄';
            const meta = LOG_TYPE_META[typeKey];
            const safeUrl = normalizeSafeUrl(item.連結網址);

            return (
              <article
                key={item.記錄ID}
                className={`rounded-2xl border-2 p-4 shadow-sm space-y-2.5 ${meta.cardBg} ${meta.cardBorder}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-[160px] flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${meta.badgeClass}`}
                      >
                        {typeKey === '離線地圖' && <MapIcon className="h-3 w-3" />}
                        {typeKey === '參考文章' && <BookOpen className="h-3 w-3" />}
                        {typeKey === '行程記錄' && <FileText className="h-3 w-3" />}
                        {meta.shortLabel}
                      </span>
                      {item.天數或標籤 && (
                        <span className="rounded-full bg-slate-900/10 dark:bg-white/10 px-2.5 py-0.5 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          {item.天數或標籤}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                      {item.標題}
                    </h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="icon-btn text-slate-700 dark:text-slate-200"
                      aria-label={`編輯${item.標題}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="icon-btn text-rose-700 dark:text-rose-400"
                      aria-label={`刪除${item.標題}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {item.內容說明 && (
                  <p className="whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-slate-700 dark:text-slate-200">
                    {item.內容說明}
                  </p>
                )}

                {/* 連結操作按鈕（統一採用 border-2 輕底色風格，避免深底色造成視覺大小不一） */}
                {safeUrl && (
                  <div className="flex flex-wrap items-stretch gap-2 pt-1">
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex min-h-[44px] flex-1 min-w-[160px] items-center justify-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-extrabold transition-all active:scale-[0.98] ${
                        typeKey === '離線地圖'
                          ? 'border-teal-400 dark:border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/60'
                          : typeKey === '參考文章'
                            ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                            : 'border-sky-400 dark:border-sky-600 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/60'
                      }`}
                    >
                      {typeKey === '離線地圖' ? (
                        <>
                          <Download className="h-4 w-4 shrink-0" />
                          前往下載地圖／GPX
                        </>
                      ) : (
                        <>
                          <ExternalLink className="h-4 w-4 shrink-0" />
                          {typeKey === '參考文章' ? '開啟參考文章' : '開啟相關連結'}
                        </>
                      )}
                    </a>

                    <button
                      type="button"
                      onClick={() => void copyLink(safeUrl)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.98] transition-all"
                      title="複製連結網址"
                    >
                      <Copy className="h-3.5 w-3.5 shrink-0" />
                      複製
                    </button>
                  </div>
                )}

                {/* 底部作者與更新時間 */}
                <div className="flex items-center justify-between gap-2 border-t border-black/10 dark:border-white/10 pt-2 text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <span>整理：</span>
                    <MemberBadge
                      memberId={item.建立者ID}
                      members={members}
                      vehicles={vehicles}
                      fallbackText="團隊"
                    />
                  </div>
                  <span>{formatDateTime(item.更新時間)}</span>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* 新增／編輯 Modal（透過 Portal 渲染） */}
      <ModalPortal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        isDirty={modalDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {editingId ? `編輯${activeMeta.shortLabel}` : `新增${activeMeta.shortLabel}`}
            </h3>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={handleSave}
            onChange={() => setModalDirty(true)}
            className="mt-4 space-y-3.5"
          >
              {/* 類型切換 */}
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  資料類型
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['離線地圖', '參考文章', '行程記錄'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          類型: t,
                          天數或標籤: prev.天數或標籤 || LOG_TYPE_META[t].presetTags[0],
                        }))
                      }
                      className={`rounded-xl border-2 py-2 text-xs font-extrabold transition-all ${
                        draft.類型 === t
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {LOG_TYPE_META[t].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* 天數或標籤（含快選晶片） */}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  天數或標籤
                </label>
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {activeMeta.presetTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setDraft({ ...draft, 天數或標籤: tag })}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        draft.天數或標籤 === tag
                          ? 'bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={draft.天數或標籤}
                  onChange={(e) => setDraft({ ...draft, 天數或標籤: e.target.value })}
                  placeholder={activeMeta.tagPlaceholder}
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  標題 *
                </label>
                <input
                  type="text"
                  required
                  value={draft.標題}
                  onChange={(e) => setDraft({ ...draft, 標題: e.target.value })}
                  placeholder={activeMeta.titlePlaceholder}
                  className="input-field"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {draft.類型 === '離線地圖'
                    ? '地圖／GPX 下載網址（魯地圖 / 健行筆記 / 雲端連結）'
                    : draft.類型 === '參考文章'
                      ? '參考文章網址'
                      : '相關連結網址（選填）'}
                </label>
                <input
                  type="url"
                  value={draft.連結網址}
                  onChange={(e) => setDraft({ ...draft, 連結網址: e.target.value })}
                  placeholder={activeMeta.urlPlaceholder}
                  className="input-field text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  內容說明／重點備註
                </label>
                <textarea
                  rows={4}
                  value={draft.內容說明}
                  onChange={(e) => setDraft({ ...draft, 內容說明: e.target.value })}
                  placeholder={activeMeta.descPlaceholder}
                  className="input-field text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" className="btn-primary flex-1">
                  <Plus className="h-4 w-4" />
                  {editingId ? '儲存更新' : '確認新增'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
      </ModalPortal>
    </div>
  );
}
