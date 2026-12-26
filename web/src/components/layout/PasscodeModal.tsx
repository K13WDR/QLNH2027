import React, { useEffect, useState } from 'react';
import { KeyRound, Link2, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface PasscodeModalProps {
  isOpen: boolean;
  forceRequired?: boolean;
  onClose: () => void;
}

export function PasscodeModal({ isOpen, forceRequired = false, onClose }: PasscodeModalProps) {
  const {
    gasUrl,
    passcode,
    isMockMode,
    syncError,
    configureBackend,
    switchToMockMode,
    resetMockData,
  } = useApp();

  const [urlInput, setUrlInput] = useState(gasUrl);
  const [codeInput, setCodeInput] = useState(passcode);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setUrlInput(gasUrl);
      setCodeInput(passcode);
      setLocalError(null);
    }
  }, [isOpen, gasUrl, passcode]);

  if (!isOpen) return null;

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
    const ok = await configureBackend(trimmedUrl, trimmedCode);
    setSubmitting(false);

    if (ok) {
      onClose();
    } else {
      setLocalError('連線或驗證失敗，請確認 GAS 網址與通關密語是否正確');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {forceRequired ? '請輸入隊伍通關密語' : '後端連線與離線設定'}
            </h2>
          </div>
          {!forceRequired && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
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
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              留空將維持「展示模式（Mock Data）」，可免後端體驗完整功能與離線快取。
            </p>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
              <KeyRound className="h-4 w-4" />
              隊伍通關密語（PASSCODE）
            </label>
            <input
              type="password"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="輸入與 GAS 設定相同的通關密語"
              className="input-field"
              autoComplete="current-password"
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              驗證成功後會記住於本機瀏覽器，下次離線開啟免重輸。
            </p>
          </div>

          {(localError || syncError) && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/60 px-3 py-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
              {localError || syncError}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? '驗證並連線中...' : urlInput.trim() ? '儲存並連線試算表' : '儲存設定'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            展示／測試工具
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {!isMockMode && (
              <button
                type="button"
                onClick={async () => {
                  await switchToMockMode();
                  onClose();
                }}
                className="btn-secondary text-xs"
              >
                切換回內建展示模式
              </button>
            )}
            {isMockMode && (
              <button
                type="button"
                onClick={async () => {
                  await resetMockData();
                  onClose();
                }}
                className="btn-secondary text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重置內建 Mock 範例資料
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
