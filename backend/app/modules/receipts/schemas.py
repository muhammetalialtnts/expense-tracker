import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class ReceiptRead(BaseModel):
    id: uuid.UUID
    transaction_id: uuid.UUID
    file_name: str = Field(description="The original name, cleaned and shortened for display.")
    content_type: str = Field(
        description="`image/jpeg`, `image/png`, `image/webp` or `application/pdf`."
    )
    size_bytes: int
    created_at: datetime
