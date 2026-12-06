/** images_json（JSON配列の文字列）から1枚目の画像URLを取り出す */
export function firstImage(value?: string): string | undefined {
  if (!value) return;
  try {
    const images: unknown = JSON.parse(value);
    if (Array.isArray(images) && typeof images[0] === 'string') return images[0];
  } catch { /* 壊れた画像データは呼び出し側の代替表示に任せる */ }
}
