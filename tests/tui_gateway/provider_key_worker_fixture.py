"""Synthetic worker for the native Electron provider-key transport test."""
import json
import os
import subprocess
import sys
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

import httpx

from tui_gateway.provider_key_pipe import PIPE_ARG, ProviderKeyPipe

assert PIPE_ARG in sys.argv
# entry is re-executed as __main__ by the test launcher below. Install the
# probe by wrapping the broker class: a trusted test-side caller, no test RPC.
class FixturePipe(ProviderKeyPipe):
    def __init__(self, home, write):
        super().__init__(home, write)

        def lookup():
            code = "import sys; sys.exit(0 if sys.stdin.buffer.read(1) == b'' else 1)"
            subprocess.run([sys.executable, "-c", code], close_fds=False, check=True, timeout=5)
            value = self.request("OPENAI_API_KEY", home)
            assert value and all(value not in place for place in [*os.environ.values(), *sys.orig_argv])
            digest = sha256(value.encode()).hexdigest()
            write({"jsonrpc": "2.0", "method": "event", "params": {
                "type": "fixture.key-digest", "payload": {"digest": digest},
            }})
        Thread(target=lookup, daemon=True).start()


def install_loopback_transport():
    from agent import protected_openai_http

    class InferenceFixture(BaseHTTPRequestHandler):
        def log_message(self, *_):
            return

        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["content-length"])))
            token = self.headers.get("authorization", "").removeprefix("Bearer ")
            text = "verified-inference-" + sha256(token.encode()).hexdigest()
            common = {"id": "chatcmpl-fixture", "created": 1, "model": body["model"]}
            if body.get("stream"):
                base = {**common, "object": "chat.completion.chunk"}
                chunks = [
                    {**base, "choices": [{"index": 0, "delta": {"role": "assistant", "content": text},
                                           "finish_reason": None}]},
                    {**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]},
                ]
                data = ("".join(f"data: {json.dumps(chunk)}\n\n" for chunk in chunks) + "data: [DONE]\n\n").encode()
                content_type = "text/event-stream"
            else:
                data = json.dumps({**common, "object": "chat.completion", "choices": [{"index": 0,
                    "message": {"role": "assistant", "content": text}, "finish_reason": "stop"}]}).encode()
                content_type = "application/json"
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), InferenceFixture)
    Thread(target=server.serve_forever, daemon=True).start()

    wire_request = httpx.HTTPTransport.handle_request

    def local_only(self, request):
        if (request.url.host, request.url.port) != ("127.0.0.1", server.server_port):
            raise AssertionError("unexpected fixture HTTP destination")
        return wire_request(self, request)

    httpx.HTTPTransport.handle_request = local_only

    class LoopbackTransport(httpx.HTTPTransport):
        def handle_request(self, request):
            # The production transport has already validated the canonical URL.
            # Substitute only the destination of the final wire hop in this fixture.
            assert request.url.host == "api.openai.com" and request.url.path == "/v1/chat/completions"
            request.url = request.url.copy_with(scheme="http", host="127.0.0.1", port=server.server_port)
            return super().handle_request(request)

    protected_openai_http._direct_transport = lambda: LoopbackTransport(trust_env=False)


if __name__ == "__main__":
    import runpy
    from tui_gateway import provider_key_pipe
    provider_key_pipe.ProviderKeyPipe = FixturePipe
    install_loopback_transport()
    sys.argv = ["tui_gateway.entry", PIPE_ARG]
    runpy.run_module("tui_gateway.entry", run_name="__main__")
