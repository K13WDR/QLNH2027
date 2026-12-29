import React, { useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { TripLogItem, TripLogType } from '../../types/schema';
import { formatTaiwanDateTime } from '../../utils/date';
import { generateUniqueId } from '../../utils/id';
import { buildShortNameMap } from '../../utils/memberName';
import { ModalPortal } from '../common/ModalPortal';

type FilterType = 'ALL' | TripLogType;

const PRESET_TAGS: Record<TripLogType, string[]> = {
  行程記錄: ['D0', 'D1', 'D2', 'D3', 'D4', '水源營地', '撤退備案'],
  離線地圖: ['GPX 軌跡', '魯地圖', 'Hikingbook', 'Gaia GPS'],
  參考文章: ['雪季攻略', '近期遊記', '雪況回報', '水源營地'],
};

function normalizeSafeUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function isRetreatItem(item: TripLogItem): boolean {
  return (
    String(item.天數或標籤 || '').includes('撤退') ||
    String(item.標題 || '').includes('撤退') ||
    String(item.標題 || '').includes('關門')
  );
}

export function TripLogTab() {
  const { data, myMemberId, mutateRecord, showToast } = useApp();
  const logs = data.行程記錄;
  const members = data.人員;

  const shortNameMap = useMemo(() => buildShortNameMap(members), [members]);
  const shortName = (id?: string) => (id ? shortNameMap.get(id) || id : '團隊');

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

  // 1. 撤退提醒固定在最上方
  const retreatAlerts = useMemo(() => logs.filter(isRetreatItem), [logs]);

  // 2. 每日行程（排除已置頂的撤退提醒），依 D0/D1/D2 排序供時間軸呈現
  const dailyTimeline = useMemo(
    () =>
      logs
        .filter((x) => x.類型 === '行程記錄' && !isRetreatItem(x))
        .sort((a, b) =>
          String(a.天數或標籤 || '').localeCompare(String(b.天數或標籤 || '')),
        ),
    [logs],
  );

  // 3. 離線地圖與參考文章
  const mapItems = useMemo(
    () => logs.filter((x) => x.類型 === '離線地圖'),
    [logs],
  );
  const articleItems = useMemo(
    () => logs.filter((x) => x.類型 === '參考文章'),
    [logs],
  );

  function openNew(defaultType: TripLogType, presetTag?: string) {
    setModalDirty(false);
    setEditingId(null);
    setDraft({
      類型: defaultType,
      天數或標籤: presetTag || PRESET_TAGS[defaultType][0],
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
    showToast(editingId ? '已更新紀錄' : `已新增${draft.類型}`);
  }

  function handleDelete(item: TripLogItem) {
    if (!window.confirm(`確定要刪除「${item.標題}」嗎？`)) return;
    mutateRecord('行程記錄', 'delete', item.記錄ID);
    setModalDirty(false);
    setModalOpen(false);
    showToast('已刪除紀錄');
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      showToast('已複製連結');
    } catch {
      showToast('無法自動複製，請長按連結');
    }
  }

  const showTimeline = filter === 'ALL' || filter === '行程記錄';
  const showMaps = filter === 'ALL' || filter === '離線地圖';
  const showArticles = filter === 'ALL' || filter === '參考文章';

  return (
    <div className="space-y-6">
      {/* 1. 撤退提醒固定在最上方（紅色 2px 警示框，絕不隱藏） */}
      <section className="rounded-xl border-2 border-rose-500 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/40 p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="ui-title text-rose-800 dark:text-rose-300">撤退提醒</h2>
          <button
            type="button"
            onClick={() => openNew('行程記錄', '撤退備案')}
            className="ui-btn-danger-text -mr-2 -my-2"
          >
            新增撤退點
          </button>
        </div>

        {retreatAlerts.length === 0 ? (
          <p className="ui-body text-rose-900 dark:text-rose-200">
            尚未設定撤退關門時間，建議出發前補上。
          </p>
        ) : (
          <div className="divide-y divide-rose-200 dark:divide-rose-800/70">
            {retreatAlerts.map((item) => (
              <button
                key={item.記錄ID}
                type="button"
                onClick={() => openEdit(item)}
                className="block w-full py-2 first:pt-0 last:pb-0 text-left active:opacity-75"
              >
                <div className="text-base font-semibold leading-[1.35] text-rose-950 dark:text-rose-100">
                  {item.標題}
                </div>
                {item.內容說明 && (
                  <p className="mt-1 text-sm font-normal leading-[1.55] text-rose-900 dark:text-rose-200 whitespace-pre-wrap">
                    {item.內容說明}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 篩選與新增按鈕 */}
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'ALL', label: '全部' },
              { key: '行程記錄', label: `每日行程 (${dailyTimeline.length})` },
              { key: '離線地圖', label: `地圖 (${mapItems.length})` },
              { key: '參考文章', label: `文章 (${articleItems.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={filter === tab.key ? 'ui-pill-active' : 'ui-pill'}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            openNew(filter === 'ALL' ? '行程記錄' : filter)
          }
          className="ui-btn-primary"
        >
          新增資料
        </button>
      </section>

      {/* 2. 每日行程：時間軸呈現 */}
      {showTimeline && (
        <section>
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <h3 className="ui-title">每日行程</h3>
            <button
              type="button"
              onClick={() => openNew('行程記錄', `D${dailyTimeline.length + 1}`)}
              className="ui-btn-text -mr-2 -my-2"
            >
              新增日程
            </button>
          </div>

          {dailyTimeline.length === 0 ? (
            <div className="ui-card p-4 ui-body text-slate-600 dark:text-slate-400">
              還沒有每日行程紀錄。
            </div>
          ) : (
            <ol className="relative ml-3 border-l-2 border-slate-300 dark:border-slate-700 space-y-4">
              {dailyTimeline.map((item) => {
                const safeUrl = normalizeSafeUrl(item.連結網址);
                return (
                  <li key={item.記錄ID} className="relative pl-6">
                    {/* 時間軸圓點 */}
                    <span
                      aria-hidden="true"
                      className="absolute -left-[7px] top-4 h-3 w-3 rounded-full border-2 border-slate-900 dark:border-sky-400 bg-white dark:bg-slate-950"
                    />
                    <div className="ui-card p-4 space-y-2">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="block w-full text-left active:opacity-75"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-sky-700 dark:text-sky-400">
                            {item.天數或標籤 || '行程'}
                          </span>
                          <span className="ui-sub tabular-nums">
                            {shortName(item.建立者ID)} · {formatTaiwanDateTime(item.更新時間)}
                          </span>
                        </div>
                        <h4 className="mt-1 ui-item break-words">{item.標題}</h4>
                        {item.內容說明 && (
                          <p className="mt-2 ui-body whitespace-pre-wrap break-words">
                            {item.內容說明}
                          </p>
                        )}
                      </button>

                      {safeUrl && (
                        <div className="flex items-center gap-3 pt-1">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ui-btn-text -ml-2"
                          >
                            <ExternalLink className="h-4 w-4" aria-hidden="true" />
                            <span>開啟連結</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => void copyLink(safeUrl)}
                            className="ui-btn-text"
                          >
                            複製網址
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}

      {/* 3. 離線地圖載點（單一卡片分隔清單） */}
      {showMaps && (
        <section>
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <h3 className="ui-title">離線地圖載點</h3>
            <button
              type="button"
              onClick={() => openNew('離線地圖')}
              className="ui-btn-text -mr-2 -my-2"
            >
              新增地圖
            </button>
          </div>

          <div className="ui-card ui-divider">
            {mapItems.length === 0 ? (
              <p className="p-4 ui-body text-slate-600 dark:text-slate-400">
                還沒有離線地圖載點。
              </p>
            ) : (
              mapItems.map((item) => {
                const safeUrl = normalizeSafeUrl(item.連結網址);
                return (
                  <div key={item.記錄ID} className="p-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="block w-full text-left active:opacity-75"
                    >
                      <div className="ui-item break-words">{item.標題}</div>
                      <div className="mt-[2px] ui-sub">
                        {[item.天數或標籤, shortName(item.建立者ID), formatTaiwanDateTime(item.更新時間)]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      {item.內容說明 && (
                        <p className="mt-1 ui-sub whitespace-pre-wrap">{item.內容說明}</p>
                      )}
                    </button>

                    {safeUrl && (
                      <div className="flex items-center gap-3">
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ui-btn-text -ml-2"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          <span>下載地圖</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void copyLink(safeUrl)}
                          className="ui-btn-text"
                        >
                          複製網址
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* 4. 參考文章（單一卡片分隔清單） */}
      {showArticles && (
        <section>
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <h3 className="ui-title">參考文章</h3>
            <button
              type="button"
              onClick={() => openNew('參考文章')}
              className="ui-btn-text -mr-2 -my-2"
            >
              新增文章
            </button>
          </div>

          <div className="ui-card ui-divider">
            {articleItems.length === 0 ? (
              <p className="p-4 ui-body text-slate-600 dark:text-slate-400">
                還沒有參考文章。
              </p>
            ) : (
              articleItems.map((item) => {
                const safeUrl = normalizeSafeUrl(item.連結網址);
                return (
                  <div key={item.記錄ID} className="p-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="block w-full text-left active:opacity-75"
                    >
                      <div className="ui-item break-words">{item.標題}</div>
                      <div className="mt-[2px] ui-sub">
                        {[item.天數或標籤, shortName(item.建立者ID), formatTaiwanDateTime(item.更新時間)]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      {item.內容說明 && (
                        <p className="mt-1 ui-sub whitespace-pre-wrap">{item.內容說明}</p>
                      )}
                    </button>

                    {safeUrl && (
                      <div className="flex items-center gap-3">
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ui-btn-text -ml-2"
                        >
                          <ExternalLink className="h-4 w-4" aria-hidden="true" />
                          <span>閱讀文章</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void copyLink(safeUrl)}
                          className="ui-btn-text"
                        >
                          複製網址
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* 新增／編輯 Modal */}
      <ModalPortal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        isDirty={modalDirty}
      >
        <div className="ui-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="ui-title">{editingId ? `編輯${draft.類型}` : `新增${draft.類型}`}</h3>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="-mr-2 flex h-12 w-12 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <form
            onSubmit={handleSave}
            onChange={() => setModalDirty(true)}
            className="mt-4 space-y-4"
          >
            <div>
              <label className="ui-label mb-1">類型</label>
              <div className="grid grid-cols-3 gap-2">
                {(['行程記錄', '離線地圖', '參考文章'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({
                        ...prev,
                        類型: t,
                        天數或標籤: prev.天數或標籤 || PRESET_TAGS[t][0],
                      }));
                      setModalDirty(true);
                    }}
                    className={`min-h-[48px] rounded-lg text-sm font-semibold ${
                      draft.類型 === t
                        ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                        : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="ui-label mb-2">天數或標籤</label>
              <div className="mb-2 flex flex-wrap gap-2">
                {PRESET_TAGS[draft.類型].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setDraft({ ...draft, 天數或標籤: tag });
                      setModalDirty(true);
                    }}
                    className={draft.天數或標籤 === tag ? 'ui-pill-active' : 'ui-pill'}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={draft.天數或標籤}
                onChange={(e) => setDraft({ ...draft, 天數或標籤: e.target.value })}
                placeholder="例如：D1、撤退備案、魯地圖"
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">標題</label>
              <input
                type="text"
                required
                value={draft.標題}
                onChange={(e) => setDraft({ ...draft, 標題: e.target.value })}
                placeholder="輸入路線、文章或地圖名稱"
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">連結網址（選填）</label>
              <input
                type="url"
                value={draft.連結網址}
                onChange={(e) => setDraft({ ...draft, 連結網址: e.target.value })}
                placeholder="https://..."
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label mb-1">內容說明</label>
              <textarea
                rows={4}
                value={draft.內容說明}
                onChange={(e) => setDraft({ ...draft, 內容說明: e.target.value })}
                placeholder="時間節點、水源、撤退條件或下載步驟"
                className="ui-input"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="ui-btn-primary flex-1">
                儲存
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ui-btn-secondary"
              >
                取消
              </button>
            </div>

            {editingId && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = logs.find((x) => x.記錄ID === editingId);
                    if (target) handleDelete(target);
                  }}
                  className="ui-btn-danger-text w-full"
                >
                  刪除這筆紀錄
                </button>
              </div>
            )}
          </form>
        </div>
      </ModalPortal>
    </div>
  );
}
