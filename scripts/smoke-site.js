// Run against the public production origin or a local Vite preview.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const base = new URL(process.argv[2] || "https://hero-hunt-mlbb.vercel.app");
assert.ok(["localhost","127.0.0.1"].includes(base.hostname) ||
  base.origin === "https://hero-hunt-mlbb.vercel.app");
async function request(path, options) {
  const response = await fetch(new URL(path,base), {
    signal: AbortSignal.timeout(15000), redirect:"error", ...options,
  });
  assert.ok(response.ok, path + " HTTP " + response.status);
  return response;
}
const home = await (await request("/")).text();
assert.match(home, /<title>Hero Hunt/);
const script = home.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
assert.ok(script);
assert.match((await request(script)).headers.get("content-type"), /javascript/);
for (const route of ["/play/room", "/play/audio", "/play/solo"]) {
  assert.ok((await (await request(route)).text()).includes(script),route);
}
console.log("Guest web routes and JavaScript asset OK");
const players = [randomBytes(24).toString("hex"), randomBytes(24).toString("hex")];
let code;
async function party(i, action) {
  const response = await request("/api/party", {
    method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+players[i]},
    body:JSON.stringify({action, name:"QA-"+i, code}),
  });
  assert.match(response.headers.get("cache-control") || "", /no-store/);
  return response.json();
}
const created = await party(0,"create");
code = created.code;
assert.match(code,/^\d{6}$/);
let joined = false;
try {
  await party(1,"join");
  joined = true;
  const host = await party(0,"read");
  assert.equal(host.players.length,2);
  assert.equal(host.privateCards,true);
  await party(0,"start");
  const guest = await party(1,"read");
  assert.equal(guest.phase,"tanya");
  assert.equal(guest.players.find(p => p.id === guest.me).image, undefined);
  assert.ok(guest.players.find(p => p.id !== guest.me).image);
  console.log("Two independent sessions shared a room with private cards.");
} finally {
  try { if (joined) await party(1,"leave"); } finally { await party(0,"leave"); }
}
