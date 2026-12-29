import React, { useMemo, useRef, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  MapPin,
  Pin,
  RefreshCw,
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
import { buildShortNameMap } from '../../utils/memberName';
import { InfoButton } from '../common/InfoButton';
import { ModalPortal } from '../common/ModalPortal';

const CATEGORIES: BoardCategory[] = ['公告', '集合交通', '裝備討論', '即時回報', '一般'];

const GPS_CHECKIN_PRESETS = [
  {
    label: '抵登山口',
    text: '已抵達登山口，準備起登。',
    colorClass:
      'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200 active:bg-sky-100',
  },
  {
    label: '抵山莊營地',
    text: '已抵達山莊／營地，全員狀況良好。',
    colorClass:
      'border-indigo-300 bg-indigo-50 text-indigo-900 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200 active:bg-indigo-100',
  },
  {
    label: '雪況回報',
    text: '現場雪況／結冰回報：',
    colorClass:
      'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 active:bg-amber-100',
  },
  {
    label: '平安下山',
    text: '全員已平安下山抵登山口。',
    colorClass:
      'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200 active:bg-emerald-100',
  },
];

function extractGpsCoords(text: string): { lat: string; lng: string } | null {
  const m = text.match(/座標[：:]\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (!m) return null;
  return { lat: m[1], lng: m[2] };
}

function formatMsgTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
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

  const shortNameMap = useMemo(() => buildShortNameMap(members), [members]);
  const shortName = (id?: string) => (id ? shortNameMap.get(id) || id : '隊友');

  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<BoardCategory>('一般');
  const [pinNew, setPinNew] = useState(false);

  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageInfo, setImageInfo] = useState<string>('');
  const [compressing, setCompressing] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [loadingMsgImageId, setLoadingMsgImageId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sortedMessages = useMemo(() => {
    const filtered =
      filterCat === 'ALL' ? messages : messages.filter((m) => m.類別 === filterCat);
    return [...filtered].sort((a, b) => {
      if (a.置頂 !== b.置頂) return a.置頂 ? -1 : 1;
      return String(b.時間 || '').localeCompare(String(a.時間 || ''));
    });
  }, [messages, filterCat]);

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressing(true);
    try {
      const result = await compressImageForSheet(file);
      setImageDataUrl(result.dataUrl);
      setImageInfo(`${result.width}×${result.height} · 約 ${result.sizeKB}KB`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '圖片處理失敗');
    } finally {
      setCompressing(false);
    }
  }

  function handleGpsQuickFill(baseText: string) {
    setCategory('即時回報');
    if (!('geolocation' in navigator)) {
      setContent((prev) => (prev ? `${prev}\n${baseText}` : baseText));
      showToast('這支手機不支援定位，已帶入文字範本');
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        const altPart =
          typeof pos.coords.altitude === 'number' && !isNaN(pos.coords.altitude)
            ? `｜海拔約 ${Math.round(pos.coords.altitude)}m`
            : '';
        const accPart = pos.coords.accuracy ? `（誤差 ±${Math.round(pos.coords.accuracy)}m）` : '';
        const stamped = `${baseText}\n座標：${lat}, ${lng}${altPart}${accPart}`;
        setContent((prev) => (prev ? `${prev}\n${stamped}` : stamped));
        setLocatingGps(false);
        showToast('已帶入衛星座標');
      },
      () => {
        setContent((prev) => (prev ? `${prev}\n${baseText}` : baseText));
        setLocatingGps(false);
        showToast('未能取得定位，已先帶入文字範本');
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
    setImageDataUrl('');
    setImageInfo('');
    showToast(isOnline && !isMockMode ? '已發送留言' : '已先存在手機，有訊號會送出');

    if (isOnline && !isMockMode) {
      void syncNow(undefined, undefined, { silent: true });
    }
  }

  async function handleLoadLazyMessageImage(msg: BoardMessage) {
    setLoadingMsgImageId(msg.留言ID);
    try {
      const img = await loadMedia('留言板', msg.留言ID, msg.圖片);
      if (img) setLightboxImage(img);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '照片載入失敗');
    } finally {
      setLoadingMsgImageId(null);
    }
  }

  function togglePin(msg: BoardMessage) {
    mutateRecord('留言板', 'patch', msg.留言ID, { 置頂: !msg.置頂 });
    showToast(msg.置頂 ? '已取消置頂' : '已置頂留言');
  }

  function deleteMessage(msg: BoardMessage) {
    if (!window.confirm('確定要刪除這則留言嗎？')) return;
    mutateRecord('留言板', 'delete', msg.留言ID);
    showToast('已刪除留言');
  }

  return (
    <div className="space-y-6">
      {/* 1. 新留言手機通知設定 */}
      <section className="ui-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center">
              <h2 className="ui-title">新留言通知</h2>
              <InfoButton
                title="手機留言通知"
                description="開啟 App 期間會定期檢查有沒有新留言並跳通知。iPhone 需先從 Safari 分享選單點「加入主畫面」後才能開啟通知；若要鎖屏也收到推播，可在試算表後端設定 ntfy、Telegram 或 LINE 推播。"
              />
            </div>
            <p className="mt-[2px] ui-sub">
              {notificationsEnabled
                ? '已開啟，有新留言會跳提醒'
                : notificationStatus === 'ios-needs-install'
                  ? 'iPhone 請先加入主畫面後再開啟'
                  : notificationStatus === 'denied'
                    ? '瀏覽器已封鎖通知，請到手機設定開啟'
                    : '尚未開啟'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {notificationsEnabled ? (
              <>
                <button
                  type="button"
                  onClick={() => void sendTestNotification()}
                  className="ui-btn-secondary"
                >
                  測試
                </button>
                <button
                  type="button"
                  onClick={disableNotifications}
                  className="ui-btn-text -mr-2 text-slate-600 dark:text-slate-400"
                >
                  關閉
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void enableNotifications()}
                className="ui-btn-primary"
              >
                開啟通知
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. 發布留言 */}
      <section className="ui-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={openIdentityPicker}
            className="-ml-2 inline-flex min-h-[48px] items-center gap-2 px-2 text-sm font-semibold text-slate-900 dark:text-slate-50"
          >
            <span className="ui-sub">發言人：</span>
            <span>{myMemberId ? shortName(myMemberId) : '點此選擇身分'}</span>
          </button>

          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncState === 'syncing'}
            className="ui-btn-text -mr-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>檢查新留言</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* 類別選擇（自動換行，確保目前選項永遠可見） */}
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={category === cat ? 'ui-pill-active' : 'ui-pill'}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* 定位打卡快填 */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 ui-sub">
              <span>帶入座標快速回報</span>
              {locatingGps && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            </div>
            <div className="flex flex-wrap gap-2">
              {GPS_CHECKIN_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={locatingGps}
                  onClick={() => handleGpsQuickFill(preset.text)}
                  className={`inline-flex min-h-[38px] items-center justify-center rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${preset.colorClass}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="輸入集合回報、雪況或隊伍公告"
            className="ui-input resize-none"
          />

          {imageDataUrl && (
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <img
                src={imageDataUrl}
                alt="待發送照片預覽"
                className="max-h-48 w-full rounded-lg object-contain bg-slate-100 dark:bg-slate-950"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="ui-sub">{imageInfo}</span>
                <button
                  type="button"
                  onClick={() => {
                    setImageDataUrl('');
                    setImageInfo('');
                  }}
                  className="ui-btn-danger-text -mr-2"
                >
                  移除圖片
                </button>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickImage}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="ui-btn-secondary"
              >
                {compressing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>壓縮中</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>{imageDataUrl ? '換圖片' : '附圖片'}</span>
                  </>
                )}
              </button>

              <label className="inline-flex min-h-[48px] items-center gap-2 text-sm text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinNew}
                  onChange={(e) => setPinNew(e.target.checked)}
                  className="h-5 w-5 accent-slate-900 dark:accent-sky-400"
                />
                <span>置頂</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={compressing || (!content.trim() && !imageDataUrl)}
              className="ui-btn-primary"
            >
              發送留言
            </button>
          </div>
        </form>
      </section>

      {/* 3. 分類篩選 */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilterCat('ALL')}
          className={filterCat === 'ALL' ? 'ui-pill-active' : 'ui-pill'}
        >
          全部 ({messages.length})
        </button>
        {CATEGORIES.map((cat) => {
          const cnt = messages.filter((m) => m.類別 === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={filterCat === cat ? 'ui-pill-active' : 'ui-pill'}
            >
              {cat}
              {cnt > 0 ? ` (${cnt})` : ''}
            </button>
          );
        })}
      </div>

      {/* 4. 留言清單 */}
      <section className="ui-card ui-divider">
        {sortedMessages.length === 0 ? (
          <p className="p-4 ui-body text-slate-600 dark:text-slate-400">
            目前還沒有留言。
          </p>
        ) : (
          sortedMessages.map((msg) => {
            const isMine = msg.發布者ID === myMemberId;
            const author = members.find((m) => m.人員ID === msg.發布者ID);
            const car = vehicles.find((v) => v.車輛ID === author?.搭乘車輛ID);
            const palette = getCarPalette(car?.色系標籤);
            const coords = extractGpsCoords(msg.內容 || '');

            return (
              <article
                key={msg.留言ID}
                className={`p-4 space-y-2 ${
                  msg.置頂 ? 'bg-slate-50/90 dark:bg-slate-800/40' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: palette.swatchHex }}
                      />
                      <span className="ui-item">{shortName(msg.發布者ID)}</span>
                    </div>
                    <div className="mt-[2px] ui-sub">
                      {[msg.置頂 ? '置頂' : '', msg.類別 || '一般', formatMsgTime(msg.時間)]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1 -mr-2 -mt-2">
                    <button
                      type="button"
                      onClick={() => togglePin(msg)}
                      className={`flex h-12 w-12 items-center justify-center rounded-lg ${
                        msg.置頂
                          ? 'text-sky-700 dark:text-sky-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      aria-label={msg.置頂 ? '取消置頂' : '置頂留言'}
                    >
                      <Pin className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => deleteMessage(msg)}
                        className="flex h-12 w-12 items-center justify-center rounded-lg text-rose-700 dark:text-rose-400"
                        aria-label="刪除留言"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {msg.內容 && (
                  <p className="whitespace-pre-wrap break-words ui-body">{msg.內容}</p>
                )}

                {coords && (
                  <div>
                    <a
                      href={`https://maps.google.com/?q=${coords.lat},${coords.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ui-btn-text -ml-2"
                    >
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      <span>
                        在地圖查看座標（{coords.lat}, {coords.lng}）
                      </span>
                    </a>
                  </div>
                )}

                {/* 附加圖片（懶載入並快取離線可看） */}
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
                        className="block w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950"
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
                      className="ui-btn-secondary w-full"
                    >
                      {isLoadingThis ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>載入照片中</span>
                        </>
                      ) : (
                        <span>載入留言照片（下載後離線可看）</span>
                      )}
                    </button>
                  );
                })()}
              </article>
            );
          })
        )}
      </section>

      {/* 全螢幕圖片燈箱 */}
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
              style={{ top: 'calc(12px + env(safe-area-inset-top))' }}
              className="fixed right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white"
              aria-label="關閉圖片預覽"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
            <img
              src={lightboxImage}
              alt="放大檢視照片"
              className="max-h-[82dvh] max-w-full rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </>
        )}
      </ModalPortal>
    </div>
  );
}
