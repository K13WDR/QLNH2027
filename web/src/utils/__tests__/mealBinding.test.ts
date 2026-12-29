import { describe, expect, it } from 'vitest';
import { resolveMealBagToggle } from '../mealBinding';

describe('meal and sleeping bag binding rules', () => {
  it('toggles independently when binding is disabled', () => {
    expect(resolveMealBagToggle({ 是否訂餐: false, 是否租睡袋: false }, '是否訂餐', false)).toEqual({
      patch: { 是否訂餐: true },
      cancelledBothFromBag: false,
    });
    expect(resolveMealBagToggle({ 是否訂餐: true, 是否租睡袋: true }, '是否訂餐', false)).toEqual({
      patch: { 是否訂餐: false },
      cancelledBothFromBag: false,
    });
  });

  it('turns on sleeping bag automatically when meal is checked while bound', () => {
    expect(resolveMealBagToggle({ 是否訂餐: false, 是否租睡袋: false }, '是否訂餐', true)).toEqual({
      patch: { 是否訂餐: true, 是否租睡袋: true },
      cancelledBothFromBag: false,
    });
  });

  it('turns off sleeping bag automatically when meal is unchecked while bound', () => {
    expect(resolveMealBagToggle({ 是否訂餐: true, 是否租睡袋: true }, '是否訂餐', true)).toEqual({
      patch: { 是否訂餐: false, 是否租睡袋: false },
      cancelledBothFromBag: false,
    });
  });

  it('turns off meal as well when sleeping bag is unchecked while meal is active and bound', () => {
    expect(resolveMealBagToggle({ 是否訂餐: true, 是否租睡袋: true }, '是否租睡袋', true)).toEqual({
      patch: { 是否訂餐: false, 是否租睡袋: false },
      cancelledBothFromBag: true,
    });
  });

  it('allows renting sleeping bag alone without ordering meal when bound', () => {
    expect(resolveMealBagToggle({ 是否訂餐: false, 是否租睡袋: false }, '是否租睡袋', true)).toEqual({
      patch: { 是否租睡袋: true },
      cancelledBothFromBag: false,
    });
  });
});
