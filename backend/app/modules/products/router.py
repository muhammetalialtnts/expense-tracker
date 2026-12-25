"""`/tracked-products`: prices in online shops that the user follows."""

import uuid
from http import HTTPStatus

from fastapi import APIRouter, Request

from app.core.clock import ClockDep
from app.core.db import DbSession
from app.core.openapi import (
    BAD_REQUEST,
    CONFLICT,
    NOT_FOUND,
    RATE_LIMITED,
    SERVICE_UNAVAILABLE,
    UNAUTHORIZED,
)
from app.models import User
from app.modules.auth.dependencies import CurrentUser
from app.modules.products import repository, service
from app.modules.products.schemas import ProductCreate, ProductList, ProductRead

router = APIRouter(prefix="/tracked-products", tags=["tracked-products"])


async def _list_of(session: DbSession, user: User) -> ProductList:
    products = await repository.list_products(session, user.id)
    return ProductList(data=[ProductRead.model_validate(product) for product in products])


@router.get("", response_model=ProductList, responses={**UNAUTHORIZED})
async def list_products(user: CurrentUser, session: DbSession) -> ProductList:
    """Newest first, with the prices as last read."""
    return await _list_of(session, user)


@router.post(
    "",
    response_model=ProductRead,
    status_code=HTTPStatus.CREATED,
    responses={
        **UNAUTHORIZED,
        **BAD_REQUEST,
        **CONFLICT,
        **RATE_LIMITED,
        **SERVICE_UNAVAILABLE,
    },
)
async def add_product(
    data: ProductCreate, request: Request, user: CurrentUser, session: DbSession, clock: ClockDep
) -> ProductRead:
    """Reads the name and price from the shop's page."""
    link = service.require_product_link(data.url)
    state = request.app.state
    await state.product_rate_limiter.hit(state.session_factory, str(user.id), clock.now())
    product = await service.add_product(session, user, link, state.shop_reader, clock)
    return ProductRead.model_validate(product)


@router.post("/refresh", response_model=ProductList, responses={**UNAUTHORIZED})
async def refresh_prices(
    request: Request, user: CurrentUser, session: DbSession, clock: ClockDep
) -> ProductList:
    """Reads prices older than an hour again, a few at a time, and returns the whole list."""
    await service.refresh_prices(session, user, request.app.state.shop_reader, clock)
    return await _list_of(session, user)


@router.delete(
    "/{product_id}",
    status_code=HTTPStatus.NO_CONTENT,
    responses={**UNAUTHORIZED, **NOT_FOUND},
)
async def delete_product(product_id: uuid.UUID, user: CurrentUser, session: DbSession) -> None:
    await service.delete_product(session, user, product_id)
