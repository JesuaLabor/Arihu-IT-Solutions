import json
import logging
from collections.abc import Iterator

import anthropic
import openai
from django.conf import settings
from django.http import StreamingHttpResponse
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .prompt import SYSTEM_PROMPT

log = logging.getLogger(__name__)

UNAVAILABLE = "Chat is unavailable right now. Please use the contact form."
REFUSAL = "I can't help with that. Please use the contact form."
LIMITS = {"user": 1000, "assistant": 5000}
TOTAL_LIMIT = 12000
# provider: (base_url, key setting, default model, extra kwargs)
# The output limit lives here because some OpenAI reasoning models reject max_tokens.
# shortcut: aliases (gemini-flash-latest, grok-4.7-latest, deepseek-flash) move over time, pin an
# exact model via CHAT_MODEL when stability matters.
PROVIDERS = {
    "anthropic": (None, "ANTHROPIC_API_KEY", "claude-opus-5-6", {}),
    "gemini": (
        "https://generativelanguage.googleapis.com/v1beta/openai/",
        "GEMINI_API_KEY",
        "gemini-flash-latest",
        {"max_tokens": 2048, "reasoning_effort": "low"},
    ),
    "grok": ("https://api.x.ai/v1", "XAI_API_KEY", "grok-4.7-latest", {"max_tokens": 2048}),
    "deepseek": (
        "https://api.deepseek.com",
        "DEEPSEEK_API_KEY",
        "deepseek-flash",
        {"max_tokens": 2048, "reasoning_effort": "none"},  # thinking is on by default
    ),
    "openai": (
        "https://api.openai.com/v1",
        "OPENAI_API_KEY",
        "gpt-6-luna",
        {"max_completion_tokens": 2048, "reasoning_effort": "low"},
    ),
    "openai_compatible": (None, "CHAT_API_KEY", "", {"max_tokens": 2048}),
}


def resolve_provider() -> dict | None:
    """Return the chat config, or None when chat is not usable (-> 503)."""
    name = settings.CHAT_PROVIDER
    if name not in PROVIDERS:
        log.warning("chat provider unknown: %s", name)
        return None
    base_url, key_setting, default_model, extra = PROVIDERS[name]
    if name == "openai_compatible":
        base_url = settings.CHAT_BASE_URL
    key = getattr(settings, key_setting)
    model = settings.CHAT_MODEL or default_model
    if name == "openai_compatible" and not (base_url and model):
        log.warning("chat provider not configured: %s", name)
        return None
    if not key:  # the normal offline default, not worth a log line
        return None
    if name != "anthropic" and model.startswith("claude-"):
        log.warning("chat model looks like a Claude model but provider is %s", name)
    return {"name": name, "key": key, "base_url": base_url, "model": model, "extra": extra}


def validate_messages(raw: object) -> tuple[list[dict[str, str]], str | None]:
    if not isinstance(raw, list) or not 1 <= len(raw) <= 10:
        return [], "Send between 1 and 10 messages."
    out = []
    for m in raw:
        if not isinstance(m, dict) or not isinstance(m.get("role"), str) or m["role"] not in LIMITS:
            return [], "Each message needs a role of user or assistant."
        content = m.get("content")
        if not isinstance(content, str) or not content.strip():
            return [], "Message content must be non-empty text."
        content = content.strip()
        if len(content) > LIMITS[m["role"]]:
            return [], f"A {m['role']} message may be at most {LIMITS[m['role']]} characters."
        out.append({"role": m["role"], "content": content})
    if out[-1]["role"] != "user":
        return [], "The last message must be from the user."
    while out[0]["role"] == "assistant":
        out.pop(0)
    if sum(len(m["content"]) for m in out) > TOTAL_LIMIT:
        return [], f"The conversation may be at most {TOTAL_LIMIT} characters."
    return out, None


def sse_data(text: str) -> str:
    return f"data: {json.dumps(text)}\n\n"


def sse_error() -> str:
    return f"event: error\ndata: {json.dumps({'detail': UNAVAILABLE})}\n\n"


def stream_reply(messages: list[dict[str, str]], cfg: dict) -> Iterator[str]:
    try:
        client = anthropic.Anthropic(api_key=cfg["key"], timeout=60, max_retries=1)
        streamed = False
        with client.beta.messages.stream(
            model=cfg["model"],
            max_tokens=1024,
            system=[
                {"type": "text", "text": SYSTEM_PROMPT, "cache_control": {"type": "ephemeral"}}
            ],
            messages=messages,
            output_config={"effort": "low"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        ) as stream:
            for text in stream.text_stream:
                streamed = True
                yield sse_data(text)
            final = stream.get_final_message()
        if final.stop_reason == "refusal":
            yield sse_data(("\n\n" if streamed else "") + REFUSAL)
        u = final.usage
        log.info(
            "chat ok model=%s cache_read=%s input=%s output=%s",
            final.model,
            getattr(u, "cache_read_input_tokens", None),
            u.input_tokens,
            u.output_tokens,
        )
    except (anthropic.APIStatusError, anthropic.APIConnectionError) as e:
        # RateLimitError is an APIStatusError subclass, so it is handled here too.
        log.error(
            "chat upstream error %s request_id=%s", type(e).__name__, getattr(e, "request_id", None)
        )
        yield sse_error()
        return
    except Exception as e:
        log.error("chat failed %s", type(e).__name__)
        yield sse_error()
        return
    yield "event: done\ndata: {}\n\n"


def stream_reply_openai(messages: list[dict[str, str]], cfg: dict) -> Iterator[str]:
    try:
        client = openai.OpenAI(
            api_key=cfg["key"], base_url=cfg["base_url"], timeout=60, max_retries=1
        )
        stream = client.chat.completions.create(
            model=cfg["model"],
            messages=[{"role": "system", "content": SYSTEM_PROMPT}, *messages],
            stream=True,
            **cfg["extra"],
        )
        streamed = filtered = False
        for chunk in stream:
            if not chunk.choices:
                continue
            choice = chunk.choices[0]
            text = choice.delta.content if choice.delta else None
            if text:
                streamed = True
                yield sse_data(text)
            if choice.finish_reason == "content_filter":
                filtered = True
        if filtered:
            yield sse_data(("\n\n" if streamed else "") + REFUSAL)
        log.info("chat ok provider=%s model=%s", cfg["name"], cfg["model"])
    except (openai.APIStatusError, openai.APIConnectionError) as e:
        log.error(
            "chat upstream error %s request_id=%s", type(e).__name__, getattr(e, "request_id", None)
        )
        yield sse_error()
        return
    except Exception as e:
        log.error("chat failed %s", type(e).__name__)
        yield sse_error()
        return
    yield "event: done\ndata: {}\n\n"


class ChatView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "chat"

    def post(self, request):
        data = request.data
        messages, err = validate_messages(data.get("messages") if isinstance(data, dict) else None)
        if err:
            return Response({"messages": [err]}, status=400)
        cfg = resolve_provider()
        if cfg is None:
            return Response({"detail": UNAVAILABLE}, status=503)
        gen = stream_reply if cfg["name"] == "anthropic" else stream_reply_openai
        resp = StreamingHttpResponse(gen(messages, cfg), content_type="text/event-stream")
        resp["Cache-Control"] = "no-cache"
        resp["X-Accel-Buffering"] = "no"
        return resp
