"""The daily email: the new notifications, each with a link to it in the app."""

from collections.abc import Sequence
from html import escape

from app.core.mailer import Email
from app.domain.localization import Language, LocalizedName
from app.models import Notification
from app.modules.email_settings.texts import UNSUBSCRIBE_LABEL, UNSUBSCRIBE_PATH
from app.modules.notifications.texts import describe

#: More than this are only counted; the app shows them all.
MAX_LISTED = 20
#: Where mail apps send their own "unsubscribe".
_UNSUBSCRIBE_API_PATH = "/api/v1/email-settings/unsubscribe"

_SUBJECT_ONE = LocalizedName(
    en="You have a new notification in Hesapça", tr="Hesapça'da yeni bir bildirimin var"
)
_SUBJECT_MANY = LocalizedName(
    en="You have {count} new notifications in Hesapça", tr="Hesapça'da {count} yeni bildirimin var"
)
_MORE = LocalizedName(en="And {count} more in the app.", tr="Uygulamada {count} bildirim daha var.")
_OPEN = LocalizedName(en="Open Hesapça", tr="Hesapça'yı aç")
_WHY = LocalizedName(
    en="You get this email because you turned on email notifications.",
    tr="E-posta bildirimlerini açtığın için bu e-postayı alıyorsun.",
)


def daily_email(
    *,
    to: str,
    language: Language,
    origin: str,
    unsubscribe_token: str,
    notifications: Sequence[Notification],
) -> Email:
    count = len(notifications)
    subject = (_SUBJECT_ONE if count == 1 else _SUBJECT_MANY).in_language(language)
    subject = subject.format(count=count)
    items = [
        (*describe(notification, language), f"{origin}/notifications/{notification.id}")
        for notification in notifications[:MAX_LISTED]
    ]
    more = (
        _MORE.in_language(language).format(count=count - MAX_LISTED) if count > MAX_LISTED else ""
    )
    why, open_app, unsubscribe = (
        text.in_language(language) for text in (_WHY, _OPEN, UNSUBSCRIBE_LABEL)
    )
    # After the "#", so that opening the page never puts the token in a server log.
    unsubscribe_page = f"{origin}{UNSUBSCRIBE_PATH}#{unsubscribe_token}"
    text_parts = [
        *(f"{title}\n{body}\n{url}" for title, body, url in items),
        *([more] if more else []),
        f"{open_app}: {origin}",
        f"{why}\n{unsubscribe}: {unsubscribe_page}",
    ]
    html_items = "".join(
        f'<div style="padding:12px 0;border-bottom:1px solid #e5e5e5">'
        f'<a href="{escape(url)}" style="color:#171717;font-weight:600">{escape(title)}</a>'
        f'<div style="color:#525252">{escape(body)}</div></div>'
        for title, body, url in items
    )
    return Email(
        to=to,
        subject=subject,
        text="\n\n".join(text_parts) + "\n",
        html=(
            f'<html lang="{language}"><body style="font-family:sans-serif;line-height:1.5;'
            f'color:#171717"><div style="max-width:560px;margin:0 auto">'
            f'<h1 style="font-size:20px">{escape(subject)}</h1>{html_items}'
            f"{f'<p>{escape(more)}</p>' if more else ''}"
            f'<p style="margin:24px 0"><a href="{escape(origin)}" style="display:inline-block;'
            f"padding:10px 16px;background:#171717;color:#ffffff;border-radius:8px;"
            f'text-decoration:none">{escape(open_app)}</a></p>'
            f'<p style="font-size:13px;color:#525252">{escape(why)} '
            f'<a href="{escape(unsubscribe_page)}" style="color:#525252">{escape(unsubscribe)}</a>'
            f"</p></div></body></html>"
        ),
        unsubscribe_url=f"{origin}{_UNSUBSCRIBE_API_PATH}/{unsubscribe_token}",
    )
