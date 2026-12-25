/** Names of the shops in the backend's `products/shops.py`. */
const SHOP_NAMES: Record<string, string> = {
  trendyol: 'Trendyol',
  itopya: 'İtopya',
  mediamarkt: 'MediaMarkt',
  vatan: 'Vatan Bilgisayar',
}

export const SHOP_LIST = Object.values(SHOP_NAMES).join(', ')

export function shopName(key: string): string {
  return SHOP_NAMES[key] ?? key
}
