import React, { useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Backpack,
  Bell,
  BellOff,
  BellRing,
  Car,
  Footprints,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Loader2,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  Navigation,
  Pin,
  PinOff,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Snowflake,
  Tent,
  Trash2,
  X,
} from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import {
  LAZY_MEDIA_SENTINEL,
  type BoardCategory,
  type BoardMessage,
} from '../../types/schema';
import { formatTaiwanDateTime } from '../../utils/date';
import { generateUniqueId } from '../../utils/id';
import { compressImageForSheet } from '../../utils/imageCompress';
import {
  checkMessageMentions,
  getVehiclePrimaryMentionToken,
  MENTION_ALL_TOKEN,
  parseMentionSegments,
} from '../../utils/mentions';
import { MemberBadge } from '../layout/MemberBadge';
import { ModalPortal } from '../common/ModalPortal';

const CATEGORIES: BoardCategory[] = ['公告', '集合交通', '裝備討論', '即時回報', '一般'];

const CATEGORY_ICON: Record<BoardCategory, React.ComponentType<{ className?: string }>> = {
  公告: Megaphone,
  集合交通: Car,
  裝備討論: Backpack,
  即時回報: Radio,
  一般: MessageCircle,
};

const GPS_CHECKIN_PRESETS: Array<{
  label: string;
  text: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    label: '抵登山口',
    text: '已抵達登山口，準備起登！',
    Icon: Footprints,
  },
  {
    label: '抵山莊營地',
    text: '已抵達山莊／營地，全員狀況良好！',
    Icon: Tent,
  },
  {
    label: '雪況回報',
    text: '現場雪況／結冰回報：',
    Icon: Snowflake,
  },
  {
    label: '平安下山',
    text: '全員已平安下山抵登山口，報平安！',
    Icon: ShieldCheck,
  },
];

function extractGpsCoords(text: string): { lat: string; lng: string } | null {
  const m = text.match(/座標[：:]\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (!m) return null;
  return { lat: m[1], lng: m[2] };
}

const CATEGORY_STYLE: Record<string, string> = {
  公告: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
  集合交通: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
  裝備討論: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  即時回報: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200',
  一般: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

function formatMsgTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const now = Date.now();
  const diffMin = Math.floor((now - d.getTime()) / 60000);
  if (diffMin >= 0 && diffMin < 1) return '剛剛';
  if (diffMin >= 1 && diffMin < 60) return `${diffMin} 分鐘前`;
  return formatTaiwanDateTime(iso);
}

export function MessageBoardTab() {
  const {
    data,
    myMemberId,
    isOnline,
    isMockMode,
    notificationStatus,
    notificationsEnabled,
    syncState,
    mediaCacheMap,
    loadMedia,
    mutateRecord,
    syncNow,
    openIdentityPicker,
    enableNotifications,
    disableNotifications,
    sendTestNotification,
    showToast,
  } = useApp();

  const members = data.人員;
  const vehicles = data.車輛;
  const messages = data.留言板;

  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<BoardCategory>('一般');
  const [pinNew, setPinNew] = useState(false);
  const [showNotifyHelp, setShowNotifyHelp] = useState(false);
  const [mentionPickerTab, setMentionPickerTab] = useState<'none' | 'vehicles' | 'members'>('none');
  const [atQuery, setAtQuery] = useState<{ start: number; end: number; query: string } | null>(
    null,
  );

  // 圖片附加與燈箱預覽 + GPS 打卡
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageInfo, setImageInfo] = useState<string>('');
  const [compressing, setCompressing] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [loadingMsgImageId, setLoadingMsgImageId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const meMember = useMemo(
    () => members.find((m) => m.人員ID === myMemberId),
    [members, myMemberId],
  );

  const mentionMeCount = useMemo(() => {
    return messages.filter((m) => {
      const { mentionsAll, mentionsMe, mentionsMyCar } = checkMessageMentions(
        m.內容 || '',
        meMember,
        vehicles,
      );
      return mentionsAll || mentionsMe || mentionsMyCar;
    }).length;
  }, [messages, meMember, vehicles]);

  // 依游標前正在輸入的 `@關鍵字` 篩選提及候選（所有人 + 車輛 + 隊員）
  const atSuggestions = useMemo(() => {
    if (!atQuery) return [];
    const q = atQuery.query.trim().toLowerCase();
    const list: Array<{
      key: string;
      label: string;
      token: string;
      kind: 'all' | 'vehicle' | 'member';
      swatchHex?: string;
    }> = [];
    if (!q || '所有人'.includes(q) || 'all'.includes(q)) {
      list.push({
        key: 'ALL',
        label: '所有人（全體隊員）',
        token: MENTION_ALL_TOKEN,
        kind: 'all',
      });
    }
    for (const v of vehicles) {
      const nameMatch = (v.車輛名稱 || '').toLowerCase().includes(q);
      const colorMatch = `${v.色系標籤 || ''}車`.toLowerCase().includes(q);
      if (!q || nameMatch || colorMatch) {
        const pal = getCarPalette(v.色系標籤);
        const token = getVehiclePrimaryMentionToken(v, vehicles);
        list.push({
          key: `car-${v.車輛ID}`,
          label: `${token.slice(1)}（${v.色系標籤}車）`,
          token,
          kind: 'vehicle',
          swatchHex: pal.swatchHex,
        });
      }
    }
    for (const m of members) {
      const nameMatch = (m.姓名 || '').toLowerCase().includes(q);
      const nickMatch = (m.綽號 || '').toLowerCase().includes(q);
      if (!q || nameMatch || nickMatch) {
        list.push({
          key: m.人員ID,
          label: m.綽號 ? `${m.姓名}（${m.綽號}）` : m.姓名,
          token: `@${m.姓名}`,
          kind: 'member',
        });
      }
    }
    return list;
  }, [atQuery, members, vehicles]);

  function updateAtQueryFromInput(val: string, cursorPos: number | null) {
    if (cursorPos === null) {
      setAtQuery(null);
      return;
    }
    const beforeCursor = val.slice(0, cursorPos);
    const match = beforeCursor.match(/@([^\s@]{0,20})$/);
    if (match) {
      setAtQuery({
        start: cursorPos - match[0].length,
        end: cursorPos,
        query: match[1],
      });
    } else {
      setAtQuery(null);
    }
  }

  function insertMentionToken(token: string, replaceActiveQuery = false) {
    const el = textareaRef.current;
    const insertStr = `${token} `;

    if (replaceActiveQuery && atQuery) {
      const next = content.slice(0, atQuery.start) + insertStr + content.slice(atQuery.end);
      const nextPos = atQuery.start + insertStr.length;
      setContent(next);
      setAtQuery(null);
      requestAnimationFrame(() => {
        if (el) {
          el.focus();
          el.setSelectionRange(nextPos, nextPos);
        }
      });
      return;
    }

    if (el) {
      const start = el.selectionStart ?? content.length;
      const end = el.selectionEnd ?? content.length;
      const prefixSpace = start > 0 && !/\s$/.test(content.slice(0, start)) ? ' ' : '';
      const next = content.slice(0, start) + prefixSpace + insertStr + content.slice(end);
      const nextPos = start + prefixSpace.length + insertStr.length;
      setContent(next);
      setAtQuery(null);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      });
    } else {
      setContent((prev) => (prev ? `${prev.trimEnd()} ${insertStr}` : insertStr));
    }
  }

  async function handleLoadLazyMessageImage(msg: BoardMessage) {
    setLoadingMsgImageId(msg.留言ID);
    try {
      const img = await loadMedia('留言板', msg.留言ID, msg.圖片);
      if (img) {
        setLightboxImage(img);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : '照片載入失敗');
    } finally {
      setLoadingMsgImageId(null);
    }
  }

  const sortedMessages = useMemo(() => {
    const filtered =
      filterCat === 'ALL'
        ? messages
        : filterCat === 'MENTIONS_ME'
          ? messages.filter((m) => {
              const { mentionsAll, mentionsMe, mentionsMyCar } = checkMessageMentions(
                m.內容 || '',
                meMember,
                vehicles,
              );
              return mentionsAll || mentionsMe || mentionsMyCar;
            })
          : messages.filter((m) => m.類別 === filterCat);

    return [...filtered].sort((a, b) => {
      if (a.置頂 !== b.置頂) return a.置頂 ? -1 : 1;
      return String(b.時間 || '').localeCompare(String(a.時間 || ''));
    });
  }, [messages, filterCat, meMember, vehicles]);

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // 清空 value 讓同一張圖取消後還能再選
    e.target.value = '';
    if (!file) return;

    setCompressing(true);
    try {
      const result = await compressImageForSheet(file);
      setImageDataUrl(result.dataUrl);
      setImageInfo(`${result.width}×${result.height} · 約 ${result.sizeKB}KB（離線可看）`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '圖片處理失敗';
      showToast(msg);
    } finally {
      setCompressing(false);
    }
  }

  function clearAttachedImage() {
    setImageDataUrl('');
    setImageInfo('');
  }

  function handleGpsQuickFill(baseText: string) {
    setCategory('即時回報');
    if (!('geolocation' in navigator)) {
      setContent((prev) => (prev ? `${prev}\n${baseText}` : baseText));
      showToast('此裝置不支援 GPS，已帶入文字範本');
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        const altPart =
          typeof pos.coords.altitude === 'number' && !isNaN(pos.coords.altitude)
            ? `｜海拔：約 ${Math.round(pos.coords.altitude)}m`
            : '';
        const accPart = pos.coords.accuracy ? `（誤差 ±${Math.round(pos.coords.accuracy)}m）` : '';
        const stamped = `${baseText}\n座標：${lat}, ${lng}${altPart}${accPart}`;
        setContent((prev) => (prev ? `${prev}\n${stamped}` : stamped));
        setLocatingGps(false);
        showToast('已取得衛星 GPS 座標（無網路也能定位）');
      },
      () => {
        setContent((prev) => (prev ? `${prev}\n${baseText}` : baseText));
        setLocatingGps(false);
        showToast('未能取得 GPS 座標（請確認定位權限），已帶入文字範本');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed && !imageDataUrl) return;
    if (!myMemberId) {
      openIdentityPicker();
      return;
    }

    const msgId = generateUniqueId('MSG', myMemberId);
    mutateRecord('留言板', 'upsert', msgId, {
      時間: new Date().toISOString(),
      發布者ID: myMemberId,
      類別: category,
      內容: trimmed || '（分享了一張照片）',
      置頂: pinNew,
      圖片: imageDataUrl,
    });

    setContent('');
    setPinNew(false);
    clearAttachedImage();
    showToast(isOnline && !isMockMode ? '已發送留言，正在同步給隊友...' : '已發布留言（離線暫存本機）');

    if (isOnline && !isMockMode) {
      void syncNow(undefined, undefined, { silent: true });
    }
  }

  function togglePin(msg: BoardMessage) {
    mutateRecord('留言板', 'patch', msg.留言ID, { 置頂: !msg.置頂 });
    showToast(msg.置頂 ? '已取消置頂' : '已置頂該則留言');
  }

  function deleteMessage(msg: BoardMessage) {
    if (!window.confirm('確定要刪除這則留言嗎？')) return;
    mutateRecord('留言板', 'delete', msg.留言ID);
    showToast('已刪除留言');
  }

  return (
    <div className="space-y-4">
      {/* 1. 手機通知設定卡片 */}
      <section className="editable-surface p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-[180px] flex-1">
            {notificationsEnabled ? (
              <BellRing className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Bell className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                新留言手機通知
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-600 dark:text-slate-300">
                {notificationsEnabled
                  ? '已啟用：隊友發新留言並同步到時會跳手機通知'
                  : notificationStatus === 'ios-needs-install'
                    ? 'iPhone 請先按「分享 → 加入主畫面」後開啟通知'
                    : notificationStatus === 'denied'
                      ? '瀏覽器已封鎖通知，請至手機設定重新開啟'
                      : '開啟後有隊友新留言時將自動跳提醒與紅點'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 ml-auto">
            {notificationsEnabled ? (
              <>
                <button
                  type="button"
                  onClick={() => void sendTestNotification()}
                  className="btn-secondary py-1.5 px-2.5 text-xs"
                >
                  測試
                </button>
                <button
                  type="button"
                  onClick={disableNotifications}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 active:scale-95"
                  title="關閉通知"
                  aria-label="關閉通知"
                >
                  <BellOff className="h-4 w-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void enableNotifications()}
                className="btn-primary py-2 px-3 text-xs"
              >
                開啟通知
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200 leading-relaxed">
          提醒：網頁版 App <strong>關閉或手機鎖螢幕時不會收到通知</strong>（僅開啟期間每 45 秒檢查一次）。若領隊或留守人需要關 App 也能收到背景推播，建議設定一次免費 ntfy（見下方說明）。
        </div>

        <button
          type="button"
          onClick={() => setShowNotifyHelp((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 dark:text-sky-300 hover:underline"
        >
          <Info className="h-3.5 w-3.5" />
          {showNotifyHelp ? '隱藏手機通知說明' : '手機通知與背景運作說明（iOS / Android）'}
        </button>

        {showNotifyHelp && (
          <div className="readonly-surface p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
            <p>
              • <strong>省電輕量輪詢</strong>：開啟 App 期間會每 45 秒先發送不到 100 bytes 的變更檢查，有新留言才拉取資料並觸發系統通知與紅點。
            </p>
            <p>
              • <strong>iPhone（iOS 16.4+）</strong>：請先用 Safari 開啟本站，點下方分享圖示 →「<strong>加入主畫面</strong>」，從桌面圖示開啟後即可授權系統通知。
            </p>
            <p>
              • <strong>關 App 鎖屏也能 100% 收到推播（進階選用）</strong>：GAS 後端已內建免費推播串接！只需在 Apps Script「專案設定 → 指令碼屬性」填入 <code>NTFY_TOPIC</code>（搭配免費 ntfy App）、<code>TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID</code> 或 <code>LINE_CHANNEL_ACCESS_TOKEN + LINE_TO_ID</code>，並手動執行一次 <code>testPushWebhook()</code> 授權即可！
            </p>
          </div>
        )}
      </section>

      {/* 2. 發布留言表單（支援文字 + 壓縮圖片張貼） */}
      <section className="editable-surface p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <span className="whitespace-nowrap">發言身分：</span>
            {myMemberId ? (
              <button type="button" onClick={openIdentityPicker} className="active:scale-95">
                <MemberBadge
                  memberId={myMemberId}
                  members={members}
                  vehicles={vehicles}
                  showCarName
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={openIdentityPicker}
                className="rounded-full bg-amber-100 dark:bg-amber-900/60 px-2.5 py-0.5 text-xs font-extrabold text-amber-900 dark:text-amber-200"
              >
                請先點此選擇身分
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncState === 'syncing'}
            className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-1 text-xs font-bold text-sky-700 dark:text-sky-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
            檢查新留言
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* 類別快選（各類附區分圖示，自動換行確保目前選項永遠可見） */}
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const CatIcon = CATEGORY_ICON[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                    category === cat
                      ? 'bg-slate-900 text-white dark:bg-sky-400 dark:text-slate-950 ring-2 ring-sky-500/40'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <CatIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>

          {/* GPS 衛星座標一鍵打卡回報（各自不同圖示、統一配色，離線可用） */}
          <div className="space-y-1">
            <div className="flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
              <Navigation className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              <span>GPS 座標快速打卡（無網路也可抓衛星座標與海拔）</span>
              {locatingGps && <Loader2 className="h-3 w-3 animate-spin text-sky-600" />}
            </div>
            <div className="flex flex-wrap gap-1.5 pb-0.5">
              {GPS_CHECKIN_PRESETS.map((preset) => {
                const PresetIcon = preset.Icon;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={locatingGps}
                    onClick={() => handleGpsQuickFill(preset.text)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 active:scale-95 disabled:opacity-60"
                  >
                    <PresetIcon className="h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-300" />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* @ 提及快捷列（@所有人、@車輛、@特定人，也可於輸入框直接打 @） */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => insertMentionToken(MENTION_ALL_TOKEN)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-xs font-extrabold text-rose-800 dark:text-rose-200 active:scale-95"
              >
                <AtSign className="h-3.5 w-3.5 shrink-0" />
                <span>所有人</span>
              </button>
              {vehicles.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setMentionPickerTab((v) => (v === 'vehicles' ? 'none' : 'vehicles'))
                  }
                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold active:scale-95 ${
                    mentionPickerTab === 'vehicles'
                      ? 'border-emerald-500 bg-emerald-100 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200'
                      : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Car className="h-3.5 w-3.5 shrink-0" />
                  <span>{mentionPickerTab === 'vehicles' ? '收合車輛' : '提及車輛'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setMentionPickerTab((v) => (v === 'members' ? 'none' : 'members'))
                }
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold active:scale-95 ${
                  mentionPickerTab === 'members'
                    ? 'border-sky-500 bg-sky-100 text-sky-900 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                    : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <AtSign className="h-3.5 w-3.5 shrink-0" />
                <span>{mentionPickerTab === 'members' ? '收合隊員' : '提及特定人'}</span>
              </button>
            </div>

            {mentionPickerTab === 'vehicles' && (
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-950/50 p-2">
                {vehicles.map((v) => {
                  const pal = getCarPalette(v.色系標籤);
                  const token = getVehiclePrimaryMentionToken(v, vehicles);
                  return (
                    <button
                      key={v.車輛ID}
                      type="button"
                      onClick={() => insertMentionToken(token)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold active:scale-95 ${pal.badgeBg} ${pal.badgeText} ${pal.badgeBorder}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: pal.swatchHex }}
                      />
                      <span>{token}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {mentionPickerTab === 'members' && (
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-950/50 p-2">
                {members.map((m) => (
                  <button
                    key={m.人員ID}
                    type="button"
                    onClick={() => insertMentionToken(`@${m.姓名}`)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-100 active:scale-95"
                  >
                    <span>@{m.姓名}</span>
                    {m.綽號 && (
                      <span className="text-indigo-700 dark:text-indigo-300">({m.綽號})</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <textarea
            ref={textareaRef}
            rows={2}
            value={content}
            onChange={(e) => {
              const val = e.target.value;
              setContent(val);
              updateAtQueryFromInput(val, e.target.selectionStart);
            }}
            onClick={(e) =>
              updateAtQueryFromInput(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            onKeyUp={(e) =>
              updateAtQueryFromInput(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            placeholder="輸入集合回報、雪況照片說明或隊伍公告（輸入 @ 可快速提及所有人、車輛或隊友）..."
            className="input-field text-sm resize-none"
          />

          {/* 輸入 @ 時自動跳出的即時提及建議列 */}
          {atQuery && atSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-sky-400 dark:border-sky-600 bg-sky-50/90 dark:bg-sky-950/50 p-2">
              <span className="text-xs font-extrabold text-sky-900 dark:text-sky-200 px-1">
                點選提及：
              </span>
              {atSuggestions.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => insertMentionToken(s.token, true)}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold active:scale-95 ${
                    s.kind === 'all'
                      ? 'bg-rose-600 text-white dark:bg-rose-500'
                      : 'bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {s.kind === 'vehicle' && s.swatchHex && (
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.swatchHex }}
                    />
                  )}
                  <span>@{s.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* 圖片預覽區 */}
          {imageDataUrl && (
            <div className="relative rounded-xl border-2 border-sky-300 dark:border-sky-700 bg-slate-50 dark:bg-slate-950 p-2">
              <img
                src={imageDataUrl}
                alt="待發送照片預覽"
                className="max-h-52 w-full rounded-lg object-contain bg-slate-100 dark:bg-slate-900"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
                <span>{imageInfo}</span>
                <button
                  type="button"
                  onClick={clearAttachedImage}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-100 dark:bg-rose-950/60 px-2 py-1 text-rose-700 dark:text-rose-300 font-extrabold"
                >
                  <X className="h-3.5 w-3.5" />
                  移除圖片
                </button>
              </div>
            </div>
          )}

          {/* 隱藏檔案選擇器（手機可選相簿或拍照） */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickImage}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary py-2 px-3 text-xs"
              >
                {compressing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    壓縮中...
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    {imageDataUrl ? '更換圖片' : '張貼圖片'}
                  </>
                )}
              </button>

              <label className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinNew}
                  onChange={(e) => setPinNew(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                <Pin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>置頂</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={compressing || (!content.trim() && !imageDataUrl)}
              className="btn-primary py-2.5 px-4 text-sm"
            >
              <Send className="h-4 w-4" />
              發送留言
            </button>
          </div>
        </form>
      </section>

      {/* 3. 分類篩選列（自動換行，確保目前選項永遠清晰可見） */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterCat('ALL')}
          className={`min-h-[44px] rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
            filterCat === 'ALL'
              ? 'bg-slate-900 text-white dark:bg-sky-400 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          全部 ({messages.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterCat('MENTIONS_ME')}
          className={`inline-flex min-h-[44px] items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
            filterCat === 'MENTIONS_ME'
              ? 'bg-rose-700 text-white dark:bg-rose-400 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
          }`}
        >
          <AtSign className="h-3.5 w-3.5 shrink-0" />
          <span>提及我 {mentionMeCount > 0 ? `(${mentionMeCount})` : ''}</span>
        </button>
        {CATEGORIES.map((cat) => {
          const cnt = messages.filter((m) => m.類別 === cat).length;
          const CatIcon = CATEGORY_ICON[cat];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                filterCat === cat
                  ? 'bg-slate-900 text-white dark:bg-sky-400 dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <CatIcon className="h-3.5 w-3.5 shrink-0" />
              <span>
                {cat} {cnt > 0 ? `(${cnt})` : ''}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4. 留言清單 */}
      <div className="space-y-2.5">
        {sortedMessages.length === 0 ? (
          <div className="readonly-surface p-8 text-center space-y-2">
            <MessageSquareText className="mx-auto h-8 w-8 text-slate-600 dark:text-slate-300" />
            <p className="text-sm font-bold text-slate-500 dark:text-slate-600 dark:text-slate-300">
              目前還沒有留言，發一則行前提醒或照片給大家吧！
            </p>
          </div>
        ) : (
          sortedMessages.map((msg) => {
            const isMine = msg.發布者ID === myMemberId;
            const { mentionsAll, mentionsMe, mentionsMyCar, myCarLabel } = checkMessageMentions(
              msg.內容 || '',
              meMember,
              vehicles,
            );
            const isMentioningMe = mentionsAll || mentionsMe || mentionsMyCar;
            return (
              <article
                key={msg.留言ID}
                className={`rounded-2xl border-2 p-3.5 space-y-2.5 shadow-sm ${
                  msg.置頂
                    ? 'border-amber-400 dark:border-amber-600 bg-amber-50/70 dark:bg-amber-950/25'
                    : isMentioningMe && !isMine
                      ? 'border-rose-300 dark:border-rose-700 bg-rose-50/35 dark:bg-rose-950/20'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-[160px] flex-1">
                    {msg.置頂 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-700 dark:bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-white dark:text-slate-950">
                        <Pin className="h-3 w-3" />
                        置頂
                      </span>
                    )}
                    {isMentioningMe && !isMine && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-600 dark:bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white">
                        <AtSign className="h-3 w-3" />
                        {mentionsMe ? '提及你' : mentionsMyCar ? `同車(${myCarLabel})` : '所有人'}
                      </span>
                    )}
                    <MemberBadge
                      memberId={msg.發布者ID}
                      members={members}
                      vehicles={vehicles}
                      showCarName
                    />
                    {(() => {
                      const BadgeIcon =
                        CATEGORY_ICON[(msg.類別 as BoardCategory) || '一般'] || MessageCircle;
                      return (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                            CATEGORY_STYLE[msg.類別] || CATEGORY_STYLE['一般']
                          }`}
                        >
                          <BadgeIcon className="h-3 w-3 shrink-0" />
                          <span>{msg.類別 || '一般'}</span>
                        </span>
                      );
                    })()}
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {formatMsgTime(msg.時間)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => togglePin(msg)}
                      className="icon-btn text-slate-700 dark:text-slate-200"
                      title={msg.置頂 ? '取消置頂' : '置頂留言'}
                      aria-label={msg.置頂 ? '取消置頂' : '置頂留言'}
                    >
                      {msg.置頂 ? (
                        <PinOff className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                      ) : (
                        <Pin className="h-4 w-4" />
                      )}
                    </button>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => deleteMessage(msg)}
                        className="icon-btn text-rose-700 dark:text-rose-400"
                        title="刪除自己的留言"
                        aria-label="刪除留言"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {msg.內容 && (
                  <p className="whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                    {parseMentionSegments(msg.內容, members, vehicles).map((seg, idx) => {
                      if (seg.type === 'all') {
                        return (
                          <span
                            key={idx}
                            className="mx-0.5 inline-block rounded-md bg-rose-100 dark:bg-rose-900/70 px-1.5 py-0.5 font-extrabold text-rose-800 dark:text-rose-200"
                          >
                            {seg.text}
                          </span>
                        );
                      }
                      if (seg.type === 'vehicle') {
                        const car = vehicles.find((v) => v.車輛ID === seg.vehicleId);
                        const pal = getCarPalette(car?.色系標籤);
                        return (
                          <span
                            key={idx}
                            className={`mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-extrabold ${pal.badgeBg} ${pal.badgeText} ${pal.badgeBorder}`}
                          >
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: pal.swatchHex }}
                            />
                            {seg.text}
                          </span>
                        );
                      }
                      if (seg.type === 'member') {
                        const isTargetMe = seg.memberId === myMemberId;
                        return (
                          <span
                            key={idx}
                            className={`mx-0.5 inline-block rounded-md px-1.5 py-0.5 font-extrabold ${
                              isTargetMe
                                ? 'bg-amber-200 dark:bg-amber-800/80 text-amber-950 dark:text-amber-100'
                                : 'bg-sky-100 dark:bg-sky-900/60 text-sky-900 dark:text-sky-200'
                            }`}
                          >
                            {seg.text}
                          </span>
                        );
                      }
                      return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                    })}
                  </p>
                )}

                {/* 若留言內含 GPS 座標，自動顯示地圖開啟按鈕 */}
                {(() => {
                  const coords = extractGpsCoords(msg.內容 || '');
                  if (!coords) return null;
                  return (
                    <a
                      href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-200"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      在地圖檢視打卡座標 ({coords.lat}, {coords.lng})
                    </a>
                  );
                })()}

                {/* 附加圖片（完整同步不重複下載，點開才懶載入並寫入 IndexedDB，載入後離線仍可看） */}
                {msg.圖片 && (() => {
                  const resolvedImg =
                    msg.圖片 === LAZY_MEDIA_SENTINEL
                      ? mediaCacheMap[`留言板::${msg.留言ID}`]
                      : msg.圖片;
                  const isLoadingThis = loadingMsgImageId === msg.留言ID;
                  if (resolvedImg) {
                    return (
                      <button
                        type="button"
                        onClick={() => setLightboxImage(resolvedImg)}
                        className="block w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 active:opacity-90"
                      >
                        <img
                          src={resolvedImg}
                          alt="留言附圖"
                          loading="lazy"
                          className="max-h-72 w-full object-contain"
                        />
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      disabled={isLoadingThis}
                      onClick={() => void handleLoadLazyMessageImage(msg)}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-sky-400 dark:border-sky-600 bg-sky-50/70 dark:bg-sky-950/30 px-4 py-3 text-xs font-extrabold text-sky-900 dark:text-sky-200 active:scale-[0.99] disabled:opacity-60"
                    >
                      {isLoadingThis ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>正在下載照片並快取至本機...</span>
                        </>
                      ) : (
                        <>
                          <ImageIcon className="h-4 w-4" />
                          <span>點擊載入留言照片（載入後離線仍可看）</span>
                        </>
                      )}
                    </button>
                  );
                })()}
              </article>
            );
          })
        )}
      </div>

      {/* 全螢幕圖片預覽燈箱（透過 Portal 並支援安卓返回鍵關閉） */}
      <ModalPortal
        isOpen={Boolean(lightboxImage)}
        onClose={() => setLightboxImage(null)}
        variant="lightbox"
      >
        {lightboxImage && (
          <>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              style={{ top: 'calc(0.75rem + env(safe-area-inset-top))' }}
              className="fixed right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/25 text-white hover:bg-white/35"
              aria-label="關閉圖片預覽"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={lightboxImage}
              alt="放大檢視照片"
              className="max-h-[82dvh] max-w-full rounded-xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </>
        )}
      </ModalPortal>
    </div>
  );
}
