import { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface InfoButtonProps {
  /** 說明面板標題（同時用於無障礙標籤） */
  title: string;
  /** 2–4 句白話說明文字 */
  description: string;
  /** 選擇性自訂無障礙標籤 */
  ariaLabel?: string;
}

/**
 * 全站共用 ⓘ 說明按鈕：
 * - 圖示 18px，實際可點擊範圍 48×48px，透過負邊距不撐高標題列
 * - 點擊後由底部開啟說明面板（支援點背景、Esc、安卓返回鍵關閉與安全區）
 * - 開啟時自動將焦點移入面板，關閉後焦點回到原按鈕
 */
export function InfoButton({ title, description, ariaLabel }: InfoButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      window.requestAnimationFrame(() => {
        panelRef.current?.focus();
      });
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel || `查看「${title}」說明`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="-my-3 -mx-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 active:bg-slate-200/70 dark:active:bg-slate-800 transition-colors"
      >
        <Info className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>

      <ModalPortal isOpen={open} onClose={() => setOpen(false)}>
        <div
          ref={panelRef}
          tabIndex={-1}
          aria-labelledby={titleId}
          className="ui-sheet focus:outline-none"
        >
          <h3 id={titleId} className="ui-title">
            {title}
          </h3>
          <p className="mt-3 ui-body">{description}</p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="ui-btn-primary w-full"
            >
              知道了
            </button>
          </div>
        </div>
      </ModalPortal>
    </>
  );
}
