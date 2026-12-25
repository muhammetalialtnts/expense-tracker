"""Notifications in words, for emails. In the app the frontend writes them
(`features/notifications/messages.ts`): keep the two alike."""

from app.domain.display_format import display_date, display_money, display_month
from app.domain.localization import Language, LocalizedName
from app.models import Notification
from app.models import NotificationKind as Kind

_TITLES = {
    Kind.BUDGET_ALMOST_USED: LocalizedName(
        en="Budget almost used: {subject}", tr="Bütçe dolmak üzere: {subject}"
    ),
    Kind.BUDGET_LIMIT_REACHED: LocalizedName(
        en="Budget limit reached: {subject}", tr="Bütçe sınırındasın: {subject}"
    ),
    Kind.BUDGET_EXCEEDED: LocalizedName(
        en="Budget exceeded: {subject}", tr="Bütçe aşıldı: {subject}"
    ),
    Kind.PAYMENT_DUE: LocalizedName(en="Payment due: {subject}", tr="Ödeme günü geldi: {subject}"),
    Kind.PAYMENT_POSTED: LocalizedName(
        en="Payment added: {subject}", tr="Ödeme kaydedildi: {subject}"
    ),
    Kind.SUBSCRIPTION_SUMMARY: LocalizedName(
        en="Your subscriptions in {month}", tr="Abonelik özetin: {month}"
    ),
    Kind.SUBSCRIPTION_RENEWAL: LocalizedName(
        en="Renews soon: {subject}", tr="Abonelik yenileniyor: {subject}"
    ),
    Kind.PRICE_CHANGED: LocalizedName(
        en="Check the price: {subject}", tr="Fiyatı kontrol et: {subject}"
    ),
    Kind.HOUSEHOLD_PAYMENT_RECEIVED: LocalizedName(
        en="{person} paid you {amount}", tr="{person} sana ödeme yaptı: {amount}"
    ),
    Kind.HOUSEHOLD_PAYMENT_SENT: LocalizedName(
        en="{person} says you paid them {amount}",
        tr="{person}, ödeme yaptığını kaydetti: {amount}",
    ),
    Kind.HOUSEHOLD_EXPENSE_SHARED: LocalizedName(
        en="{person} split an expense with you: {subject}",
        tr="{person} seninle bir masrafı böldü: {subject}",
    ),
    Kind.HOUSEHOLD_MEMBER_JOINED: LocalizedName(
        en="{person} joined your household", tr="{person} evine katıldı"
    ),
    Kind.PRODUCT_PRICE_DROPPED: LocalizedName(
        en="Cheaper now: {subject}", tr="Fiyatı düştü: {subject}"
    ),
}

_BODIES = {
    Kind.BUDGET_ALMOST_USED: LocalizedName(
        en="You have spent {amount} of your {limit} limit for {month}.",
        tr="{month} için belirlediğin sınır {limit}. Şu ana kadar {amount} harcadın.",
    ),
    Kind.BUDGET_LIMIT_REACHED: LocalizedName(
        en="You have spent exactly your {limit} limit for {month}.",
        tr="{month} için belirlediğin {limit} sınırına tam olarak ulaştın.",
    ),
    Kind.BUDGET_EXCEEDED: LocalizedName(
        en="You have spent {amount} in {month}. That is {over} over your {limit} limit.",
        tr="{month} için belirlediğin sınır {limit}, harcaman {amount}. Sınırı {over} aştın.",
    ),
    Kind.PAYMENT_DUE: LocalizedName(
        en="{amount} is due on {date}. Once it is done, mark it as paid.",
        tr="Tutar: {amount}, tarih: {date}. Ödeme yapıldıysa ödendi olarak işaretle.",
    ),
    Kind.PAYMENT_POSTED: LocalizedName(
        en="The {amount} payment due on {date} was added to your transactions automatically.",
        tr="{date} tarihli {amount} tutarındaki ödeme işlemlerine otomatik olarak eklendi.",
    ),
    Kind.SUBSCRIPTION_SUMMARY: LocalizedName(
        en="You spent {amount} on subscriptions in {month}.",
        tr="{month} döneminde aboneliklere toplam {amount} harcadın.",
    ),
    Kind.SUBSCRIPTION_RENEWAL: LocalizedName(
        en="{subject} renews on {date} and costs {amount}.",
        tr="Abonelik: {subject}. Yenilenme tarihi: {date}. Tutar: {amount}.",
    ),
    Kind.PRICE_CHANGED: LocalizedName(
        en="The listed price is {limit}, but you pay {amount}. Payments you already made stay as "
        "they are.",
        tr="Listelenen fiyat {limit}, sen ise {amount} ödüyorsun. Daha önce yaptığın ödemeler "
        "olduğu gibi kalır.",
    ),
    Kind.HOUSEHOLD_PAYMENT_RECEIVED: LocalizedName(
        en="The payment is dated {date}. Add it to one of your accounts to update your balance.",
        tr="Ödeme tarihi: {date}. Bakiyenin güncellenmesi için ödemeyi hesabına ekle.",
    ),
    Kind.HOUSEHOLD_PAYMENT_SENT: LocalizedName(
        en="The payment is dated {date}. If it is right, add it to the account you paid from.",
        tr="Ödeme tarihi: {date}. Doğruysa parayı çıkardığın hesaba ekle.",
    ),
    Kind.HOUSEHOLD_EXPENSE_SHARED: LocalizedName(
        en="Your share is {amount} of {limit}, dated {date}.",
        tr="Payın: {amount}, toplam: {limit}, tarih: {date}.",
    ),
    Kind.HOUSEHOLD_MEMBER_JOINED: LocalizedName(
        en="You can now split expenses with them in {subject}.",
        tr="Artık masraflarınızı bölebilirsiniz. Ev: {subject}.",
    ),
    Kind.PRODUCT_PRICE_DROPPED: LocalizedName(
        en="The price went down from {limit} to {amount}. Shops can change it at any time.",
        tr="Eski fiyat {limit}, yeni fiyat {amount}. Mağaza fiyatı her an değiştirebilir.",
    ),
}


def describe(notification: Notification, language: Language) -> tuple[str, str]:
    """The title and the body."""

    def money(amount_minor: int) -> str:
        currency = notification.currency
        return display_money(amount_minor, currency, language) if currency else ""

    # Only someone joining a household has no amount, and its text doesn't use one.
    amount_minor = notification.amount_minor or 0
    limit_minor = notification.limit_minor or amount_minor
    facts = {
        "subject": _one_line(notification.subject),
        "person": _one_line(notification.actor_name),
        "amount": money(amount_minor),
        "limit": money(limit_minor),
        "over": money(amount_minor - limit_minor),
        "date": display_date(notification.event_date, language),
        "month": display_month(notification.event_date, language),
    }
    title, body = _TITLES[notification.kind], _BODIES[notification.kind]
    return (
        title.in_language(language).format_map(facts),
        body.in_language(language).format_map(facts),
    )


def _one_line(text: str | None) -> str:
    return " ".join((text or "").split())
