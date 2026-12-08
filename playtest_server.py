"""Host one Pokémon Masters LAN playtest room using the Python standard library."""
import argparse
import json
import secrets
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
MAX_REQUEST = 1024 * 1024


class PlaytestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def reply(self, status, payload):
        body = json.dumps(payload, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def serve_asset(self, method):
        path = unquote(urlsplit(self.path).path)
        if path == "/":
            self.path = "/Pokemon-Masters-LAN.html"
        elif path not in {"/Pokemon-Masters-LAN.html", "/map-layout.json"}:
            asset = (ROOT / path.lstrip("/")).resolve()
            if not asset.is_relative_to(ROOT / "assets") or not asset.is_file():
                self.send_error(404)
                return
        method()

    def do_GET(self):
        self.serve_asset(super().do_GET)

    def do_HEAD(self):
        self.serve_asset(super().do_HEAD)

    def do_POST(self):
        if self.path not in {"/join", "/sync"}:
            self.reply(404, {"error": "Unknown endpoint."})
            return
        if self.headers.get("Sec-Fetch-Site") not in {None, "same-origin", "none"}:
            self.reply(403, {"error": "Open the game from the room's own address."})
            return
        if self.headers.get_content_type() != "application/json":
            self.reply(415, {"error": "Expected application/json."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_REQUEST:
                raise ValueError("Invalid request size.")
            request = json.loads(self.rfile.read(length))
            if not isinstance(request, dict):
                raise ValueError("Expected an object.")
            # Reject nonstandard JSON numbers before they reach the room.
            json.dumps(request, allow_nan=False)
        except (ValueError, RecursionError):
            self.reply(400, {"error": "Invalid request."})
            return
        status, response = self.room_request(request)
        self.reply(status, response)

    def room_request(self, request):
        server = self.server
        with server.room_lock:
            if request.get("room") != server.room_code:
                return 403, {"error": "Incorrect room code."}
            token = request.get("token")
            if not isinstance(token, str):
                token = ""
            player = server.players.get(token)
            if self.path == "/join" and player is None:
                if len(server.players) >= server.seats:
                    return 409, {"error": "The room is full."}
                token = secrets.token_urlsafe(24)
                player = {"slot": len(server.players), "state": None, "revision": 0}
                server.players[token] = player
            if player is None:
                return 403, {"error": "Join the room again."}
            if self.path == "/sync" and "state" in request:
                snapshot = request["state"]
                if not isinstance(snapshot, dict):
                    return 400, {"error": "Invalid trainer state."}
                player["state"] = snapshot
                player["revision"] += 1
            return 200, {
                "token": token,
                "slot": player["slot"],
                "seats": server.seats,
                "players": [
                    {
                        "slot": seat["slot"],
                        "revision": seat["revision"],
                        "state": seat["state"] if seat is player else {
                            key: (seat["state"] or {}).get(key)
                            for key in ("location", "phase", "movement")
                        },
                    }
                    for seat in server.players.values()
                ],
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--players", type=int, choices=range(2, 5), default=2)
    args = parser.parse_args()
    with ThreadingHTTPServer((args.bind, args.port), PlaytestHandler) as server:
        server.room_lock = Lock()
        server.room_code = secrets.token_hex(3).upper()
        server.players = {}
        server.seats = args.players
        print(f"Room code: {server.room_code}", flush=True)
        print(f"Host: http://localhost:{server.server_port}/", flush=True)
        if args.bind != "127.0.0.1":
            print(f"LAN clients: http://<host LAN IP>:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
