import { useEffect, useState } from 'react';

/**
 * 偵測手機虛擬鍵盤是否彈出，並同步 --vvh CSS 變數供彈窗與表單高度自適應，
 * 避免鍵盤彈出時底部導覽列擋住輸入欄位與儲存鍵。
 */
export function useKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateViewport = () => {
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty('--vvh', `${Math.round(height)}px`);

      const heightDiff = window.innerHeight - height;
      const active = document.activeElement;
      const isInputFocused =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT');

      const opened = heightDiff > 130 || (isInputFocused && height < 520);
      setKeyboardOpen(opened);
    };

    const handleFocusIn = (e: FocusEvent) => {
      updateViewport();
      const target = e.target;
      // 彈窗內部的輸入框已由 ModalPortal 專屬處理，避免雙重 scrollIntoView 造成 iOS 偏移
      if (target instanceof HTMLElement && target.closest('[role="dialog"]')) {
        return;
      }
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        window.setTimeout(() => {
          try {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } catch {
            // ignore
          }
        }, 180);
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(updateViewport, 120);
    };

    updateViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  return keyboardOpen;
}
