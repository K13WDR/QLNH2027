export interface MealBagState {
  是否訂餐?: boolean;
  是否租睡袋?: boolean;
}

export interface MealBagToggleResult {
  patch: {
    是否訂餐?: boolean;
    是否租睡袋?: boolean;
  };
  cancelledBothFromBag: boolean;
}

/**
 * 計算「訂餐／租睡袋」切換後的目標欄位異動（含「綁定訂餐與睡袋」規則）：
 * - 未綁定：兩者各自獨立切換
 * - 已綁定：
 *   - 切換「是否訂餐」為 true → 同時勾選「是否租睡袋」
 *   - 切換「是否訂餐」為 false → 一併取消「是否租睡袋」
 *   - 已訂餐狀態下取消「是否租睡袋」 → 一併取消「是否訂餐」
 *   - 未訂餐狀態下勾選「是否租睡袋」 → 允許單獨租睡袋
 */
export function resolveMealBagToggle(
  current: MealBagState | undefined,
  field: '是否訂餐' | '是否租睡袋',
  bindMealAndBag: boolean,
): MealBagToggleResult {
  const prevMeal = Boolean(current?.是否訂餐);
  const prevBag = Boolean(current?.是否租睡袋);
  const nextVal = field === '是否訂餐' ? !prevMeal : !prevBag;

  const patch: { 是否訂餐?: boolean; 是否租睡袋?: boolean } = { [field]: nextVal };
  let cancelledBothFromBag = false;

  if (bindMealAndBag) {
    if (field === '是否訂餐') {
      patch.是否租睡袋 = nextVal;
    } else if (field === '是否租睡袋' && !nextVal && prevMeal) {
      patch.是否訂餐 = false;
      cancelledBothFromBag = true;
    }
  }

  return { patch, cancelledBothFromBag };
}
