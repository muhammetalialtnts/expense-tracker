"""The Gemini client against a fake transport: no test ever calls the real service."""

import json
import logging
from collections.abc import Callable
from http import HTTPStatus
from typing import Any

import httpx
import pytest

from app.modules.ai.client import (
    InlineFile,
    ModelMessage,
    Tool,
    ToolCall,
    ToolResult,
    ToolResults,
    UserMessage,
)
from app.modules.ai.errors import AiBusyError, AiFailedError
from app.modules.ai.gemini import EMBEDDING_DIMENSIONS, GeminiClient

KEY = "not-a-real-key"
SECRET = "private words"
Handler = Callable[[httpx.Request], httpx.Response]


def make_client(handler: Handler) -> GeminiClient:
    return GeminiClient(
        api_key=KEY,
        model="chat-model",
        embedding_model="embed-model",
        transport=httpx.MockTransport(handler),
    )


def answer(*parts: dict[str, Any], finish_reason: str = "STOP") -> httpx.Response:
    content = {"role": "model", "parts": list(parts)}
    return httpx.Response(
        HTTPStatus.OK, json={"candidates": [{"content": content, "finishReason": finish_reason}]}
    )


class Recorder:
    def __init__(self, response: httpx.Response) -> None:
        self.response = response
        self.requests: list[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        return self.response

    @property
    def body(self) -> dict[str, Any]:
        result: dict[str, Any] = json.loads(self.requests[-1].content)
        return result


async def ask(handler: Handler, **options: Any) -> ModelMessage:
    return await make_client(handler).generate(
        instructions="Be brief", messages=[UserMessage("Hello")], **options
    )


async def test_returns_the_text_and_keeps_the_key_out_of_the_address() -> None:
    handler = Recorder(answer({"text": "Hel"}, {"text": "lo"}))

    reply = await ask(handler)

    assert reply.text == "Hello"
    request = handler.requests[0]
    assert request.url.path == "/v1beta/models/chat-model:generateContent"
    assert request.headers["x-goog-api-key"] == KEY
    assert KEY not in str(request.url)
    assert handler.body["systemInstruction"] == {"parts": [{"text": "Be brief"}]}
    assert handler.body["contents"] == [{"role": "user", "parts": [{"text": "Hello"}]}]


async def test_leaves_out_the_models_reasoning() -> None:
    reply = await ask(Recorder(answer({"text": "Hmm", "thought": True}, {"text": "Yes"})))

    assert reply.text == "Yes"


async def test_sends_files_and_the_schema_of_the_answer() -> None:
    handler = Recorder(answer({"text": "{}"}))
    schema = {"type": "object"}

    await make_client(handler).generate(
        instructions="Read it",
        messages=[UserMessage("A receipt", (InlineFile("image/png", b"png"),))],
        response_schema=schema,
    )

    assert handler.body["contents"][0]["parts"] == [
        {"inlineData": {"mimeType": "image/png", "data": "cG5n"}},
        {"text": "A receipt"},
    ]
    assert handler.body["generationConfig"]["responseMimeType"] == "application/json"
    assert handler.body["generationConfig"]["responseJsonSchema"] == schema


async def test_a_tool_call_goes_round_with_the_models_message_unchanged() -> None:
    call_part = {
        "functionCall": {"name": "total", "args": {"month": "2026-11"}, "id": "c1"},
        "thoughtSignature": "opaque",
    }
    tool = Tool("total", "The total of a month", {"type": "object"})
    reply = await ask(Recorder(answer(call_part)), tools=[tool])
    assert reply.tool_calls == (ToolCall("total", {"month": "2026-11"}, "c1"),)

    handler = Recorder(answer({"text": "12 euros"}))
    results = ToolResults((ToolResult(reply.tool_calls[0], {"total": "12.00"}),))
    await make_client(handler).generate(
        instructions="", messages=[UserMessage("How much?"), reply, results], tools=[tool]
    )

    assert handler.body["contents"][1:] == [
        {"role": "model", "parts": [call_part]},
        {
            "role": "user",
            "parts": [
                {"functionResponse": {"name": "total", "response": {"total": "12.00"}, "id": "c1"}}
            ],
        },
    ]
    assert handler.body["tools"][0]["functionDeclarations"][0]["name"] == "total"


@pytest.mark.parametrize(
    "response",
    [
        answer({"text": SECRET}, finish_reason="MAX_TOKENS"),
        answer({"text": SECRET}, finish_reason="SAFETY"),
        answer(),
        httpx.Response(HTTPStatus.OK, json={"promptFeedback": {"blockReason": SECRET}}),
        httpx.Response(HTTPStatus.OK, text=SECRET),
        httpx.Response(HTTPStatus.BAD_REQUEST, json={"error": {"message": SECRET}}),
    ],
)
async def test_unusable_answers_fail_without_logging_what_they_say(
    response: httpx.Response, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)

    with pytest.raises(AiFailedError):
        await ask(Recorder(response))

    assert SECRET not in caplog.text
    assert KEY not in caplog.text


@pytest.mark.parametrize("status", [HTTPStatus.TOO_MANY_REQUESTS, HTTPStatus.SERVICE_UNAVAILABLE])
async def test_an_overloaded_service_is_busy(status: HTTPStatus) -> None:
    with pytest.raises(AiBusyError):
        await ask(Recorder(httpx.Response(status)))


async def test_a_lost_connection_fails() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no network")

    with pytest.raises(AiFailedError):
        await ask(handler)


async def test_embeds_in_batches_and_keeps_the_order() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/v1beta/models/embed-model:batchEmbedContents"
        texts = [r["content"]["parts"][0]["text"] for r in json.loads(request.content)["requests"]]
        vectors = [{"values": [float(text)] + [0.0] * (EMBEDDING_DIMENSIONS - 1)} for text in texts]
        return httpx.Response(HTTPStatus.OK, json={"embeddings": vectors})

    vectors = await make_client(handler).embed([str(number) for number in range(150)])

    assert [vector[0] for vector in vectors] == [float(number) for number in range(150)]


async def test_embedding_nothing_asks_nothing() -> None:
    handler = Recorder(httpx.Response(HTTPStatus.OK))

    assert await make_client(handler).embed([]) == []
    assert handler.requests == []


@pytest.mark.parametrize(
    "body", [{}, {"embeddings": []}, {"embeddings": [{"values": [1.0]}]}, {"embeddings": [None]}]
)
async def test_embeddings_of_another_shape_fail(body: dict[str, Any]) -> None:
    with pytest.raises(AiFailedError):
        await make_client(Recorder(httpx.Response(HTTPStatus.OK, json=body))).embed(["text"])
