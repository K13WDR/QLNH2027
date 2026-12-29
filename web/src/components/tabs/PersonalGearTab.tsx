import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { PersonalGearCatalogItem, PersonalGearEntry } from '../../types/schema';
import { buildShortNameMap } from '../../utils/memberName';
import { calculateMemberWeightBreakdown } from '../../utils/weight';
import { InfoButton } from '../common/InfoButton';

type FilterMode = 'all' | 'snow' | 'unpacked';

interface GearRowEditorProps {
  item: PersonalGearCatalogItem;
  entry?: PersonalGearEntry;
  memberId: string;
  onSaveField: (
    catalogId: string,
    field: '主裝備' | '備用裝備' | '已打包確認' | '備註' | '主裝備重量g' | '備用裝備重量g',
    value: string | boolean | number,
  ) => void;
}

function GearRowEditor({ item, entry, memberId, onSaveField }: GearRowEditorProps) {
  const [expanded, setExpanded] = useState(false);
  const [primaryText, setPrimaryText] = useState(entry?.主裝備 || '');
  const [backupText, setBackupText] = useState(entry?.備用裝備 || '');
  const [noteText, setNoteText] = useState(entry?.備註 || '');
  const [primaryWeightText, setPrimaryWeightText] = useState(
    entry?.主裝備重量g && entry.主裝備重量g > 0 ? String(entry.主裝備重量g) : '',
  );
  const [backupWeightText, setBackupWeightText] = useState(
    entry?.備用裝備重量g && entry.備用裝備重量g > 0 ? String(entry.備用裝備重量g) : '',
  );
  const [showNote, setShowNote] = useState(Boolean(entry?.備註));

  const primaryTimer = useRef<number | null>(null);
  const backupTimer = useRef<number | null>(null);
  const noteTimer = useRef<number | null>(null);
  const primaryWeightTimer = useRef<number | null>(null);
  const backupWeightTimer = useRef<number | null>(null);

  useEffect(() => {
    setPrimaryText(entry?.主裝備 || '');
    setBackupText(entry?.備用裝備 || '');
    setNoteText(entry?.備註 || '');
    setPrimaryWeightText(
      entry?.主裝備重量g && entry.主裝備重量g > 0 ? String(entry.主裝備重量g) : '',
    );
    setBackupWeightText(
      entry?.備用裝備重量g && entry.備用裝備重量g > 0 ? String(entry.備用裝備重量g) : '',
    );
    setShowNote(Boolean(entry?.備註));
  }, [
    memberId,
    entry?.主裝備,
    entry?.備用裝備,
    entry?.備註,
    entry?.主裝備重量g,
    entry?.備用裝備重量g,
  ]);

  useEffect(() => {
    return () => {
      if (primaryTimer.current) window.clearTimeout(primaryTimer.current);
      if (backupTimer.current) window.clearTimeout(backupTimer.current);
      if (noteTimer.current) window.clearTimeout(noteTimer.current);
      if (primaryWeightTimer.current) window.clearTimeout(primaryWeightTimer.current);
      if (backupWeightTimer.current) window.clearTimeout(backupWeightTimer.current);
    };
  }, []);

  const packed = Boolean(entry?.已打包確認);
  const rowTotalWeightG =
    Math.max(0, Number(primaryWeightText) || 0) +
    Math.max(0, Number(backupWeightText) || 0);

  function scheduleSave(
    timerRef: React.MutableRefObject<number | null>,
    field: '主裝備' | '備用裝備' | '備註',
    value: string,
  ) {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      onSaveField(item.目錄ID, field, value);
    }, 380);
  }

  function flushSave(
    timerRef: React.MutableRefObject<number | null>,
    field: '主裝備' | '備用裝備' | '備註',
    value: string,
    prevVal: string,
  ) {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (value !== prevVal) {
      onSaveField(item.目錄ID, field, value);
    }
  }

  const summaryParts = [
    primaryText.trim() ? `主：${primaryText.trim()}` : '',
    backupText.trim() ? `備：${backupText.trim()}` : '',
    rowTotalWeightG > 0 ? `${rowTotalWeightG.toLocaleString()}g` : '',
  ].filter(Boolean);

  return (
    <div>
      {/* 預設緊湊勾選列：裝備名稱後直接接「必備」，規格單行截斷不換行 */}
      <div className="flex items-center justify-between gap-2 px-4 py-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between gap-2 py-1.5 text-left"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span
                className={`ui-item truncate ${
                  packed ? 'text-slate-600 dark:text-slate-400' : ''
                }`}
              >
                {item.裝備項目}
              </span>
              {item.雪季必備 && (
                <span className="shrink-0 text-xs font-semibold text-sky-700 dark:text-sky-400">
                  必備
                </span>
              )}
            </div>
            {summaryParts.length > 0 && (
              <div className="mt-[2px] ui-sub truncate tabular-nums">
                {summaryParts.join(' · ')}
              </div>
            )}
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSaveField(item.目錄ID, '已打包確認', !packed)}
          aria-pressed={packed}
          aria-label={`${item.裝備項目}：${packed ? '已打包，點擊取消' : '未打包，點擊打勾'}`}
          className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg active:bg-slate-100 dark:active:bg-slate-800"
        >
          <span
            aria-hidden="true"
            className={`flex h-5 w-5 items-center justify-center rounded border ${
              packed
                ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                : 'border-slate-500 dark:border-slate-400 bg-white dark:bg-slate-900'
            }`}
          >
            {packed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
          </span>
        </button>
      </div>

      {/* 點開才顯示型號、重量與備註 */}
      {expanded && (
        <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-3 space-y-3">
          {item.預設規格備註 && (
            <p className="ui-sub">建議規格：{item.預設規格備註}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="col-span-2">
                  <label className="ui-label mb-1">主裝備</label>
                  <input
                    type="text"
                    value={primaryText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPrimaryText(v);
                      scheduleSave(primaryTimer, '主裝備', v);
                    }}
                    onBlur={() => flushSave(primaryTimer, '主裝備', primaryText, entry?.主裝備 || '')}
                    placeholder="品牌或型號"
                    className="ui-input"
                  />
                </div>
                <div>
                  <label className="ui-label mb-1">克重 (g)</label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={primaryWeightText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPrimaryWeightText(v);
                      if (primaryWeightTimer.current) window.clearTimeout(primaryWeightTimer.current);
                      primaryWeightTimer.current = window.setTimeout(() => {
                        onSaveField(item.目錄ID, '主裝備重量g', Math.max(0, Number(v) || 0));
                      }, 420);
                    }}
                    onBlur={() => {
                      if (primaryWeightTimer.current) {
                        window.clearTimeout(primaryWeightTimer.current);
                        primaryWeightTimer.current = null;
                      }
                      const parsed = Math.max(0, Number(primaryWeightText) || 0);
                      if (parsed !== (Number(entry?.主裝備重量g) || 0)) {
                        onSaveField(item.目錄ID, '主裝備重量g', parsed);
                      }
                    }}
                    placeholder="0"
                    className="ui-input text-right tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="col-span-2">
                  <label className="ui-label mb-1">備用裝備</label>
                  <input
                    type="text"
                    value={backupText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBackupText(v);
                      scheduleSave(backupTimer, '備用裝備', v);
                    }}
                    onBlur={() => flushSave(backupTimer, '備用裝備', backupText, entry?.備用裝備 || '')}
                    placeholder="備援品項（選填）"
                    className="ui-input"
                  />
                </div>
                <div>
                  <label className="ui-label mb-1">克重 (g)</label>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={backupWeightText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBackupWeightText(v);
                      if (backupWeightTimer.current) window.clearTimeout(backupWeightTimer.current);
                      backupWeightTimer.current = window.setTimeout(() => {
                        onSaveField(item.目錄ID, '備用裝備重量g', Math.max(0, Number(v) || 0));
                      }, 420);
                    }}
                    onBlur={() => {
                      if (backupWeightTimer.current) {
                        window.clearTimeout(backupWeightTimer.current);
                        backupWeightTimer.current = null;
                      }
                      const parsed = Math.max(0, Number(backupWeightText) || 0);
                      if (parsed !== (Number(entry?.備用裝備重量g) || 0)) {
                        onSaveField(item.目錄ID, '備用裝備重量g', parsed);
                      }
                    }}
                    placeholder="0"
                    className="ui-input text-right tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          <div>
            {showNote ? (
              <div>
                <label className="ui-label mb-1">個人備註</label>
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => {
                    const v = e.target.value;
                    setNoteText(v);
                    scheduleSave(noteTimer, '備註', v);
                  }}
                  onBlur={() => flushSave(noteTimer, '備註', noteText, entry?.備註 || '')}
                  placeholder="例如：租借、待換電池"
                  className="ui-input"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowNote(true)}
                className="ui-btn-text -ml-2"
              >
                新增個人備註
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function PersonalGearTab() {
  const { data, myMemberId, setMyMemberId, mutateRecord, showToast } = useApp();
  const members = data.人員;
  const vehicles = data.車輛;
  const catalog = data.個人裝備目錄;
  const entries = data.個人裝備填寫;

  const shortNameMap = useMemo(() => buildShortNameMap(members), [members]);
  const shortName = (id: string) => shortNameMap.get(id) || id;

  const [viewMode, setViewMode] = useState<'member' | 'leader'>('member');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    myMemberId || members[0]?.人員ID || '',
  );
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [leaderCatalogId, setLeaderCatalogId] = useState<string>('');

  useEffect(() => {
    if (myMemberId && members.some((m) => m.人員ID === myMemberId)) {
      setSelectedMemberId(myMemberId);
    }
  }, [myMemberId, members]);

  useEffect(() => {
    if (members.length === 0) return;
    if (!selectedMemberId || !members.some((m) => m.人員ID === selectedMemberId)) {
      setSelectedMemberId(myMemberId || members[0].人員ID);
    }
  }, [members, myMemberId, selectedMemberId]);

  useEffect(() => {
    if (catalog.length > 0 && !leaderCatalogId) {
      const firstSnow = catalog.find((c) => c.雪季必備) || catalog[0];
      setLeaderCatalogId(firstSnow.目錄ID);
    }
  }, [catalog, leaderCatalogId]);

  const entryLookup = useMemo(() => {
    const map = new Map<string, PersonalGearEntry>();
    for (const row of entries) {
      map.set(`${row.人員ID}__${row.目錄ID}`, row);
    }
    return map;
  }, [entries]);

  const stats = useMemo(() => {
    let packedAll = 0;
    let snowTotal = 0;
    let snowPacked = 0;

    for (const item of catalog) {
      const entry = entryLookup.get(`${selectedMemberId}__${item.目錄ID}`);
      const isPacked = Boolean(entry?.已打包確認);
      if (isPacked) packedAll++;
      if (item.雪季必備) {
        snowTotal++;
        if (isPacked) snowPacked++;
      }
    }

    const weight = calculateMemberWeightBreakdown(
      selectedMemberId,
      entries,
      data.團體裝備,
      data.餐食規劃,
    );

    return {
      total: catalog.length,
      packedAll,
      snowTotal,
      snowPacked,
      ...weight,
    };
  }, [catalog, entryLookup, selectedMemberId, entries, data.團體裝備, data.餐食規劃]);

  const groupedCatalog = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const groups = new Map<string, PersonalGearCatalogItem[]>();

    for (const item of catalog) {
      const entry = entryLookup.get(`${selectedMemberId}__${item.目錄ID}`);
      if (filterMode === 'snow' && !item.雪季必備) continue;
      if (filterMode === 'unpacked' && entry?.已打包確認) continue;
      if (keyword) {
        const hay = `${item.目錄ID} ${item.分類} ${item.裝備項目} ${item.預設規格備註} ${entry?.主裝備 || ''} ${entry?.備用裝備 || ''}`.toLowerCase();
        if (!hay.includes(keyword)) continue;
      }

      if (!groups.has(item.分類)) groups.set(item.分類, []);
      groups.get(item.分類)!.push(item);
    }

    return Array.from(groups.entries());
  }, [catalog, entryLookup, selectedMemberId, filterMode, searchTerm]);

  function handleSaveField(
    catalogId: string,
    field: '主裝備' | '備用裝備' | '已打包確認' | '備註' | '主裝備重量g' | '備用裝備重量g',
    value: string | boolean | number,
  ) {
    if (!selectedMemberId) return;
    const existing = entryLookup.get(`${selectedMemberId}__${catalogId}`);
    const recordId = existing?.紀錄ID || `${selectedMemberId}_${catalogId}`;

    if (existing) {
      mutateRecord('個人裝備填寫', 'patch', recordId, { [field]: value });
    } else {
      mutateRecord('個人裝備填寫', 'upsert', recordId, {
        人員ID: selectedMemberId,
        目錄ID: catalogId,
        主裝備: field === '主裝備' ? value : '',
        備用裝備: field === '備用裝備' ? value : '',
        已打包確認: field === '已打包確認' ? value : false,
        備註: field === '備註' ? value : '',
        主裝備重量g: field === '主裝備重量g' ? Number(value) || 0 : 0,
        備用裝備重量g: field === '備用裝備重量g' ? Number(value) || 0 : 0,
      });
    }
  }

  const activeLeaderItem = catalog.find((c) => c.目錄ID === leaderCatalogId);

  return (
    <div className="space-y-6">
      {/* 模式切換 */}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            { key: 'member', label: '個人清單' },
            { key: 'leader', label: '全隊盤點' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setViewMode(tab.key)}
            className={`min-h-[48px] rounded-lg text-sm font-semibold transition-colors ${
              viewMode === tab.key
                ? 'border-2 border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {viewMode === 'member' ? (
        <>
          {/* 隊員切換膠囊 + 總負重 KPI */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {members.map((m) => {
                const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
                const palette = getCarPalette(car?.色系標籤);
                const selected = m.人員ID === selectedMemberId;
                return (
                  <button
                    key={m.人員ID}
                    type="button"
                    onClick={() => setSelectedMemberId(m.人員ID)}
                    className={selected ? 'ui-pill-active pl-3 pr-3' : 'ui-pill pl-3 pr-3'}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: selected ? 'currentColor' : palette.swatchHex,
                      }}
                    />
                    <span>{shortName(m.人員ID)}</span>
                  </button>
                );
              })}
              {selectedMemberId && selectedMemberId !== myMemberId && (
                <button
                  type="button"
                  onClick={() => {
                    setMyMemberId(selectedMemberId);
                    showToast(`已將 ${shortName(selectedMemberId)} 設為預設隊員`);
                  }}
                  className="ui-btn-text"
                >
                  設為我
                </button>
              )}
            </div>

            <div className="flex items-end justify-between gap-4 px-1">
              <div className="min-w-0">
                <div className="flex items-center">
                  <span className="ui-sub">個人總背負重量</span>
                  <InfoButton
                    title="個人總背負重量"
                    description="總負重會把這名隊員的主裝備、備用裝備、負責攜帶的團體公裝，以及負責背負的餐食食材一起加總，與公裝頁算法相同。"
                  />
                </div>
                <div className="mt-[2px] ui-kpi">
                  {(stats.totalWeightG / 1000).toFixed(2)} kg
                </div>
                <div className="mt-[2px] ui-sub tabular-nums">
                  主 {(stats.primaryWeightG / 1000).toFixed(2)} · 備{' '}
                  {(stats.backupWeightG / 1000).toFixed(2)} · 公裝{' '}
                  {(stats.groupWeightG / 1000).toFixed(2)} · 餐食{' '}
                  {(stats.mealWeightG / 1000).toFixed(2)} kg
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className="ui-amount">
                  {stats.packedAll} / {stats.total}
                </div>
                <div className="mt-[2px] ui-sub">
                  必備 {stats.snowPacked}/{stats.snowTotal}
                </div>
              </div>
            </div>
          </section>

          {/* 篩選與搜尋 */}
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'all', label: `全部 (${catalog.length})` },
                  { key: 'snow', label: `雪季必備 (${stats.snowTotal})` },
                  { key: 'unpacked', label: `未打包 (${stats.total - stats.packedAll})` },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setFilterMode(btn.key)}
                  className={filterMode === btn.key ? 'ui-pill-active' : 'ui-pill'}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="搜尋裝備名稱、型號或分類"
              className="ui-input"
            />
          </section>

          {/* 緊湊勾選表（依分類分區，分類標題間距緊湊、點列展開填細節） */}
          <div className="space-y-4">
            {groupedCatalog.length === 0 ? (
              <div className="ui-card p-4 ui-body text-slate-600 dark:text-slate-400">
                沒有符合條件的裝備。
              </div>
            ) : (
              groupedCatalog.map(([category, items]) => {
                const isCollapsed = Boolean(collapsedCategories[category]);
                const packedInCat = items.filter(
                  (it) => entryLookup.get(`${selectedMemberId}__${it.目錄ID}`)?.已打包確認,
                ).length;

                return (
                  <section key={category}>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCategories((prev) => ({
                          ...prev,
                          [category]: !prev[category],
                        }))
                      }
                      className="mb-1.5 flex min-h-[36px] w-full items-center justify-between px-1 py-1 text-left"
                    >
                      <div className="flex items-baseline gap-2">
                        <h3 className="ui-title">{category}</h3>
                        <span className="ui-sub tabular-nums">
                          {packedInCat} / {items.length}
                        </span>
                      </div>
                      {isCollapsed ? (
                        <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronUp className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                      )}
                    </button>

                    {!isCollapsed && (
                      <div className="ui-card ui-divider">
                        {items.map((item) => (
                          <GearRowEditor
                            key={`${selectedMemberId}_${item.目錄ID}`}
                            item={item}
                            entry={entryLookup.get(`${selectedMemberId}__${item.目錄ID}`)}
                            memberId={selectedMemberId}
                            onSaveField={handleSaveField}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* 全隊單項盤點模式 */
        <section className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="leader-gear-select" className="ui-label">
              選擇要檢查的裝備項目
            </label>
            <select
              id="leader-gear-select"
              value={leaderCatalogId}
              onChange={(e) => setLeaderCatalogId(e.target.value)}
              className="ui-input"
            >
              {catalog.map((c) => (
                <option key={c.目錄ID} value={c.目錄ID}>
                  {c.目錄ID} {c.裝備項目}
                  {c.雪季必備 ? '（必備）' : ''}
                </option>
              ))}
            </select>
            {activeLeaderItem?.預設規格備註 && (
              <p className="ui-sub">建議規格：{activeLeaderItem.預設規格備註}</p>
            )}
          </div>

          {activeLeaderItem && (
            <div className="ui-card ui-divider">
              {members.map((m) => {
                const entry = entryLookup.get(`${m.人員ID}__${activeLeaderItem.目錄ID}`);
                const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
                const palette = getCarPalette(car?.色系標籤);
                const packed = Boolean(entry?.已打包確認);

                return (
                  <div key={m.人員ID} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 ui-item">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: palette.swatchHex }}
                        />
                        <span>{shortName(m.人員ID)}</span>
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          packed
                            ? 'text-slate-900 dark:text-slate-50'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {packed ? '已打包' : '未打包'}
                      </span>
                    </div>
                    <div className="ui-sub">
                      主裝備：{entry?.主裝備?.trim() || '未填'}
                    </div>
                    {entry?.備用裝備?.trim() && (
                      <div className="ui-sub">備用：{entry.備用裝備.trim()}</div>
                    )}
                    {entry?.備註?.trim() && (
                      <div className="ui-sub">備註：{entry.備註.trim()}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
