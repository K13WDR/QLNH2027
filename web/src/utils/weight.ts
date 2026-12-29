import type { GroupGear, MealPlanItem, Member, PersonalGearEntry } from '../types/schema';

export interface MemberWeightBreakdown {
  memberId: string;
  primaryWeightG: number;
  backupWeightG: number;
  groupWeightG: number;
  mealWeightG: number;
  totalWeightG: number;
  groupGearCount: number;
  mealCount: number;
}

/**
 * 統一計算每位隊員的總背負重量（個裝頁與公裝頁共用，確保數值 100% 一致）：
 * 總負重 = 主裝備 + 備用裝備 + 負責公裝 + 負責攜帶餐食食材
 */
export function calculateMemberWeightBreakdown(
  memberId: string,
  personalEntries: PersonalGearEntry[],
  groupGear: GroupGear[],
  mealPlans: MealPlanItem[],
): MemberWeightBreakdown {
  let primaryWeightG = 0;
  let backupWeightG = 0;
  for (const pe of personalEntries) {
    if (pe.人員ID === memberId && !pe.不攜帶) {
      primaryWeightG += Math.max(0, Number(pe.主裝備重量g) || 0);
      backupWeightG += Math.max(0, Number(pe.備用裝備重量g) || 0);
    }
  }

  let groupWeightG = 0;
  let groupGearCount = 0;
  for (const g of groupGear) {
    if (g.裝備負責人ID === memberId) {
      groupGearCount += 1;
      groupWeightG +=
        Math.max(0, Number(g.單件重量g) || 0) * Math.max(1, Number(g.需求數量) || 1);
    }
  }

  let mealWeightG = 0;
  let mealCount = 0;
  for (const mp of mealPlans) {
    if (mp.採買攜帶人ID === memberId) {
      const w = Math.max(0, Number(mp.預估重量g) || 0);
      if (w > 0) mealCount += 1;
      mealWeightG += w;
    }
  }

  return {
    memberId,
    primaryWeightG,
    backupWeightG,
    groupWeightG,
    mealWeightG,
    totalWeightG: primaryWeightG + backupWeightG + groupWeightG + mealWeightG,
    groupGearCount,
    mealCount,
  };
}

export function calculateAllMembersWeights(
  members: Member[],
  personalEntries: PersonalGearEntry[],
  groupGear: GroupGear[],
  mealPlans: MealPlanItem[],
): { list: Array<MemberWeightBreakdown & { member: Member }>; maxWeightG: number } {
  const list = members.map((member) => ({
    member,
    ...calculateMemberWeightBreakdown(member.人員ID, personalEntries, groupGear, mealPlans),
  }));
  const maxWeightG = Math.max(1, ...list.map((x) => x.totalWeightG));
  return { list, maxWeightG };
}
