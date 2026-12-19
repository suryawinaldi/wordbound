import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { act, choices, create, heartbeat, tick, view } from "../server/party-game.js";

test("sembilan kartu unik dan respons pribadi, tiga nyawa serta voting pemain selesai", () => {
  const r = create("123456", "P0", "k0");
  for (let i=1; i<9; i++) act(r,"k"+i,{action:"join",name:"P"+i});
  assert.throws(() => act(r,"x",{action:"join",name:"X"}));
  act(r,"k0",{action:"start"},0);
  assert.equal(new Set(r.players.map(p=>p.hero)).size,9);
  for (const p of r.players) {
    const visible = view(r,p.token);
    assert.equal(visible.players.find(x=>x.id===p.id).image,undefined);
    assert.equal(visible.players.find(x=>x.id===p.id).reference,undefined);
    assert.ok(visible.players.every(x=>!x.hero && !x.token));
    assert.ok(existsSync("public"+p.image));
  }
  const move = (key,action,value) => act(r,key,{action,value,turn:r.turn},0);
  move("k0","guess",r.players[0].hero);
  move("k1","ask","Mage?");
  for (const p of r.players.filter(p=>p.token!=="k1")) move(p.token,"vote","Ragu");
  assert.equal(view(r,"k1").canClarify,true);
  move("k1","clarify");
  move("k1","ask","Punya role Mage?");
  tick(r,31000);
  assert.throws(()=>move("k1","clarify"));
  const wrong = choices.find(x=>x!==r.players[1].hero);
  for (let life=2; life>=0; life--) {
    move("k1","guess",wrong);
    assert.equal(r.players[1].lives,life);
    if (life) while(r.index!==1) move(r.players[r.index].token,"pass");
  }
  while(r.phase!=="selesai") move(r.players[r.index].token,"guess",r.players[r.index].hero);
  assert.ok(view(r,"k1").players.every(x=>x.hero && x.skin));
});

test("semua entri Splash dapat diundi dan merujuk ke kartu lokal", async () => {
  const { default: deck } = await import("../server/party-skins.json", { with: { type: "json" } });
  assert.equal(choices.length, 133);
  let count = 0;
  for (const hero of choices) {
    const cards = deck[hero];
    assert.ok(cards.length > 0, hero);
    for (const [skin, id, reference] of cards) {
      count++;
      assert.ok(skin);
      assert.match(id, /^[0-9a-f]{40}$/);
      assert.ok(existsSync("public/assets/party/splash/" + id + ".webp"), hero + " " + skin);
      if (reference) assert.ok(cards.some(card => card[1] === reference && reference !== id));
    }
  }
  assert.equal(count, 1066);
});

test("fast rooms remove idle players and support rematches", () => {
  const room = create("654321", "A", "a");
  act(room, "b", { action: "join", name: "B" });
  act(room, "a", { action: "start" }, 0);
  assert.equal(room.deadline, 30000);
  tick(room, room.deadline);
  tick(room, room.deadline);
  tick(room, room.deadline);
  assert.equal(room.players[0].status, "keluar");
  tick(room, room.deadline);
  assert.equal(room.phase, "selesai");
  const next = create("654322", "C", "c");
  act(next, "d", { action: "join", name: "D" });
  act(next, "c", { action: "start" });
  for (const player of next.players) act(next, player.token, { action: "guess", value: player.hero, turn: next.turn });
  act(next, "c", { action: "rematch" });
  assert.equal(next.game, 2);
  assert.equal(next.phase, "lobi");
  assert.ok(next.players.every(p => !p.hero && p.lives === 3));
});

test("default deck maps every hero to an existing illustration", async () => {
  const { default: defaults } = await import("../server/default-skins.json", { with: { type: "json" } });
  const { default: deck } = await import("../server/party-skins.json", { with: { type: "json" } });
  assert.equal(Object.keys(defaults).length, choices.length);
  for (const hero of choices) {
    assert.ok(deck[hero].some(card => card[1] === defaults[hero]), hero);
    assert.ok(existsSync("public/assets/party/splash/" + defaults[hero] + ".webp"));
  }
  const room = create("654321", "A", "a");
  act(room, "b", { action: "join", name: "B" });
  act(room, "a", { action: "skins", value: "default" });
  act(room, "a", { action: "start" });
  for (const player of room.players) assert.equal(player.image, "/assets/party/splash/" + defaults[player.hero] + ".webp");
});

test("private cards hide references and identities through the last turn", () => {
  for (const mode of [undefined, "open"]) {
    const r = create("123456","Host","a",mode);
    act(r,"b",{action:"join",name:"Guest"});
    act(r,"a",{action:"start"});
    act(r,"a",{action:"guess",value:r.players[0].hero,turn:r.turn});
    assert.equal(view(r,"a").players[0].image, undefined);
    const guest = view(r,"b");
    assert.equal(guest.privateCards, mode !== "open");
    assert.ok(guest.players[0].image);
    assert.ok(guest.players.every(p => !p.hero && !p.skin && !p.token));
    if (!mode) assert.ok(guest.players.every(p => !p.reference));
    act(r,"b",{action:"guess",value:r.players[1].hero,turn:r.turn});
    assert.ok(view(r,"b").players.every(p => p.hero && p.image));
    act(r,"a",{action:"leave"});
    assert.equal(view(r,"b").host,r.players[1].id);
    act(r,"b",{action:"rematch"});
    assert.equal(r.players.length,1);
  }
});

test("lobby permissions, duplicate names and host disconnection", () => {
  const room = create("123456","Host","a");
  assert.throws(() => act(room,"b",{action:"join",name:" HOST "}));
  act(room,"b",{action:"join",name:"Guest"});
  const [a,b] = room.players;
  assert.throws(() => act(room,"b",{action:"kick",value:a.id}));
  heartbeat(room,"b",a.seen + 36000);
  assert.equal(view(room,"b").host,b.id);
  act(room,"b",{action:"kick",value:a.id});
  assert.throws(() => view(room,"a"));
});

test("Redis probe isolates data, expires quickly and checks stale updates", async t => {
  const { verifyRedis } = await import("../server/party-api.js");
  const keys = ["KV_REST_API_URL", "KV_REST_API_TOKEN"];
  const saved = keys.map(k => process.env[k]);
  t.after(() => keys.forEach((k,i) => {
    if (saved[i] === undefined) delete process.env[k];
    else process.env[k] = saved[i];
  }));
  process.env.KV_REST_API_URL = "https://redis.invalid";
  process.env.KV_REST_API_TOKEN = "test";
  const records = new Map();
  let lag = true;
  const request = t.mock.method(globalThis, "fetch", async (_, opts) => {
    const [op, arg, , key, prev, value, ttl] = JSON.parse(opts.body);
    if (op === "GET") {
      assert.equal(opts.headers["upstash-sync-token"], "test-version");
      if (lag) { lag = false; return Response.json({result:null}); }
      return Response.json({result:records.get(arg)});
    }
    assert.equal(op, "EVAL");
    assert.match(key, /^herohunt:probe:/);
    assert.equal(ttl,60);
    if ((records.get(key) ?? "") !== prev) return Response.json({result:0});
    records.set(key,value);
    return Response.json({result:1}, {headers:{"upstash-sync-token":"test-version"}});
  });
  await verifyRedis();
  assert.deepEqual([...records.values()],["two"]);
  request.mock.mockImplementation(async () => Response.json({result:1}));
  await assert.rejects(verifyRedis, /Redis/);
});
