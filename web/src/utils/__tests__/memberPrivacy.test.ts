import { describe, expect, it } from 'vitest';
import { createMockData } from '../../constants/mockData';
import { applyOperationLocally } from '../../services/syncEngine';
import {
  canPerformLeaderAction,
  getEffectivePurgeDays,
  hasSensitiveMemberChanges,
  isValidFourDigitPin,
} from '../memberPrivacy';

describe('member PIN and privacy helpers', () => {
  it('validates 4-digit PIN format strictly', () => {
    expect(isValidFourDigitPin('1234')).toBe(true);
    expect(isValidFourDigitPin('0000')).toBe(true);
    expect(isValidFourDigitPin('123')).toBe(false);
    expect(isValidFourDigitPin('12345')).toBe(false);
    expect(isValidFourDigitPin('12ab')).toBe(false);
  });

  it('detects sensitive field edits while allowing non-sensitive car/role edits without PIN', () => {
    const data = createMockData();
    const m01 = data.人員[0];

    expect(
      hasSensitiveMemberChanges(m01, {
        ...m01,
        搭乘車輛ID: 'C02',
        角色備註: '主駕改副駕',
        綽號: '阿岳哥',
      }),
    ).toBe(false);

    expect(
      hasSensitiveMemberChanges(m01, {
        ...m01,
        手機: '0999-000-000',
      }),
    ).toBe(true);

    expect(
      hasSensitiveMemberChanges(m01, {
        ...m01,
        匯款帳號: '9999999999',
      }),
    ).toBe(true);

    expect(
      hasSensitiveMemberChanges(m01, {
        ...m01,
        血型同意分享: false,
      }),
    ).toBe(true);
  });

  it('enforces leader permission when 領隊ID is configured and allows everyone when unset', () => {
    const data = createMockData();
    const trip = data.行程資訊[0];

    expect(canPerformLeaderAction(trip, 'M01')).toBe(true);
    expect(canPerformLeaderAction(trip, 'M02')).toBe(false);
    expect(canPerformLeaderAction({ ...trip, 領隊ID: '' }, 'M02')).toBe(true);
    expect(getEffectivePurgeDays(trip)).toBe(30);
    expect(getEffectivePurgeDays({ ...trip, 個資清除天數: 0 })).toBe(0);
  });

  it('strips transient PIN fields from local state while updating 已設PIN optimistically', () => {
    const data = createMockData();
    const next = applyOperationLocally(data, {
      opId: 'op_pin_1',
      sheet: '人員',
      op: 'patch',
      keyValue: 'M01',
      data: {
        手機: '0912-345-678',
        _verifyPin: '1111',
        _newPin: '2027',
      },
      createdAt: Date.now(),
    });

    const updated = next.人員.find((m) => m.人員ID === 'M01') as unknown as Record<string, unknown>;
    expect(updated['已設PIN']).toBe(true);
    expect(updated['_verifyPin']).toBeUndefined();
    expect(updated['_newPin']).toBeUndefined();
    expect(updated['個人PIN雜湊']).toBeUndefined();

    const cleared = applyOperationLocally(next, {
      opId: 'op_pin_2',
      sheet: '人員',
      op: 'patch',
      keyValue: 'M01',
      data: {
        _verifyPin: '2027',
        _clearPin: true,
      },
      createdAt: Date.now(),
    });
    const afterClear = cleared.人員.find((m) => m.人員ID === 'M01');
    expect(afterClear?.已設PIN).toBe(false);
  });
});
