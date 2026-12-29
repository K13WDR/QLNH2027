import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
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
      setLocalError('請輸入通關密語');
      return;
    }

    setSubmitting(true);
    setLocalError(null);
    const ok = await configureBackend(trimmedUrl, trimmedCode, profileNameInput);
    setSubmitting(false);

    if (ok) {
      onClose();
    } else {
      setLocalError('連線或驗證失敗，請確認網址與通關密語是否正確');
    }
  }

  async function handleClearAll() {
    if (syncQueue.length > 0) {
      const ok = window.confirm(
        `目前還有 ${syncQueue.length} 筆尚未同步的變更，登出會清除這些資料，確定仍要繼續嗎？`,
      );
      if (!ok) return;
    } else {
      const ok = window.confirm(
        '確定要登出並清除這支手機上的行程快取與密語嗎？（雲端試算表資料不會受影響）',
      );
      if (!ok) return;
    }
    const alsoClearProfiles =
      tripProfiles.length > 0
        ? window.confirm('要連同已儲存的行程書籤一起清除嗎？（按「取消」可保留書籤）')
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
      <div className="ui-sheet">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="ui-title">
            {forceRequired ? '輸入隊伍通關密語' : '連線與隱私設定'}
          </h2>
          {!forceRequired && (
            <button
              type="button"
              onClick={onClose}
              className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 已儲存的行程書籤 */}
        {tripProfiles.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="ui-label">已儲存的行程</div>
            <div className="ui-card ui-divider">
              {tripProfiles.map((prof) => {
                const isCurrent = prof.gasUrl === gasUrl;
                return (
                  <div
                    key={prof.id}
                    className={`flex items-center justify-between gap-2 px-3 py-1 ${
                      isCurrent ? 'bg-slate-50 dark:bg-slate-800/60' : ''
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
                      className="flex min-h-[48px] min-w-0 flex-1 flex-col justify-center text-left py-1"
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                        {prof.name}
                        {isCurrent ? '（目前使用）' : ''}
                      </span>
                      <span className="ui-sub truncate">{prof.gasUrl}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTripProfile(prof.id)}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-rose-700 dark:text-rose-400"
                      aria-label={`移除書籤 ${prof.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {!forceRequired && (
            <div>
              <label className="ui-label mb-1">行程名稱（書籤用，選填）</label>
              <input
                type="text"
                value={profileNameInput}
                onChange={(e) => setProfileNameInput(e.target.value)}
                placeholder="例如：2027 奇萊南華"
                className="ui-input"
              />
            </div>
          )}

          <div>
            <label className="ui-label mb-1">試算表同步網址（GAS Web App URL）</label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="ui-input"
            />
            <p className="mt-1 ui-sub">留空會使用內建展示資料。</p>
          </div>

          <div>
            <label className="ui-label mb-1">隊伍通關密語</label>
            <input
              type="password"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="輸入隊伍密語"
              className="ui-input"
              autoComplete="current-password"
            />
          </div>

          {(localError || syncError) && (
            <p
              role="alert"
              className="rounded-xl border-2 border-rose-500 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/50 p-3 text-sm font-semibold text-rose-800 dark:text-rose-200"
            >
              {localError || syncError}
            </p>
          )}

          <button type="submit" disabled={submitting} className="ui-btn-primary w-full">
            {submitting ? '連線中...' : urlInput.trim() ? '儲存並連線' : '儲存'}
          </button>
        </form>

        {/* 下山登出與展示模式 */}
        <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
          {!isMockMode ? (
            <button
              type="button"
              onClick={async () => {
                const switched = await switchToMockMode();
                if (switched) onClose();
              }}
              className="ui-btn-secondary w-full"
            >
              切換回展示模式
              {syncQueue.length > 0 ? `（${syncQueue.length} 筆尚未同步）` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await resetMockData();
                onClose();
              }}
              className="ui-btn-secondary w-full"
            >
              重設展示資料
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleClearAll()}
            className="ui-btn-danger-text w-full"
          >
            下山登出並清除本機資料
          </button>
        </div>
      </div>
    </ModalPortal>
  );
}
