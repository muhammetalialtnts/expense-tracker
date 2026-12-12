from typing import Annotated

from pydantic import BaseModel, EmailStr, Field, StringConstraints

from app.domain.localization import Language
from app.models.user import NAME_MAX_LENGTH

PASSWORD_MIN_LENGTH = 8
# Long enough for passphrases, short enough that hashing can't be used to burn CPU.
PASSWORD_MAX_LENGTH = 128

NewPassword = Annotated[
    str, StringConstraints(min_length=PASSWORD_MIN_LENGTH, max_length=PASSWORD_MAX_LENGTH)
]
DisplayName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=NAME_MAX_LENGTH)
]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: NewPassword
    name: DisplayName
    language: Language = Field(
        default=Language.EN,
        description="Language of the default category names created at sign-up.",
    )


class LoginRequest(BaseModel):
    email: EmailStr
    password: Annotated[str, StringConstraints(min_length=1, max_length=PASSWORD_MAX_LENGTH)]
