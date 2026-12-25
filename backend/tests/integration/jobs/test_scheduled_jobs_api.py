from http import HTTPStatus

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from pydantic import SecretStr

from app.core.config import Settings
from tests.support.mail import FakeMailer

URL = "/api/v1/scheduled-jobs/run"
SECRET = "only-for-this-test-1234"


@pytest.fixture
def with_secret(app: FastAPI, settings: Settings) -> None:
    app.state.settings = settings.model_copy(
        update={"cron_secret": SecretStr(SECRET), "recurring_job_enabled": True}
    )


@pytest.mark.usefixtures("with_secret")
async def test_the_scheduler_runs_the_jobs(client: AsyncClient) -> None:
    response = await client.get(URL, headers={"Authorization": f"Bearer {SECRET}"})

    assert response.status_code == HTTPStatus.OK
    assert response.json() == {"ran": ["recurring-payments", "receipt-sweep", "product-prices"]}


@pytest.mark.usefixtures("with_secret")
async def test_emails_go_out_when_a_mail_service_is_set_up(
    app: FastAPI, client: AsyncClient
) -> None:
    app.state.mailer = FakeMailer()

    response = await client.get(URL, headers={"Authorization": f"Bearer {SECRET}"})

    assert response.json() == {
        "ran": ["recurring-payments", "receipt-sweep", "product-prices", "daily-email"]
    }


@pytest.mark.usefixtures("with_secret")
@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"}])
async def test_nobody_else_can(client: AsyncClient, headers: dict[str, str]) -> None:
    assert (await client.get(URL, headers=headers)).status_code == HTTPStatus.UNAUTHORIZED


async def test_without_a_secret_the_jobs_cannot_be_run_over_http(client: AsyncClient) -> None:
    response = await client.get(URL, headers={"Authorization": "Bearer "})

    assert response.status_code == HTTPStatus.UNAUTHORIZED
