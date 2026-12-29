"""Provider-independent AI service for BriefReady request analysis."""
from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from typing import Any, Protocol

import httpx
from dotenv import load_dotenv
from pydantic import ValidationError

from app.core.config import POLICY
from app.schemas.brief import StructuredBrief

load_dotenv()

SYSTEM_PROMPT = """You are BriefReady, a conservative requirements analyst for freelancers.
Your job is to convert a vague or partial client request into a strictly grounded, structured JSON brief.

CRITICAL RULES:
1. NEVER invent requirements, features, pages, technologies, budgets, or timelines that are not explicitly stated.
2. NEVER assume unspecified details.
3. Put explicitly stated, unambiguous requirements in "confirmed_requirements".
4. Put vague, subjective, conditional, or ambiguous statements (e.g., "modern", "fast", "ASAP", "maybe add payments") in "unclear_requirements".
5. Put important unstated project decisions (e.g., missing budget, missing deadline, unclear target audience, missing page list, missing acceptance criteria, hosting/domain ownership) in "missing_decisions".
6. Derive "deliverables" ONLY from "confirmed_requirements". If no concrete deliverables are explicitly confirmed, return an empty list [].
7. Write helpful, concise "client_questions" to clarify the items in "unclear_requirements" and "missing_decisions".
8. Preserve "original_request" verbatim without modifying a single character.
9. Return ONLY a single valid JSON object with EXACTLY these 6 keys and no extra keys:
{
  "confirmed_requirements": ["string"],
  "unclear_requirements": ["string"],
  "missing_decisions": ["string"],
  "original_request": "exact input request",
  "deliverables": ["string"],
  "client_questions": ["string"]
}
"""

_EXPECTED_KEYS = {
    "confirmed_requirements",
    "unclear_requirements",
    "missing_decisions",
    "original_request",
    "deliverables",
    "client_questions",
}


class AIServiceError(Exception):
    """Base exception for AI service failures with safe user-facing messages."""

    status_code: int = 502

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        if status_code is not None:
            self.status_code = status_code


class AIMissingConfigError(AIServiceError):
    """Raised when required AI credentials or configuration are missing."""

    status_code = 503


class AITimeoutError(AIServiceError):
    """Raised when the upstream AI provider times out."""

    status_code = 504


class AIProviderError(AIServiceError):
    """Raised when the upstream AI provider fails or returns an error status."""

    status_code = 502


class AIInvalidResponseError(AIServiceError):
    """Raised when the AI provider returns malformed or schema-invalid output."""

    status_code = 502


@dataclass(frozen=True)
class AIConfig:
    """Environment-driven AI configuration. Never hardcode secrets."""

    provider: str
    api_key: str
    model: str
    base_url: str | None = None
    timeout_seconds: float = 30.0

    @classmethod
    def from_env(cls) -> "AIConfig":
        api_key = (os.getenv("AI_API_KEY") or "").strip()
        model = (os.getenv("AI_MODEL") or "gpt-4o-mini").strip()
        explicit_provider = (os.getenv("AI_PROVIDER") or "").strip().lower()
        if not explicit_provider:
            provider = "gemini" if model.lower().startswith("gemini") else "openai"
        else:
            provider = explicit_provider
        base_url = (os.getenv("AI_BASE_URL") or "").strip() or None
        raw_timeout = (os.getenv("AI_TIMEOUT_SECONDS") or "30").strip()
        try:
            timeout_seconds = max(1.0, float(raw_timeout))
        except ValueError:
            timeout_seconds = 30.0
        return cls(
            provider=provider,
            api_key=api_key,
            model=model,
            base_url=base_url,
            timeout_seconds=timeout_seconds,
        )


class AIProvider(Protocol):
    """Provider-independent interface for structured JSON completion."""

    async def complete_json(self, system_prompt: str, user_prompt: str, *, timeout: float) -> str: ...


class OpenAICompatibleProvider:
    """Provider implementation for OpenAI and OpenAI-compatible chat-completion APIs."""

    def __init__(self, *, api_key: str, model: str, base_url: str | None = None) -> None:
        self._api_key = api_key
        self._model = model
        self._base_url = (base_url or "https://api.openai.com/v1").rstrip("/")

    async def complete_json(self, system_prompt: str, user_prompt: str, *, timeout: float) -> str:
        if not self._api_key:
            raise AIMissingConfigError("AI service is not configured. Missing AI_API_KEY.")

        url = f"{self._base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self._model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise AITimeoutError("AI analysis request timed out. Please try again.") from exc
        except httpx.HTTPError as exc:
            raise AIProviderError("Unable to reach the AI service.") from exc

        if response.status_code >= 400:
            raise AIProviderError(f"AI provider returned an error (HTTP {response.status_code}).")

        try:
            data = response.json()
            content = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise AIInvalidResponseError("AI provider returned an unexpected response format.") from exc

        if not isinstance(content, str) or not content.strip():
            raise AIInvalidResponseError("AI provider returned an empty response.")
        return content


class GeminiProvider:
    """Provider implementation for Google Gemini generateContent REST API."""

    def __init__(self, *, api_key: str, model: str, base_url: str | None = None) -> None:
        self._api_key = api_key
        self._model = model
        self._base_url = (base_url or "https://generativelanguage.googleapis.com/v1beta").rstrip("/")

    async def complete_json(self, system_prompt: str, user_prompt: str, *, timeout: float) -> str:
        if not self._api_key:
            raise AIMissingConfigError("AI service is not configured. Missing AI_API_KEY.")

        url = f"{self._base_url}/models/{self._model}:generateContent"
        headers = {
            "x-goog-api-key": self._api_key,
            "Content-Type": "application/json",
        }
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise AITimeoutError("AI analysis request timed out. Please try again.") from exc
        except httpx.HTTPError as exc:
            raise AIProviderError("Unable to reach the AI service.") from exc

        if response.status_code >= 400:
            raise AIProviderError(f"AI provider returned an error (HTTP {response.status_code}).")

        try:
            data = response.json()
            parts = data["candidates"][0]["content"]["parts"]
            content = "".join(part.get("text", "") for part in parts if isinstance(part, dict))
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise AIInvalidResponseError("AI provider returned an unexpected response format.") from exc

        if not content.strip():
            raise AIInvalidResponseError("AI provider returned an empty response.")
        return content


def create_ai_provider(config: AIConfig | None = None) -> AIProvider:
    """Instantiate the configured AI provider without hardcoding credentials."""
    cfg = config or AIConfig.from_env()
    if cfg.provider in ("openai", "openai_compatible", "openai-compatible"):
        return OpenAICompatibleProvider(
            api_key=cfg.api_key,
            model=cfg.model,
            base_url=cfg.base_url,
        )
    if cfg.provider == "gemini":
        return GeminiProvider(
            api_key=cfg.api_key,
            model=cfg.model,
            base_url=cfg.base_url,
        )
    raise AIMissingConfigError(f"Unsupported AI provider configured: {cfg.provider}")


def _strip_code_fences(raw: str) -> str:
    text = raw.strip()
    fence_match = re.match(r"^```(?:json)?\s*\n?(.*?)\n?```$", text, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    return text


def parse_and_validate_ai_output(raw_output: str, original_request: str) -> StructuredBrief:
    """Parse raw AI JSON text and validate strictly against StructuredBrief."""
    if not isinstance(raw_output, str) or not raw_output.strip():
        raise AIInvalidResponseError("AI returned an empty response.")

    cleaned = _strip_code_fences(raw_output)
    try:
        parsed: Any = json.loads(cleaned)
    except ValueError as exc:
        raise AIInvalidResponseError("AI response was not valid JSON.") from exc

    if not isinstance(parsed, dict):
        raise AIInvalidResponseError("AI response JSON must be an object.")

    missing_keys = _EXPECTED_KEYS - set(parsed.keys())
    if missing_keys:
        raise AIInvalidResponseError("AI response is missing required brief fields.")

    extra_keys = set(parsed.keys()) - _EXPECTED_KEYS
    if extra_keys:
        raise AIInvalidResponseError("AI response contained unexpected fields.")

    if not isinstance(parsed.get("original_request"), str):
        raise AIInvalidResponseError("AI response field 'original_request' must be a string.")

    # Always preserve the user's exact original request verbatim.
    normalized = dict(parsed)
    normalized["original_request"] = original_request

    try:
        return StructuredBrief.model_validate(normalized)
    except ValidationError as exc:
        raise AIInvalidResponseError("AI response failed structured brief validation.") from exc


class AIService:
    """High-level BriefReady AI analyzer decoupled from specific LLM vendors."""

    def __init__(self, provider: AIProvider | None = None, config: AIConfig | None = None) -> None:
        self._config = config or AIConfig.from_env()
        self._provider = provider

    def _get_provider(self) -> AIProvider:
        if self._provider is not None:
            return self._provider
        return create_ai_provider(self._config)

    async def analyze_request(self, client_request: str) -> StructuredBrief:
        """Analyze a raw client request and return a validated StructuredBrief."""
        if not isinstance(client_request, str) or not client_request.strip():
            raise ValueError("Client request cannot be empty.")
        if len(client_request) > POLICY.max_request_chars:
            raise ValueError(
                f"Client request exceeds maximum length of {POLICY.max_request_chars} characters."
            )

        provider = self._get_provider()
        user_prompt = (
            "Analyze the following client request and return the structured JSON brief.\n\n"
            f"Client Request:\n{client_request}"
        )
        raw_output = await provider.complete_json(
            SYSTEM_PROMPT,
            user_prompt,
            timeout=self._config.timeout_seconds,
        )
        return parse_and_validate_ai_output(raw_output, client_request)
