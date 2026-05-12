/**
 * Teams / Draft module — manual, random, smart-balanced, captain pick.
 */

import { getState, update, uid } from "./storage.js";
import { el, clear, initials, toast } from "./ui.js";
import { sfx } from "./sounds.js";

const TEAM_COLORS = [
  { tag: "ALPHA",   color: "#f5a623" },
  { tag: "BRAVO",   color: "#00d4ff" },
  { tag: "CHARLIE", color: "#4ade80" },
  { tag: "DELTA",   color: "#ff3da6" },
  { tag: "ECHO",    color: "#ffd93d" },
  { tag: "FOXTROT", color: "#a78bfa" },
  { tag: "GOLF",    color: "#34d399" },
  { tag: "HOTEL",   color: "#fb7185" },
  { tag: "INDIA",   color: "#22d3ee" },
  { tag: "JULIET",  color: "#f97316" },
  { tag: "KILO",    color: "#fde047" },
  { tag: "LIMA",    color: "#60a5fa" },
  { tag: "MIKE",    color: "#f472b6" },
  { tag: "NOVEMBER",color: "#34d399" },
  { tag: "OSCAR",   color: "#fb923c" },
  { tag: "PAPA",    color: "#c084fc" },
];

function blankTeams(count) {
  return Array.from({ length: count }, (_, i) => {
    const palette = TEAM_COLORS[i % TEAM_COLORS.length];
    return { id: uid("t"), tag: palette.tag, name: `Team ${palette.tag}`, color: palette.color, players: [] };
  });
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Smart balanced: snake-draft by rating */
function smartBalanced(players, teamCount, teamSize) {
  const sorted = [...players].sort((a, b) => b.rating - a.rating);
  const teams = Array.from({ length: teamCount }, () => []);
  let dir = 1;
  let idx = 0;
  for (const p of sorted) {
    if (teams.every((t) => t.length >= teamSize)) break;
    // skip teams that are full
    while (teams[idx].length >= teamSize) {
      idx += dir;
      if (idx < 0) { idx = 0; dir = 1; }
      if (idx >= teamCount) { idx = teamCount - 1; dir = -1; }
    }
    teams[idx].push(p);
    idx += dir;
    if (idx === teamCount) { idx = teamCount - 1; dir = -1; }
    else if (idx < 0) { idx = 0; dir = 1; }
  }
  return teams;
}

/* Random: just shuffle and slice */
function randomDraft(players, teamCount, teamSize) {
  const pool = shuffle(players).slice(0, teamCount * teamSize);
  const teams = Array.from({ length: teamCount }, () => []);
  pool.forEach((p, i) => teams[i % teamCount].push(p));
  return teams;
}

/* ------------------------------------------------------------ */
/* Public draft actions                                          */
/* ------------------------------------------------------------ */

export function doDraft({ mode, teamCount, teamSize }) {
  const s = getState();
  const needed = teamCount * teamSize;
  if (s.players.length < needed) {
    toast(`${needed} oyunchy gerek, yone ${s.players.length} bar`, "error");
    sfx.error();
    return false;
  }

  if (mode === "manual") {
    update((st) => { st.teams = blankTeams(teamCount); });
    toast("Bosh komandalar doredildi — oyunchylary el bilen gosh", "info");
    sfx.draft();
    return true;
  }

  const fresh = blankTeams(teamCount);

  let buckets;
  if (mode === "smart") buckets = smartBalanced(s.players, teamCount, teamSize);
  else buckets = randomDraft(s.players, teamCount, teamSize);

  buckets.forEach((bucket, i) => { fresh[i].players = bucket.map((p) => p.id); });

  update((st) => { st.teams = fresh; });

  const ratings = fresh.map((t) => t.players.reduce((sum, pid) => {
    const p = s.players.find((x) => x.id === pid); return sum + (p?.rating || 0);
  }, 0));
  const max = Math.max(...ratings);
  const min = Math.min(...ratings);
  toast(`Draft ${mode === "smart" ? "akylly" : "random"} — denlik farky: ${max - min}`, "success");
  sfx.draft();
  return true;
}

/* Captain pick — state machine */
const captainState = {
  active: false,
  captainAIdx: 0,
  captainBIdx: 0,
  pool: [],     // player ids
  turn: 0,      // 0 -> A, 1 -> B
  size: 5,
  count: 2,
};

export function startCaptainDraft({ teamSize, teamCount }) {
  const s = getState();
  if (teamCount !== 2) {
    toast("Captain pick hazirlikche dine 2 komandalyk", "warning");
    return false;
  }
  if (s.players.length < teamSize * 2) {
    toast(`${teamSize * 2} oyunchy gerek`, "error");
    sfx.error();
    return false;
  }
  // pick top 2 by rating as captains
  const sorted = [...s.players].sort((a, b) => b.rating - a.rating);
  const captainA = sorted[0];
  const captainB = sorted[1];

  const fresh = blankTeams(2);
  fresh[0].players = [captainA.id];
  fresh[0].name = `${captainA.nick}'s squad`;
  fresh[1].players = [captainB.id];
  fresh[1].name = `${captainB.nick}'s squad`;
  update((st) => { st.teams = fresh; });

  captainState.active = true;
  captainState.size = teamSize;
  captainState.count = 2;
  captainState.pool = sorted.slice(2).map((p) => p.id);
  captainState.turn = 0;

  renderCaptainZone();
  sfx.draft();
  return true;
}

function captainPick(playerId) {
  if (!captainState.active) return;
  const s = getState();
  const teamIdx = captainState.turn;
  const team = s.teams[teamIdx];
  if (!team) return;
  if (team.players.length >= captainState.size) return;

  update((st) => {
    st.teams[teamIdx].players.push(playerId);
  });
  captainState.pool = captainState.pool.filter((id) => id !== playerId);
  sfx.pickban();

  // Snake order: A picks first, then B picks 2 in a row, then A picks 2, etc.
  // Simpler: alternate single picks.
  captainState.turn = captainState.turn === 0 ? 1 : 0;

  const aFull = s.teams[0].players.length + (teamIdx === 0 ? 1 : 0) >= captainState.size;
  const bFull = s.teams[1].players.length + (teamIdx === 1 ? 1 : 0) >= captainState.size;

  if (captainState.pool.length === 0 || (aFull && bFull)) {
    captainState.active = false;
    toast("Captain draft tamamlandy", "success");
    sfx.success();
  }
  renderCaptainZone();
}

export function clearTeams() {
  update((s) => { s.teams = []; s.tournament = null; s.matches = []; });
  captainState.active = false;
  renderCaptainZone();
  toast("Komandalar pozuldy", "info");
}

/* ------------------------------------------------------------ */
/* Rendering                                                     */
/* ------------------------------------------------------------ */

export function renderTeams() {
  renderCaptainZone();
  const grid = document.getElementById("teams-grid");
  if (!grid) return;
  const s = getState();
  clear(grid);

  if (s.teams.length === 0) {
    grid.appendChild(el("div", { class: "empty-state" }, "Komanda yok. Yokarky ‘DRAFT BASHLA’ dugmesini bas."));
    return;
  }

  s.teams.forEach((t, i) => {
    const roster = t.players.map((pid) => s.players.find((p) => p.id === pid)).filter(Boolean);
    const totalRating = roster.reduce((acc, p) => acc + p.rating, 0);
    const avg = roster.length ? Math.round(totalRating / roster.length) : 0;

    const card = el("div", { class: "team-card", style: { animationDelay: `${i * 60}ms`, "--team-color": t.color } });
    card.appendChild(el("div", { class: "team-head" },
      el("div", { class: "team-tag" }, t.tag),
      el("div", { class: "team-name" }, t.name),
      el("div", { class: "team-rating" }, `Σ ${totalRating} / Ø ${avg}`),
    ));

    const list = el("ul", { class: "team-roster", style: { listStyle: "none", padding: 0, margin: 0 } });
    const size = getState().settings.teamSize || roster.length || 5;
    const display = roster.slice();
    while (display.length < size) display.push(null);
    display.forEach((p) => {
      if (p) {
        list.appendChild(el("li", {},
          el("span", { class: "mini-avatar" }, initials(p.nick)),
          el("span", { class: "nick" }, p.nick),
          el("span", { class: "rt" }, `${p.rating} · ${p.role}`),
        ));
      } else {
        list.appendChild(el("li", { class: "empty" },
          el("span", { class: "mini-avatar" }, "?"),
          el("span", { class: "nick" }, "— bos —"),
          el("span", { class: "rt" }, ""),
        ));
      }
    });
    card.appendChild(list);
    grid.appendChild(card);
  });
}

function renderCaptainZone() {
  const zone = document.getElementById("captain-zone");
  if (!zone) return;
  if (!captainState.active) {
    zone.classList.add("hidden");
    clear(zone);
    return;
  }
  zone.classList.remove("hidden");
  const s = getState();
  clear(zone);

  const teamOnTurn = s.teams[captainState.turn];
  const captain = teamOnTurn ? s.players.find((p) => p.id === teamOnTurn.players[0]) : null;

  zone.appendChild(el("div", { class: "captain-status" },
    el("div", {}, "Captain Pick — gezekleship oyunchy saylan"),
    el("div", {}, "indi ", el("span", { class: "who" }, captain ? captain.nick : `Komanda ${captainState.turn + 1}`)),
  ));

  const pool = el("div", { class: "captain-pool" });
  for (const pid of captainState.pool) {
    const p = s.players.find((x) => x.id === pid);
    if (!p) continue;
    pool.appendChild(el("div", { class: "pool-player" },
      el("span", { class: "mini-avatar" }, initials(p.nick)),
      el("div", {},
        el("div", { class: "nick" }, p.nick),
        el("div", { class: "rt", style: { fontSize: "10px", color: "var(--c-text-mute)" } }, `${p.role} · ${p.rating}`),
      ),
      el("button", { class: "pick", onClick: () => captainPick(pid) }, "AL"),
    ));
  }
  zone.appendChild(pool);
}
