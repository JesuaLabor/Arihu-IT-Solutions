"""Real openai SDK against a local fake OpenAI-format server (no external network)."""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from rest_framework.test import APIClient

from chat.prompt import SYSTEM_PROMPT
from chat.views import PROVIDERS, REFUSAL, UNAVAILABLE


def chunk(content=None, finish=None, empty=False):
    choices = (
        [] if empty else [{"index": 0, "delta": {"content": content}, "finish_reason": finish}]
    )
    d = {"id": "c1", "object": "chat.completion.chunk", "created": 1, "model": "test-model"}
    return "data: " + json.dumps({**d, "choices": choices}) + "\n\n"


OK = [chunk("Yes, "), chunk(empty=True), chunk("we do."), chunk(None, "stop"), "data: [DONE]\n\n"]
FILTERED = [chunk("Part"), chunk(None, "content_filter"), "data: [DONE]\n\n"]


@pytest.fixture
def server(monkeypatch):
    state = {"status": 200, "frames": OK, "seen": None}

    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            n = int(self.headers["Content-Length"])
            state["seen"] = {
                "path": self.path,
                "auth": self.headers.get("Authorization"),
                "body": json.loads(self.rfile.read(n)),
            }
            if state["status"] != 200:
                out = json.dumps({"error": {"message": "bad key"}}).encode()
                self.send_response(state["status"])
                self.send_header("Content-Type", "application/json")
            else:
                out = "".join(state["frames"]).encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def log_message(self, *a):
            pass

    srv = HTTPServer(("127.0.0.1", 0), H)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    state["url"] = f"http://127.0.0.1:{srv.server_port}/v1"
    monkeypatch.setenv("NO_PROXY", "127.0.0.1")
    monkeypatch.setenv("no_proxy", "127.0.0.1")
    yield state
    srv.shutdown()
    srv.server_close()


def post() -> str:
    r = APIClient().post(
        "/api/chat/", {"messages": [{"role": "user", "content": "Hi"}]}, format="json"
    )
    assert r.status_code == 200
    return b"".join(r.streaming_content).decode()


@pytest.fixture
def compat(settings, server):
    settings.CHAT_PROVIDER = "openai_compatible"
    settings.CHAT_BASE_URL = server["url"]
    settings.CHAT_MODEL = "test-model"
    settings.CHAT_API_KEY = "x"


def test_openai_compatible_request_shape_and_stream_frames(compat, server):
    out = post()
    seen = server["seen"]
    assert seen["path"] == "/v1/chat/completions"
    assert seen["auth"] == "Bearer x"
    b = seen["body"]
    assert (b["model"], b["stream"], b["max_tokens"]) == ("test-model", True, 2048)
    assert b["messages"][0] == {"role": "system", "content": SYSTEM_PROMPT}
    assert b["messages"][1] == {"role": "user", "content": "Hi"}
    assert "reasoning_effort" not in b
    assert out == 'data: "Yes, "\n\ndata: "we do."\n\nevent: done\ndata: {}\n\n'


def test_content_filter_yields_refusal_frame(compat, server):
    server["frames"] = FILTERED
    out = post()
    refusal = json.dumps("\n\n" + REFUSAL)
    assert out == f'data: "Part"\n\ndata: {refusal}\n\nevent: done\ndata: {{}}\n\n'


def test_upstream_401_yields_error_frame_without_detail(compat, server):
    server["status"] = 401
    out = post()
    assert out == f"event: error\ndata: {json.dumps({'detail': UNAVAILABLE})}\n\n"
    assert "bad key" not in out


def use_preset(name, settings, server, monkeypatch):
    _, key, model, extra = PROVIDERS[name]
    monkeypatch.setitem(PROVIDERS, name, (server["url"], key, model, extra))
    settings.CHAT_PROVIDER, settings.CHAT_MODEL = name, ""
    setattr(settings, key, "k")


@pytest.mark.parametrize(
    ("name", "model", "effort", "limit", "absent"),
    [
        ("deepseek", "deepseek-flash", "none", "max_tokens", "max_completion_tokens"),
        ("openai", "gpt-6-luna", "low", "max_completion_tokens", "max_tokens"),
    ],
)
def test_preset_wire_body(settings, server, monkeypatch, name, model, effort, limit, absent):
    use_preset(name, settings, server, monkeypatch)
    out = post()
    b = server["seen"]["body"]
    assert (b["model"], b["reasoning_effort"], b[limit]) == (model, effort, 2048)
    assert absent not in b
    assert server["seen"]["auth"] == "Bearer k"
    assert out.endswith("event: done\ndata: {}\n\n")


def test_deepseek_reasoning_content_is_never_shown(settings, server, monkeypatch):
    use_preset("deepseek", settings, server, monkeypatch)
    hidden = {"content": None, "reasoning_content": "secret thought"}
    d = {"id": "c1", "object": "chat.completion.chunk", "created": 1, "model": "m"}
    d["choices"] = [{"index": 0, "delta": hidden, "finish_reason": None}]
    server["frames"] = ["data: " + json.dumps(d) + "\n\n", *OK]
    assert post() == 'data: "Yes, "\n\ndata: "we do."\n\nevent: done\ndata: {}\n\n'


def test_gemini_preset_sends_reasoning_effort_low(settings, server, monkeypatch):
    base, key, model, extra = PROVIDERS["gemini"]
    monkeypatch.setitem(PROVIDERS, "gemini", (server["url"], key, model, extra))
    settings.CHAT_PROVIDER = "gemini"
    settings.GEMINI_API_KEY = "g"
    settings.CHAT_MODEL = "test-model"
    out = post()
    assert server["seen"]["body"]["reasoning_effort"] == "low"
    assert server["seen"]["body"]["max_tokens"] == 2048
    assert server["seen"]["auth"] == "Bearer g"
    assert out.endswith("event: done\ndata: {}\n\n")
