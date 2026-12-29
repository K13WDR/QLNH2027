import type { Member } from '../types/schema';

/**
 * 省略人名尾端括號職稱（例：「阿岳（領隊）」→「阿岳」）；
 * 若省略後與其他隊員同名，則保留該隊員的完整名稱以防混淆。
 */
export function buildShortNameMap(members: Member[]): Map<string, string> {
  const strippedList = members.map((m) => {
    const full = (m.姓名 || '').trim() || m.人員ID;
    const stripped = full.replace(/[（(][^）)]*[）)]$/, '').trim() || full;
    return { id: m.人員ID, full, stripped };
  });

  const counts = new Map<string, number>();
  for (const item of strippedList) {
    counts.set(item.stripped, (counts.get(item.stripped) || 0) + 1);
  }

  const result = new Map<string, string>();
  for (const item of strippedList) {
    const hasCollision = (counts.get(item.stripped) || 0) > 1;
    result.set(item.id, hasCollision ? item.full : item.stripped);
  }
  return result;
}
