import { describe, expect, it } from 'vitest';
import { createMockData } from '../../constants/mockData';
import { buildPersonalTodoItems, getMemberSnowGearCheck } from '../todoSummary';
import { calculateMemberWeightBreakdown } from '../weight';

describe('skip-item weight and todo calculations', () => {
  it('excludes skipped personal gear from member carry weight', () => {
    const w = calculateMemberWeightBreakdown(
      'M01',
      [
        {
          紀錄ID: 'M01_P01',
          人員ID: 'M01',
          目錄ID: 'P01',
          主裝備: '冰爪',
          備用裝備: '束帶',
          已打包確認: true,
          備註: '',
          主裝備重量g: 900,
          備用裝備重量g: 50,
          不攜帶: false,
        },
        {
          紀錄ID: 'M01_P04',
          人員ID: 'M01',
          目錄ID: 'P04',
          主裝備: '簡易鏈爪',
          備用裝備: '',
          已打包確認: false,
          備註: '',
          主裝備重量g: 380,
          備用裝備重量g: 0,
          不攜帶: true,
        },
      ],
      [],
      [],
    );

    expect(w.primaryWeightG).toBe(900);
    expect(w.backupWeightG).toBe(50);
    expect(w.totalWeightG).toBe(950);
  });

  it('excludes skipped snow-required gear from unpacked count and generates accurate personal todos', () => {
    const data = createMockData();
    const before = getMemberSnowGearCheck('M01', data);

    // 標記一項未打包的雪季必備裝備為「不攜帶」
    const firstMissing = before.unpackedSnowItems[0];
    data.個人裝備填寫.push({
      紀錄ID: `M01_${firstMissing.目錄ID}`,
      人員ID: 'M01',
      目錄ID: firstMissing.目錄ID,
      主裝備: '',
      備用裝備: '',
      已打包確認: false,
      備註: '',
      不攜帶: true,
    });

    const after = getMemberSnowGearCheck('M01', data);
    expect(after.skippedSnowCount).toBe(before.skippedSnowCount + 1);
    expect(after.unpackedSnowItems.length).toBe(before.unpackedSnowItems.length - 1);
    expect(after.requiredSnowTotal).toBe(before.requiredSnowTotal - 1);

    const todos = buildPersonalTodoItems('M01', data);
    expect(todos.some((t) => t.id === 'personal-snow')).toBe(true);
  });
});
