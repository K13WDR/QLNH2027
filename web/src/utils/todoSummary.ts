import type { AllSheetsData, PersonalGearCatalogItem, TabKey } from '../types/schema';
import { calculateSettlement } from './settlement';

export interface PersonalTodoItem {
  id: string;
  label: string;
  detail: string;
  targetTab: TabKey;
  urgent?: boolean;
}

export interface MemberSnowGearCheck {
  unpackedSnowItems: PersonalGearCatalogItem[];
  skippedSnowCount: number;
  requiredSnowTotal: number;
}

/**
 * 計算單一隊員的雪季必備裝備缺漏（排除已標記「不攜帶」者），供「我的待辦」與「出發前檢查」共用
 */
export function getMemberSnowGearCheck(
  memberId: string,
  data: AllSheetsData,
): MemberSnowGearCheck {
  const snowCatalog = data.個人裝備目錄.filter((c) => c.雪季必備);
  if (!memberId) {
    return {
      unpackedSnowItems: snowCatalog,
      skippedSnowCount: 0,
      requiredSnowTotal: snowCatalog.length,
    };
  }

  const entryByCatalog = new Map(
    data.個人裝備填寫.filter((e) => e.人員ID === memberId).map((e) => [e.目錄ID, e]),
  );

  const unpackedSnowItems: PersonalGearCatalogItem[] = [];
  let skippedSnowCount = 0;

  for (const item of snowCatalog) {
    const entry = entryByCatalog.get(item.目錄ID);
    if (entry?.不攜帶) {
      skippedSnowCount += 1;
      continue;
    }
    if (!entry?.已打包確認) {
      unpackedSnowItems.push(item);
    }
  }

  return {
    unpackedSnowItems,
    skippedSnowCount,
    requiredSnowTotal: snowCatalog.length - skippedSnowCount,
  };
}

/**
 * 計算當前登入隊員的個人待辦清單（供「我的待辦」卡片使用）
 */
export function buildPersonalTodoItems(
  memberId: string,
  data: AllSheetsData,
): PersonalTodoItem[] {
  const me = data.人員.find((m) => m.人員ID === memberId);
  if (!me) return [];

  const todos: PersonalTodoItem[] = [];

  // 1. 個人手機與緊急聯絡人
  const missingContact: string[] = [];
  if (!me.手機?.trim()) missingContact.push('手機');
  if (!me.緊急聯絡人?.trim() || !me.緊急連絡人手機?.trim()) missingContact.push('緊急聯絡人');
  if (missingContact.length > 0) {
    todos.push({
      id: 'contact',
      label: `補齊個人${missingContact.join('與')}`,
      detail: '留守計畫與緊急救難需要',
      targetTab: 'trip',
      urgent: true,
    });
  }

  // 2. 未打包的雪季必備個人裝備（沿用 getMemberSnowGearCheck）
  const snowCheck = getMemberSnowGearCheck(memberId, data);
  if (snowCheck.unpackedSnowItems.length > 0) {
    todos.push({
      id: 'personal-snow',
      label: `雪季必備個裝還有 ${snowCheck.unpackedSnowItems.length} 項未打包`,
      detail: '沒要帶的品項可直接點「不帶」排除',
      targetTab: 'personal',
      urgent: true,
    });
  }

  // 3. 我負責的團體公裝（尚未標記帶出）
  const myPendingGroupGear = data.團體裝備.filter(
    (g) => g.裝備負責人ID === memberId && !g.已帶出,
  );
  if (myPendingGroupGear.length > 0) {
    todos.push({
      id: 'group-gear',
      label: `你負責的公裝有 ${myPendingGroupGear.length} 項待帶出`,
      detail: myPendingGroupGear
        .slice(0, 2)
        .map((g) => g.裝備項目)
        .join('、'),
      targetTab: 'group',
    });
  }

  // 4. 山莊訂餐與租睡袋尚未填寫表態
  const hasOrderRecord = data.訂餐租借.some((o) => o.人員ID === memberId);
  if (!hasOrderRecord) {
    todos.push({
      id: 'meals-order',
      label: '確認山莊訂餐與租睡袋需求',
      detail: '點進去選「要訂餐／餐食自理」或「租睡袋」',
      targetTab: 'meals',
    });
  }

  // 5. 我尚未付款的轉帳
  const settlement = calculateSettlement(
    data.人員,
    data.車輛,
    data.分帳明細,
    data.還款紀錄,
    data.訂餐租借,
  );
  const myUnpaidTransfers = settlement.transfers.filter((t) => t.fromMemberId === memberId);
  if (myUnpaidTransfers.length > 0) {
    const totalOwed = myUnpaidTransfers.reduce((sum, t) => sum + t.amount, 0);
    todos.push({
      id: 'split-unpaid',
      label: `尚有 ${myUnpaidTransfers.length} 筆轉帳未付（共 $${totalOwed.toLocaleString()}）`,
      detail: '下山後至分帳頁複製帳號並標記還款',
      targetTab: 'split',
    });
  }

  return todos;
}
