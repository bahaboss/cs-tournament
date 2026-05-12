/**
 * Stats / dashboard rendering.
 */

import { getState } from "./storage.js";
import { el, clear, animateNumber } from "./ui.js";

const lastValues = {};

export function renderDashboard() {
  const s = getState();
  const playerCount = s.players.length;
  const teamCount = s.teams.length;
  const matchCount = s.matches.length;
  const tStatus = s.tournament
    ? (s.tournament.champion ? "GUTARDY" : "AKTIV")
    : "—";

  animateStat("players", playerCount);
  animateStat("teams", teamCount);
  animateStat("matches", matchCount);
  setStatText("tournament-status", tStatus);

  renderLeaderboardTop();
  renderRecentMatches();
}

function animateStat(key, val) {
  const node = document.querySelector(`[data-stat="${key}"]`);
  if (!node) return;
  const prev = lastValues[key] ?? 0;
  if (prev === val) { node.textContent = String(val); return; }
  animateNumber(node, prev, val, 500);
  lastValues[key] = val;
}
function setStatText(key, val) {
  const node = document.querySelector(`[data-stat="${key}"]`);
  if (node) node.textContent = String(val);
}

function renderLeaderboardTop() {
  const root = document.getElementById("dash-leaderboard");
  if (!root) return;
  clear(root);
  const s = getState();
  if (s.players.length === 0) {
    root.appendChild(el("li", { class: "empty" }, "Heniz oyunchy yok"));
    return;
  }
  const ranked = [...s.players].sort((a, b) =>
    (b.wins * 10 + b.mvp * 5 + b.rating) - (a.wins * 10 + a.mvp * 5 + a.rating)
  ).slice(0, 5);
  ranked.forEach((p, i) => {
    const cls = i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : "";
    root.appendChild(el("li", {},
      el("span", { class: `rk ${cls}` }, `#${i + 1}`),
      el("span", { class: `role-pill role-${p.role}`, style: { fontSize: "8px" } }, p.role[0]),
      el("span", { class: "name" }, p.nick),
      el("span", { class: "val" }, `${p.rating} · ${p.wins}W · ${p.mvp}MVP`),
    ));
  });
}

function renderRecentMatches() {
  const root = document.getElementById("dash-recent");
  if (!root) return;
  clear(root);
  const s = getState();
  const done = s.matches.filter((m) => m.status === "done").sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0)).slice(0, 5);
  if (!done.length) {
    root.appendChild(el("li", { class: "empty" }, "Heniz tamamlanan match yok"));
    return;
  }
  for (const m of done) {
    const A = s.teams.find((t) => t.id === m.teamA);
    const B = s.teams.find((t) => t.id === m.teamB);
    const winner = m.scoreA > m.scoreB ? A : B;
    const ts = m.finishedAt ? new Date(m.finishedAt) : null;
    const fmt = ts ? `${String(ts.getHours()).padStart(2, "0")}:${String(ts.getMinutes()).padStart(2, "0")}` : "";
    root.appendChild(el("li", {},
      el("span", { class: "ts" }, fmt),
      el("span", {}, `${A ? `[${A.tag}]` : "?"} ${m.scoreA} : ${m.scoreB} ${B ? `[${B.tag}]` : "?"}`),
      el("span", { class: "res" }, winner ? `→ ${winner.tag}` : ""),
    ));
  }
}

/* Stats panel */
export function renderStatsPanel() {
  renderRatingChart();
  renderWinrateChart();
  renderMvpChart();
  renderMapStats();
}

function renderRatingChart() {
  const root = document.getElementById("chart-rating");
  if (!root) return;
  clear(root);
  const s = getState();
  const top = [...s.players].sort((a, b) => b.rating - a.rating).slice(0, 12);
  if (!top.length) {
    root.appendChild(el("div", { class: "empty" }, "Maglumat yok"));
    return;
  }
  top.forEach((p) => {
    const row = el("div", { class: "bar-row warm" },
      el("div", { class: "lbl" }, p.nick),
      el("div", { class: "tube" }, el("i", { style: { width: "0%" } })),
      el("div", { class: "v" }, String(p.rating)),
    );
    root.appendChild(row);
    requestAnimationFrame(() => { row.querySelector("i").style.width = `${p.rating}%`; });
  });
}

function renderWinrateChart() {
  const root = document.getElementById("chart-winrate");
  if (!root) return;
  clear(root);
  const s = getState();
  const players = s.players.map((p) => {
    const total = (p.wins || 0) + (p.losses || 0);
    const wr = total === 0 ? 0 : Math.round((p.wins / total) * 100);
    return { nick: p.nick, wr, total };
  }).filter((p) => p.total > 0).sort((a, b) => b.wr - a.wr).slice(0, 12);
  if (!players.length) {
    root.appendChild(el("div", { class: "empty" }, "Heniz match oynalmady"));
    return;
  }
  players.forEach((p) => {
    const row = el("div", { class: "bar-row" },
      el("div", { class: "lbl" }, p.nick),
      el("div", { class: "tube" }, el("i", { style: { width: "0%" } })),
      el("div", { class: "v" }, `${p.wr}%`),
    );
    root.appendChild(row);
    requestAnimationFrame(() => { row.querySelector("i").style.width = `${p.wr}%`; });
  });
}

function renderMvpChart() {
  const root = document.getElementById("chart-mvp");
  if (!root) return;
  clear(root);
  const s = getState();
  const top = [...s.players].filter((p) => (p.mvp || 0) > 0).sort((a, b) => (b.mvp || 0) - (a.mvp || 0)).slice(0, 5);
  if (!top.length) {
    root.appendChild(el("li", { class: "empty" }, "Heniz MVP yok"));
    return;
  }
  top.forEach((p, i) => {
    const cls = i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : "";
    root.appendChild(el("li", {},
      el("span", { class: `rk ${cls}` }, `#${i + 1}`),
      el("span", { class: `role-pill role-${p.role}` }, p.role),
      el("span", { class: "name" }, p.nick),
      el("span", { class: "val" }, `MVP ×${p.mvp}`),
    ));
  });
}

function renderMapStats() {
  const root = document.getElementById("map-stats");
  if (!root) return;
  clear(root);
  const s = getState();
  const counter = {};
  for (const m of s.matches) {
    if (!m.map) continue;
    counter[m.map] = (counter[m.map] || 0) + 1;
  }
  const entries = Object.entries(counter).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    root.appendChild(el("div", { class: "empty" }, "Karta statistikasy heniz yok"));
    return;
  }
  for (const [map, count] of entries) {
    root.appendChild(el("div", { class: "map-card" },
      el("div", { class: "nm" }, map),
      el("div", { class: "v" }, `${count} match`),
    ));
  }
}
