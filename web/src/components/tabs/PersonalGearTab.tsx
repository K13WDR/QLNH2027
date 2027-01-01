import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Filter,
  Plus,
  Scale,
  Search,
  Snowflake,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import type { PersonalGearCatalogItem, PersonalGearEntry } from '../../types/schema';
import { generateUniqueId } from '../../utils/id';
import { calculateMemberWeightBreakdown } from '../../utils/weight';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

type FilterMode = 'all' | 'snow' | 'unpacked' | 'skipped';

type PersonalGearField =
  | '主裝備'
  | '備用裝備'
  | '已打包確認'
  | '備註'
  | '主裝備重量g'
  | '備用裝備重量g'
  | '不攜帶';

interface DisplayPersonalGearItem extends PersonalGearCatalogItem {
  isCustom?: boolean;
  customRecordId?: string;
}

interface GearRowEditorProps {
  item: DisplayPersonalGearItem;
  entry?: PersonalGearEntry;
  memberId: string;
  onSaveField: (
    catalogId: string,
    field: PersonalGearField,
    value: string | boolean | number,
  ) => void;
  onDeleteCustom?: (recordId: string, itemName: string) => void;
}

function GearRowEditor({
  item,
  entry,
  memberId,
  onSaveField,
  onDeleteCustom,
}: GearRowEditorProps) {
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

  // 切換隊員或同步回傳更新時同步本地輸入值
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

  const packed = Boolean(entry?.已打包確認) && !entry?.不攜帶;
  const skipped = Boolean(entry?.不攜帶);
  const rowTotalWeightG = skipped
    ? 0
    : Math.max(0, Number(primaryWeightText) || 0) +
      Math.max(0, Number(backupWeightText) || 0);
  const hasSummary =
    !skipped && Boolean(primaryText.trim() || backupText.trim() || rowTotalWeightG > 0);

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

  return (
    <div
      className={`rounded-xl border-2 transition-colors ${
        skipped
          ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-900/50 opacity-80'
          : packed
            ? 'border-emerald-500/80 dark:border-emerald-600/80 bg-emerald-50/50 dark:bg-emerald-950/25'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
      }`}
    >
      {/* 預設收合列：點擊左側展開填寫型號／克重／備註，右側提供「不帶」與「已打包」一鍵按鈕（窄螢幕自動折行不擠壓品名） */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-h-[48px] min-w-[150px] flex-1 items-center justify-between gap-1.5 rounded-lg px-1.5 py-1 text-left active:bg-slate-100/80 dark:active:bg-slate-800/70"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4
                className={`text-sm font-extrabold leading-snug break-words ${
                  skipped
                    ? 'line-through text-slate-500 dark:text-slate-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {item.裝備項目}
              </h4>
              {item.isCustom && (
                <span className="inline-flex items-center rounded-full bg-indigo-100 dark:bg-indigo-900/70 px-2 py-0.5 text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                  自訂
                </span>
              )}
              {item.雪季必備 && !skipped && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-100 dark:bg-sky-900/70 px-2 py-0.5 text-xs font-extrabold text-sky-900 dark:text-sky-200">
                  <Snowflake className="h-3 w-3" />
                  必備
                </span>
              )}
              {skipped && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  不攜帶
                </span>
              )}
            </div>

            {!expanded && hasSummary && (
              <div className="mt-1 truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
                {[
                  primaryText.trim() ? `主:${primaryText.trim()}` : '',
                  backupText.trim() ? `備:${backupText.trim()}` : '',
                  rowTotalWeightG > 0 ? `${rowTotalWeightG.toLocaleString()}g` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
          </div>
          {expanded ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
          )}
        </button>

        {/* 右側操作按鈕組（窄螢幕空間不足時整組換行靠右，絕不壓縮裝備名稱） */}
        <div className="flex shrink-0 items-center gap-1.5 ml-auto">
          {/* 一鍵切換「不帶」按鈕（≥ 48px 高度） */}
          <button
            type="button"
            onClick={() => onSaveField(item.目錄ID, '不攜帶', !skipped)}
            className={`flex min-h-[48px] shrink-0 items-center justify-center gap-1 rounded-xl border-2 px-2.5 py-2 text-xs font-extrabold transition-all active:scale-95 ${
              skipped
                ? 'border-slate-700 bg-slate-700 text-white dark:border-slate-300 dark:bg-slate-300 dark:text-slate-950'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            aria-pressed={skipped}
            title={skipped ? '改回要攜帶' : '標記此項不攜帶'}
          >
            <Ban className="h-3.5 w-3.5 shrink-0" />
            <span>不帶</span>
          </button>

          {/* 大觸控核取按鈕（≥ 48×48px，高對比 ≥ 4.5:1） */}
          <button
            type="button"
            onClick={() => onSaveField(item.目錄ID, '已打包確認', !packed)}
            className={`flex min-h-[48px] min-w-[78px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 px-2.5 py-2 text-xs font-extrabold transition-all active:scale-95 ${
              packed
                ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-slate-950 shadow-sm'
                : 'border-slate-400 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
            }`}
            aria-pressed={packed}
          >
            <span
              className={`flex h-4 w-4 items-center justify-center rounded border ${
                packed
                  ? 'border-white/80 bg-white/20 dark:border-slate-900/60'
                  : 'border-slate-500 dark:border-slate-400'
              }`}
            >
              {packed && <Check className="h-3 w-3 stroke-[3]" />}
            </span>
            <span>{packed ? '已打包' : '未打包'}</span>
          </button>
        </div>
      </div>

      {/* 展開後才顯示規格建議、主／備用裝備、獨立克重與個人備註 */}
      {expanded && (
        <div className="border-t border-slate-200 dark:border-slate-800 px-3 pb-3 pt-2.5 space-y-3">
          {item.預設規格備註 && (
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              規格建議：{item.預設規格備註}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  主裝備
                </label>
                <div className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-950 px-2.5">
                  <Scale className="h-4 w-4 text-slate-600 dark:text-slate-300 shrink-0" />
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={primaryWeightText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setPrimaryWeightText(v);
                      if (primaryWeightTimer.current)
                        window.clearTimeout(primaryWeightTimer.current);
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
                    placeholder="主克重"
                    className="w-20 bg-transparent text-right text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">g</span>
                </div>
              </div>
              <input
                type="text"
                value={primaryText}
                onChange={(e) => {
                  const v = e.target.value;
                  setPrimaryText(v);
                  scheduleSave(primaryTimer, '主裝備', v);
                }}
                onBlur={() => flushSave(primaryTimer, '主裝備', primaryText, entry?.主裝備 || '')}
                placeholder="輸入型號、規格或品牌..."
                className="input-field py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  備用裝備
                </label>
                <div className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-950 px-2.5">
                  <Scale className="h-4 w-4 text-slate-600 dark:text-slate-300 shrink-0" />
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={backupWeightText}
                    onChange={(e) => {
                      const v = e.target.value;
                      setBackupWeightText(v);
                      if (backupWeightTimer.current)
                        window.clearTimeout(backupWeightTimer.current);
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
                    placeholder="備克重"
                    className="w-20 bg-transparent text-right text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">g</span>
                </div>
              </div>
              <input
                type="text"
                value={backupText}
                onChange={(e) => {
                  const v = e.target.value;
                  setBackupText(v);
                  scheduleSave(backupTimer, '備用裝備', v);
                }}
                onBlur={() => flushSave(backupTimer, '備用裝備', backupText, entry?.備用裝備 || '')}
                placeholder="備援品項或零件（選填）"
                className="input-field py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rowTotalWeightG > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                <Scale className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
                本項合計 {rowTotalWeightG.toLocaleString()}g
              </span>
            )}

            {showNote ? (
              <input
                type="text"
                value={noteText}
                onChange={(e) => {
                  const v = e.target.value;
                  setNoteText(v);
                  scheduleSave(noteTimer, '備註', v);
                }}
                onBlur={() => flushSave(noteTimer, '備註', noteText, entry?.備註 || '')}
                placeholder="填寫待辦提醒（如：租借、待換電池）..."
                className="min-w-[180px] flex-1 min-h-[48px] rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowNote(true)}
                className="inline-flex min-h-[48px] items-center rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-sky-600"
              >
                + 新增個人備註
              </button>
            )}

            {item.isCustom && item.customRecordId && onDeleteCustom && (
              <button
                type="button"
                onClick={() => onDeleteCustom(item.customRecordId!, item.裝備項目)}
                className="ml-auto inline-flex min-h-[48px] items-center gap-1 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-extrabold text-rose-700 dark:text-rose-300 active:scale-95"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                刪除自訂裝備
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

  const [viewMode, setViewMode] = useState<'member' | 'leader'>('member');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    myMemberId || members[0]?.人員ID || '',
  );
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [leaderCatalogId, setLeaderCatalogId] = useState<string>('');

  // 自主新增個人裝備彈窗
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customModalDirty, setCustomModalDirty] = useState(false);
  const [customDraft, setCustomDraft] = useState({
    自訂分類: '自主新增',
    自訂裝備名稱: '',
    主裝備: '',
    主裝備重量g: '',
    備用裝備: '',
    備用裝備重量g: '',
    備註: '',
  });

  // 切換登入身分時，自動將個人裝備清單切至該隊員
  useEffect(() => {
    if (myMemberId && members.some((m) => m.人員ID === myMemberId)) {
      setSelectedMemberId(myMemberId);
    }
  }, [myMemberId, members]);

  // 若目前選取的隊員不存在（例如剛載入或被刪除），自動對齊首位隊員
  useEffect(() => {
    if (members.length === 0) return;
    if (!selectedMemberId || !members.some((m) => m.人員ID === selectedMemberId)) {
      setSelectedMemberId(myMemberId || members[0].人員ID);
    }
  }, [members, myMemberId, selectedMemberId]);

  // 領隊模式預設選第一項雪季必備裝備（如冰爪）
  useEffect(() => {
    if (catalog.length > 0 && !leaderCatalogId) {
      const firstSnow = catalog.find((c) => c.雪季必備) || catalog[0];
      setLeaderCatalogId(firstSnow.目錄ID);
    }
  }, [catalog, leaderCatalogId]);

  // 建索引：(人員ID + 目錄ID) -> PersonalGearEntry
  const entryLookup = useMemo(() => {
    const map = new Map<string, PersonalGearEntry>();
    for (const row of entries) {
      map.set(`${row.人員ID}__${row.目錄ID}`, row);
    }
    return map;
  }, [entries]);

  const catalogCategories = useMemo(() => {
    const set = new Set<string>(['自主新增']);
    for (const c of catalog) {
      if (c.分類) set.add(c.分類);
    }
    return Array.from(set);
  }, [catalog]);

  // 合併「自主新增裝備」與官方 60 項建議清單（自訂項目僅顯示於該隊員清單）
  const combinedItems = useMemo<DisplayPersonalGearItem[]>(() => {
    const catalogIdSet = new Set(catalog.map((c) => c.目錄ID));
    const customItems: DisplayPersonalGearItem[] = entries
      .filter(
        (e) =>
          e.人員ID === selectedMemberId &&
          (Boolean(e.自訂裝備名稱?.trim()) || !catalogIdSet.has(e.目錄ID)),
      )
      .map((e) => ({
        目錄ID: e.目錄ID,
        分類: (e.自訂分類 || '').trim() || '自主新增',
        裝備項目: (e.自訂裝備名稱 || '').trim() || e.主裝備 || '自主新增裝備',
        雪季必備: false,
        預設規格備註: '',
        isCustom: true,
        customRecordId: e.紀錄ID,
      }));
    return [...customItems, ...catalog];
  }, [catalog, entries, selectedMemberId]);

  const activeMember = members.find((m) => m.人員ID === selectedMemberId);
  const activeVehicle = vehicles.find((v) => v.車輛ID === activeMember?.搭乘車輛ID);
  const activePalette = getCarPalette(activeVehicle?.色系標籤);

  // 計算當前隊員完成度與負重估算（含自主新增裝備，並以實際要攜帶項目為分母）
  const stats = useMemo(() => {
    let packedAll = 0;
    let skippedAll = 0;
    let filledAll = 0;
    let snowTotal = 0;
    let snowPacked = 0;

    for (const item of combinedItems) {
      const entry = entryLookup.get(`${selectedMemberId}__${item.目錄ID}`);
      const isSkipped = Boolean(entry?.不攜帶);
      const isPacked = !isSkipped && Boolean(entry?.已打包確認);
      const isFilled = !isSkipped && Boolean(entry?.主裝備?.trim() || entry?.備用裝備?.trim());
      if (isSkipped) {
        skippedAll++;
        continue;
      }
      if (isPacked) packedAll++;
      if (isFilled) filledAll++;
      if (item.雪季必備) {
        snowTotal++;
        if (isPacked) snowPacked++;
      }
    }

    const needTotal = combinedItems.length - skippedAll;

    const weight = calculateMemberWeightBreakdown(
      selectedMemberId,
      entries,
      data.團體裝備,
      data.餐食規劃,
    );

    return {
      total: combinedItems.length,
      needTotal,
      skippedAll,
      packedAll,
      filledAll,
      snowTotal,
      snowPacked,
      primaryWeightG: weight.primaryWeightG,
      backupWeightG: weight.backupWeightG,
      groupWeightG: weight.groupWeightG,
      mealWeightG: weight.mealWeightG,
      totalWeightG: weight.totalWeightG,
    };
  }, [combinedItems, entryLookup, selectedMemberId, entries, data.團體裝備, data.餐食規劃]);

  // 篩選並依分類分群
  const groupedCatalog = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const groups = new Map<string, DisplayPersonalGearItem[]>();

    for (const item of combinedItems) {
      const entry = entryLookup.get(`${selectedMemberId}__${item.目錄ID}`);
      const isSkipped = Boolean(entry?.不攜帶);
      if (filterMode === 'snow' && (!item.雪季必備 || isSkipped)) continue;
      if (filterMode === 'unpacked' && (entry?.已打包確認 || isSkipped)) continue;
      if (filterMode === 'skipped' && !isSkipped) continue;
      if (keyword) {
        const hay = `${item.分類} ${item.裝備項目} ${item.預設規格備註} ${entry?.主裝備 || ''} ${entry?.備用裝備 || ''}`.toLowerCase();
        if (!hay.includes(keyword)) continue;
      }

      if (!groups.has(item.分類)) groups.set(item.分類, []);
      groups.get(item.分類)!.push(item);
    }

    return Array.from(groups.entries());
  }, [combinedItems, entryLookup, selectedMemberId, filterMode, searchTerm]);

  function openCustomGearModal() {
    if (!selectedMemberId) return;
    setCustomModalDirty(false);
    setCustomDraft({
      自訂分類: '自主新增',
      自訂裝備名稱: '',
      主裝備: '',
      主裝備重量g: '',
      備用裝備: '',
      備用裝備重量g: '',
      備註: '',
    });
    setCustomModalOpen(true);
  }

  function handleAddCustomGear(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMemberId) return;
    const itemName = customDraft.自訂裝備名稱.trim();
    if (!itemName) return;

    const customCatId = generateUniqueId('CUSTOM', selectedMemberId);
    const recordId = `${selectedMemberId}_${customCatId}`;
    mutateRecord('個人裝備填寫', 'upsert', recordId, {
      人員ID: selectedMemberId,
      目錄ID: customCatId,
      自訂裝備名稱: itemName,
      自訂分類: customDraft.自訂分類.trim() || '自主新增',
      主裝備: customDraft.主裝備.trim(),
      備用裝備: customDraft.備用裝備.trim(),
      已打包確認: false,
      備註: customDraft.備註.trim(),
      主裝備重量g: Math.max(0, Number(customDraft.主裝備重量g) || 0),
      備用裝備重量g: Math.max(0, Number(customDraft.備用裝備重量g) || 0),
      不攜帶: false,
    });

    setCustomModalDirty(false);
    setCustomModalOpen(false);
    showToast(`已新增自訂裝備「${itemName}」`);
  }

  function handleDeleteCustomGear(recordId: string, itemName: string) {
    if (!window.confirm(`確定要刪除自主新增的「${itemName}」嗎？`)) return;
    mutateRecord('個人裝備填寫', 'delete', recordId);
    showToast(`已刪除自訂裝備「${itemName}」`);
  }

  function handleSaveField(
    catalogId: string,
    field: PersonalGearField,
    value: string | boolean | number,
  ) {
    if (!selectedMemberId) return;
    const existing = entryLookup.get(`${selectedMemberId}__${catalogId}`);
    const recordId = existing?.紀錄ID || `${selectedMemberId}_${catalogId}`;

    // 「不攜帶」與「已打包確認」互斥：標記不帶時清除已打包；標記已打包時清除不攜帶
    const patch: Record<string, unknown> = { [field]: value };
    if (field === '不攜帶' && value === true) {
      patch.已打包確認 = false;
    } else if (field === '已打包確認' && value === true) {
      patch.不攜帶 = false;
    }

    // 若原本不存在則送出人員ID + 目錄ID + 本次修改欄位（upsert）；已存在則只 patch 變更欄位
    if (existing) {
      mutateRecord('個人裝備填寫', 'patch', recordId, patch);
    } else {
      mutateRecord('個人裝備填寫', 'upsert', recordId, {
        人員ID: selectedMemberId,
        目錄ID: catalogId,
        主裝備: field === '主裝備' ? value : '',
        備用裝備: field === '備用裝備' ? value : '',
        已打包確認: Boolean(patch.已打包確認 ?? false),
        備註: field === '備註' ? value : '',
        主裝備重量g: field === '主裝備重量g' ? Number(value) || 0 : 0,
        備用裝備重量g: field === '備用裝備重量g' ? Number(value) || 0 : 0,
        不攜帶: Boolean(patch.不攜帶 ?? false),
      });
    }
  }

  // 領隊模式快捷關鍵裝備（挑選前 8 項雪季必備或含關鍵字者）
  const quickKeyItems = useMemo(() => {
    const keywords = ['冰爪', '冰斧', '頭盔', '睡袋', '雪鏡', '羽絨', '頭燈', '急救'];
    const picked: PersonalGearCatalogItem[] = [];
    for (const kw of keywords) {
      const found = catalog.find(
        (c) => c.裝備項目.includes(kw) && !picked.some((p) => p.目錄ID === c.目錄ID),
      );
      if (found) picked.push(found);
    }
    if (picked.length < 6) {
      for (const c of catalog) {
        if (c.雪季必備 && !picked.some((p) => p.目錄ID === c.目錄ID)) {
          picked.push(c);
          if (picked.length >= 8) break;
        }
      }
    }
    return picked;
  }, [catalog]);

  const activeLeaderItem = catalog.find((c) => c.目錄ID === leaderCatalogId);

  return (
    <div className="space-y-4">
      {/* 頂部模式切換：個人填寫 vs 領隊檢視 */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-200/80 dark:bg-slate-800/80 p-1">
        <button
          type="button"
          onClick={() => setViewMode('member')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            viewMode === 'member'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-sky-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-600 dark:text-slate-300'
          }`}
        >
          <UserCheck className="h-4 w-4" />
          個人裝備填寫
        </button>
        <button
          type="button"
          onClick={() => setViewMode('leader')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-extrabold transition-all ${
            viewMode === 'leader'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-sky-300 shadow-sm'
              : 'text-slate-600 dark:text-slate-600 dark:text-slate-300'
          }`}
        >
          <Eye className="h-4 w-4" />
          領隊橫向檢視
        </button>
      </div>

      {viewMode === 'member' ? (
        <>
          {/* 隊員切換器 + 記住「我是誰」 */}
          <section className={`rounded-2xl border-2 p-3.5 space-y-3 ${activePalette.cardBg} ${activePalette.cardBorder}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                目前填寫隊員
              </span>
              {selectedMemberId && (
                <button
                  type="button"
                  onClick={() => {
                    setMyMemberId(selectedMemberId);
                    showToast(`已記住「${activeMember?.姓名}」為本機預設隊員`);
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-extrabold transition-colors ${
                    myMemberId === selectedMemberId
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {myMemberId === selectedMemberId ? '✓ 這是我的清單' : '設為我自己'}
                </button>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {members.map((m) => {
                const v = vehicles.find((car) => car.車輛ID === m.搭乘車輛ID);
                const p = getCarPalette(v?.色系標籤);
                const selected = m.人員ID === selectedMemberId;
                return (
                  <button
                    key={m.人員ID}
                    type="button"
                    onClick={() => setSelectedMemberId(m.人員ID)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-all active:scale-95 ${
                      selected
                        ? `${p.pillActive} border-transparent shadow-sm`
                        : 'border-white/70 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor: selected ? 'currentColor' : p.swatchHex,
                      }}
                    />
                    <span>{m.姓名}</span>
                    {myMemberId === m.人員ID && (
                      <span className="text-xs opacity-85">(我)</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* 打包完成度（依實際攜帶項目計算） */}
            <div className="readonly-surface bg-white/80 dark:bg-slate-950/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-extrabold">
                <span className="text-slate-700 dark:text-slate-200">
                  已打包：{stats.packedAll} / {stats.needTotal} 項
                  {stats.skippedAll > 0 ? `（不帶 ${stats.skippedAll}）` : ''}
                </span>
                <span className="text-sky-700 dark:text-sky-300">
                  ★ 雪季必備 {stats.snowPacked} / {stats.snowTotal}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${activePalette.progressFill}`}
                  style={{
                    width: `${stats.needTotal > 0 ? Math.round((stats.packedAll / stats.needTotal) * 100) : 100}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                <span>已填寫裝備名稱：{stats.filledAll} / {stats.needTotal} 項</span>
                <span>
                  完成率 {stats.needTotal > 0 ? Math.round((stats.packedAll / stats.needTotal) * 100) : 100}%
                </span>
              </div>

              {/* 負重統計列（與公裝頁一致：主裝備 + 備用裝備 + 負責公裝 + 餐食食材） */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600 dark:text-slate-300">
                    個人總背負重量（含公裝與餐食）
                  </span>
                  <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                    {(stats.totalWeightG / 1000).toFixed(2)} kg
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-lg bg-slate-100/80 dark:bg-slate-900/70 py-1 px-1.5">
                    <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      主裝備
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                      {(stats.primaryWeightG / 1000).toFixed(2)} kg
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-100/80 dark:bg-slate-900/70 py-1 px-1.5">
                    <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      備用裝備
                    </div>
                    <div className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 tabular-nums">
                      {(stats.backupWeightG / 1000).toFixed(2)} kg
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-100/80 dark:bg-slate-900/70 py-1 px-1.5">
                    <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      負責公裝
                    </div>
                    <div className="text-xs font-extrabold text-sky-800 dark:text-sky-300 tabular-nums">
                      {(stats.groupWeightG / 1000).toFixed(2)} kg
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-100/80 dark:bg-slate-900/70 py-1 px-1.5">
                    <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      攜帶餐食
                    </div>
                    <div className="text-xs font-extrabold text-amber-800 dark:text-amber-300 tabular-nums">
                      {(stats.mealWeightG / 1000).toFixed(2)} kg
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 篩選、搜尋與自主新增列 */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: 'all', label: `全部 (${stats.total})` },
                    { key: 'snow', label: `★ 雪季必備 (${stats.snowTotal})` },
                    { key: 'unpacked', label: `未打包 (${stats.needTotal - stats.packedAll})` },
                    ...(stats.skippedAll > 0
                      ? [{ key: 'skipped' as const, label: `不攜帶 (${stats.skippedAll})` }]
                      : []),
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => setFilterMode(btn.key)}
                    className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-xs font-extrabold transition-all active:scale-95 ${
                      filterMode === btn.key
                        ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Filter className="h-3 w-3" />
                    {btn.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={openCustomGearModal}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all active:scale-95"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                自主新增裝備
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600 dark:text-slate-300" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="搜尋裝備名稱、型號或分類..."
                className="input-field pl-9 py-2 text-sm"
              />
            </div>
          </section>

          {/* 依分類摺疊顯示 60 項裝備 */}
          <div className="space-y-3">
            {groupedCatalog.length === 0 ? (
              <div className="readonly-surface p-8 text-center text-sm font-semibold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                符合篩選條件的裝備為 0 項 🎉
              </div>
            ) : (
              groupedCatalog.map(([category, items]) => {
                const isCollapsed = Boolean(collapsedCategories[category]);
                const packedInCat = items.filter((it) => {
                  const ent = entryLookup.get(`${selectedMemberId}__${it.目錄ID}`);
                  return Boolean(ent?.已打包確認) && !ent?.不攜帶;
                }).length;
                const skippedInCat = items.filter((it) =>
                  Boolean(entryLookup.get(`${selectedMemberId}__${it.目錄ID}`)?.不攜帶),
                ).length;
                const needInCat = items.length - skippedInCat;

                return (
                  <section
                    key={category}
                    className="overflow-hidden rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCategories((prev) => ({
                          ...prev,
                          [category]: !prev[category],
                        }))
                      }
                      className="flex w-full items-center justify-between bg-white dark:bg-slate-900 px-4 py-3 text-left border-b border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {category}
                        </span>
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                          {packedInCat} / {needInCat}
                          {skippedInCat > 0 ? ` · 不帶 ${skippedInCat}` : ''}
                        </span>
                      </div>
                      {isCollapsed ? (
                        <ChevronDown className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ChevronUp className="h-4 w-4 text-slate-500" />
                      )}
                    </button>

                    {!isCollapsed && (
                      <div className="space-y-2.5 p-3">
                        {items.map((item) => (
                          <GearRowEditor
                            key={`${selectedMemberId}_${item.目錄ID}`}
                            item={item}
                            entry={entryLookup.get(`${selectedMemberId}__${item.目錄ID}`)}
                            memberId={selectedMemberId}
                            onSaveField={handleSaveField}
                            onDeleteCustom={handleDeleteCustomGear}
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
        /* 領隊橫向檢視模式 */
        <section className="space-y-4">
          <div className="editable-surface p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                領隊檢視：全隊單項裝備盤點
              </h2>
            </div>

            {/* 快捷關鍵雪季裝備按鈕 */}
            <div className="flex flex-wrap gap-1.5">
              {quickKeyItems.map((item) => {
                const active = item.目錄ID === leaderCatalogId;
                return (
                  <button
                    key={item.目錄ID}
                    type="button"
                    onClick={() => setLeaderCatalogId(item.目錄ID)}
                    className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition-all active:scale-95 ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {item.裝備項目.split('（')[0]}
                  </button>
                );
              })}
            </div>

            {/* 全部 60 項完整下拉選單 */}
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                或從全部 {catalog.length} 項裝備中挑選
              </label>
              <select
                value={leaderCatalogId}
                onChange={(e) => setLeaderCatalogId(e.target.value)}
                className="input-field text-sm font-bold"
              >
                {catalog.map((c) => (
                  <option key={c.目錄ID} value={c.目錄ID}>
                    [{c.分類}] {c.雪季必備 ? '★ ' : ''}
                    {c.裝備項目}
                  </option>
                ))}
              </select>
            </div>

            {activeLeaderItem && (
              <div className="readonly-surface p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 dark:text-white text-sm">
                    {activeLeaderItem.裝備項目}
                  </span>
                  {activeLeaderItem.雪季必備 && (
                    <span className="rounded-full bg-sky-100 dark:bg-sky-900/70 px-2 py-0.5 text-xs font-bold text-sky-800 dark:text-sky-200">
                      ★ 雪季必備
                    </span>
                  )}
                </div>
                {activeLeaderItem.預設規格備註 && (
                  <div className="text-slate-600 dark:text-slate-300">
                    規格建議：{activeLeaderItem.預設規格備註}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 全隊橫向比較列表 */}
          {activeLeaderItem && (
            <div className="space-y-2.5">
              {(() => {
                const filledCount = members.filter((m) => {
                  const ent = entryLookup.get(`${m.人員ID}__${activeLeaderItem.目錄ID}`);
                  return Boolean(ent?.主裝備?.trim() || ent?.備用裝備?.trim());
                }).length;
                const packedCount = members.filter((m) =>
                  Boolean(entryLookup.get(`${m.人員ID}__${activeLeaderItem.目錄ID}`)?.已打包確認),
                ).length;

                return (
                  <div className="readonly-surface flex items-center justify-between px-4 py-2.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    <span>已填寫：{filledCount} / {members.length} 人</span>
                    <span className="text-emerald-700 dark:text-emerald-300">
                      已打包確認：{packedCount} / {members.length} 人
                    </span>
                  </div>
                );
              })()}

              {members.map((m) => {
                const entry = entryLookup.get(`${m.人員ID}__${activeLeaderItem.目錄ID}`);
                const isSkipped = Boolean(entry?.不攜帶);
                const hasPrimary = !isSkipped && Boolean(entry?.主裝備?.trim());
                const hasBackup = !isSkipped && Boolean(entry?.備用裝備?.trim());
                const isPacked = !isSkipped && Boolean(entry?.已打包確認);

                return (
                  <div
                    key={m.人員ID}
                    className={`rounded-2xl border-2 p-3.5 ${
                      isSkipped
                        ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60'
                        : !hasPrimary
                          ? 'border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20'
                          : isPacked
                            ? 'border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <MemberBadge
                        memberId={m.人員ID}
                        members={members}
                        vehicles={vehicles}
                        showCarName
                        size="md"
                      />
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          isSkipped
                            ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                            : isPacked
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isSkipped ? '不攜帶' : isPacked ? '✓ 已打包' : '未打包'}
                      </span>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5">
                        <div className="flex items-center justify-between font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                          <span>主裝備</span>
                          {Number(entry?.主裝備重量g) > 0 && (
                            <span className="text-xs text-sky-700 dark:text-sky-300">
                              {entry!.主裝備重量g}g
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-0.5 font-extrabold ${
                            hasPrimary
                              ? 'text-slate-900 dark:text-white'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {hasPrimary ? entry!.主裝備 : '⚠ 尚未填寫'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-2.5">
                        <div className="flex items-center justify-between font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                          <span>備用裝備</span>
                          {Number(entry?.備用裝備重量g) > 0 && (
                            <span className="text-xs text-indigo-700 dark:text-indigo-300">
                              {entry!.備用裝備重量g}g
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-bold text-slate-800 dark:text-slate-200">
                          {hasBackup ? entry!.備用裝備 : '—'}
                        </div>
                      </div>
                    </div>

                    {entry?.備註 && (
                      <div className="mt-2 text-xs text-slate-600 dark:text-slate-600 dark:text-slate-300">
                        備註：{entry.備註}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 自主新增個人裝備 Modal */}
      <ModalPortal
        isOpen={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        isDirty={customModalDirty}
      >
        <div className="modal-sheet">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
              自主新增個人裝備
            </h3>
            <button
              type="button"
              onClick={() => setCustomModalOpen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form
            onSubmit={handleAddCustomGear}
            onChange={() => setCustomModalDirty(true)}
            className="mt-4 space-y-3.5"
          >
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              僅加入「{activeMember?.姓名 || '目前隊員'}」的個人裝備清單，並自動納入負重與打包進度計算。
            </p>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                裝備名稱 *
              </label>
              <input
                type="text"
                required
                value={customDraft.自訂裝備名稱}
                onChange={(e) =>
                  setCustomDraft({ ...customDraft, 自訂裝備名稱: e.target.value })
                }
                placeholder="例：運動相機、空拍機、護膝、個人常備藥..."
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                分類（可選現有分類或保留「自主新增」）
              </label>
              <select
                value={customDraft.自訂分類}
                onChange={(e) => setCustomDraft({ ...customDraft, 自訂分類: e.target.value })}
                className="input-field text-sm font-bold"
              >
                {catalogCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  主裝備型號／規格（選填）
                </label>
                <input
                  type="text"
                  value={customDraft.主裝備}
                  onChange={(e) => setCustomDraft({ ...customDraft, 主裝備: e.target.value })}
                  placeholder="例：DJI Osmo Action 5"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  主克重 (g)
                </label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={customDraft.主裝備重量g}
                  onChange={(e) =>
                    setCustomDraft({ ...customDraft, 主裝備重量g: e.target.value })
                  }
                  placeholder="0"
                  className="input-field text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  備用裝備／配件（選填）
                </label>
                <input
                  type="text"
                  value={customDraft.備用裝備}
                  onChange={(e) => setCustomDraft({ ...customDraft, 備用裝備: e.target.value })}
                  placeholder="例：備用電池 x2"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  備克重 (g)
                </label>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={customDraft.備用裝備重量g}
                  onChange={(e) =>
                    setCustomDraft({ ...customDraft, 備用裝備重量g: e.target.value })
                  }
                  placeholder="0"
                  className="input-field text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                備註（選填）
              </label>
              <input
                type="text"
                value={customDraft.備註}
                onChange={(e) => setCustomDraft({ ...customDraft, 備註: e.target.value })}
                placeholder="例：睡覺放睡袋防掉電..."
                className="input-field text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button type="submit" className="btn-primary flex-1">
                <Plus className="h-4 w-4" />
                加入個人清單
              </button>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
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
