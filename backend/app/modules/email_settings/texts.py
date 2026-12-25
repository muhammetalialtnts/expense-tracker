"""The emails' texts, in both languages.

The confirmation leaves out the name of the account: anybody can sign up with someone else's
address, and must not be able to send them words of their own.
"""

from html import escape

from app.core.mailer import Email
from app.domain.localization import Language, LocalizedName

CONFIRM_PATH = "/email/confirm"
UNSUBSCRIBE_PATH = "/email/unsubscribe"

_SUBJECT = LocalizedName(
    en="Confirm your email address for Hesapça", tr="Hesapça için e-posta adresini onayla"
)
_INTRO = LocalizedName(
    en="Someone turned on email notifications for this address in Hesapça. If it was you, "
    "confirm the address. The link works for 24 hours.",
    tr="Hesapça'da bu adres için e-posta bildirimleri açıldı. Bunu sen yaptıysan adresini onayla. "
    "Bağlantı 24 saat geçerlidir.",
)
_BUTTON = LocalizedName(en="Confirm address", tr="Adresi onayla")
_NOT_YOU = LocalizedName(
    en="If it wasn't you, you don't have to do anything: without confirming, you get no "
    "notifications.",
    tr="Bunu sen yapmadıysan bir şey yapmana gerek yok: onaylamadan bildirim almazsın.",
)
UNSUBSCRIBE_LABEL = LocalizedName(en="Turn these emails off", tr="Bu e-postaları kapat")


def confirmation_email(
    *, to: str, language: Language, origin: str, confirm_token: str, unsubscribe_token: str
) -> Email:
    # After the "#", so that the tokens never reach a server log.
    confirm_url = f"{origin}{CONFIRM_PATH}#{confirm_token}"
    unsubscribe_url = f"{origin}{UNSUBSCRIBE_PATH}#{unsubscribe_token}"
    intro, button, not_you, unsubscribe = (
        text.in_language(language) for text in (_INTRO, _BUTTON, _NOT_YOU, UNSUBSCRIBE_LABEL)
    )
    return Email(
        to=to,
        subject=_SUBJECT.in_language(language),
        text=(
            f"{intro}\n\n{button}: {confirm_url}\n\n{not_you}\n\n{unsubscribe}: {unsubscribe_url}\n"
        ),
        html=(
            f'<html lang="{language}"><body style="font-family:sans-serif;line-height:1.5">'
            f"<p>{escape(intro)}</p>"
            f'<p><a href="{escape(confirm_url)}" style="display:inline-block;padding:10px 16px;'
            f'background:#171717;color:#ffffff;border-radius:8px;text-decoration:none">'
            f"{escape(button)}</a></p>"
            f"<p>{escape(not_you)}</p>"
            f'<p style="font-size:13px"><a href="{escape(unsubscribe_url)}">'
            f"{escape(unsubscribe)}</a></p></body></html>"
        ),
    )
