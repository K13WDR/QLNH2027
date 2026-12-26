/**
 * 將手機相簿／相機挑選的圖片於前端壓縮為輕量 JPEG Data URL：
 * - 自動縮放最大邊長並調整壓縮品質，確保字元數低於 Google 試算表單格 50,000 字元上限（目標 <= 42,000 字元）
 * - 完全離線儲存於 IndexedDB，無需 Google Drive 公開連結，iPhone Safari 絕不會遇到 403 破圖
 */
const MAX_DATA_URL_CHARS = 42000;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('無法讀取圖片檔案'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('不支援此圖片格式，請改選 JPG / PNG 照片'));
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function compressImageForSheet(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  sizeKB: number;
}> {
  const img = await loadImageFromFile(file);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  const attempts: Array<{ maxEdge: number; quality: number }> = [
    { maxEdge: 760, quality: 0.72 },
    { maxEdge: 680, quality: 0.62 },
    { maxEdge: 600, quality: 0.54 },
    { maxEdge: 520, quality: 0.46 },
    { maxEdge: 440, quality: 0.4 },
    { maxEdge: 360, quality: 0.35 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('瀏覽器不支援圖片壓縮');
  }

  let bestUrl = '';
  let finalW = origW;
  let finalH = origH;

  for (const { maxEdge, quality } of attempts) {
    const scale = Math.min(1, maxEdge / Math.max(origW, origH));
    finalW = Math.max(1, Math.round(origW * scale));
    finalH = Math.max(1, Math.round(origH * scale));
    canvas.width = finalW;
    canvas.height = finalH;

    // 填白底避免透明 PNG 轉 JPEG 變黑底
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, finalW, finalH);
    ctx.drawImage(img, 0, 0, finalW, finalH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    bestUrl = dataUrl;
    if (dataUrl.length <= MAX_DATA_URL_CHARS) {
      return {
        dataUrl,
        width: finalW,
        height: finalH,
        sizeKB: Math.round((dataUrl.length * 3) / 4 / 1024),
      };
    }
  }

  if (bestUrl.length > 48000) {
    throw new Error('圖片過大，無法壓縮至試算表單格上限內，請改用較小圖片或貼上圖片網址');
  }

  return {
    dataUrl: bestUrl,
    width: finalW,
    height: finalH,
    sizeKB: Math.round((bestUrl.length * 3) / 4 / 1024),
  };
}
