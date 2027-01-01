import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackNavigation } from '../../context/BackNavigationContext';

let openModalCount = 0;
let lockedScrollY = 0;

interface VisualViewportRect {
  top: number;
  height: number;
}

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
 * - 徹底解決父容器 Tailwind space-y-* 造成固定遮罩頂端露出缺口的問題
 * - 針對 iPhone Safari 鍵盤彈出修正：追蹤 visualViewport.offsetTop 與 height，
 *   讓彈窗永遠貼齊鍵盤上方可視區域，不再下滑被 iOS 虛擬鍵盤擋住
 * - 使用 position: fixed 鎖定背景捲動（避免 iOS 橡皮筋捲動與視窗偏移）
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
  const contentWrapRef = useRef<HTMLDivElement | null>(null);
  const [vpRect, setVpRect] = useState<VisualViewportRect | null>(null);

  // 背景捲動鎖定（支援多層彈窗與 iOS Safari 防穿透）
  useEffect(() => {
    if (!isOpen) return;
    openModalCount += 1;
    if (openModalCount === 1) {
      lockedScrollY = window.scrollY;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${lockedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    }
    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        window.scrollTo(0, lockedScrollY);
      }
    };
  }, [isOpen]);

  // 追蹤 iOS / Android visualViewport：鍵盤彈出時即時貼齊可視區域上方，避免被鍵盤遮擋
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      setVpRect(null);
      return;
    }

    const syncViewport = () => {
      const vv = window.visualViewport;
      if (vv) {
        setVpRect({
          top: Math.max(0, Math.round(vv.offsetTop)),
          height: Math.max(200, Math.round(vv.height)),
        });
      } else {
        setVpRect({
          top: 0,
          height: window.innerHeight,
        });
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target;
      const wrap = contentWrapRef.current;
      if (
        !(target instanceof HTMLElement) ||
        !wrap ||
        !wrap.contains(target) ||
        (target.tagName !== 'INPUT' &&
          target.tagName !== 'TEXTAREA' &&
          target.tagName !== 'SELECT')
      ) {
        return;
      }

      // 等 iOS 鍵盤展開動畫完成後同步可視高度，再將該輸入框捲至彈窗內可見位置
      window.setTimeout(() => {
        syncViewport();
        try {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch {
          // ignore
        }
      }, 220);
    };

    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    document.addEventListener('focusin', handleFocusIn);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      document.removeEventListener('focusin', handleFocusIn);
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

  const backdropStyle: React.CSSProperties | undefined = vpRect
    ? {
        top: `${vpRect.top}px`,
        height: `${vpRect.height}px`,
        bottom: 'auto',
      }
    : undefined;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      style={backdropStyle}
      className={variant === 'lightbox' ? 'lightbox-backdrop' : 'modal-backdrop'}
      onClick={handleBackdropClick}
    >
      <div
        ref={contentWrapRef}
        className={variant === 'lightbox' ? 'contents' : 'w-full max-w-md max-h-full flex flex-col'}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
