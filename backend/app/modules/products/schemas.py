import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProductCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str = Field(min_length=1, max_length=2000, description="A product page of a known shop")


class ProductRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    shop: str
    url: str
    name: str
    currency: str
    price_minor: int = Field(description="The last price that could be read")
    added_price_minor: int = Field(description="The price when the user added it")
    lowest_price_minor: int
    is_in_stock: bool
    checked_at: datetime = Field(description="The last attempt to read the price")
    is_readable: bool = Field(description="Whether that attempt worked")
    created_at: datetime


class ProductList(BaseModel):
    """All of them: the number per user is small and limited."""

    data: list[ProductRead]
