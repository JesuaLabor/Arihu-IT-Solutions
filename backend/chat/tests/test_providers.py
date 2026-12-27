import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import openai
import pytest
from rest_framework.test import APIClient

from chat.prompt import SYSTEM_PROMPT
from chat.views import REFUSAL, UNAVAILABLE, resolve_provider

URL = "/api/chat/"
MSGS = {"messages": [{"role": "user", "content": "Hi"}]}
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"


@pytest.fixture
def client() -> APIClient:
    return APIClient()


def chunk(text=None, finish=None, empty=False):
    if empty:
        return SimpleNamespace(choices=[])
    return SimpleNamespace(
        choices=[SimpleNamespace(delta=SimpleNamespace(content=text), finish_reason=finish)]
    )


def fake_openai(chunks=(), exc=None):
    c = MagicMock()
    c.chat.completions.create.return_value = iter(chunks)
    if exc:
        c.chat.completions.create.side_effect = exc
    return c


def body(r) -> str:
    return b"".join(r.streaming_content).decode()


def run(client, c):
    with patch("chat.views.openai.OpenAI", return_value=c) as ctor:
        out = body(client.post(URL, MSGS, format="json"))
    return out, ctor


@pytest.mark.parametrize(
    ("provider", "setting", "model", "base_url"),
    [
        ("anthropic", "ANTHROPIC_API_KEY", "claude-opus-5-6", None),
        ("gemini", "GEMINI_API_KEY", "gemini-flash-latest", GEMINI_URL),
        ("grok", "XAI_API_KEY", "grok-4.7-latest", "https://api.x.ai/v1"),
        ("deepseek", "DEEPSEEK_API_KEY", "deepseek-flash", "https://api.deepseek.com"),
        ("openai", "OPENAI_API_KEY", "gpt-6-luna", "https://api.openai.com/v1"),
    ],
)
def test_resolve_defaults_and_override(settings, provider, setting, model, base_url):
    settings.CHAT_PROVIDER, settings.CHAT_MODEL = provider, ""
    setattr(settings, setting, "k")
    cfg = resolve_provider()
    assert (cfg["model"], cfg["base_url"], cfg["key"]) == (model, base_url, "k")
    settings.CHAT_MODEL = "pinned"
    assert resolve_provider()["model"] == "pinned"


def test_resolve_openai_compatible(settings):
    settings.CHAT_PROVIDER = "openai_compatible"
    settings.CHAT_API_KEY, settings.CHAT_BASE_URL, settings.CHAT_MODEL = "k", "http://x/v1", "m"
    cfg = resolve_provider()
    assert (cfg["base_url"], cfg["model"], cfg["extra"]) == (
        "http://x/v1",
        "m",
        {"max_tokens": 2048},
    )


@pytest.mark.parametrize(
    "conf",
    [
        {"CHAT_PROVIDER": "bogus", "ANTHROPIC_API_KEY": "k"},
        {"CHAT_PROVIDER": "gemini", "GEMINI_API_KEY": ""},
        {"CHAT_PROVIDER": "grok", "XAI_API_KEY": ""},
        {"CHAT_PROVIDER": "anthropic", "ANTHROPIC_API_KEY": ""},
        {"CHAT_PROVIDER": "deepseek", "DEEPSEEK_API_KEY": ""},
        {"CHAT_PROVIDER": "openai", "OPENAI_API_KEY": ""},
        {"CHAT_PROVIDER": "openai_compatible", "CHAT_API_KEY": "k", "CHAT_MODEL": "m"},
        {"CHAT_PROVIDER": "openai_compatible", "CHAT_API_KEY": "k", "CHAT_BASE_URL": "http://x"},
        {"CHAT_PROVIDER": "openai_compatible", "CHAT_BASE_URL": "http://x", "CHAT_MODEL": "m"},
    ],
)
def test_503_when_not_configured(client, settings, conf, caplog):
    settings.CHAT_API_KEY = settings.CHAT_BASE_URL = settings.CHAT_MODEL = ""
    for k, v in conf.items():
        setattr(settings, k, v)
    with patch("chat.views.openai.OpenAI") as o, patch("chat.views.anthropic.Anthropic") as a:
        r = client.post(URL, MSGS, format="json")
    assert r.status_code == 503 and r.json() == {"detail": UNAVAILABLE}
    o.assert_not_called()
    a.assert_not_called()
    warned = "chat provider" in caplog.text
    misconfigured = conf["CHAT_PROVIDER"] == "bogus" or (
        conf["CHAT_PROVIDER"] == "openai_compatible"
        and not (conf.get("CHAT_BASE_URL") and conf.get("CHAT_MODEL"))
    )
    assert warned == misconfigured
    if conf["CHAT_PROVIDER"] == "bogus":
        assert "chat provider unknown" in caplog.text


def test_gemini_call_and_frames(client, settings):
    settings.CHAT_PROVIDER, settings.GEMINI_API_KEY = "gemini", "gk"
    c = fake_openai([chunk(empty=True), chunk("Yes"), chunk(None), chunk(" ₱", "stop")])
    out, ctor = run(client, c)
    assert out == 'data: "Yes"\n\ndata: " \\u20b1"\n\nevent: done\ndata: {}\n\n'
    assert ctor.call_args.kwargs == {
        "api_key": "gk",
        "base_url": GEMINI_URL,
        "timeout": 60,
        "max_retries": 1,
    }
    kw = c.chat.completions.create.call_args.kwargs
    assert kw["model"] == "gemini-flash-latest" and kw["stream"] is True
    assert kw["max_tokens"] == 2048 and kw["reasoning_effort"] == "low"
    assert kw["messages"] == [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": "Hi"},
    ]


def test_grok_call_has_no_reasoning_effort(client, settings):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY = "grok", "xk"
    c = fake_openai([chunk("ok", "stop")])
    out, ctor = run(client, c)
    kw = c.chat.completions.create.call_args.kwargs
    assert "reasoning_effort" not in kw and kw["model"] == "grok-4.7-latest"
    assert kw["max_tokens"] == 2048 and "max_completion_tokens" not in kw
    assert ctor.call_args.kwargs["base_url"] == "https://api.x.ai/v1"
    assert out.endswith("event: done\ndata: {}\n\n")


def test_content_filter_refusal(client, settings):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY = "grok", "xk"
    out, _ = run(client, fake_openai([chunk(None, "content_filter")]))
    assert out == f"data: {json.dumps(REFUSAL)}\n\nevent: done\ndata: {{}}\n\n"


def test_content_filter_after_text_is_separated(client, settings):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY = "grok", "xk"
    out, _ = run(client, fake_openai([chunk("Hi"), chunk(None, "content_filter")]))
    assert f"data: {json.dumps(chr(10) * 2 + REFUSAL)}" in out and out.endswith("{}\n\n")


@pytest.mark.parametrize(
    "exc",
    [
        openai.APIStatusError(
            "boom secret", response=MagicMock(status_code=429, headers={}), body=None
        ),
        openai.APIConnectionError(request=MagicMock()),
        RuntimeError("weird"),
    ],
)
def test_openai_errors_become_error_frame(client, settings, exc, caplog):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY = "grok", "xk"
    out, _ = run(client, fake_openai(exc=exc))
    assert out == f"event: error\ndata: {json.dumps({'detail': UNAVAILABLE})}\n\n"
    assert "secret" not in caplog.text and "Hi" not in caplog.text


def test_error_mid_stream(client, settings):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY = "grok", "xk"

    def gen():
        yield chunk("part")
        raise openai.APIConnectionError(request=MagicMock())

    out, _ = run(client, MagicMock(**{"chat.completions.create.return_value": gen()}))
    assert out.startswith('data: "part"\n\nevent: error') and "event: done" not in out


def test_400_before_503_and_provider_not_called(client, settings):
    settings.CHAT_PROVIDER = "bogus"
    with patch("chat.views.openai.OpenAI") as o, patch("chat.views.anthropic.Anthropic") as a:
        assert client.post(URL, {"messages": []}, format="json").status_code == 400
    o.assert_not_called()
    a.assert_not_called()


def test_provider_name_is_normalised_by_settings(monkeypatch):
    import importlib

    from config import settings as mod

    monkeypatch.setenv("CHAT_PROVIDER", " Gemini ")
    monkeypatch.setenv("CHAT_MODEL", " m ")
    monkeypatch.setenv("CHAT_BASE_URL", " http://x ")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "dummy-deepseek")
    monkeypatch.setenv("OPENAI_API_KEY", "dummy-openai")
    importlib.reload(mod)
    try:
        assert (mod.CHAT_PROVIDER, mod.CHAT_MODEL, mod.CHAT_BASE_URL) == ("gemini", "m", "http://x")
        assert (mod.DEEPSEEK_API_KEY, mod.OPENAI_API_KEY) == ("dummy-deepseek", "dummy-openai")
    finally:
        monkeypatch.undo()
        importlib.reload(mod)


def test_claude_model_with_other_provider_warns_but_proceeds(settings, caplog):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY = "grok", "xk"
    settings.CHAT_MODEL = "claude-opus-5-5"
    assert resolve_provider()["model"] == "claude-opus-5-5"
    assert "looks like a Claude model" in caplog.text


def test_no_warning_for_empty_key_or_matching_provider(settings, caplog):
    settings.CHAT_PROVIDER, settings.XAI_API_KEY, settings.CHAT_MODEL = "grok", "", "claude-x"
    assert resolve_provider() is None
    settings.CHAT_PROVIDER, settings.ANTHROPIC_API_KEY = "anthropic", "k"
    assert resolve_provider()["model"] == "claude-x"
    assert caplog.text == ""
