"""All household endpoints, in one router for `main.py`."""

from fastapi import APIRouter

from app.modules.households import household_router, join_router, ledger_router, split_router

router = APIRouter()
router.include_router(household_router.router)
router.include_router(ledger_router.router)
router.include_router(join_router.router)
router.include_router(split_router.router)
