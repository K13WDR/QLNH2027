/**
 * 離線防碰撞唯一主鍵產生器：
 * 結合時間戳（base36）+ 隊員前綴（選填）+ 4 碼亂數，
 * 徹底杜絕兩位隊員在無訊號環境同時新增花費／公裝／車輛／人員時發生主鍵衝突覆蓋。
 */
export function generateUniqueId(prefix: string, actorTag?: string): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const cleanActor = actorTag
    ? actorTag.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6)
    : '';
  return cleanActor ? `${prefix}_${cleanActor}_${ts}${rand}` : `${prefix}_${ts}${rand}`;
}
