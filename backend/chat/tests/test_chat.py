import json
import re
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import anthropic
import pytest
from rest_framework.test import APIClient

from chat.prompt import SYSTEM_PROMPT
from chat.views import REFUSAL, UNAVAILABLE

URL = "/api/chat/"
MSGS = {"messages": [{"role": "user", "content": "Do you do pageant tabulation?"}]}


def u(c: str) -> dict:
    return {"role": "user", "content": c}


def a(c: str) -> dict:
    return {"role": "assistant", "content": c}


@pytest.fixture
def client() -> APIClient:
    return APIClient()


@pytest.fixture
def key(settings):
    settings.ANTHROPIC_API_KEY = "test-key"


def fake_client(chunks=("Yes, we offer", " pageant ₱"), stop="end_turn", exc=None):
    final = SimpleNamespace(
        stop_reason=stop,
        model="m",
        usage=SimpleNamespace(cache_read_input_tokens=5, input_tokens=7, output_tokens=3),
    )
    stream = MagicMock()
    stream.__enter__.return_value = stream
    stream.text_stream = iter(chunks)
    stream.get_final_message.return_value = final
    c = MagicMock()
    c.beta.messages.stream.return_value = stream
    if exc:
        c.beta.messages.stream.side_effect = exc
    return c


def body(r) -> str:
    return b"".join(r.streaming_content).decode()


def test_prompt_is_long_enough_and_has_rules():
    assert len(SYSTEM_PROMPT) > 2500  # > 512 tokens
    assert "₱3,000" in SYSTEM_PROMPT and "/contact" in SYSTEM_PROMPT and "/book" in SYSTEM_PROMPT
    # Contact details stay TODO until the owner confirms them: no email or PH mobile number.
    assert not re.search(r"[\w.+-]+@[\w-]+\.\w+", SYSTEM_PROMPT)
    assert not re.search(r"(\+63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}", SYSTEM_PROMPT)


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"messages": []},
        {"messages": [{"role": ["user"], "content": "x"}]},
        {"messages": [{"role": {}, "content": "x"}]},
        {"messages": [{"role": "user", "content": ["x"]}]},
        {"messages": [{"role": "user", "content": {"a": 1}}]},
        {"messages": [u("a"), a("b" * 5001), u("c")]},
        {"messages": [u("a"), a("b" * 5000)] * 3 + [u("c")]},
        {"messages": "hi"},
        {"messages": [{"role": "user", "content": "x"}] * 11},
        {"messages": [{"role": "system", "content": "x"}]},
        {"messages": ["x"]},
        {"messages": [{"role": "user", "content": "  "}]},
        {"messages": [{"role": "user", "content": 5}]},
        {"messages": [{"role": "user", "content": "a" * 1001}]},
        {"messages": [{"role": "user", "content": "a"}, {"role": "assistant", "content": "b"}]},
        {
            "messages": [
                {"role": "user", "content": "a"},
                {"role": "assistant", "content": "b" * 8001},
                {"role": "user", "content": "c"},
            ]
        },
    ],
)  # fmt: skip
def test_400_without_calling_model(client, payload, key):
    with patch("chat.views.anthropic.Anthropic") as m:
        r = client.post(URL, payload, format="json")
    assert r.status_code == 400 and "messages" in r.json()
    m.assert_not_called()


def test_long_assistant_message_allowed(client, key):
    msgs = [
        {"role": "user", "content": "a"},
        {"role": "assistant", "content": "b" * 5000},
        {"role": "user", "content": "c"},
    ]
    with patch("chat.views.anthropic.Anthropic", return_value=fake_client()):
        assert client.post(URL, {"messages": msgs}, format="json").status_code == 200


def test_503_without_key(client, settings):
    settings.ANTHROPIC_API_KEY = ""
    r = client.post(URL, MSGS, format="json")
    assert r.status_code == 503 and r.json() == {"detail": UNAVAILABLE}


def test_400_checked_before_503(client, settings):
    settings.ANTHROPIC_API_KEY = ""
    assert client.post(URL, {"messages": []}, format="json").status_code == 400


def test_stream_frames_and_call_args(client, key, settings):
    settings.CHAT_MODEL = "custom-model"
    c = fake_client()
    msgs = {
        "messages": [
            {"role": "assistant", "content": "hello"},
            {"role": "user", "content": " hi ", "extra": 1},
        ]
    }
    with patch("chat.views.anthropic.Anthropic", return_value=c):
        r = client.post(URL, msgs, format="json")
        out = body(r)
    assert r.status_code == 200
    assert r["Content-Type"] == "text/event-stream"
    assert r["Cache-Control"] == "no-cache" and r["X-Accel-Buffering"] == "no"
    assert out == ('data: "Yes, we offer"\n\ndata: " pageant \\u20b1"\n\nevent: done\ndata: {}\n\n')
    kw = c.beta.messages.stream.call_args.kwargs
    assert kw["messages"] == [{"role": "user", "content": "hi"}]
    assert kw["model"] == "custom-model" and kw["max_tokens"] == 1024
    assert kw["system"][0]["cache_control"] == {"type": "ephemeral"}
    assert kw["output_config"] == {"effort": "low"} and kw["fallbacks"] == "default"
    assert kw["betas"] == ["server-side-fallback-2026-07-01"]
    assert not {"thinking", "temperature"} & kw.keys()


def test_refusal_after_text_is_separated(client, key):
    with patch("chat.views.anthropic.Anthropic", return_value=fake_client(("Hi",), stop="refusal")):
        out = body(client.post(URL, MSGS, format="json"))
    assert f"data: {json.dumps(chr(10) * 2 + REFUSAL)}" in out


def test_client_timeout_and_retries(client, key):
    with patch("chat.views.anthropic.Anthropic", return_value=fake_client()) as m:
        body(client.post(URL, MSGS, format="json"))
    assert m.call_args.kwargs == {"api_key": "test-key", "timeout": 60, "max_retries": 1}


def test_refusal_message_then_done(client, key):
    with patch("chat.views.anthropic.Anthropic", return_value=fake_client((), stop="refusal")):
        out = body(client.post(URL, MSGS, format="json"))
    assert out == f"data: {json.dumps(REFUSAL)}\n\nevent: done\ndata: {{}}\n\n"


def _status_error(cls):
    resp = MagicMock(status_code=429 if cls is anthropic.RateLimitError else 500, headers={})
    return cls("boom secret", response=resp, body=None)


@pytest.mark.parametrize(
    "exc",
    [
        _status_error(anthropic.RateLimitError),
        _status_error(anthropic.InternalServerError),
        anthropic.APIConnectionError(request=MagicMock()),
        RuntimeError("weird"),
    ],
)
def test_sdk_error_becomes_error_frame(client, key, exc, caplog):
    with patch("chat.views.anthropic.Anthropic", return_value=fake_client(exc=exc)):
        out = body(client.post(URL, MSGS, format="json"))
    assert out == f"event: error\ndata: {json.dumps({'detail': UNAVAILABLE})}\n\n"
    assert "secret" not in caplog.text and "pageant" not in caplog.text


def test_error_mid_stream(client, key):
    def gen():
        yield "part"
        raise anthropic.APIConnectionError(request=MagicMock())

    c = fake_client()
    c.beta.messages.stream.return_value.text_stream = gen()
    with patch("chat.views.anthropic.Anthropic", return_value=c):
        out = body(client.post(URL, MSGS, format="json"))
    assert out.startswith('data: "part"\n\nevent: error') and "event: done" not in out


def test_throttle_31st_is_429(client, key):
    for _ in range(30):
        assert client.post(URL, {}, format="json").status_code == 400
    assert client.post(URL, MSGS, format="json").status_code == 429


def test_form_body_415(client):
    r = client.post(URL, "a=b", content_type="application/x-www-form-urlencoded")
    assert r.status_code == 415


def test_total_cap_applies_after_dropping_leading_assistant(client, key):
    msgs = [
        a("b" * 5000),
        a("b" * 5000),
        u("x" * 1000),
        a("c" * 5000),
        u("d"),
    ]  # 16001 raw, 6001 kept
    c = fake_client()
    with patch("chat.views.anthropic.Anthropic", return_value=c):
        r = client.post(URL, {"messages": msgs}, format="json")
        body(r)
    assert r.status_code == 200
    assert len(c.beta.messages.stream.call_args.kwargs["messages"]) == 3
