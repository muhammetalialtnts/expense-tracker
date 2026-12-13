"""Gemini client (Google's `generateContent` and `batchEmbedContents` REST API).

What is sent and received is the user's private data: it is never logged, not even on errors.
"""

import base64
import logging
from collections.abc import Sequence
from http import HTTPStatus

import httpx

from app.modules.ai.client import (
    JsonObject,
    Message,
    ModelMessage,
    Tool,
    ToolCall,
    ToolResult,
    UserMessage,
)
from app.modules.ai.errors import AiBusyError, AiFailedError

logger = logging.getLogger(__name__)

BASE_URL = "https://generativelanguage.googleapis.com/v1beta/"
REQUEST_TIMEOUT_SECONDS = 60.0
MAX_OUTPUT_TOKENS = 8192
#: The model returns vectors of length 1 at this size too. Stored vectors depend on it.
EMBEDDING_DIMENSIONS = 768
EMBEDDING_BATCH_SIZE = 100
#: Anything else (a safety block, the token limit) means the answer is missing or cut off.
FINISHED = "STOP"
BUSY_STATUSES = {HTTPStatus.TOO_MANY_REQUESTS, HTTPStatus.SERVICE_UNAVAILABLE}


def _user_content(message: UserMessage) -> JsonObject:
    files: list[JsonObject] = [
        {
            "inlineData": {
                "mimeType": file.media_type,
                "data": base64.b64encode(file.content).decode("ascii"),
            }
        }
        for file in message.files
    ]
    return {"role": "user", "parts": [*files, {"text": message.text}]}


def _tool_result_part(result: ToolResult) -> JsonObject:
    response: JsonObject = {"name": result.call.name, "response": result.result}
    if result.call.id is not None:
        response["id"] = result.call.id
    return {"functionResponse": response}


def _content(message: Message) -> JsonObject:
    if isinstance(message, UserMessage):
        return _user_content(message)
    if isinstance(message, ModelMessage):
        return message.raw or {"role": "model", "parts": [{"text": message.text}]}
    return {"role": "user", "parts": [_tool_result_part(result) for result in message.results]}


def _tool_declaration(tool: Tool) -> JsonObject:
    return {
        "name": tool.name,
        "description": tool.description,
        "parametersJsonSchema": tool.parameters,
    }


def _parse_reply(body: JsonObject) -> ModelMessage:
    candidate = body["candidates"][0]
    if candidate.get("finishReason") != FINISHED:
        raise ValueError(f"finish reason {candidate.get('finishReason')}")
    content = candidate["content"]
    # Parts marked `thought` are the model's reasoning, not its answer.
    parts = [part for part in content["parts"] if not part.get("thought")]
    text = "".join(part.get("text", "") for part in parts)
    calls = tuple(
        ToolCall(name=call["name"], arguments=call.get("args") or {}, id=call.get("id"))
        for part in parts
        if (call := part.get("functionCall"))
    )
    if not text and not calls:
        raise ValueError("empty answer")
    return ModelMessage(text=text, tool_calls=calls, raw=content)


class GeminiClient:
    def __init__(
        self,
        *,
        api_key: str,
        model: str,
        embedding_model: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._model = model
        self._embedding_model = embedding_model
        self._http = httpx.AsyncClient(
            base_url=BASE_URL,
            headers={"x-goog-api-key": api_key},
            timeout=REQUEST_TIMEOUT_SECONDS,
            transport=transport,
        )

    @property
    def embedding_model(self) -> str:
        return self._embedding_model

    async def aclose(self) -> None:
        await self._http.aclose()

    async def generate(
        self,
        *,
        instructions: str,
        messages: Sequence[Message],
        tools: Sequence[Tool] = (),
        response_schema: JsonObject | None = None,
    ) -> ModelMessage:
        config: JsonObject = {"maxOutputTokens": MAX_OUTPUT_TOKENS}
        if response_schema is not None:
            config |= {
                "responseMimeType": "application/json",
                "responseJsonSchema": response_schema,
            }
        body: JsonObject = {
            "systemInstruction": {"parts": [{"text": instructions}]},
            "contents": [_content(message) for message in messages],
            "generationConfig": config,
        }
        if tools:
            body["tools"] = [{"functionDeclarations": [_tool_declaration(tool) for tool in tools]}]
        answer = await self._post(f"models/{self._model}:generateContent", body)
        try:
            return _parse_reply(answer)
        except (KeyError, IndexError, TypeError, AttributeError, ValueError) as exc:
            # Only the kind of problem: the answer itself may hold the user's data.
            logger.warning("Unusable Gemini answer: %s", type(exc).__name__)
            raise AiFailedError from exc

    async def embed(self, texts: Sequence[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for start in range(0, len(texts), EMBEDDING_BATCH_SIZE):
            vectors.extend(await self._embed_batch(texts[start : start + EMBEDDING_BATCH_SIZE]))
        return vectors

    async def _embed_batch(self, texts: Sequence[str]) -> list[list[float]]:
        model = f"models/{self._embedding_model}"
        requests = [
            {
                "model": model,
                "content": {"parts": [{"text": text}]},
                "outputDimensionality": EMBEDDING_DIMENSIONS,
            }
            for text in texts
        ]
        answer = await self._post(f"{model}:batchEmbedContents", {"requests": requests})
        try:
            vectors = [[float(value) for value in item["values"]] for item in answer["embeddings"]]
        except (KeyError, TypeError, ValueError) as exc:
            raise AiFailedError from exc
        if [len(vector) for vector in vectors] != [EMBEDDING_DIMENSIONS] * len(texts):
            logger.warning("Gemini returned embeddings of an unexpected size")
            raise AiFailedError
        return vectors

    async def _post(self, path: str, body: JsonObject) -> JsonObject:
        try:
            response = await self._http.post(path, json=body)
        except httpx.HTTPError as exc:
            logger.warning("Gemini request failed: %s", type(exc).__name__)
            raise AiFailedError from exc
        if response.status_code in BUSY_STATUSES:
            logger.warning("Gemini is busy: HTTP %d", response.status_code)
            raise AiBusyError
        if response.is_error:
            logger.error("Gemini refused a request: HTTP %d", response.status_code)
            raise AiFailedError
        try:
            answer: JsonObject = response.json()
        except ValueError as exc:
            raise AiFailedError from exc
        return answer
