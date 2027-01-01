import { useState } from 'react';
import { Check, Mountain, UserCheck, X } from 'lucide-react';
import { getCarPalette } from '../../constants/colors';
import { useApp } from '../../context/AppContext';
import { ModalPortal } from '../common/ModalPortal';

export function IdentityPickerModal() {
  const {
    data,
    needsIdentity,
    myMemberId,
    rememberIdentity,
    setMyMemberId,
    dismissIdentityPrompt,
    showToast,
  } = useApp();

  const [remember, setRemember] = useState<boolean>(rememberIdentity);
  const [selectedId, setSelectedId] = useState<string>(myMemberId || '');

  const members = data.人員;
  const vehicles = data.車輛;
  const tripName = data.行程資訊[0]?.行程名稱 || '冬季登山裝備與分帳';
  const isSwitchMode = Boolean(myMemberId && members.some((m) => m.人員ID === myMemberId));

  function handleConfirm(targetId: string) {
    const member = members.find((m) => m.人員ID === targetId);
    if (!member) return;
    setMyMemberId(member.人員ID, remember);
    showToast(
      remember
        ? `歡迎 ${member.姓名}！已在此裝置記住您的身分`
        : `已以 ${member.姓名} 身分登入（僅本次工作階段）`,
    );
  }

  return (
    <ModalPortal
      isOpen={needsIdentity}
      onClose={dismissIdentityPrompt}
      preventDismiss={!isSwitchMode}
    >
      <div className="modal-sheet flex flex-col">
        {/* 頂部標題 */}
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900 dark:bg-sky-500 text-white dark:text-slate-950">
              <Mountain className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-sky-800 dark:text-sky-300 line-clamp-2">
                {tripName}
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {isSwitchMode ? '切換登入隊員身分' : '請選擇您的隊員身分'}
              </h2>
            </div>
          </div>

          {isSwitchMode && (
            <button
              type="button"
              onClick={dismissIdentityPrompt}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="關閉"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <p className="mt-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
          登入後會自動帶入您的個人裝備清單、記帳預設代付者與留言板發言身分。
        </p>

        {/* 隊員卡片清單 */}
        <div className="mt-3 flex-1 overflow-y-auto space-y-2.5 pr-0.5">
          {members.map((m) => {
            const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
            const palette = getCarPalette(car?.色系標籤);
            const isSelected = (selectedId || myMemberId) === m.人員ID;

            return (
              <button
                key={m.人員ID}
                type="button"
                onClick={() => setSelectedId(m.人員ID)}
                className={`w-full min-h-[60px] flex items-center justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-all active:scale-[0.98] ${
                  isSelected
                    ? `${palette.cardBg} border-slate-900 dark:border-sky-400 shadow-sm`
                    : `${palette.cardBg} ${palette.cardBorder} opacity-95 hover:opacity-100`
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-black text-white shadow-sm"
                    style={{ backgroundColor: palette.swatchHex }}
                  >
                    {car?.色系標籤 || '隊'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-base font-extrabold text-slate-900 dark:text-white break-words">
                        {m.姓名}
                      </span>
                      {m.綽號 && (
                        <span className="rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                          {m.綽號}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 line-clamp-2">
                      {[car ? car.車輛名稱 : '未分車', m.角色備註].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                </div>

                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                      : 'border-slate-500 dark:border-slate-400 bg-white/70 dark:bg-slate-900/50'
                  }`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* 記住登入身分選項 + 確認按鈕 */}
        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <label className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2.5 cursor-pointer select-none">
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                在這支手機記住我的登入身分
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                下次開啟手機網頁或 PWA 時直接登入，隨時可於上方切換
              </div>
            </div>
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-6 w-6 accent-sky-700 shrink-0"
            />
          </label>

          <button
            type="button"
            disabled={!(selectedId || myMemberId)}
            onClick={() => handleConfirm(selectedId || myMemberId)}
            className="btn-primary w-full"
          >
            <UserCheck className="h-5 w-5" />
            確認以所選身分進入
          </button>

          {!isSwitchMode && (
            <button
              type="button"
              onClick={dismissIdentityPrompt}
              className="w-full min-h-[48px] py-2 text-center text-sm font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            >
              名單還沒有我？先略過進入（稍後於「人車」新增）
            </button>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
