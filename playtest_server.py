"""Host Pokémon Masters LAN playtest rooms using the Python standard library."""
import argparse
import json
import secrets
from dataclasses import dataclass, field
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from math import ceil
from pathlib import Path
from threading import Lock
from time import monotonic
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
MAX_REQUEST = 1024 * 1024
MAX_ROOM_SAVE = 4 * MAX_REQUEST + 64 * 1024
MAX_CREATED_ROOMS = 16
ROOM_IDLE_SECONDS = 2 * 60 * 60
CHALLENGE_SECONDS = 120
PLAYER_HEARTBEAT_SECONDS = 15


@dataclass
class Challenge:
    sender: int
    recipient: int
    deadline: float
    identifier: str = field(default_factory=lambda: secrets.token_urlsafe(12))


@dataclass
class Room:
    seats: int
    players: dict = field(default_factory=dict)
    last_active: float = field(default_factory=monotonic)
    saved_states: dict = field(default_factory=dict)
    challenges: dict = field(default_factory=dict)
    mandatory_stops: bool = False

    def connected_players(self, now):
        return [seat for seat in self.players.values()
                if now - seat.get("last_seen", float("-inf")) < PLAYER_HEARTBEAT_SECONDS]

    def finish_challenge(self, challenge, message):
        del self.challenges[challenge.sender]
        for seat in self.players.values():
            if seat["slot"] in (challenge.sender, challenge.recipient):
                seat["notice"] = message

    def expire_challenges(self, now):
        for challenge in list(self.challenges.values()):
            if now < challenge.deadline:
                continue
            recipient = next(seat for seat in self.players.values() if seat["slot"] == challenge.recipient)
            recipient["afk"] = True
            self.finish_challenge(challenge, f"Trainer {challenge.recipient + 1} timed out and is now AFK.")

    def challenge_for(self, slot):
        return next((challenge for challenge in self.challenges.values()
                     if slot in (challenge.sender, challenge.recipient)), None)


def valid_saved_trainer(state):
    if not isinstance(state, dict):
        return False
    fields = {
        "location": str, "phase": str, "cleared": list, "events": dict,
        "revealedWild": list, "team": list, "enemy": list, "bag": dict, "log": list,
    }
    if any(not isinstance(state.get(key), kind) for key, kind in fields.items()):
        return False
    if state["phase"] not in {"choose", "ready", "moving", "fight", "battle-result", "won", "done", "lost"}:
        return False
    if any(type(count) is not int or count < 0 for count in state["bag"].values()):
        return False
    box = state.get("box", [])
    if not isinstance(box, list) or type(state.get("active")) is not int:
        return False
    team = state["team"]
    if len(team) > 6 or not 0 <= state["active"] < max(1, len(team)):
        return False
    if state["phase"] != "choose" and not team:
        return False
    if state["phase"] == "moving":
        movement = state.get("movement")
        if not isinstance(movement, dict):
            return False
        rolled, remaining = movement.get("rolled"), movement.get("remaining")
        if type(rolled) is not int or type(remaining) is not int or not 1 <= remaining <= rolled <= 6:
            return False
    if state["phase"] == "fight" and not state["enemy"]:
        return False
    encounter = state.get("townBattle")
    if encounter is not None and (
        not isinstance(encounter, dict) or encounter.get("kind") not in ("gym", "rival", "trainer")
        or type(encounter.get("team")) not in (int, str)
        or not isinstance(encounter.get("key"), str)
    ):
        return False
    if state["phase"] == "battle-result":
        result = state.get("battleResult")
        if not isinstance(result, dict) or result.get("view") not in ("battle", "wild"):
            return False
        if result.get("returnPhase", "done") not in ("ready", "done"):
            return False
    if any(not isinstance(key, str) for key in state["cleared"]):
        return False
    round_result = state.get("lastRound")
    if round_result is not None:
        if not isinstance(round_result, dict) or not isinstance(round_result.get("sides"), list):
            return False
        for side in round_result["sides"]:
            if not isinstance(side, dict) or not isinstance(side.get("effects"), list):
                return False
            if any(not isinstance(effect, dict) for effect in side["effects"]):
                return False
            if not side.get("blocked") and not isinstance(side.get("diceRolls"), list):
                return False
    reveals = state["revealedWild"]
    if any(not isinstance(pair, list) or len(pair) != 2 or not isinstance(pair[0], str) for pair in reveals):
        return False
    members = team + box + state["enemy"] + [pair[1] for pair in reveals]
    if state.get("wild") is not None:
        members.append(state["wild"])
    return all(
        isinstance(member, dict) and isinstance(member.get("name"), str)
        and all(type(member.get(key)) in (int, float) for key in ("level", "hp", "max"))
        and type(member.get("xp", 0)) in (int, float)
        and isinstance(member.get("moves"), list)
        and all(isinstance(move, str) for move in member["moves"])
        and (member.get("trainerCard") is None or isinstance(member["trainerCard"], str))
        for member in members
    )


class PlaytestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        if self.command in ("GET", "HEAD"):
            path = urlsplit(self.path).path
            if path == "/" or path.endswith((".html", ".js", ".css")):
                self.send_header("Cache-Control", "no-cache")
        super().end_headers()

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
        if self.path not in {"/create-room", "/load-room", "/save-room", "/join", "/sync", "/presence", "/challenge", "/room-options"}:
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
            maximum = MAX_ROOM_SAVE if self.path == "/load-room" else MAX_REQUEST
            if not 0 < length <= maximum:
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
            now = monotonic()
            expired = [
                code for code, room in server.rooms.items()
                if code != server.room_code and now - room.last_active >= ROOM_IDLE_SECONDS
            ]
            for code in expired:
                del server.rooms[code]
            loading = self.path == "/load-room"
            creating = loading or self.path == "/create-room"
            if creating:
                save = request.get("save") if loading else None
                if loading and (not isinstance(save, dict) or type(save.get("version")) is not int or save["version"] != 1):
                    return 400, {"error": "Choose a version 1 room save."}
                seats = save.get("seats") if loading else request.get("seats")
                if type(seats) is not int or not 1 <= seats <= 4:
                    return 400, {"error": "Choose a room size from 1 to 4 players."}
                saved_states = {}
                if loading:
                    states = save.get("players")
                    if not isinstance(states, list) or len(states) != seats:
                        return 400, {"error": "The save has an invalid player list."}
                    for slot, state in enumerate(states):
                        if state is None:
                            continue
                        if not valid_saved_trainer(state) or len(json.dumps(state, ensure_ascii=False, separators=(",", ":")).encode()) > MAX_REQUEST:
                            return 400, {"error": f"The save has invalid progress for Trainer {slot + 1}."}
                        saved_states[slot] = state
                if len(server.rooms) - 1 >= MAX_CREATED_ROOMS:
                    return 503, {"error": "The server has reached its room limit. Try again later."}
                code = secrets.token_hex(3).upper()
                while code in server.rooms:
                    code = secrets.token_hex(3).upper()
                server.rooms[code] = Room(seats, saved_states=saved_states)
            else:
                code = request.get("room", server.room_code) if self.path == "/join" else request.get("room")
                if not isinstance(code, str) or code not in server.rooms:
                    return 404, {"error": "Room code not found or the room expired."}
            room = server.rooms[code]
            token = request.get("token")
            if not isinstance(token, str):
                token = ""
            player = room.players.get(token)
            if (creating or self.path == "/join") and player is None:
                if len(room.players) >= room.seats:
                    return 409, {"error": "The room is full."}
                token = secrets.token_urlsafe(24)
                slot = len(room.players)
                player = {"slot": slot, "state": room.saved_states.pop(slot, None), "revision": 0,
                          "afk": False, "notice": ""}
                room.players[token] = player
            if player is None:
                return 403, {"error": "Join the room again."}
            player["last_seen"] = now
            connected = room.connected_players(now)
            room.expire_challenges(now)
            slot = player["slot"]
            challenge = room.challenge_for(slot)
            if self.path == "/room-options":
                if slot != 0:
                    return 403, {"error": "Only Trainer 1 can change room options."}
                mandatory_stops = request.get("mandatoryStops")
                if type(mandatory_stops) is not bool:
                    return 400, {"error": "Choose whether to enable mandatory stops."}
                room.mandatory_stops = mandatory_stops
            if self.path == "/presence":
                afk = request.get("afk")
                if type(afk) is not bool:
                    return 400, {"error": "Choose whether you're AFK."}
                player["afk"] = afk
                player["notice"] = ""
                if afk and challenge:
                    room.finish_challenge(challenge, f"Challenge canceled. Trainer {slot + 1} went AFK.")
            if self.path == "/challenge":
                action = request.get("action")
                if action == "send":
                    target = request.get("target")
                    if type(target) is not int or target == slot:
                        return 400, {"error": "Choose another trainer to challenge."}
                    opponent = next((seat for seat in connected if seat["slot"] == target), None)
                    if not opponent or opponent["afk"] or player["afk"]:
                        return 409, {"error": "Both trainers must be available."}
                    if challenge or room.challenge_for(target):
                        return 409, {"error": "One of these trainers already has a pending challenge."}
                    room.challenges[slot] = Challenge(slot, target, now + CHALLENGE_SECONDS)
                    player["notice"] = opponent["notice"] = ""
                elif action in ("accept", "decline"):
                    if not challenge or challenge.recipient != slot or request.get("challenge") != challenge.identifier:
                        return 409, {"error": "That challenge is no longer available."}
                    verb = "accepted" if action == "accept" else "declined"
                    room.finish_challenge(challenge, f"Trainer {slot + 1} {verb} the challenge.")
                else:
                    return 400, {"error": "Choose a challenge action."}
            challenge = room.challenge_for(slot)
            saving = self.path == "/save-room"
            if saving and player["slot"] != 0:
                return 403, {"error": "Only Trainer 1 can save the room."}
            if (self.path == "/sync" or saving) and "state" in request:
                snapshot = request["state"]
                if not isinstance(snapshot, dict):
                    return 400, {"error": "Invalid trainer state."}
                player["state"] = snapshot
                player["revision"] += 1
            room.last_active = now
            if saving:
                states = [room.saved_states.get(slot) for slot in range(room.seats)]
                for seat in room.players.values():
                    states[seat["slot"]] = seat["state"]
                return 200, {"version": 1, "seats": room.seats, "players": states}
            return 200, {
                "room": code,
                "token": token,
                "slot": player["slot"],
                "seats": room.seats,
                "mandatoryStops": room.mandatory_stops,
                "notice": player["notice"],
                "challenge": {
                    "id": challenge.identifier, "sender": challenge.sender, "recipient": challenge.recipient,
                    "seconds": max(0, ceil(challenge.deadline - now)),
                } if challenge else None,
                "players": [
                    {
                        "slot": seat["slot"],
                        "revision": seat["revision"],
                        "afk": seat["afk"],
                        "state": seat["state"] if seat is player else {
                            key: (seat["state"] or {}).get(key)
                            for key in ("location", "phase", "movement")
                        },
                    }
                    for seat in connected
                ],
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--players", type=int, choices=range(1, 5), default=2,
                        help="Room seats. Use 1 for solo play (default: 2).")
    args = parser.parse_args()
    with ThreadingHTTPServer((args.bind, args.port), PlaytestHandler) as server:
        server.room_lock = Lock()
        server.room_code = secrets.token_hex(3).upper()
        server.rooms = {server.room_code: Room(args.players)}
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
