"""Integration check against an isolated local Vite room."""
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from secrets import token_hex
import json
import os

url = os.environ.get("HUNT_BASE_URL", "http://localhost:5173") + "/api/party"
tokens = [token_hex(24) for _ in range(9)]
def send(i, action, **kwargs):
    data = json.dumps(dict(name=f"Player {i}", action=action, **kwargs)).encode()
    with urlopen(Request(url, data, {"Content-Type":"application/json","Authorization":"Bearer "+tokens[i]}), timeout=12) as response:
        return json.load(response)

code = send(0, "create", mode="open")["code"]
with ThreadPoolExecutor(8) as pool:
    list(pool.map(lambda i: send(i, "join", code=code),range(1,9)))
    start = send(0, "start", code=code)
    assert not start["privateCards"] and len(start["players"]) == 9
    for i in range(9):
        snapshot = send(i, "read", code=code)
        assert all(bool(p.get("image")) == (p["id"] != snapshot["me"]) for p in snapshot["players"])
    turn = start["turn"]
    send(0,"ask",code=code,turn=turn,value="Tank?")
    list(pool.map(lambda i: send(i,"vote",code=code,turn=turn,value="Ya"),range(1,9)))
    result = send(0,"read",code=code)
    assert result["phase"] == "tebak" and result["log"][-1]["counts"]["Ya"] == 8
    send(0,"leave",code=code)
    assert send(1,"read",code=code)["host"] != start["host"]
print("Nine players, open cards, concurrent joins and votes passed")
