"""Undoing the latest payment: its transaction goes and the occurrence is due again."""

import uuid
from datetime import timedelta
from http import HTTPStatus
from typing import Any

from httpx import AsyncClient, Response

from tests.integration.conftest import Book, post_json
from tests.integration.recurring.conftest import RECURRING, make_payment
from tests.support.clock import FrozenClock


async def pay(client: AsyncClient, payment: dict[str, Any]) -> str:
    paid = await post_json(client, f"{RECURRING}/{payment['id']}/pay", {})
    transaction_id: str = paid["transaction"]["id"]
    return transaction_id


async def undo(client: AsyncClient, payment: dict[str, Any], transaction_id: str) -> Response:
    return await client.post(
        f"{RECURRING}/{payment['id']}/undo-pay", json={"transaction_id": transaction_id}
    )


def assert_not_last(response: Response) -> None:
    assert response.status_code == HTTPStatus.CONFLICT
    assert response.json()["error"]["code"] == "NOT_LAST_RECURRING_PAYMENT"


async def test_undo_deletes_the_transaction_and_makes_the_occurrence_due_again(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book)
    transaction_id = await pay(ada, payment)

    response = await undo(ada, payment, transaction_id)

    assert response.status_code == HTTPStatus.OK, response.text
    assert response.json()["next_due_date"] == "2026-01-31"
    assert response.json()["last_payment"] is None
    transaction = await ada.get(f"/api/v1/transactions/{transaction_id}")
    assert transaction.status_code == HTTPStatus.NOT_FOUND
    bank = (await ada.get(f"/api/v1/accounts/{book.bank}")).json()
    assert bank["current_balance_minor"] == 100_000
    await pay(ada, payment)  # and it can be paid again


async def test_reads_show_the_latest_payment(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    unpaid = await make_payment(ada, book, name="Gym")
    await pay(ada, payment)
    latest_id = await pay(ada, payment)

    one = (await ada.get(f"{RECURRING}/{payment['id']}")).json()
    listed = {item["id"]: item for item in (await ada.get(RECURRING)).json()["data"]}

    assert one["last_payment"] == {
        "transaction_id": latest_id,
        "occurrence_date": "2026-02-28",
        "occurred_on": "2026-01-15",
        "amount_minor": 1200,
        "currency": "USD",
    }
    assert listed[payment["id"]]["last_payment"] == one["last_payment"]
    assert listed[unpaid["id"]]["last_payment"] is None


async def test_payments_are_undone_one_at_a_time_from_the_latest(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book)
    first_id = await pay(ada, payment)
    second_id = await pay(ada, payment)

    assert_not_last(await undo(ada, payment, first_id))
    undone = (await undo(ada, payment, second_id)).json()
    assert undone["next_due_date"] == "2026-02-28"
    assert undone["last_payment"]["transaction_id"] == first_id
    # A repeated click doesn't undo the earlier payment too.
    assert_not_last(await undo(ada, payment, second_id))


async def test_undoing_the_last_occurrence_revives_an_ended_payment(
    ada: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book, end_date="2026-01-31")
    transaction_id = await pay(ada, payment)

    undone = (await undo(ada, payment, transaction_id)).json()

    assert (undone["status"], undone["next_due_date"]) == ("active", "2026-01-31")


async def test_undo_keeps_a_paused_payment_paused(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    transaction_id = await pay(ada, payment)
    await ada.post(f"{RECURRING}/{payment['id']}/pause")

    undone = (await undo(ada, payment, transaction_id)).json()

    assert (undone["status"], undone["next_due_date"]) == ("paused", "2026-01-31")


async def test_undo_never_moves_past_what_is_already_due(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)
    transaction_id = await pay(ada, payment)  # for 31 January
    weekly = {"frequency": "weekly", "start_date": "2026-02-28"}
    moved = (await ada.patch(f"{RECURRING}/{payment['id']}", json=weekly)).json()

    undone = (await undo(ada, payment, transaction_id)).json()

    assert moved["next_due_date"] == undone["next_due_date"] == "2026-02-28"


async def test_undoing_a_due_payment_turns_automatic_posting_off(
    ada: AsyncClient, book: Book, clock: FrozenClock
) -> None:
    payment = await make_payment(ada, book, auto_post=True)
    transaction_id = await pay(ada, payment)
    early = (await undo(ada, payment, transaction_id)).json()
    transaction_id = await pay(ada, payment)
    clock.advance(timedelta(days=16))  # 31 January: due today

    due = (await undo(ada, payment, transaction_id)).json()

    assert early["auto_post"] is True
    assert due["auto_post"] is False


async def test_undo_needs_a_transaction_id(ada: AsyncClient, book: Book) -> None:
    payment = await make_payment(ada, book)

    response = await ada.post(f"{RECURRING}/{payment['id']}/undo-pay", json={})

    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


async def test_undo_requires_signing_in(client: AsyncClient) -> None:
    response = await undo(client, {"id": uuid.uuid4()}, str(uuid.uuid4()))

    assert response.status_code == HTTPStatus.UNAUTHORIZED


async def test_another_users_payment_cannot_be_undone(
    ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book)
    transaction_id = await pay(ada, payment)

    response = await undo(bob, payment, transaction_id)

    assert response.status_code == HTTPStatus.NOT_FOUND
    assert (await ada.get(f"/api/v1/transactions/{transaction_id}")).status_code == HTTPStatus.OK
