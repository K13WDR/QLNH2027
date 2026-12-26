import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Info,
  MessageSquareText,
  Pin,
  PinOff,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { BoardCategory, BoardMessage } from '../../types/schema';
import { MemberBadge } from '../layout/MemberBadge';

const CATEGORIES: BoardCategory[] = ['公告', '集合交通', '裝備討論', '即時回報', '一般'];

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
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month}/${day} ${hh}:${mm}`;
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

  const sortedMessages = useMemo(() => {
    const filtered =
      filterCat === 'ALL' ? messages : messages.filter((m) => m.類別 === filterCat);

    return [...filtered].sort((a, b) => {
      if (a.置頂 !== b.置頂) return a.置頂 ? -1 : 1;
      return String(b.時間 || '').localeCompare(String(a.時間 || ''));
    });
  }, [messages, filterCat]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    if (!myMemberId) {
      openIdentityPicker();
      return;
    }

    const msgId = `MSG_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    mutateRecord('留言板', 'upsert', msgId, {
      時間: new Date().toISOString(),
      發布者ID: myMemberId,
      類別: category,
      內容: trimmed,
      置頂: pinNew,
    });

    setContent('');
    setPinNew(false);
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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {notificationsEnabled ? (
              <BellRing className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Bell className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                新留言手機通知
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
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

          <div className="flex shrink-0 items-center gap-1.5">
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
                  className="rounded-xl border border-slate-300 dark:border-slate-600 p-2 text-slate-500 hover:text-rose-600"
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

        <button
          type="button"
          onClick={() => setShowNotifyHelp((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline"
        >
          <Info className="h-3.5 w-3.5" />
          {showNotifyHelp ? '隱藏手機通知說明' : '手機通知與背景運作說明（iOS / Android）'}
        </button>

        {showNotifyHelp && (
          <div className="readonly-surface p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
            <p>
              • <strong>即時偵測</strong>：開啟 App 期間會每 45 秒靜默檢查並於切換回畫面時自動拉取最新留言，有他人新留言即觸發系統通知與 App 圖示未讀紅點。
            </p>
            <p>
              • <strong>iPhone（iOS 16.4+）</strong>：請先用 Safari 開啟本站，點下方分享圖示 →「<strong>加入主畫面</strong>」，從桌面圖示開啟後即可授權系統通知。
            </p>
            <p>
              • <strong>省電限制</strong>：因採純靜態 PWA + Google 試算表架構，若手機把 App 完全滑掉關閉，系統會暫停網頁背景輪詢；下次切回 App 時會立刻同步並彙整未讀數。
            </p>
          </div>
        )}
      </section>

      {/* 2. 發布留言表單 */}
      <section className="editable-surface p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>發言身分：</span>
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
            className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 dark:text-sky-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
            檢查新留言
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* 類別快選 */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold transition-all ${
                  category === cat
                    ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="輸入集合回報、裝備異動、天氣提醒或隊伍公告（離線也能先打字送出）..."
            className="input-field text-sm resize-none"
          />

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinNew}
                onChange={(e) => setPinNew(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <Pin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>置頂此公告</span>
            </label>

            <button
              type="submit"
              disabled={!content.trim()}
              className="btn-primary py-2.5 px-4 text-sm"
            >
              <Send className="h-4 w-4" />
              發送留言
            </button>
          </div>
        </form>
      </section>

      {/* 3. 分類篩選列 */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setFilterCat('ALL')}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
            filterCat === 'ALL'
              ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
              : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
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
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${
                filterCat === cat
                  ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {cat} {cnt > 0 ? `(${cnt})` : ''}
            </button>
          );
        })}
      </div>

      {/* 4. 留言清單 */}
      <div className="space-y-2.5">
        {sortedMessages.length === 0 ? (
          <div className="readonly-surface p-8 text-center space-y-2">
            <MessageSquareText className="mx-auto h-8 w-8 text-slate-400" />
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
              目前還沒有留言，發一則行前提醒給大家吧！
            </p>
          </div>
        ) : (
          sortedMessages.map((msg) => {
            const isMine = msg.發布者ID === myMemberId;
            return (
              <article
                key={msg.留言ID}
                className={`rounded-2xl border-2 p-3.5 space-y-2 shadow-sm ${
                  msg.置頂
                    ? 'border-amber-400 dark:border-amber-600 bg-amber-50/70 dark:bg-amber-950/25'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {msg.置頂 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white dark:text-slate-950">
                        <Pin className="h-3 w-3" />
                        置頂
                      </span>
                    )}
                    <MemberBadge
                      memberId={msg.發布者ID}
                      members={members}
                      vehicles={vehicles}
                      showCarName
                    />
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                        CATEGORY_STYLE[msg.類別] || CATEGORY_STYLE['一般']
                      }`}
                    >
                      {msg.類別 || '一般'}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mr-1">
                      {formatMsgTime(msg.時間)}
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePin(msg)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={msg.置頂 ? '取消置頂' : '置頂留言'}
                      aria-label={msg.置頂 ? '取消置頂' : '置頂留言'}
                    >
                      {msg.置頂 ? (
                        <PinOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                    </button>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => deleteMessage(msg)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="刪除自己的留言"
                        aria-label="刪除留言"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="whitespace-pre-wrap break-words text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                  {msg.內容}
                </p>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
