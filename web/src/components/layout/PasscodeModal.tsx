import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  KeyRound,
  Link2,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ModalPortal } from '../common/ModalPortal';

interface PasscodeModalProps {
  isOpen: boolean;
  forceRequired?: boolean;
  onClose: () => void;
}

export function PasscodeModal({ isOpen, forceRequired = false, onClose }: PasscodeModalProps) {
  const {
    data,
    gasUrl,
    passcode,
    isMockMode,
    syncQueue,
    syncError,
    tripProfiles,
    configureBackend,
    switchTripProfile,
    removeTripProfile,
    switchToMockMode,
    resetMockData,
    logoutAndClearAllLocalData,
  } = useApp();

  const [profileNameInput, setProfileNameInput] = useState('');
  const [urlInput, setUrlInput] = useState(gasUrl);
  const [codeInput, setCodeInput] = useState(passcode);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setUrlInput(gasUrl);
      setCodeInput(passcode);
      const matched = tripProfiles.find((p) => p.gasUrl === gasUrl);
      setProfileNameInput(matched?.name || data.行程資訊[0]?.行程名稱 || '');
      setLocalError(null);
    }
  }, [isOpen, gasUrl, passcode, tripProfiles, data.行程資訊]);

  const isDirty = urlInput.trim() !== gasUrl || codeInput.trim() !== passcode;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedUrl = urlInput.trim();
    const trimmedCode = codeInput.trim();

    if (trimmedUrl && !trimmedCode) {
      setLocalError('連接 Google Apps Script 時請輸入通關密語');
      return;
    }

    setSubmitting(true);
    setLocalError(null);
    const ok = await configureBackend(trimmedUrl, trimmedCode, profileNameInput);
    setSubmitting(false);

    if (ok) {
      onClose();
    } else {
      setLocalError('連線或驗證失敗，請確認 GAS 網址與通關密語是否正確');
    }
  }

  async function handleClearAll() {
    if (syncQueue.length > 0) {
      const ok = window.confirm(
        `⚠ 目前還有 ${syncQueue.length} 筆離線資料尚未同步！強制清除將會遺失這些未送出的變更，確定仍要登出並清除本機快取嗎？`,
      );
      if (!ok) return;
    } else {
      const ok = window.confirm(
        '確定要登出並清除此手機上的所有行程資料、隊員資料快取與通關密語嗎？（Google 試算表雲端資料不會受影響）',
      );
      if (!ok) return;
    }
    const alsoClearProfiles =
      tripProfiles.length > 0
        ? window.confirm('是否連同「已儲存的多行程書籤」也一併清除？（按「取消」可保留書籤方便下次登入）')
        : false;
    await logoutAndClearAllLocalData(alsoClearProfiles);
    onClose();
  }

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      isDirty={isDirty}
      preventDismiss={forceRequired}
    >
      <div className="modal-sheet">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-5 w-5 shrink-0 text-sky-700 dark:text-sky-400" />
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {forceRequired ? '請輸入隊伍通關密語' : '後端連線、多行程與隱私設定'}
            </h2>
          </div>
          {!forceRequired && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* 多趟行程書籤切換 */}
        {tripProfiles.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-300">
              <Bookmark className="h-4 w-4 text-sky-700 dark:text-sky-400" />
              <span>已儲存的行程書籤（點擊一鍵切換）</span>
            </div>
            <div className="space-y-2">
              {tripProfiles.map((prof) => {
                const isCurrent = prof.gasUrl === gasUrl;
                return (
                  <div
                    key={prof.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 ${
                      isCurrent
                        ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={async () => {
                        setSubmitting(true);
                        const ok = await switchTripProfile(prof);
                        setSubmitting(false);
                        if (ok) onClose();
                      }}
                      className="flex min-h-[48px] min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {isCurrent && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white line-clamp-2">
                          {prof.name}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {prof.gasUrl}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTripProfile(prof.id)}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-rose-700"
                      aria-label={`移除書籤 ${prof.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {!forceRequired && (
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
                <Tag className="h-4 w-4" />
                行程書籤名稱（選填）
              </label>
              <input
                type="text"
                value={profileNameInput}
                onChange={(e) => setProfileNameInput(e.target.value)}
                placeholder="例：2027 奇萊南華雪季"
                className="input-field text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
              <Link2 className="h-4 w-4" />
              GAS 網頁應用程式網址（Web App URL）
            </label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="input-field text-sm"
            />
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              留空將維持「展示模式（Mock Data）」，可免後端體驗完整功能與離線快取。
            </p>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
              <KeyRound className="h-4 w-4" />
              隊伍通關密語（PASSCODE）
            </label>
            <input
              type="password"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="輸入與 GAS 指令碼屬性相同的通關密語"
              className="input-field"
              autoComplete="current-password"
            />
          </div>

          {(localError || syncError) && (
            <div className="rounded-xl border-2 border-rose-400 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/60 px-3 py-2.5 text-sm font-bold text-rose-800 dark:text-rose-200">
              {localError || syncError}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? '驗證並連線中...' : urlInput.trim() ? '儲存並連線試算表' : '儲存設定'}
          </button>
        </form>

        {/* 下山隱私清除與展示工具 */}
        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            隱私安全與展示工具
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-rose-400 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm font-extrabold text-rose-800 dark:text-rose-200 active:scale-[0.98]"
            >
              <LogOut className="h-4 w-4" />
              下山登出並清除本機所有快取與個資
            </button>

            {!isMockMode ? (
              <button
                type="button"
                onClick={async () => {
                  const switched = await switchToMockMode();
                  if (switched) onClose();
                }}
                className="btn-secondary text-sm"
              >
                切換回內建展示模式
                {syncQueue.length > 0 ? `（尚有 ${syncQueue.length} 筆未同步）` : ''}
              </button>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await resetMockData();
                  onClose();
                }}
                className="btn-secondary text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                重置內建 Mock 範例資料
              </button>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
