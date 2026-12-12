import random
import uuid

import pytest

from app.domain.splitting import (
    InvalidSplitError,
    check_exact_split,
    split_equally,
    suggest_payments,
)


def _ids(count: int, seed: int = 0) -> list[uuid.UUID]:
    rng = random.Random(seed)
    return [uuid.UUID(int=rng.getrandbits(128), version=4) for _ in range(count)]


@pytest.mark.parametrize("member_count", range(1, 13))
@pytest.mark.parametrize("amount", [*range(1, 60), 99, 100, 101, 999, 1_000_001, 2**53 - 1])
def test_equal_split_adds_up_and_differs_by_at_most_one_minor_unit(
    amount: int, member_count: int
) -> None:
    members = _ids(member_count, seed=amount)

    shares = split_equally(amount, members)

    assert set(shares) == set(members)
    assert sum(shares.values()) == amount
    assert max(shares.values()) - min(shares.values()) <= 1
    assert all(share >= 0 for share in shares.values())


@pytest.mark.parametrize("seed", range(30))
def test_equal_split_gives_leftovers_to_the_smallest_ids_whatever_the_order(seed: int) -> None:
    rng = random.Random(seed)
    members = _ids(rng.randint(2, 9), seed=seed)
    amount = rng.randint(1, 10_000)
    base, leftover = divmod(amount, len(members))

    shuffled = members[:]
    rng.shuffle(shuffled)
    shares = split_equally(amount, shuffled)

    assert shares == split_equally(amount, sorted(members))
    for position, member_id in enumerate(sorted(members)):
        assert shares[member_id] == base + (1 if position < leftover else 0)


def test_equal_split_example_with_known_ids() -> None:
    first, second, third = (uuid.UUID(int=n) for n in (1, 2, 3))

    assert split_equally(100, [third, first, second]) == {first: 34, second: 33, third: 33}
    assert split_equally(2, [third, first, second]) == {first: 1, second: 1, third: 0}


@pytest.mark.parametrize(
    ("amount", "members"),
    [(0, 1), (-5, 2), (100, 0)],
)
def test_equal_split_rejects_nonsense(amount: int, members: int) -> None:
    with pytest.raises(InvalidSplitError):
        split_equally(amount, _ids(members))


def test_equal_split_rejects_a_repeated_member() -> None:
    member = uuid.uuid4()

    with pytest.raises(InvalidSplitError):
        split_equally(100, [member, member])


def test_exact_split_accepts_shares_that_add_up_including_zero_shares() -> None:
    first, second = _ids(2)

    check_exact_split(100, {first: 100, second: 0})


@pytest.mark.parametrize(
    "amounts",
    [[50, 49], [50, 51], [-10, 110], []],
    ids=["short", "over", "negative", "empty"],
)
def test_exact_split_rejects_shares_that_do_not_add_up(amounts: list[int]) -> None:
    shares = dict(zip(_ids(len(amounts)), amounts, strict=True))

    with pytest.raises(InvalidSplitError):
        check_exact_split(100, shares)


def _random_balances(rng: random.Random, member_count: int) -> dict[uuid.UUID, int]:
    members = _ids(member_count, seed=rng.getrandbits(32))
    amounts = [rng.randint(-5_000, 5_000) for _ in members[:-1]]
    return dict(zip(members, [*amounts, -sum(amounts)], strict=True))


@pytest.mark.parametrize("seed", range(60))
def test_suggested_payments_bring_every_balance_to_zero_in_few_steps(seed: int) -> None:
    rng = random.Random(seed)
    balances = _random_balances(rng, rng.randint(1, 12))

    payments = suggest_payments(balances)

    after = dict(balances)
    for payment in payments:
        assert payment.amount_minor > 0
        assert balances[payment.from_member_id] < 0
        assert balances[payment.to_member_id] > 0
        after[payment.from_member_id] += payment.amount_minor
        after[payment.to_member_id] -= payment.amount_minor
    assert all(value == 0 for value in after.values())
    assert len(payments) <= max(len(balances) - 1, 0)


def test_suggested_payments_are_stable_and_empty_when_settled() -> None:
    first, second, third = (uuid.UUID(int=n) for n in (1, 2, 3))

    assert suggest_payments({first: 0, second: 0}) == []
    one = suggest_payments({first: 60, second: -30, third: -30})
    two = suggest_payments({third: -30, second: -30, first: 60})
    assert one == two
    assert [(p.from_member_id, p.to_member_id, p.amount_minor) for p in one] == [
        (second, first, 30),
        (third, first, 30),
    ]


def test_suggested_payments_refuse_balances_that_do_not_add_up() -> None:
    first, second = _ids(2)

    with pytest.raises(InvalidSplitError):
        suggest_payments({first: 10, second: -9})
