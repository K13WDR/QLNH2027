import { useState } from 'react';
import { Check, X } from 'lucide-react';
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
  const tripName = data.行程資訊[0]?.行程名稱 || '冬季登山';
  const isSwitchMode = Boolean(myMemberId && members.some((m) => m.人員ID === myMemberId));

  function handleConfirm(targetId: string) {
    const member = members.find((m) => m.人員ID === targetId);
    if (!member) return;
    setMyMemberId(member.人員ID, remember);
    showToast(
      remember
        ? `已以 ${member.姓名} 身分登入並記住於這支手機`
        : `已以 ${member.姓名} 身分登入`,
    );
  }

  return (
    <ModalPortal
      isOpen={needsIdentity}
      onClose={dismissIdentityPrompt}
      preventDismiss={!isSwitchMode}
    >
      <div className="ui-sheet flex flex-col">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="ui-sub truncate">{tripName}</div>
            <h2 className="mt-[2px] ui-title">
              {isSwitchMode ? '切換登入隊員' : '選擇你的名字'}
            </h2>
          </div>

          {isSwitchMode && (
            <button
              type="button"
              onClick={dismissIdentityPrompt}
              className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-slate-600 dark:text-slate-400"
              aria-label="關閉"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="mt-3 ui-body">
          選擇後會自動帶入你的個人裝備清單、記帳預設先付人和留言名稱。
        </p>

        {/* 隊員清單（單一卡片分隔線，不框中框） */}
        <div className="mt-3 flex-1 overflow-y-auto ui-card ui-divider">
          {members.map((m) => {
            const car = vehicles.find((v) => v.車輛ID === m.搭乘車輛ID);
            const palette = getCarPalette(car?.色系標籤);
            const isSelected = (selectedId || myMemberId) === m.人員ID;

            return (
              <button
                key={m.人員ID}
                type="button"
                onClick={() => setSelectedId(m.人員ID)}
                aria-pressed={isSelected}
                className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                  isSelected
                    ? 'bg-slate-100 dark:bg-slate-800'
                    : 'bg-white dark:bg-slate-900 active:bg-slate-50 dark:active:bg-slate-800/60'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: palette.swatchHex }}
                  />
                  <div className="min-w-0">
                    <div className="ui-item truncate">{m.姓名}</div>
                    <div className="mt-[2px] ui-sub truncate">
                      {[car ? `${car.色系標籤}車` : '未分車', m.角色備註]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-400 dark:text-slate-950'
                      : 'border-slate-400 dark:border-slate-500'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <label className="flex min-h-[48px] items-center justify-between gap-3 cursor-pointer select-none">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                在這支手機記住我
              </div>
              <div className="ui-sub">下次開啟直接登入，隨時可於上方切換</div>
            </div>
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-5 w-5 accent-slate-900 dark:accent-sky-400 shrink-0"
            />
          </label>

          <button
            type="button"
            disabled={!(selectedId || myMemberId)}
            onClick={() => handleConfirm(selectedId || myMemberId)}
            className="ui-btn-primary w-full"
          >
            確認進入
          </button>

          {!isSwitchMode && (
            <button
              type="button"
              onClick={dismissIdentityPrompt}
              className="ui-btn-text w-full text-slate-600 dark:text-slate-400"
            >
              名單還沒有我，先略過
            </button>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
