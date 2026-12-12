from typing import Annotated

from fastapi import Depends, Request

from app.modules.receipts.storage import ReceiptStore


def get_receipt_store(request: Request) -> ReceiptStore:
    store: ReceiptStore = request.app.state.receipt_store
    return store


ReceiptStoreDep = Annotated[ReceiptStore, Depends(get_receipt_store)]
