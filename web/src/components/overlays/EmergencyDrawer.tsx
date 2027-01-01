import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  HeartPulse,
  Loader2,
  MessageSquareWarning,
  Navigation,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatTaiwanDateTime } from '../../utils/date';
import { ModalPortal } from '../common/ModalPortal';

interface EmergencyDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GpsReading {
  lat: number;
  lng: number;
  altitude: number | null;
  accuracy: number | null;
  fixedAt: string;
}

const INJURY_PRESETS = [
  '人員平安待援（迷途／天候受困）',
  '輕傷／扭傷，意識清醒可緩慢移動',
  '疑似高山症／失溫，急需協助撤離',
  '重傷／骨折，無法自行移動',
];

function extractFirstPhone(text?: string): string {
  if (!text) return '';
  const m = text.match(/0\d{1,2}-?\d{3,4}-?\d{3,4}/);
  return m ? m[0].replace(/-/g, '') : '';
}

export function EmergencyDrawer({ isOpen, onClose }: EmergencyDrawerProps) {
  const { data, myMemberId, isOnline, mutateRecord, showToast } = useApp();
  const trip = data.行程資訊[0];
  const members = data.人員;

  const [gps, setGps] = useState<GpsReading | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [injuryStatus, setInjuryStatus] = useState(INJURY_PRESETS[0]);
  const [extraNote, setExtraNote] = useState('');
  const [smsRecipient, setSmsRecipient] = useState('');
  const [showBloodTypes, setShowBloodTypes] = useState(false);
  const [showMedicalIdGuide, setShowMedicalIdGuide] = useState(false);

  const meMember = useMemo(
    () => members.find((m) => m.人員ID === myMemberId),
    [members, myMemberId],
  );
  const myEmergencyPhone = useMemo(
    () => (meMember?.緊急連絡人手機 || '').replace(/[^0-9+]/g, ''),
    [meMember?.緊急連絡人手機],
  );
  const teamStayBehindPhone = useMemo(
    () => extractFirstPhone(trip?.緊急聯絡人),
    [trip?.緊急聯絡人],
  );

  // 開啟時自動嘗試離線 GPS 衛星定位（若先前尚未同意權限會再次向系統索取）
  const refreshGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('此瀏覽器或裝置不支援 GPS 定位');
      return;
    }
    setLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          altitude:
            typeof pos.coords.altitude === 'number' && !isNaN(pos.coords.altitude)
              ? Math.round(pos.coords.altitude)
              : null,
          accuracy:
            typeof pos.coords.accuracy === 'number' && !isNaN(pos.coords.accuracy)
              ? Math.round(pos.coords.accuracy)
              : null,
          fixedAt: new Date().toISOString(),
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            '定位權限目前被拒絕。iPhone 請至「設定 → 隱私權與安全性 → 定位服務 → Safari 網站」改為使用時允許；Android 請至瀏覽器「網站設定 → 位置」允許後再點「重新定位」（無網路也能抓衛星 GPS）。',
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError('GPS 衛星訊號較弱逾時，請移至空曠處再按「重新定位」');
        } else {
          setGpsError('目前無法取得定位，請移至空曠處重試');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshGps();
      // 優先預設填入「自己設定的緊急聯絡人電話」，其次隊伍留守人，最後 119
      setSmsRecipient(myEmergencyPhone || teamStayBehindPhone || '119');
      setShowBloodTypes(false);
    }
  }, [isOpen, refreshGps, myEmergencyPhone, teamStayBehindPhone]);

  const smsDraftBody = useMemo(() => {
    const coordLine = gps
      ? `座標(WGS84)：${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}｜海拔：${
          gps.altitude !== null ? `${gps.altitude}m` : '未知'
        }｜誤差：${gps.accuracy !== null ? `±${gps.accuracy}m` : '未知'}（定位時間：${formatTaiwanDateTime(
          gps.fixedAt,
        )}）`
      : '座標：尚待定位（請開啟手機 GPS 後補填）';

    const lines = [
      `【山域緊急求助】${trip?.行程名稱 || '登山隊伍'}`,
      coordLine,
      `隊伍人數：共 ${members.length} 人`,
      `現場傷況：${injuryStatus}`,
    ];
    if (extraNote.trim()) {
      lines.push(`補充說明：${extraNote.trim()}`);
    }
    if (trip?.緊急聯絡人) {
      lines.push(`隊伍留守人：${trip.緊急聯絡人}`);
    }
    return lines.join('\n');
  }, [gps, trip?.行程名稱, trip?.緊急聯絡人, members.length, injuryStatus, extraNote]);

  const smsHref = useMemo(() => {
    const phone = smsRecipient.replace(/[^0-9+]/g, '');
    const isIOS =
      typeof navigator !== 'undefined' && /iPad|iPhone|iPod/i.test(navigator.userAgent);
    const sep = isIOS ? '&' : '?';
    return `sms:${phone}${sep}body=${encodeURIComponent(smsDraftBody)}`;
  }, [smsRecipient, smsDraftBody]);

  const consentedBloodMembers = useMemo(
    () => members.filter((m) => m.血型同意分享 && (m.血型 || m.藥物過敏 || m.慢性病史)),
    [members],
  );

  async function copyCoords() {
    if (!gps) return;
    const text = `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}${
      gps.altitude !== null ? ` (海拔 ${gps.altitude}m)` : ''
    }`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製 GPS 座標');
    } catch {
      showToast('無法自動複製，請直接抄錄畫面大字座標');
    }
  }

  async function copySmsDraft() {
    try {
      await navigator.clipboard.writeText(smsDraftBody);
      showToast('已複製求救簡訊草稿，可貼上衛星訊息或 SMS 發送');
    } catch {
      showToast('無法自動複製草稿');
    }
  }

  function handleMarkSafeDown() {
    if (!trip) return;
    const reporterName =
      members.find((m) => m.人員ID === myMemberId)?.姓名 || (myMemberId ? myMemberId : '未選身分隊員');
    if (
      !window.confirm(
        `確定要以「${reporterName}」身分回報「全員已平安下山」嗎？\n送出後將停止後端留守逾時自動推播警報。`,
      )
    ) {
      return;
    }
    mutateRecord('行程資訊', 'patch', trip.行程ID, {
      平安報備狀態: '已平安下山',
      平安報備時間: new Date().toISOString(),
      平安報備者ID: myMemberId || '',
      留守逾時已通知: false,
    });
    showToast(
      isOnline
        ? `已由 ${reporterName} 標記全員平安下山，正在同步停止留守警報！`
        : `已由 ${reporterName} 記錄平安下山（離線暫存，恢復訊號後會立即送出）`,
    );
  }

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="modal-sheet space-y-4">
        {/* 頂部緊急標題 */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-rose-300 dark:border-rose-800 pb-3">
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300">
            <ShieldAlert className="h-6 w-6 shrink-0" />
            <div>
              <h2 className="text-lg font-black leading-tight">緊急救難與離線定位</h2>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                100% 離線可開啟 · 衛星 GPS 不需行動網路
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200"
            aria-label="關閉緊急頁"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* 1. 一鍵撥打 119 / 112（超大高對比按鈕） */}
        <div className="grid grid-cols-2 gap-3">
          <a
            href="tel:119"
            className="flex min-h-[60px] flex-col items-center justify-center rounded-2xl bg-rose-700 px-3 py-3 text-white shadow-md active:scale-95"
          >
            <div className="flex items-center gap-1.5 text-lg font-black">
              <PhoneCall className="h-5 w-5" />
              撥打 119
            </div>
            <span className="text-xs font-bold text-rose-100">有訊號消防救護</span>
          </a>

          <a
            href="tel:112"
            className="flex min-h-[60px] flex-col items-center justify-center rounded-2xl bg-amber-700 px-3 py-3 text-white shadow-md active:scale-95"
          >
            <div className="flex items-center gap-1.5 text-lg font-black">
              <PhoneCall className="h-5 w-5" />
              撥打 112
            </div>
            <span className="text-xs font-bold text-amber-100">無 SIM / 跨電信求救</span>
          </a>
        </div>

        {/* 2. 大字 GPS 座標、海拔、誤差與定位時間 */}
        <section className="rounded-2xl border-2 border-slate-900 dark:border-sky-400 bg-slate-950 text-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-sky-300">
              <Navigation className="h-4 w-4" />
              目前衛星座標（WGS84 十進位）
            </span>
            <button
              type="button"
              disabled={locating}
              onClick={refreshGps}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white active:scale-95 disabled:opacity-60"
            >
              {locating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {locating ? '定位中...' : '重新定位'}
            </button>
          </div>

          {gps ? (
            <div className="space-y-2">
              <div className="rounded-xl bg-white/10 p-3 text-center font-mono">
                <div className="text-2xl sm:text-3xl font-black tracking-wide text-amber-300 tabular-nums select-all">
                  {gps.lat.toFixed(5)}
                </div>
                <div className="text-2xl sm:text-3xl font-black tracking-wide text-sky-300 tabular-nums select-all">
                  {gps.lng.toFixed(5)}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-white/10 p-2">
                  <div className="text-slate-300 font-bold">海拔高度</div>
                  <div className="mt-0.5 text-base font-black text-white tabular-nums">
                    {gps.altitude !== null ? `${gps.altitude}m` : '未提供'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-2">
                  <div className="text-slate-300 font-bold">水平誤差</div>
                  <div className="mt-0.5 text-base font-black text-emerald-300 tabular-nums">
                    {gps.accuracy !== null ? `±${gps.accuracy}m` : '未知'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/10 p-2">
                  <div className="text-slate-300 font-bold">定位時間</div>
                  <div className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                    {formatTaiwanDateTime(gps.fixedAt)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void copyCoords()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-400 text-slate-950 text-sm font-black active:scale-95"
              >
                <Copy className="h-4 w-4" />
                複製座標給 119 / 留守人
              </button>
            </div>
          ) : (
            <div className="rounded-xl bg-white/10 p-4 text-center space-y-2">
              {locating ? (
                <p className="text-sm font-bold text-sky-200">
                  正在接收 GPS 衛星訊號，請稍候...
                </p>
              ) : (
                <p className="text-sm font-bold text-amber-200">
                  {gpsError || '尚無定位資料，請點右上「重新定位」'}
                </p>
              )}
            </div>
          )}
        </section>

        {/* 3. 求救簡訊草稿產生器（由使用者自行確認並送出） */}
        <section className="rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3.5 space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white">
            <MessageSquareWarning className="h-5 w-5 text-rose-700 dark:text-rose-400 shrink-0" />
            <h3 className="text-sm font-extrabold">求救簡訊草稿（開啟原生簡訊由您自行送出）</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                收件號碼（預設您的緊急聯絡人）
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={smsRecipient}
                onChange={(e) => setSmsRecipient(e.target.value)}
                placeholder="緊急聯絡人手機或 119"
                className="input-field text-sm font-mono"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {myEmergencyPhone && (
                  <button
                    type="button"
                    onClick={() => setSmsRecipient(myEmergencyPhone)}
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      smsRecipient === myEmergencyPhone
                        ? 'bg-rose-700 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    我的緊急聯絡人{meMember?.緊急聯絡人 ? `(${meMember.緊急聯絡人})` : ''}
                  </button>
                )}
                {teamStayBehindPhone && (
                  <button
                    type="button"
                    onClick={() => setSmsRecipient(teamStayBehindPhone)}
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      smsRecipient === teamStayBehindPhone
                        ? 'bg-rose-700 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    隊伍留守人
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSmsRecipient('119')}
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    smsRecipient === '119'
                      ? 'bg-rose-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  119
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                現場傷況快速選擇
              </label>
              <select
                value={injuryStatus}
                onChange={(e) => setInjuryStatus(e.target.value)}
                className="input-field text-sm font-bold"
              >
                {INJURY_PRESETS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              補充說明（例：糧食水剩餘、明顯地標、失溫人員姓名）
            </label>
            <input
              type="text"
              value={extraNote}
              onChange={(e) => setExtraNote(e.target.value)}
              placeholder="選填..."
              className="input-field text-sm"
            />
          </div>

          <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-semibold leading-relaxed text-slate-900 dark:text-slate-100">
            {smsDraftBody}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={smsHref}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-extrabold text-white active:scale-95"
            >
              <MessageSquareWarning className="h-4 w-4" />
              開啟簡訊草稿（自行送出）
            </a>
            <button
              type="button"
              onClick={() => void copySmsDraft()}
              className="btn-secondary min-h-[48px] text-sm"
            >
              <Copy className="h-4 w-4" />
              複製求救文字
            </button>
          </div>
        </section>

        {/* 4. 留守平安報備快捷區（D2） */}
        {trip && (
          <section className="rounded-2xl border-2 border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div className="text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                  留守狀態：{trip.平安報備狀態 || '尚未出發'}
                </div>
              </div>
              {trip.預計下山時間 && (
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  預計下山 {trip.預計下山時間.replace('T', ' ')}（+{trip.留守寬限分鐘 ?? 60}分）
                </span>
              )}
            </div>

            <div className="flex items-start gap-1.5 text-xs font-semibold text-amber-950 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                山區無網路時，報平安將暫存本機並於有訊號後才送達雲端；若接近逾時請優先以電話或衛星通訊器直接聯繫留守人。
              </span>
            </div>

            {trip.平安報備狀態 === '已平安下山' ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-extrabold text-white">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  已回報全員平安下山
                  {trip.平安報備者ID || trip.平安報備時間
                    ? `（由 ${
                        members.find((m) => m.人員ID === trip.平安報備者ID)?.姓名 ||
                        trip.平安報備者ID ||
                        '隊員'
                      }${
                        trip.平安報備時間 ? ` 於 ${formatTaiwanDateTime(trip.平安報備時間)}` : ''
                      } 回報）`
                    : ''}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleMarkSafeDown}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-extrabold text-white active:scale-95"
              >
                <CheckCircle2 className="h-5 w-5" />
                回報全員已平安下山（停止留守逾時警報）
              </button>
            )}
          </section>
        )}

        {/* 5. 同意分享之隊員緊急醫療快查（預設遮蔽，僅供緊急應變） */}
        {consentedBloodMembers.length > 0 && (
          <section className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                隊員緊急醫療（血型／藥物過敏／慢性病史，預設遮蔽）
              </span>
              <button
                type="button"
                onClick={() => setShowBloodTypes((v) => !v)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100"
              >
                {showBloodTypes ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showBloodTypes ? '隱藏資料' : '點擊顯示'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {consentedBloodMembers.map((m) => {
                const detailText = [
                  m.血型 ? `血型 ${m.血型}型` : '',
                  m.藥物過敏 ? `過敏：${m.藥物過敏}` : '',
                  m.慢性病史 ? `病史：${m.慢性病史}` : '',
                ]
                  .filter(Boolean)
                  .join('｜');
                return (
                  <span
                    key={m.人員ID}
                    className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-1.5 text-xs font-extrabold text-rose-950 dark:text-rose-200"
                  >
                    {m.姓名}：{showBloodTypes ? detailText : '●●'}
                  </span>
                );
              })}
            </div>
          </section>
        )}

        {/* 6. 手機鎖定畫面「醫療卡／緊急醫療資訊」設定教學（iPhone & Android） */}
        <section className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowMedicalIdGuide((v) => !v)}
            className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <HeartPulse className="h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-rose-950 dark:text-rose-200">
                  手機免解鎖「醫療卡」設定教學（iPhone / Android）
                </div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  強烈建議出發前設定！意識不清時救護人員免解鎖就能看到血型、過敏與緊急聯絡人
                </div>
              </div>
            </div>
            {showMedicalIdGuide ? (
              <ChevronUp className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
            )}
          </button>

          {showMedicalIdGuide && (
            <div className="border-t border-rose-200 dark:border-rose-800/70 bg-white/90 dark:bg-slate-900/80 p-3.5 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              <div className="space-y-1">
                <div className="font-extrabold text-slate-900 dark:text-white">
                  📱 iPhone「醫療卡（Medical ID）」設定步驟
                </div>
                <ol className="list-decimal pl-4 space-y-1 font-medium">
                  <li>
                    開啟 iPhone 內建的 <strong>「健康」App</strong>，點右上角大頭貼 → 選擇 <strong>「醫療卡」</strong> → 點 <strong>「編輯」</strong>。
                  </li>
                  <li>
                    填入 <strong>血型、過敏與反應、醫療狀況（慢性病史）、用藥</strong>，並在下方新增 <strong>緊急聯絡人</strong>。
                  </li>
                  <li>
                    務必開啟 <strong>「在鎖定畫面中顯示」</strong>（及「在緊急通話時分享」）→ 按右上角「完成」。
                  </li>
                  <li className="text-rose-800 dark:text-rose-300 font-bold">
                    鎖屏檢視方式：喚醒螢幕進入密碼畫面 → 點左下角「緊急服務」→ 點左下角「醫療卡」即可免解鎖查看。
                  </li>
                </ol>
              </div>

              <div className="space-y-1 border-t border-slate-200 dark:border-slate-800 pt-2.5">
                <div className="font-extrabold text-slate-900 dark:text-white">
                  🤖 Android「緊急醫療資訊（個人安全）」設定步驟
                </div>
                <ol className="list-decimal pl-4 space-y-1 font-medium">
                  <li>
                    開啟手機 <strong>「設定」→「安全與緊急狀況」</strong>（Samsung 請選「安全與緊急情況」；Pixel／原生安卓亦可開啟內建 <strong>「個人安全」App</strong>）。
                  </li>
                  <li>
                    點進 <strong>「醫療資訊」</strong> 填寫血型、藥物過敏、慢性病史與用藥，再到 <strong>「緊急聯絡人」</strong> 加入家人電話。
                  </li>
                  <li>
                    確認開啟 <strong>「在鎖定螢幕上顯示資訊」</strong>（讓急救人員免解鎖可看）。
                  </li>
                  <li className="text-rose-800 dark:text-rose-300 font-bold">
                    鎖屏檢視方式：鎖定畫面點「緊急通話」→ 點上方「緊急資訊」（依機型連按兩下）即可免解鎖查看。
                  </li>
                </ol>
              </div>
            </div>
          )}
        </section>
      </div>
    </ModalPortal>
  );
}
