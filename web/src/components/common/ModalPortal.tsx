import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBackNavigation } from '../../context/BackNavigationContext';

let openModalCount = 0;

interface ModalPortalProps {
  isOpen: boolean;
  onClose?: () => void;
  /** 若表單有未儲存異動，按返回鍵或遮罩關閉前會先要求確認 */
  isDirty?: boolean;
  /** 設為 true 表示不可透過點遮罩或返回鍵強制關閉（例：首次必輸通關密語） */
  preventDismiss?: boolean;
  /** 是否為全螢幕圖片燈箱（套用黑底遮罩） */
  variant?: 'sheet' | 'lightbox';
  children: React.ReactNode;
}

/**
 * 透過 React Portal 直接掛載於 document.body：
 * - 徹底解決父容器 Tailwind space-y-* 造成固定遮罩頂端露出 ~20px 缺口的問題
 * - 開啟時自動鎖定背景頁面捲動（支援巢狀彈窗）
 * - 自動串接 Android 返回鍵（含未儲存表單離開確認）與 ESC 鍵
 */
export function ModalPortal({
  isOpen,
  onClose,
  isDirty = false,
  preventDismiss = false,
  variant = 'sheet',
  children,
}: ModalPortalProps) {
  const overlayId = useId();
  const { pushOverlay, popOverlay } = useBackNavigation();
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 背景捲動鎖定（支援多層彈窗／燈箱計數）
  useEffect(() => {
    if (!isOpen) return;
    openModalCount += 1;
    if (openModalCount === 1) {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    }
    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
      }
    };
  }, [isOpen]);

  // 註冊 Android 返回鍵與鍵盤 ESC
  useEffect(() => {
    if (!isOpen) return;

    const attemptClose = (): boolean => {
      if (preventDismiss) return false;
      if (isDirtyRef.current) {
        const confirmed = window.confirm('表單尚有未儲存的修改，確定要放棄並關閉嗎？');
        if (!confirmed) return false;
      }
      onCloseRef.current?.();
      return true;
    };

    pushOverlay(overlayId, attemptClose);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        attemptClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      popOverlay(overlayId);
    };
  }, [isOpen, overlayId, preventDismiss, pushOverlay, popOverlay]);

  if (!isOpen || typeof document === 'undefined') return null;

  function handleBackdropClick() {
    if (preventDismiss) return;
    if (isDirty) {
      if (!window.confirm('表單尚有未儲存的修改，確定要放棄並關閉嗎？')) return;
    }
    onClose?.();
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className={variant === 'lightbox' ? 'lightbox-backdrop' : 'modal-backdrop'}
      onClick={handleBackdropClick}
    >
      <div
        className={variant === 'lightbox' ? 'contents' : 'w-full max-w-md'}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
