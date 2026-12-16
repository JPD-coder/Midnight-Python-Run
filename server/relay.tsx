// Midnight Python Run: play tracker and feedback collector.
// The game posts small JSON pings to /hit (visit, start, end) and feedback forms to /feedback.
// It also keeps Challenge sign-ups (/signup) and the shared leaderboard (/score, /scores).
// Private pages (need ?key=...): /stats, /feedback, /feedback.csv, /signups, /signups.csv. Play pings carry no names, emails or IP addresses.
import { appendFile, mkdir, readFile } from "node:fs/promises";

const DIR = Bun.env.DATA_DIR || "/data";
const KEY = Bun.env.STATS_KEY || "";
const HITS = DIR + "/hits.jsonl", FEED = DIR + "/feedback.jsonl", SIGN = DIR + "/signups.jsonl", SCOR = DIR + "/scores.jsonl";
await mkdir(DIR, { recursive: true }).catch(() => {});

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", ...CORS } });
const html = (s: string, status = 200) => new Response(s, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const clip = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : 0; };

async function readAll(file: string): Promise<any[]> {
  try { const t = await readFile(file, "utf8"); return t.split("\n").filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
}
async function body(req: Request): Promise<any> { const t = await req.text(); if (t.length > 8000) throw new Error("too big"); return JSON.parse(t); }

// simple per-id rate limit so one browser cannot flood the files
const seen = new Map<string, { n: number; t: number }>();
function limited(id: string, max: number) { const now = Date.now(), r = seen.get(id); if (!r || now - r.t > 3600e3) { seen.set(id, { n: 1, t: now }); if (seen.size > 20000) seen.clear(); return false; } r.n++; return r.n > max; }

const day = (ts: number) => new Date(ts - 5 * 3600e3).toISOString().slice(0, 10); // US Eastern (standard) day
const PAGE = (title: string, inner: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{font:15px/1.45 system-ui,sans-serif;background:#120c16;color:#ece8f0;margin:0;padding:18px}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:22px 0 8px;color:#f5a623}
.sub{color:#a9a6b0;font-size:13px;margin-bottom:14px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.tiles div{background:#1d1524;border-radius:12px;padding:12px;text-align:center}
.tiles b{display:block;font-size:26px;color:#f5a623}.tiles span{font-size:12px;color:#cfc9d6}table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #2c2433;vertical-align:top}
th{color:#a9a6b0}a{color:#7ea2ff}.wrap{overflow:auto}.card{background:#1d1524;border-radius:12px;padding:12px 14px;margin-bottom:10px}.card b{color:#f5a623}.q{color:#a9a6b0}</style>
<h1>${esc(title)}</h1>${inner}`;

function tally(rows: any[], f: (r: any) => string) { const m = new Map<string, number>(); for (const r of rows) { const k = f(r) || "(blank)"; m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]); }
const tallyTable = (name: string, t: [string, number][]) => `<h2>${esc(name)}</h2><div class="wrap"><table>${t.map(([k, n]) => `<tr><td>${esc(k)}</td><td>${n}</td></tr>`).join("") || "<tr><td>No data yet</td></tr>"}</table></div>`;

async function statsPage(key: string) {
  const H = await readAll(HITS), ids = new Set(H.map(h => h.id)), v = H.filter(h => h.ev === "visit"), s = H.filter(h => h.ev === "start"), e = H.filter(h => h.ev === "end");
  const avg = e.length ? Math.round(e.reduce((a, h) => a + (h.score || 0), 0) / e.length) : 0, py = e.reduce((a, h) => a + (h.caught || 0), 0), top = e.reduce((a, h) => Math.max(a, h.score || 0), 0);
  const days = new Map<string, any>();
  for (const h of H) { const d = day(h.ts); const r = days.get(d) || { ids: new Set(), visit: 0, start: 0, end: 0, practice: 0, challenge: 0, py: 0 }; r.ids.add(h.id); if (h.ev in r) r[h.ev]++; if (h.ev === "start" && (h.mode === "practice" || h.mode === "challenge")) r[h.mode]++; if (h.ev === "end") r.py += h.caught || 0; days.set(d, r); }
  const rows = [...days.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([d, r]) => `<tr><td>${d}</td><td>${r.ids.size}</td><td>${r.visit}</td><td>${r.start}</td><td>${r.end}</td><td>${r.practice}</td><td>${r.challenge}</td><td>${r.py}</td></tr>`).join("");
  return PAGE("Midnight Python Run · Play Tracker", `<div class="sub">Players are counted by a random ID saved in each browser. No names, emails or IP addresses are stored. Days are US Eastern. · <a href="/feedback?key=${encodeURIComponent(key)}">Feedback</a> · <a href="/signups?key=${encodeURIComponent(key)}">Sign-ups and leaderboard</a></div>
<div class="tiles"><div><b>${ids.size}</b><span>Players</span></div><div><b>${v.length}</b><span>Visits</span></div><div><b>${s.length}</b><span>Games started</span></div><div><b>${e.length}</b><span>Games finished</span></div><div><b>${py}</b><span>Pythons removed</span></div><div><b>${avg}</b><span>Average score</span></div><div><b>${top}</b><span>Top score</span></div></div>
<h2>By day</h2><div class="wrap"><table><tr><th>Day</th><th>Players</th><th>Visits</th><th>Started</th><th>Finished</th><th>Practice</th><th>Challenge</th><th>Pythons</th></tr>${rows || '<tr><td colspan="8">No plays yet</td></tr>'}</table></div>
${tallyTable("Games started by mode", tally(s, h => h.mode))}${tallyTable("Games started by location", tally(s, h => h.loc))}${tallyTable("Games started by hunter", tally(s, h => h.hunter))}${tallyTable("Games started by build", tally(s, h => h.build))}`);
}

const QS: [string, string][] = [["rating", "Overall rating (1-5)"], ["driving", "Driving and steering"], ["speed", "Vehicle speed"], ["capture", "Capturing pythons"], ["clear", "Was it clear what to do?"], ["again", "Would you play again?"], ["best", "Favorite part"], ["fix", "What should we fix or add?"]];
async function feedbackPage(key: string) {
  const F = (await readAll(FEED)).sort((a, b) => b.ts - a.ts), rated = F.filter(f => f.a && +f.a.rating > 0), avg = rated.length ? (rated.reduce((a, f) => a + +f.a.rating, 0) / rated.length).toFixed(1) : "0";
  const cards = F.map(f => `<div class="card"><b>${esc(f.name || "Anonymous")}</b> · ${esc(new Date(f.ts).toLocaleString("en-US", { timeZone: "America/New_York" }))} · ${esc(f.mode || "")} ${f.score ? "· score " + num(f.score) : ""} · build ${esc(f.build || "")}<br>${QS.map(([k, q]) => f.a && f.a[k] ? `<span class="q">${esc(q)}:</span> ${esc(f.a[k])}<br>` : "").join("")}</div>`).join("");
  return PAGE("Midnight Python Run · Feedback", `<div class="sub">${F.length} responses · average rating ${avg} of 5 · <a href="/feedback.csv?key=${encodeURIComponent(key)}">Download spreadsheet</a> · <a href="/stats?key=${encodeURIComponent(key)}">Play tracker</a></div>
${QS.slice(0, 6).map(([k, q]) => tallyTable(q, tally(F, f => f.a && f.a[k]))).join("")}<h2>Responses (newest first)</h2>${cards || '<div class="card">No feedback yet</div>'}`);
}
async function feedbackCsv() { const F = await readAll(FEED), cell = (s: unknown) => { let v = String(s ?? ""); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  return ["Time (ET),Name,Mode,Score,Pythons,Build," + QS.map(q => cell(q[1])).join(",")].concat(F.map(f => [new Date(f.ts).toLocaleString("en-US", { timeZone: "America/New_York" }), f.name, f.mode, f.score, f.caught, f.build, ...QS.map(([k]) => f.a ? f.a[k] : "")].map(cell).join(","))).join("\r\n"); }

// ---------------------------------------------------------------- sign-ups and leaderboard
const SF: [string, string, number][] = [["first", "First name", 60], ["last", "Last name", 60], ["email", "Email", 120], ["phone", "Phone", 20], ["zip", "ZIP", 10], ["handle", "Handle", 30], ["agebr", "Age range", 20], ["src", "Heard about us", 60], ["out", "Fish/hunt/boat", 40]];
const HANDLE = /^[A-Za-z0-9_ .-]{3,30}$/;
// latest sign-up per browser id
async function signups() { const m = new Map<string, any>(); for (const r of await readAll(SIGN)) m.set(r.id, Object.assign(m.get(r.id) || {}, r)); return [...m.values()].sort((a, b) => b.ts - a.ts); }
// best score per player (browser id + handle)
async function board() { const m = new Map<string, any>(); for (const r of await readAll(SCOR)) { const k = r.id + "|" + String(r.handle).toLowerCase(), c = m.get(k); if (!c || r.score > c.score) m.set(k, r); } return [...m.values()].sort((a, b) => b.score - a.score || a.ts - b.ts); }
async function signupsPage(key: string) { const S = await signups(), B = await board(), best = (id: string) => B.filter(b => b.id === id).map(b => `${esc(b.handle)} ${b.score}`).join(", ");
  return PAGE("Midnight Python Run · Sign-Ups", `<div class="sub">${S.length} sign-ups · <a href="/signups.csv?key=${encodeURIComponent(key)}">Download spreadsheet</a> · <a href="/stats?key=${encodeURIComponent(key)}">Play tracker</a> · <a href="/feedback?key=${encodeURIComponent(key)}">Feedback</a></div>
<div class="wrap"><table><tr><th>Signed up (ET)</th>${SF.map(f => `<th>${esc(f[1])}</th>`).join("")}<th>Interests</th><th>News OK</th><th>Players on phone</th><th>Best scores</th></tr>${S.map(r => `<tr><td>${esc(new Date(r.ts).toLocaleString("en-US", { timeZone: "America/New_York" }))}</td>${SF.map(f => `<td>${esc(r[f[0]])}</td>`).join("")}<td>${esc((r.interests || []).join(", "))}</td><td>${r.marketingOk ? "Yes" : "No"}</td><td>${esc((r.players || []).join(", "))}</td><td>${best(r.id)}</td></tr>`).join("") || '<tr><td colspan="14">No sign-ups yet</td></tr>'}</table></div>
<h2>Leaderboard (best score per player)</h2><div class="wrap"><table><tr><th>#</th><th>Handle</th><th>Pythons</th><th>Score</th><th>Day</th></tr>${B.slice(0, 100).map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.handle)}</td><td>${num(b.caught)}</td><td>${num(b.score)}</td><td>${esc(day(b.ts))}</td></tr>`).join("") || '<tr><td colspan="5">No scores yet</td></tr>'}</table></div>`); }
async function signupsCsv() { const S = await signups(), cell = (s: unknown) => { let v = String(s ?? ""); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  return [["Signed up (ET)", ...SF.map(f => f[1]), "Interests", "News OK", "Players on phone"].map(cell).join(",")].concat(S.map(r => [new Date(r.ts).toLocaleString("en-US", { timeZone: "America/New_York" }), ...SF.map(f => r[f[0]]), (r.interests || []).join("; "), r.marketingOk ? "Yes" : "No", (r.players || []).join("; ")].map(cell).join(","))).join("\r\n"); }

Bun.serve({ port: Number(Bun.env.PORT || 3000), async fetch(req) {
  const u = new URL(req.url), p = u.pathname;
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    if (p === "/" || p === "/health") return json({ ok: true, service: "midnight-python-run" });
    if (p === "/hit" && req.method === "POST") { const b = await body(req), id = clip(b.id, 40); if (!id || !["visit", "start", "end"].includes(b.ev)) return json({ ok: false }, 400); if (limited("h" + id, 400)) return json({ ok: true });
      await appendFile(HITS, JSON.stringify({ ts: Date.now(), id, ev: b.ev, mode: clip(b.mode, 12), loc: clip(b.loc, 40), hunter: clip(b.hunter, 20), build: clip(b.build, 8), score: num(b.score), caught: num(b.caught) }) + "\n"); return json({ ok: true }); }
    if (p === "/feedback" && req.method === "POST") { const b = await body(req), id = clip(b.id, 40) || "anon"; if (limited("f" + id, 10)) return json({ ok: false, error: "Too many submissions" }, 429); const a: Record<string, string> = {}; for (const [k] of QS) if (b.a && b.a[k] != null) a[k] = clip(b.a[k], k === "best" || k === "fix" ? 800 : 40);
      if (!Object.keys(a).length) return json({ ok: false, error: "Empty" }, 400); await appendFile(FEED, JSON.stringify({ ts: Date.now(), id, name: clip(b.name, 60), mode: clip(b.mode, 12), build: clip(b.build, 8), score: num(b.score), caught: num(b.caught), a }) + "\n"); return json({ ok: true }); }
    if (p === "/signup" && req.method === "POST") { const b = await body(req), id = clip(b.id, 40); if (!id) return json({ ok: false }, 400); if (limited("s" + id, 30)) return json({ ok: false, error: "Too many" }, 429);
      const r: any = { ts: Date.now(), id, marketingOk: !!b.marketingOk, interests: Array.isArray(b.interests) ? b.interests.slice(0, 8).map((x: unknown) => clip(x, 40)) : [], players: Array.isArray(b.players) ? b.players.slice(0, 4).map((x: unknown) => clip(x, 30)).filter((x: string) => HANDLE.test(x)) : [] };
      for (const [k, , n] of SF) r[k] = clip(b[k], n); if (!r.first || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email) || !HANDLE.test(r.handle)) return json({ ok: false, error: "Invalid" }, 400); await appendFile(SIGN, JSON.stringify(r) + "\n"); return json({ ok: true }); }
    if (p === "/players" && req.method === "POST") { const b = await body(req), id = clip(b.id, 40); if (!id || !Array.isArray(b.players)) return json({ ok: false }, 400); if (limited("s" + id, 30)) return json({ ok: true }); if (!(await signups()).some(s => s.id === id)) return json({ ok: false }, 404);
      await appendFile(SIGN, JSON.stringify({ id, players: b.players.slice(0, 4).map((x: unknown) => clip(x, 30)).filter((x: string) => HANDLE.test(x)) }) + "\n"); return json({ ok: true }); }
    if (p === "/score" && req.method === "POST") { const b = await body(req), id = clip(b.id, 40), handle = clip(b.handle, 30), score = num(b.score), caught = num(b.caught); if (!id || !HANDLE.test(handle) || score < 0 || score > 60000 || caught < 0 || caught > 400) return json({ ok: false }, 400); if (limited("c" + id, 40)) return json({ ok: false, error: "Too many" }, 429);
      await appendFile(SCOR, JSON.stringify({ ts: Date.now(), id, handle, score, caught }) + "\n"); return json({ ok: true }); }
    if (p === "/scores" && req.method === "GET") { const B = await board(); return json({ ok: true, rows: B.slice(0, 20).map(b => ({ handle: b.handle, score: b.score, caught: b.caught })) }); }
    if (p === "/stats" || p === "/feedback" || p === "/feedback.csv" || p === "/signups" || p === "/signups.csv") { const key = u.searchParams.get("key") || ""; if (!KEY || key !== KEY) return html(PAGE("Not found", ""), 404);
      if (p === "/stats") return html(await statsPage(key)); if (p === "/feedback") return html(await feedbackPage(key)); if (p === "/signups") return html(await signupsPage(key));
      if (p === "/signups.csv") return new Response(await signupsCsv(), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="midnight-python-run-signups.csv"' } }); return new Response(await feedbackCsv(), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="midnight-python-run-feedback.csv"' } }); }
    return json({ ok: false }, 404);
  } catch (e) { return json({ ok: false }, 400); }
} });
console.log("midnight-python-run relay listening");
