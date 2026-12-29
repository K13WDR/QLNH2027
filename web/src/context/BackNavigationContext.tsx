import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';

type BackHandler = () => boolean | void; // 回傳 false 代表取消返回（例如未儲存表單按取消）

interface StackEntry {
  id: string;
  handler: BackHandler;
}

interface BackNavigationContextValue {
  pushOverlay: (id: string, handler: BackHandler) => void;
  popOverlay: (id: string) => void;
  pushTabHistory: () => void;
  setTabBackHandler: (handler: (() => boolean) | null) => void;
}

const BackNavigationContext = createContext<BackNavigationContextValue | null>(null);

/**
 * 統一管理 Android 硬體返回鍵與瀏覽器上一頁行為：
 * 優先順序：最上層燈箱／彈窗 → 上一個頁籤 → 交回系統離開 App
 */
export function BackNavigationProvider({ children }: { children: React.ReactNode }) {
  const stackRef = useRef<StackEntry[]>([]);
  const tabBackHandlerRef = useRef<(() => boolean) | null>(null);
  const ignoringPopRef = useRef(false);

  const pushOverlay = useCallback((id: string, handler: BackHandler) => {
    const existingIdx = stackRef.current.findIndex((e) => e.id === id);
    if (existingIdx !== -1) {
      stackRef.current[existingIdx].handler = handler;
      return;
    }
    stackRef.current.push({ id, handler });
    try {
      window.history.pushState({ wmOverlay: id }, '');
    } catch {
      // ignore
    }
  }, []);

  const popOverlay = useCallback((id: string) => {
    const idx = stackRef.current.findIndex((e) => e.id === id);
    if (idx === -1) return;
    stackRef.current.splice(idx, 1);
    // 若是因為使用者按 X 關閉（非 popstate），把對應的虛擬 history entry 退掉
    try {
      if (window.history.state && window.history.state.wmOverlay === id) {
        ignoringPopRef.current = true;
        window.history.back();
        window.setTimeout(() => {
          ignoringPopRef.current = false;
        }, 80);
      }
    } catch {
      // ignore
    }
  }, []);

  const pushTabHistory = useCallback(() => {
    try {
      window.history.pushState({ wmTab: Date.now() }, '');
    } catch {
      // ignore
    }
  }, []);

  const setTabBackHandler = useCallback((handler: (() => boolean) | null) => {
    tabBackHandlerRef.current = handler;
  }, []);

  useEffect(() => {
    const onPopState = () => {
      if (ignoringPopRef.current) {
        ignoringPopRef.current = false;
        return;
      }

      // 1. 優先關閉最上層的燈箱或彈窗
      if (stackRef.current.length > 0) {
        const top = stackRef.current[stackRef.current.length - 1];
        const allowClose = top.handler();
        if (allowClose === false) {
          // 使用者選擇留在未儲存表單中，補回一筆 history 狀態
          try {
            window.history.pushState({ wmOverlay: top.id }, '');
          } catch {
            // ignore
          }
        } else {
          stackRef.current = stackRef.current.filter((e) => e.id !== top.id);
        }
        return;
      }

      // 2. 否則嘗試回到上一個頁籤（並恢復原捲動位置）
      if (tabBackHandlerRef.current) {
        tabBackHandlerRef.current();
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return (
    <BackNavigationContext.Provider
      value={{ pushOverlay, popOverlay, pushTabHistory, setTabBackHandler }}
    >
      {children}
    </BackNavigationContext.Provider>
  );
}

export function useBackNavigation(): BackNavigationContextValue {
  const ctx = useContext(BackNavigationContext);
  if (!ctx) {
    return {
      pushOverlay: () => {},
      popOverlay: () => {},
      pushTabHistory: () => {},
      setTabBackHandler: () => {},
    };
  }
  return ctx;
}
