"""Shared `responses=` entries so routes document their error responses in the OpenAPI schema."""

from http import HTTPStatus
from typing import Any

from app.core.errors import ErrorResponse

# FastAPI types `responses` loosely, as dict[int | str, dict[str, Any]].
OpenApiResponses = dict[int | str, dict[str, Any]]

BAD_REQUEST: OpenApiResponses = {HTTPStatus.BAD_REQUEST: {"model": ErrorResponse}}
UNAUTHORIZED: OpenApiResponses = {HTTPStatus.UNAUTHORIZED: {"model": ErrorResponse}}
NOT_FOUND: OpenApiResponses = {HTTPStatus.NOT_FOUND: {"model": ErrorResponse}}
CONFLICT: OpenApiResponses = {HTTPStatus.CONFLICT: {"model": ErrorResponse}}
RATE_LIMITED: OpenApiResponses = {HTTPStatus.TOO_MANY_REQUESTS: {"model": ErrorResponse}}
