import { QRCodeSVG } from "qrcode.react";
import { usePrivateCard } from "./HoldCard.jsx";
import { recordActivity } from "./activity.js";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PageIntro } from "./components.jsx";
import { gameSound, playTone } from "./store.js";

async function request(token, body) {
  const response = await fetch("/api/party", { signal: AbortSignal.timeout(10000), method: "POST", headers: {
    Authorization: "Bearer " + token, "Content-Type": "application/json",
  }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
const fallback = new Map();
function read(key) {
  try { return localStorage.getItem(key) || sessionStorage.getItem(key); }
  catch { return fallback.get(key); }
}
function save(key, value) {
  fallback.set(key, value);
  try {
    if (value) localStorage.setItem(key, value);
    else { localStorage.removeItem(key); sessionStorage.removeItem(key); }
  } catch { /* This tab can continue in memory. */ }
}
function sessionToken() {
  let token = read("party.token");
  if (!token) {
    token = Array.from(crypto.getRandomValues(new Uint8Array(24)), n => n.toString(16).padStart(2, "0")).join("");

  }
  save("party.token", token);
  return token;
}
export default function PartyPage() {
  const [code, setCode] = useState(() => read("party.room") || "");
  const [room, setRoom] = useState(null);
  const [name, setName] = useState("");
  const [entry, setEntry] = useState(() => new URLSearchParams(location.search).get("room")?.replace(/\D/g, "").slice(0,6) || "");
  const [mode, setMode] = useState("private");
  const [notice, setNotice] = useState("");
  const sending = useRef(false);
  const invite = location.origin + "/play/room?room=" + code;
  async function share(value) {
    try {
      if (value === invite && navigator.share) await navigator.share({ url: invite });
      else { await navigator.clipboard.writeText(value); setNotice("Disalin ke papan klip."); }
    } catch { setNotice(value); }
  }
  const [question, setQuestion] = useState("");
  const [historyMine, setHistoryMine] = useState(true);
  const [guess, setGuess] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState(Date.now);
  const generation = useRef(0);
  useEffect(() => {
    if (!code) return;
    let stopped = false, timer, polling = false, failures = 0;
    function resume() {
      clearTimeout(timer);
      if (!document.hidden && !polling) poll();
    }
    async function poll() {
      if (document.hidden) return;
      if (sending.current) { timer = setTimeout(poll, 1000); return; }
      polling = true;
      const version = generation.current;
      try {
        const snapshot = await request(sessionToken(), { code, action: "read" });
        failures = 0;
        if (!stopped && version === generation.current) { setRoom(snapshot); setError(""); }
      } catch (e) {
        failures++;
        if (!stopped && version === generation.current) {
          if (/belum bergabung|kedaluwarsa/.test(e.message)) {
            reset();
            setError(e.message);
            return;
          }
          setError("Koneksi terganggu. Menghubungkan kembali…");
        }
      } finally { polling = false; }
      if (!stopped && !document.hidden) timer = setTimeout(poll, Math.min(12000, 2000 * 2 ** failures));
    }
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    poll();
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      stopped = true; clearTimeout(timer); };
  }, [code]);
  useEffect(() => {
    if (!room?.deadline) return;
    setTime(Date.now());
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [room?.deadline]);
  useEffect(() => { setGuess(""); setQuestion(""); }, [room?.turn]);
  async function send(action, value) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setError(""); generation.current++;
    try {
      const snapshot = await request(sessionToken(), { action, mode, value, code: code || entry, name, turn: room?.turn });
      if (action === "start") gameSound("clash");
      if (action === "vote") gameSound("ballot");
      if (action === "rematch") gameSound("rematch");
      if (action === "guess") playTone(snapshot.players.find(p => p.id === snapshot.me)?.status === "benar");
      if (snapshot.left) { reset(); return; }
      save("party.room", snapshot.code);
      setRoom(snapshot); setCode(snapshot.code);
    } catch (e) { setError(e.message); }
    finally { sending.current = false; generation.current++; setBusy(false); }
  }
  function reset() {
    generation.current++;
    save("party.room", null);
    setNotice(""); setCode(""); setRoom(null); setError("");
  }
  const lastTurn = useRef(null);
  useEffect(() => {
    if (room?.active === room?.me && room?.turn && lastTurn.current !== room.turn) gameSound("turn");
    lastTurn.current = room?.turn;
  }, [room?.turn, room?.active, room?.me]);
  useEffect(() => {
    if (room?.phase === "selesai") recordActivity({
      id: room.code + "-" + room.game + "-" + room.me, mode: "multiplayer",
      correct: Number(room.players.find(p => p.id === room.me)?.status === "benar"), total: 1, date: Date.now(),
    });
  }, [room]);
  const previousVotes = useRef(0);
  useEffect(() => {
    if (room?.votesIn > previousVotes.current && room.active === room.me) gameSound("ballot");
    previousVotes.current = room?.votesIn || 0;
  }, [room?.votesIn, room?.active, room?.me]);
  const previousPhase = useRef(null);
  const warned = useRef(null);
  useEffect(() => {
    if (previousPhase.current === "voting" && room?.phase === "tebak") gameSound("vote");
    if (previousPhase.current && previousPhase.current !== "selesai" && room?.phase === "selesai") gameSound(room.players.find(p => p.id === room.me)?.status === "benar" ? "victory" : "defeat");
    previousPhase.current = room?.phase;
  }, [room?.phase]);
  useEffect(() => {
    const remaining = (room?.deadline || 0) - time;
    const key = room?.game + "-" + room?.turn + "-" + room?.phase + Math.ceil(remaining / 1000);
    if (room?.active === room?.me && remaining > 0 && remaining <= 5000 && warned.current !== key) {
      warned.current = key;
      gameSound("urgent");
    }
  }, [time, room?.deadline, room?.game, room?.turn, room?.phase, room?.active, room?.me]);
  const active = room?.players.find(p => p.id === room.active);
  const mine = room && room.me === room.active;
  const host = room && room.me === room.host;
  const play = room && !["lobi", "selesai"].includes(room.phase);
  const latest = room?.log.at(-1);
  const sealed = play && room.privateCards !== false;
  const card = usePrivateCard([code, room?.game, room?.turn, room?.phase, room?.deadline, time >= room?.deadline, error].join("/"));
  const ranked = room?.phase === "selesai" ? [...room.players].sort((a,b) =>
    Number(b.status === "benar") - Number(a.status === "benar") || b.lives - a.lives) : room?.players;
  return <div className={"page-width party-page " + (play ? "party-playing" : "")}>
    <PageIntro eyebrow="MULTIPLAYER · 2–9 PEMAIN" title="Siapa hero gue?">Temanmu melihat kartumu. Cari tahu isinya dengan pertanyaan ya atau tidak.</PageIntro>
    {error && <p role="alert" className="party-error">{error}</p>}
    {!room && !code && <section className="party-panel">
      <label>Nama panggilan<input maxLength="24" value={name} onChange={e => setName(e.target.value)} autoComplete="nickname" /></label>
      <label>Privasi kartu<select value={mode} onChange={e => setMode(e.target.value)}>
        <option value="private">Main Satu Ruangan · privat</option>
        <option value="open">Main Jarak Jauh · terbuka</option>
      </select></label>
      <button disabled={busy || !name.trim()} onClick={() => send("create")}>Buat room</button>
      <label>Kode room teman<input inputMode="numeric" maxLength="6" value={entry} onChange={e => setEntry(e.target.value.replace(/\D/g, ""))} /></label>
      <button disabled={busy || !name.trim() || entry.length !== 6} onClick={() => send("join")}>Gabung room</button>
      <Link className="text-link" to="/play">Sendirian? Main Solo Classic →</Link>
    </section>}
    {!room && code && <section className="party-panel">Menghubungkan ke room {code}… <button onClick={reset}>Kembali ke lobi</button></section>}
    {room && <>
      <section className="party-panel">
        <h2>{room.phase === "lobi" ? "Lobi" : room.phase === "selesai" ? "Semua kartu terbuka" : "Meja permainan"} · {code}</h2>
        {room.phase === "lobi" && <p>Bagikan kode enam digit ini ke temanmu. {room.players.length}/9 pemain sudah bergabung.</p>}
        {room.phase === "lobi" && <>
          <div className="party-actions">
            <button onClick={() => share(code)}>Salin kode</button>
            <button className="quiet" onClick={() => share(invite)}>Bagikan tautan</button>
          </div>
          <details><summary>Kode QR undangan</summary><QRCodeSVG value={invite} marginSize={4}/></details>
          <output>{notice}</output>
        </>}
        {room.phase !== "selesai" && <small>{room.privateCards !== false ? "Satu ruangan · tahan kartu teman hingga 4 detik" : "Jarak jauh · kartu teman terbuka"}</small>}
        {play && <div className="party-actions">{["👏","🔥","😂","💪"].map(x => <button key={x} disabled={busy} className="quiet" onClick={() => send("react", x)}>{x}</button>)}</div>}
        <div key={room.game} className="party-cards" data-phase={room.phase}>{ranked.map((p,i) => <article key={p.id} className={play && p.id === room.active ? "current" : ""}>
          {room.phase !== "lobi" && (sealed && p.id !== room.me ? card(p) : p.image && !sealed ? <img loading="lazy" src={p.image} alt={"Kartu milik " + p.name} /> : <div className="party-back" aria-label="Kartumu tertutup">?</div>)}
          {!sealed && p.reference && <details><summary>Potret pembanding</summary><img src={p.reference} alt="Hero yang sama pada gambar lain" /></details>}
          <strong>{room.phase === "selesai" && "#" + (i+1) + " "}{p.name}{p.id === room.me && " (kamu)"}</strong>
          <small>{p.online ? "● Online" : "○ Offline"} {p.emoji}</small>
          {host && p.id !== room.me && room.phase === "lobi" && <button className="quiet" disabled={busy} onClick={() => send("kick", p.id)}>Keluarkan</button>}
          {!sealed && p.hero && <span>{p.hero} · {p.skin}</span>}
          {room.phase !== "lobi" && <small>{p.status === "main" ? p.lives + " nyawa" : p.status === "benar" ? "Berhasil" : p.status === "keluar" ? "Keluar" : "Nyawa habis"}</small>}
        </article>)}</div>
        {room.phase === "lobi" && host && <label>Pilihan kartu<select value={room.skinMode} disabled={busy} onChange={e => send("skins", e.target.value)}><option value="default">Default · semua hero</option><option value="mixed">Campuran · default lebih sering</option><option value="all">Semua skin · acak</option><option value="simple" hidden>Latihan</option></select></label>}
        {room.phase === "lobi" && host && <label>Tempo permainan<select value={room.pace} onChange={e => send("configure", e.target.value)}><option value="fast">Cepat · 30 / 15 / 15 detik</option><option value="relaxed">Santai · 90 / 30 / 45 detik</option></select></label>}
        {room.phase === "lobi" && (host ? <button disabled={busy || room.players.length < 2} onClick={() => send("start")}>Mulai permainan</button> : <p>Menunggu host memulai.</p>)}
        {room.phase === "lobi" && <button className="quiet" disabled={busy} onClick={() => send("leave")}>Keluar dari lobi</button>}
        {room.phase === "selesai" && host && <button disabled={busy} onClick={() => send("rematch")}>Main lagi bersama</button>}
        {room.phase === "selesai" && !host && <p>Menunggu host membuka ronde baru.</p>}
        {room.phase !== "lobi" && <button className="quiet" onClick={() => send("leave")}>Keluar room</button>}
      </section>
      {play && <section key={room.turn} className="party-panel party-turn">
        <progress aria-label="Waktu tersisa" value={Math.max(0,room.deadline - time)}
          max={1000 * (room.phase === "tanya" ? (room.pace === "fast" ? 30 : 90) : room.pace === "fast" ? 15 : room.phase === "voting" ? 30 : 45)}/>
        {!sealed && !mine && active.image && <img className="active-player-card" src={active.image} alt={"Kartu " + active.name} />}
        <h2>{mine ? "Giliranmu" : "Giliran " + active.name} · <span
          className={room.deadline - time <= 5000 ? "countdown" : ""}
          key={Math.ceil((room.deadline - time) / 1000)}>{Math.max(0, Math.ceil((room.deadline - time) / 1000))} dtk</span></h2>
        {mine && room.phase === "tanya" && <form onSubmit={e => { e.preventDefault(); send("ask", question); }}>
          <label>Pertanyaan ya/tidak<input maxLength="180" placeholder="Apakah hero gue seorang Mage?" value={question} onChange={e => setQuestion(e.target.value)} /></label>
          <button disabled={busy || !question.trim()}>Tanya teman</button>
        </form>}
        {room.phase === "voting" && <>
          <strong className="question">{latest.question}</strong>
          {sealed && !mine && !room.voted && card(active, true)}
          <output key={room.votesIn}>{room.votesIn} / {room.eligible} suara masuk</output>
          <p>Jawab berdasarkan kemampuan dasar hero. Skin hanya tampilan.</p>
          {mine || room.voted ? <p>{room.voted ? "Suaramu masuk." : "Menunggu suara teman."}</p> : <div className="party-actions">{["Ya", "Tidak", "Ragu"].map(v => <button key={v} disabled={busy} onClick={() => send("vote", v)}>{v}</button>)}</div>}
        </>}
        {room.phase === "tebak" && latest.counts && <output>{Object.entries(latest.counts).map(([v,n]) => v+" "+n).join(" · ")}</output>}
        {mine && room.canClarify && <button disabled={busy} onClick={() => send("clarify")}>Perjelas pertanyaan sekali</button>}
        {mine && room.phase !== "voting" && <form onSubmit={e => { e.preventDefault(); if (confirm("Kunci tebakan? Jika salah, satu nyawa hilang.")) send("guess", guess); }}>
          <label>Tebakanmu<input list="heroes" autoComplete="off" value={guess} onChange={e => setGuess(e.target.value)}/><datalist id="heroes">{room.choices.slice().sort().map(h => <option key={h}>{h}</option>)}</datalist></label>
          <div className="party-actions"><button disabled={busy || !room.choices.includes(guess)}>Tebak hero</button><button type="button" className="quiet" disabled={busy} onClick={() => send("pass")}>Lewati giliran</button></div>
        </form>}
      </section>}
      {room.log.length > 0 && <section className="party-panel"><h2>Riwayat pertanyaan</h2><label><input type="checkbox" checked={historyMine} onChange={e => setHistoryMine(e.target.checked)} /> Hanya pertanyaanku</label><ol>{room.log.filter(e => !historyMine || e.id === room.me).slice().reverse().map((e,i) => <li key={room.log.length-i}><strong>{room.players.find(p => p.id === e.id)?.name}</strong> · {e.question || e.result}{e.counts && <small>{Object.entries(e.counts).map(([v,n]) => v + " " + n).join(" · ")}</small>}</li>)}</ol></section>}
    </>}
  </div>;
}
