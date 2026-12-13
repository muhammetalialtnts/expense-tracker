"""Short texts about using the app, offered by the search. Keep both languages the same, in the
same order, and true to what the app really does."""

from dataclasses import dataclass

from app.domain.localization import Language


@dataclass(frozen=True)
class HelpArticle:
    title: str
    text: str


_EN = (
    HelpArticle(
        "Add an account",
        "Open Accounts and add your bank account, card or cash. Give it a currency and the "
        "balance it starts with. Every expense and income belongs to an account.",
    ),
    HelpArticle(
        "Add an expense or income",
        "Open Transactions and choose New transaction. Pick expense or income, the account, "
        "the amount and the date. A category is how it shows up in charts and budgets.",
    ),
    HelpArticle(
        "Move money between your accounts",
        "Open Transactions, choose New transaction and then Transfer. Pick the two accounts. "
        "A transfer is neither an expense nor an income.",
    ),
    HelpArticle(
        "Attach a receipt",
        "Edit a transaction to attach photos (JPEG, PNG, WebP) or PDF files of at most 10 MB "
        "each. Only you can open them.",
    ),
    HelpArticle(
        "Use tags",
        "Type a tag in the transaction form to create it. You can filter the Transactions "
        "page by tag. Manage tags, on the same page, renames or deletes them; your "
        "transactions stay.",
    ),
    HelpArticle(
        "Set a budget",
        "Open Budgets and give a category a limit for the month. A budget can repeat every "
        "month and carry over what is left. You get a notification when it runs low or over.",
    ),
    HelpArticle(
        "Keep track of subscriptions",
        "Open Subscriptions to see what they cost per month and year. You can pick a known "
        "service from the list. The app tells you before a renewal and when a listed price "
        "changes.",
    ),
    HelpArticle(
        "Payments that repeat",
        "Open Recurring to add rent, bills or a salary that comes back every week, month or "
        "year. The app can add the transaction by itself on the day, or remind you.",
    ),
    HelpArticle(
        "Save for a goal",
        "Open Savings goals, give a goal an amount and, if you like, a date. Write down what "
        "you put in or take out. This does not change your account balances.",
    ),
    HelpArticle(
        "Share expenses with your household",
        "Open Household, create one and invite people with a link. Then split an expense in "
        "the transaction form. The page shows who owes whom. Settle up records a payment in the "
        "account you choose. Others see only what is split with them.",
    ),
    HelpArticle(
        "See everything in one currency",
        "Reports and the dashboard can convert all amounts into your default currency with "
        "the daily rates of the central bank of Türkiye. Your saved amounts never change.",
    ),
    HelpArticle(
        "Download your transactions",
        "Open Reports, choose the dates and use Download CSV. The file opens in Excel and "
        "other spreadsheet apps.",
    ),
    HelpArticle(
        "Change language, currency or password",
        "Open Settings. There you can change the language, your default currency, time zone "
        "and password, turn AI features on or off, or delete your account.",
    ),
)

_TR = (
    HelpArticle(
        "Hesap ekleme",
        "Hesaplar sayfasını aç ve banka hesabını, kartını ya da nakdini ekle. Para birimini "
        "ve başlangıç bakiyesini yaz. Her gider ve gelir bir hesaba aittir.",
    ),
    HelpArticle(
        "Gider ya da gelir ekleme",
        "İşlemler sayfasını aç ve yeni işlem ekle. Gider ya da geliri, hesabı, tutarı ve "
        "tarihi seç. Grafiklerde ve bütçelerde seçtiğin kategoriyle görünür.",
    ),
    HelpArticle(
        "Hesapların arasında para aktarma",
        "İşlemler sayfasında yeni işlem ekle ve Transfer'i seç. Sonra iki hesabı seç. "
        "Transfer, gider ya da gelir sayılmaz.",
    ),
    HelpArticle(
        "Fiş ekleme",
        "Bir işlemi düzenlerken fotoğraf (JPEG, PNG, WebP) ya da PDF ekleyebilirsin. Her "
        "dosya en fazla 10 MB olabilir. Dosyaları yalnızca sen açabilirsin.",
    ),
    HelpArticle(
        "Etiket kullanma",
        "İşlem formunda yeni bir etiket yazarak oluşturabilirsin. İşlemler sayfasını etikete "
        "göre filtreleyebilirsin. Etiketleri aynı sayfadan yeniden adlandırabilir ya da "
        "silebilirsin; işlemlerin silinmez.",
    ),
    HelpArticle(
        "Bütçe belirleme",
        "Bütçeler sayfasını aç ve bir kategoriye aylık sınır koy. Bütçe her ay "
        "tekrarlanabilir ve kalan para sonraki aya aktarılabilir. Sınıra yaklaşınca ya da "
        "aşınca bildirim gelir.",
    ),
    HelpArticle(
        "Abonelikleri takip etme",
        "Abonelikler sayfasında aylık ve yıllık toplam tutarı görürsün. Bilinen bir servisi "
        "listeden seçebilirsin. Yenilenmeden önce ve listedeki fiyat değişince haber verilir.",
    ),
    HelpArticle(
        "Tekrarlayan ödemeler",
        "Düzenli ödemeler sayfasına her hafta, ay ya da yıl tekrarlanan kira, fatura veya "
        "maaşı ekle. Uygulama günü gelince işlemi kendisi ekleyebilir ya da sana hatırlatır.",
    ),
    HelpArticle(
        "Bir hedef için para biriktirme",
        "Birikim hedefleri sayfasında bir tutar ve istersen tarih belirle. Koyduğun ve "
        "aldığın parayı yaz. Bu, hesap bakiyelerini değiştirmez.",
    ),
    HelpArticle(
        "Evdekilerle masraf paylaşma",
        "Ev sayfasında bir ev oluştur ve kişileri linkle davet et. Sonra işlem formunda "
        "masrafı böl. Sayfada kimin kime borçlu olduğu görünür. Hesaplaş düğmesi ödemeyi seçtiğin "
        "hesaba kaydeder. Diğerleri yalnızca onlarla bölünenleri görür.",
    ),
    HelpArticle(
        "Her şeyi tek para biriminde görme",
        "Raporlar ve ana sayfa, tutarları Merkez Bankası'nın günlük kurlarıyla varsayılan "
        "para birimine çevirebilir. Kayıtlı tutarların değişmez.",
    ),
    HelpArticle(
        "İşlemleri indirme",
        "Raporlar sayfasında tarihleri seç ve CSV dosyasını indir. Dosya Excel'de ve benzer "
        "uygulamalarda açılır.",
    ),
    HelpArticle(
        "Dil, para birimi ya da şifre değiştirme",
        "Ayarlar sayfasını aç. Dili, varsayılan para birimini, saat dilimini ve şifreni "
        "değiştirebilir, yapay zekâ özelliklerini açıp kapatabilir ya da hesabını "
        "silebilirsin.",
    ),
)

HELP_ARTICLES: dict[Language, tuple[HelpArticle, ...]] = {Language.EN: _EN, Language.TR: _TR}
