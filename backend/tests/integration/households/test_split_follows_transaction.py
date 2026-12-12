"""The shared expense stays equal to its transaction, on every path that changes it."""

from http import HTTPStatus

from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import SharedExpense
from tests.integration.conftest import Book, post_json
from tests.integration.households.conftest import (
    HOUSEHOLDS,
    TRANSACTIONS,
    Home,
    Trio,
    balances,
    equal_split,
    exact_split,
    get_json,
    new_expense,
    own_account,
    put_split,
)
from tests.integration.recurring.conftest import RECURRING, make_payment


async def _split_with_bob(ada: AsyncClient, home: Home, amount: int = 9000) -> tuple[str, str]:
    transaction_id = await new_expense(ada, amount)
    expense = await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob]))
    return transaction_id, str(expense["id"])


async def _expense(client: AsyncClient, household_id: str, expense_id: str) -> dict[str, object]:
    result: dict[str, object] = await get_json(
        client, f"{HOUSEHOLDS}/{household_id}/expenses/{expense_id}"
    )
    return result


async def test_a_new_amount_recalculates_an_equal_split_for_the_same_members(
    trio: Trio, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 9000)
    members = [trio.ada, trio.bob, trio.cem]
    expense = await put_split(ada, transaction_id, equal_split(trio.id, members))

    response = await ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"amount_minor": 1000})

    assert response.status_code == HTTPStatus.OK
    seen = await _expense(bob, trio.id, str(expense["id"]))
    shares = {share["member_id"]: share["amount_minor"] for share in seen["shares"]}  # type: ignore[attr-defined]
    assert seen["amount_minor"] == 1000
    assert sorted(shares.values()) == [333, 333, 334]
    assert set(shares) == set(members)
    await balances(bob, trio.id)  # adds up to zero


async def test_an_exact_split_refuses_a_new_amount_until_it_is_changed(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 9000)
    expense = await put_split(
        ada, transaction_id, exact_split(home.id, {home.ada: 2000, home.bob: 7000})
    )

    refused = await ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"amount_minor": 8000})

    assert refused.status_code == HTTPStatus.CONFLICT
    assert refused.json()["error"]["code"] == "SPLIT_AMOUNT_MISMATCH"
    assert (await ada.get(f"{TRANSACTIONS}/{transaction_id}")).json()["amount_minor"] == 9000
    assert (await _expense(bob, home.id, str(expense["id"])))["amount_minor"] == 9000

    # Changing the shares alone doesn't help (they must add up to the current amount).
    unchanged = await ada.put(
        f"{TRANSACTIONS}/{transaction_id}/split",
        json=exact_split(home.id, {home.ada: 1000, home.bob: 7000}),
    )
    assert unchanged.status_code == HTTPStatus.UNPROCESSABLE_ENTITY

    await ada.delete(f"{TRANSACTIONS}/{transaction_id}/split")
    changed = await ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"amount_minor": 8000})
    assert changed.status_code == HTTPStatus.OK
    again = await put_split(
        ada, transaction_id, exact_split(home.id, {home.ada: 1000, home.bob: 7000})
    )
    assert again["amount_minor"] == 8000


async def test_an_exact_split_follows_edits_that_keep_the_amount(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id = await new_expense(ada, 9000)
    expense = await put_split(
        ada, transaction_id, exact_split(home.id, {home.ada: 2000, home.bob: 7000})
    )

    response = await ada.patch(
        f"{TRANSACTIONS}/{transaction_id}",
        json={"amount_minor": 9000, "occurred_on": "2026-01-12", "payee": "Elsewhere"},
    )

    assert response.status_code == HTTPStatus.OK
    assert (await _expense(bob, home.id, str(expense["id"])))["occurred_on"] == "2026-01-12"


async def test_the_date_follows_the_transaction(
    home: Home, ada: AsyncClient, bob: AsyncClient
) -> None:
    transaction_id, expense_id = await _split_with_bob(ada, home)

    await ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"occurred_on": "2026-02-01"})

    assert (await _expense(bob, home.id, expense_id))["occurred_on"] == "2026-02-01"


async def test_changing_to_an_account_in_another_currency_is_refused(
    home: Home, ada: AsyncClient, book: Book
) -> None:
    transaction_id, _ = await _split_with_bob(ada, home)

    refused = await ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"account_id": book.euro})
    same_currency = await ada.patch(
        f"{TRANSACTIONS}/{transaction_id}", json={"account_id": book.wallet}
    )

    assert refused.status_code == HTTPStatus.CONFLICT
    assert refused.json()["error"]["code"] == "SPLIT_CURRENCY_MISMATCH"
    assert (await ada.get(f"{TRANSACTIONS}/{transaction_id}")).json()["currency"] == "USD"
    assert same_currency.status_code == HTTPStatus.OK


async def test_after_removing_the_split_the_transaction_can_change_freely(
    home: Home, ada: AsyncClient, book: Book
) -> None:
    transaction_id, _ = await _split_with_bob(ada, home)
    await ada.delete(f"{TRANSACTIONS}/{transaction_id}/split")

    response = await ada.patch(f"{TRANSACTIONS}/{transaction_id}", json={"account_id": book.euro})

    assert response.status_code == HTTPStatus.OK


async def test_other_edits_never_touch_the_split(
    home: Home, ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    transaction_id, expense_id = await _split_with_bob(ada, home)
    before = await _expense(bob, home.id, expense_id)

    response = await ada.patch(
        f"{TRANSACTIONS}/{transaction_id}",
        json={"note": "changed", "payee": None, "category_id": book.rent},
    )

    assert response.status_code == HTTPStatus.OK
    assert await _expense(bob, home.id, expense_id) == before


async def test_deleting_the_transaction_removes_the_split(
    home: Home, ada: AsyncClient, bob: AsyncClient, db_session: AsyncSession
) -> None:
    transaction_id, _ = await _split_with_bob(ada, home)

    response = await ada.delete(f"{TRANSACTIONS}/{transaction_id}")

    assert response.status_code == HTTPStatus.NO_CONTENT
    assert await db_session.scalar(select(func.count()).select_from(SharedExpense)) == 0
    assert (await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses"))["data"] == []
    assert await balances(bob, home.id) == {}


async def test_undoing_a_recurring_payment_removes_its_split_too(
    home: Home, ada: AsyncClient, bob: AsyncClient, book: Book
) -> None:
    payment = await make_payment(ada, book, start_date="2026-01-15")
    paid = await post_json(ada, f"{RECURRING}/{payment['id']}/pay", {})
    transaction_id = paid["transaction"]["id"]
    await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob]))

    undone = await ada.post(
        f"{RECURRING}/{payment['id']}/undo-pay", json={"transaction_id": transaction_id}
    )

    assert undone.status_code == HTTPStatus.OK, undone.text
    assert (await get_json(bob, f"{HOUSEHOLDS}/{home.id}/expenses"))["data"] == []


async def test_the_owners_own_numbers_do_not_change_when_a_split_is_made(
    home: Home, ada: AsyncClient, book: Book
) -> None:
    transaction_id = await new_expense(ada, 9000)
    account_id = await own_account(ada)
    before = (await ada.get(f"/api/v1/accounts/{account_id}")).json()["current_balance_minor"]

    await put_split(ada, transaction_id, equal_split(home.id, [home.ada, home.bob]))

    after = (await ada.get(f"/api/v1/accounts/{account_id}")).json()["current_balance_minor"]
    transaction = (await ada.get(f"{TRANSACTIONS}/{transaction_id}")).json()
    assert after == before
    assert transaction["amount_minor"] == 9000
