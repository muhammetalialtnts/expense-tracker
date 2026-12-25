import type { Translation } from '@/i18n/types'

const en = {
  title: 'Product prices',
  description: 'Follow what a product costs in an online shop.',
  supported: (shops: string) =>
    `Shops: ${shops}. Prices are read from the shop’s page when you open this page, at most once an hour.`,
  loading: 'Loading products',
  loadFailed: 'Could not load your products.',
  listLabel: 'Products',
  refreshing: 'Checking the latest prices…',
  refreshFailed: 'The latest prices could not be checked. You see the last ones we read.',
  addedToast: 'Product added.',
  deletedToast: 'Product deleted.',
  form: {
    label: 'Product link',
    hint: 'Open the product in the shop and copy its address here.',
    submit: 'Add product',
    adding: 'Reading the price…',
    required: 'Paste a product link.',
    errors: {
      unsupported: (shops: string) =>
        `This isn’t a product page we can read. Shops that work: ${shops}.`,
      unreadable: 'The shop didn’t give us a price. Check the link or try again later.',
      alreadyTracked: 'This product is already on your list.',
      tooMany: 'Your list is full. Delete a product first.',
    },
  },
  empty: {
    title: 'No products yet',
    description: 'Paste the link of a product above and we’ll keep an eye on its price.',
  },
  card: {
    open: (name: string) => `${name} (opens the shop in a new tab)`,
    cheaper: (amount: string) => `${amount} cheaper than when you added it`,
    dearer: (amount: string) => `${amount} more than when you added it`,
    same: 'Same price as when you added it',
    lowest: (amount: string) => `Lowest seen: ${amount}`,
    checked: (time: string) => `Checked ${time}`,
    unreadable: (time: string) =>
      `We couldn’t read the price on ${time}. This is the last one we know.`,
    outOfStock: 'Out of stock',
    remove: (name: string) => `Delete ${name}`,
  },
  remove: {
    title: 'Stop following this product?',
    description: (name: string) => `${name} and its lowest price are deleted from your list.`,
  },
}

const tr: Translation<typeof en> = {
  title: 'Ürün fiyatları',
  description: 'Bir ürünün internet mağazasındaki fiyatını takip et.',
  supported: (shops) =>
    `Mağazalar: ${shops}. Fiyatlar bu sayfayı açtığında, en fazla saatte bir, mağazanın sayfasından okunur.`,
  loading: 'Ürünler yükleniyor',
  loadFailed: 'Ürünlerin yüklenemedi.',
  listLabel: 'Ürünler',
  refreshing: 'Son fiyatlara bakılıyor…',
  refreshFailed: 'Son fiyatlara bakılamadı. En son okuduğumuz fiyatları görüyorsun.',
  addedToast: 'Ürün eklendi.',
  deletedToast: 'Ürün silindi.',
  form: {
    label: 'Ürün linki',
    hint: 'Ürünü mağazada aç, adresini kopyalayıp buraya yapıştır.',
    submit: 'Ürün ekle',
    adding: 'Fiyat okunuyor…',
    required: 'Bir ürün linki yapıştır.',
    errors: {
      unsupported: (shops) =>
        `Bu, okuyabildiğimiz bir ürün sayfası değil. Çalışan mağazalar: ${shops}.`,
      unreadable: 'Mağazadan fiyat alınamadı. Linki kontrol et ya da daha sonra tekrar dene.',
      alreadyTracked: 'Bu ürün zaten listende.',
      tooMany: 'Listen dolu. Önce bir ürün sil.',
    },
  },
  empty: {
    title: 'Henüz ürün yok',
    description: 'Yukarıya bir ürün linki yapıştır, fiyatını senin için takip edelim.',
  },
  card: {
    open: (name) => `${name} (mağazayı yeni sekmede açar)`,
    cheaper: (amount) => `Eklediğinden beri ${amount} ucuzladı`,
    dearer: (amount) => `Eklediğinden beri ${amount} pahalandı`,
    same: 'Eklediğindeki fiyatla aynı',
    lowest: (amount) => `Gördüğümüz en düşük: ${amount}`,
    checked: (time) => `Son bakış: ${time}`,
    unreadable: (time) => `Fiyat okunamadı (${time}). Bu, bildiğimiz son fiyat.`,
    outOfStock: 'Stokta yok',
    remove: (name) => `Sil: ${name}`,
  },
  remove: {
    title: 'Bu ürünün takibi bırakılsın mı?',
    description: (name) => `${name} ve gördüğümüz en düşük fiyatı listenden silinir.`,
  },
}

export const productsMessages = { en, tr }
