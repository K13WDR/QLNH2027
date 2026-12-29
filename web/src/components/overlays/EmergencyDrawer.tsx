import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Eye, EyeOff, Loader2, PhoneCall, RefreshCw, X } from 'lucide-react';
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
  const { data, isOnline, mutateRecord, showToast } = useApp();
  const trip = data.行程資訊[0];
  const members = data.人員;

  const [gps, setGps] = useState<GpsReading | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [injuryStatus, setInjuryStatus] = useState(INJURY_PRESETS[0]);
  const [extraNote, setExtraNote] = useState('');
  const [smsRecipient, setSmsRecipient] = useState('');
  const [showBloodTypes, setShowBloodTypes] = useState(false);

  const refreshGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('這支手機或瀏覽器不支援 GPS 定位');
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
          setGpsError('尚未允許定位權限，請至手機設定開啟位置存取');
        } else if (err.code === err.TIMEOUT) {
          setGpsError('衛星訊號較弱逾時，請移至空曠處再按重新定位');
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
      setSmsRecipient(extractFirstPhone(trip?.緊急聯絡人) || '119');
      setShowBloodTypes(false);
    }
  }, [isOpen, refreshGps, trip?.緊急聯絡人]);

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
    () => members.filter((m) => m.血型同意分享 && m.血型),
    [members],
  );

  async function copyCoords() {
    if (!gps) return;
    const text = `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}${
      gps.altitude !== null ? ` (海拔 ${gps.altitude}m)` : ''
    }`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製座標');
    } catch {
      showToast('無法自動複製，請直接抄錄畫面座標');
    }
  }

  async function copySmsDraft() {
    try {
      await navigator.clipboard.writeText(smsDraftBody);
      showToast('已複製求救簡訊草稿');
    } catch {
      showToast('無法自動複製草稿');
    }
  }

  function handleMarkSafeDown() {
    if (!trip) return;
    if (!window.confirm('確定要回報全員已平安下山，並停止留守逾時通知嗎？')) {
      return;
    }
    mutateRecord('行程資訊', 'patch', trip.行程ID, {
      平安報備狀態: '已平安下山',
      平安報備時間: new Date().toISOString(),
      留守逾時已通知: false,
    });
    showToast(
      isOnline
        ? '已回報全員平安下山'
        : '已先記在手機，恢復訊號後會自動送出',
    );
  }

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div className="ui-sheet space-y-6">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="ui-title text-rose-700 dark:text-rose-400">緊急救難與定位</h2>
            <p className="mt-[2px] ui-sub">離線可開啟，衛星定位不需行動網路</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
            aria-label="關閉緊急頁"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 1. 撥打 119 / 112 */}
        <div className="grid grid-cols-2 gap-3">
          <a
            href="tel:119"
            className="flex min-h-[56px] flex-col items-center justify-center rounded-lg bg-rose-700 px-3 py-2 text-white active:bg-rose-800"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold leading-[1.25]">
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              撥打 119
            </span>
            <span className="mt-[2px] text-xs font-normal text-rose-100">消防救護</span>
          </a>

          <a
            href="tel:112"
            className="flex min-h-[56px] flex-col items-center justify-center rounded-lg border-2 border-rose-700 dark:border-rose-400 bg-white dark:bg-slate-900 px-3 py-2 text-rose-700 dark:text-rose-300 active:bg-rose-50"
          >
            <span className="inline-flex items-center gap-2 text-base font-bold leading-[1.25]">
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              撥打 112
            </span>
            <span className="mt-[2px] text-xs font-normal text-slate-600 dark:text-slate-400">
              無訊號緊急救難
            </span>
          </a>
        </div>

        {/* 2. 衛星座標、海拔、誤差與定位時間 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ui-title">目前座標（WGS84）</h3>
            <button
              type="button"
              disabled={locating}
              onClick={refreshGps}
              className="ui-btn-text -mr-2"
            >
              {locating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{locating ? '定位中' : '重新定位'}</span>
            </button>
          </div>

          <div className="rounded-xl border-2 border-slate-900 dark:border-sky-400 bg-slate-950 p-4 text-white space-y-3">
            {gps ? (
              <>
                <div className="font-mono text-[28px] font-bold leading-[1.25] tabular-nums select-all">
                  <div>{gps.lat.toFixed(5)}</div>
                  <div>{gps.lng.toFixed(5)}</div>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-800 pt-3 text-xs font-normal text-slate-300">
                  <div>
                    <div>海拔</div>
                    <div className="mt-[2px] text-sm font-bold text-white tabular-nums">
                      {gps.altitude !== null ? `${gps.altitude}m` : '未提供'}
                    </div>
                  </div>
                  <div>
                    <div>誤差</div>
                    <div className="mt-[2px] text-sm font-bold text-white tabular-nums">
                      {gps.accuracy !== null ? `±${gps.accuracy}m` : '未知'}
                    </div>
                  </div>
                  <div>
                    <div>定位時間</div>
                    <div className="mt-[2px] text-sm font-bold text-white tabular-nums">
                      {formatTaiwanDateTime(gps.fixedAt)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void copyCoords()}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-white text-slate-950 text-sm font-semibold active:bg-slate-200"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>複製座標</span>
                </button>
              </>
            ) : (
              <p className="text-sm font-normal leading-[1.55] text-slate-200">
                {locating ? '正在接收衛星訊號，請稍候...' : gpsError || '請點右上重新定位'}
              </p>
            )}
          </div>
        </section>

        {/* 3. 求救簡訊草稿 */}
        <section className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <h3 className="ui-title">求救簡訊草稿</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label mb-1">收件號碼</label>
              <input
                type="tel"
                inputMode="tel"
                value={smsRecipient}
                onChange={(e) => setSmsRecipient(e.target.value)}
                placeholder="119 或留守人手機"
                className="ui-input tabular-nums"
              />
            </div>

            <div>
              <label className="ui-label mb-1">現場傷況</label>
              <select
                value={injuryStatus}
                onChange={(e) => setInjuryStatus(e.target.value)}
                className="ui-input"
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
            <label className="ui-label mb-1">補充說明（選填）</label>
            <input
              type="text"
              value={extraNote}
              onChange={(e) => setExtraNote(e.target.value)}
              placeholder="例如：糧食水剩餘、地標或失溫隊員"
              className="ui-input"
            />
          </div>

          <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-normal leading-[1.5] text-slate-800 dark:text-slate-200">
            {smsDraftBody}
          </pre>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={smsHref}
              className="inline-flex min-h-[48px] items-center justify-center rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white active:bg-rose-800"
            >
              開啟簡訊草稿（自行送出）
            </a>
            <button
              type="button"
              onClick={() => void copySmsDraft()}
              className="ui-btn-secondary"
            >
              複製文字
            </button>
          </div>
        </section>

        {/* 4. 留守報平安 */}
        {trip && (
          <section className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="ui-title">留守報平安</h3>
              <span className="ui-sub">
                {trip.平安報備狀態 || '尚未出發'}
                {trip.預計下山時間 ? ` · 預計 ${trip.預計下山時間.replace('T', ' ')}` : ''}
              </span>
            </div>

            <p className="ui-sub">
              沒有訊號時，報平安會先存在手機並延遲送出；若接近逾時，請直接電話或衛星聯絡留守人。
            </p>

            {trip.平安報備狀態 === '已平安下山' ? (
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                已回報全員平安下山
                {trip.平安報備時間 ? `（${formatTaiwanDateTime(trip.平安報備時間)}）` : ''}
              </p>
            ) : (
              <button
                type="button"
                onClick={handleMarkSafeDown}
                className="ui-btn-primary w-full"
              >
                回報全員已平安下山
              </button>
            )}
          </section>
        )}

        {/* 5. 同意分享之血型（預設遮蔽） */}
        {consentedBloodMembers.length > 0 && (
          <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="ui-title">隊員血型（已同意分享）</h3>
              <button
                type="button"
                onClick={() => setShowBloodTypes((v) => !v)}
                className="ui-btn-text -mr-2"
              >
                {showBloodTypes ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{showBloodTypes ? '隱藏' : '顯示'}</span>
              </button>
            </div>
            <div className="ui-card ui-divider">
              {consentedBloodMembers.map((m) => (
                <div
                  key={m.人員ID}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <span className="font-semibold text-slate-900 dark:text-slate-50">{m.姓名}</span>
                  <span className="font-bold text-slate-900 dark:text-slate-50">
                    {showBloodTypes ? `${m.血型} 型` : '●●'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </ModalPortal>
  );
}
