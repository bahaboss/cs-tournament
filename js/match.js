/**
 * Match module — scoring, map veto, MVP voting.
 */

import { getState, update } from "./storage.js";
import { el, clear, openModal, closeModal, toast } from "./ui.js";
import { sfx } from "./sounds.js";
import { advanceWinner, advanceLoser, checkChampion } from "./tournament.js";

export const CS2_MAPS = [
  "Mirage", "Inferno", "Dust 2", "Nuke", "Ancient", "Anubis", "Vertigo", "Train",
];

/* Map veto runner */
function buildVetoSequence(bo) {
  // Standard CS veto sequences
  if (bo === 1) {
    // BO1: ban-ban-ban-ban-ban-ban-decider
    return [
      { team: "A", action: "ban" },
      { team: "B", action: "ban" },
      { team: "A", action: "ban" },
      { team: "B", action: "ban" },
      { team: "A", action: "ban" },
      { team: "B", action: "ban" },
      { team: "—", action: "decider" },
    ];
  }
  if (bo === 3) {
    return [
      { team: "A", action: "ban" },
      { team: "B", action: "ban" },
      { team: "A", action: "pick" },
      { team: "B", action: "pick" },
      { team: "A", action: "ban" },
      { team: "B", action: "ban" },
      { team: "—", action: "decider" },
    ];
  }
  return [
    { team: "A", action: "ban" },
    { team: "B", action: "ban" },
    { team: "A", action: "pick" },
    { team: "B", action: "pick" },
    { team: "A", action: "pick" },
    { team: "B", action: "pick" },
    { team: "—", action: "decider" },
  ];
}

/* Match editor modal */
export function openMatchEditor(matchId) {
  const s = getState();
  const m = s.matches.find((x) => x.id === matchId);
  if (!m) return;
  const A = s.teams.find((t) => t.id === m.teamA);
  const B = s.teams.find((t) => t.id === m.teamB);
  if (!A || !B) { toast("Komanda yzgiderli yok", "warning"); return; }

  const body = el("div", { class: "body" });

  // Veto section
  const vetoSeq = m.vetoLog?.length ? null : buildVetoSequence(m.bo);
  const usedMaps = new Set();
  for (const v of (m.vetoLog || [])) usedMaps.add(v.map);

  // Status of next action
  const remaining = (m.vetoLog || []).length;
  const seq = buildVetoSequence(m.bo);
  const next = seq[remaining];

  const vetoBoard = el("div", { class: "veto-board" });
  CS2_MAPS.forEach((map) => {
    const entry = m.vetoLog?.find((v) => v.map === map);
    const card = el("div", { class: `veto-card ${entry ? entry.action : ""}` });
    card.appendChild(el("div", { class: "mn" }, map));
    if (entry) {
      const who = entry.team === "A" ? `[${A.tag}]` : entry.team === "B" ? `[${B.tag}]` : "—";
      card.appendChild(el("div", { class: "by" }, `${entry.action.toUpperCase()} ${who}`));
    } else if (next && next.action !== "decider") {
      // active step — only show the button matching the next required action
      const actions = el("div", { class: "veto-actions" });
      if (next.action === "ban") {
        actions.appendChild(el("button", { class: "btn", style: { padding: "4px 8px", fontSize: "10px" }, onClick: () => doVeto(m.id, map, "ban") }, "BAN"));
      } else if (next.action === "pick") {
        actions.appendChild(el("button", { class: "btn primary", style: { padding: "4px 8px", fontSize: "10px" }, onClick: () => doVeto(m.id, map, "pick") }, "PICK"));
      }
      card.appendChild(actions);
    }
    vetoBoard.appendChild(card);
  });

  const vetoStatus = el("div", { class: "veto-status" });
  if (next) {
    if (next.action === "decider") {
      const remainingMaps = CS2_MAPS.filter((mp) => !usedMaps.has(mp));
      if (remainingMaps.length === 1) {
        vetoStatus.appendChild(el("span", {}, `Decider: `, el("span", { class: "turn" }, remainingMaps[0])));
      } else {
        vetoStatus.appendChild(el("span", {}, `${remainingMaps.length} karta galdy — pick edyas`));
      }
    } else {
      const whoTag = next.team === "A" ? `[${A.tag}]` : next.team === "B" ? `[${B.tag}]` : "";
      vetoStatus.appendChild(el("span", {}, `Indi: `, el("span", { class: "turn" }, `${whoTag} ${next.action.toUpperCase()}`)));
    }
  } else {
    vetoStatus.appendChild(el("span", {}, "Veto tamamlandy"));
  }

  body.appendChild(el("div", { class: "card-title", style: { margin: "4px 0 8px" } }, "Map Veto"));
  body.appendChild(vetoStatus);
  body.appendChild(vetoBoard);

  // Score editor
  body.appendChild(el("div", { class: "card-title", style: { margin: "16px 0 8px" } }, "Hasap"));

  const scoreA = el("input", { class: "score-num", type: "number", value: m.scoreA, min: 0, max: 99 });
  const scoreB = el("input", { class: "score-num", type: "number", value: m.scoreB, min: 0, max: 99 });

  body.appendChild(el("div", { class: "score-editor" },
    el("div", { class: "score-side" },
      el("div", { class: "nm", style: { color: A.color } }, `[${A.tag}] ${A.name}`),
      scoreA,
    ),
    el("div", { class: "vs-label" }, "VS"),
    el("div", { class: "score-side" },
      el("div", { class: "nm", style: { color: B.color } }, `[${B.tag}] ${B.name}`),
      scoreB,
    ),
  ));

  // MVP selector
  const allPlayers = [...A.players, ...B.players].map((pid) => s.players.find((p) => p.id === pid)).filter(Boolean);
  const mvpSelect = el("select", { class: "in" });
  mvpSelect.appendChild(el("option", { value: "" }, "— MVP saylan —"));
  for (const p of allPlayers) {
    const team = A.players.includes(p.id) ? A.tag : B.tag;
    const opt = el("option", { value: p.id }, `${p.nick} (${team})`);
    if (p.id === m.mvpId) opt.selected = true;
    mvpSelect.appendChild(opt);
  }
  body.appendChild(el("div", { class: "mvp-row" },
    el("label", { class: "field" }, el("span", {}, "MVP"), mvpSelect),
  ));

  // Map (shown if decided)
  const pickedMaps = (m.vetoLog || []).filter((v) => v.action === "pick" || v.action === "decider").map((v) => v.map);
  const mapsLabel = pickedMaps.length ? pickedMaps.join(", ") : null;
  if (pickedMaps.length) {
    body.appendChild(el("div", { style: { fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--c-text-dim)", marginTop: "10px" } },
      `Oynaljak karta${pickedMaps.length > 1 ? "lar" : ""}: ${mapsLabel}`));
  }

  // Live status toggle
  const liveCheckbox = el("input", { type: "checkbox", id: "match-live-toggle" });
  if (m.status === "live") liveCheckbox.checked = true;
  body.appendChild(el("label", { class: "live-toggle", for: "match-live-toggle" },
    liveCheckbox,
    el("span", { class: "live-toggle-track" }, el("span", { class: "live-toggle-thumb" })),
    el("span", { class: "live-toggle-label" }, "LIVE — match indi oynalyar"),
  ));

  const wasDone = m.status === "done";

  const footer = [
    el("button", { class: "btn ghost", onClick: () => closeModal() }, "Yatyr"),
    el("button", { class: "btn", onClick: () => {
      // Save without finishing
      const sA = Math.max(0, parseInt(scoreA.value || "0", 10));
      const sB = Math.max(0, parseInt(scoreB.value || "0", 10));
      const goLive = liveCheckbox.checked;
      update((st) => {
        const mm = st.matches.find((x) => x.id === m.id);
        if (!mm) return;
        mm.scoreA = sA; mm.scoreB = sB;
        mm.mvpId = mvpSelect.value || null;
        mm.map = mapsLabel;
        if (mm.status !== "done") {
          if (goLive) mm.status = "live";
          else if (mm.status === "live" || mm.status === "waiting") mm.status = "ready";
        }
      });
      sfx.ok();
      toast("Yatda saklandy", "success");
      closeModal();
    } }, "Sakla"),
    el("button", { class: "btn primary", onClick: () => {
      const sA = Math.max(0, parseInt(scoreA.value || "0", 10));
      const sB = Math.max(0, parseInt(scoreB.value || "0", 10));
      if (sA === sB) {
        toast("Yenis we yenilis denlik bolmaly daldir (BO match)", "error");
        sfx.error();
        return;
      }
      finishMatch(m.id, sA, sB, mvpSelect.value || null, mapsLabel);
      closeModal();
    } }, wasDone ? "YATDA SAKLA" : "GUTAR & ILERLE"),
  ];

  openModal({ title: `${A.tag} vs ${B.tag} · ${m.stage} · BO${m.bo}`, body, footer, wide: true });
}

function doVeto(matchId, map, action) {
  update((s) => {
    const m = s.matches.find((x) => x.id === matchId);
    if (!m) return;
    if (!m.vetoLog) m.vetoLog = [];
    const seq = buildVetoSequence(m.bo);
    const idx = m.vetoLog.length;
    const step = seq[idx];
    if (!step) return;
    if (step.action !== action && step.action !== "decider") return;
    if (m.vetoLog.some((v) => v.map === map)) return;
    m.vetoLog.push({ map, action, team: step.team });

    // After this push, if next is decider and only 1 map left, auto-finish
    const next = seq[m.vetoLog.length];
    if (next && next.action === "decider") {
      const remaining = CS2_MAPS.filter((mp) => !m.vetoLog.some((v) => v.map === mp));
      if (remaining.length === 1) {
        m.vetoLog.push({ map: remaining[0], action: "decider", team: "—" });
      }
    }
  });
  sfx.pickban();
  // Re-open editor to refresh state
  openMatchEditor(matchId);
}

export function finishMatch(matchId, scoreA, scoreB, mvpId, map) {
  update((s) => {
    const m = s.matches.find((x) => x.id === matchId);
    if (!m) return;

    const wasDone = m.status === "done";
    const prevWinnerId = wasDone ? (m.scoreA > m.scoreB ? m.teamA : m.teamB) : null;
    const prevLoserId  = wasDone ? (m.scoreA > m.scoreB ? m.teamB : m.teamA) : null;
    const prevMvpId    = wasDone ? m.mvpId : null;

    m.scoreA = scoreA;
    m.scoreB = scoreB;
    m.mvpId = mvpId;
    m.map = map;
    m.status = "done";
    m.finishedAt = Date.now();

    const winnerId = scoreA > scoreB ? m.teamA : m.teamB;
    const loserId  = scoreA > scoreB ? m.teamB : m.teamA;

    // Advance in bracket if elim — only on first completion to avoid corrupting later matches
    if (!wasDone && s.tournament && (s.tournament.format === "single" || s.tournament.format === "double")) {
      advanceWinner(s.matches, m, winnerId);
      advanceLoser(s.matches, m, loserId);
    }

    // Reverse previous stats if this match was re-edited from "done"
    if (wasDone) {
      const prevWinnerTeam = s.teams.find((t) => t.id === prevWinnerId);
      const prevLoserTeam  = s.teams.find((t) => t.id === prevLoserId);
      if (prevWinnerTeam) for (const pid of prevWinnerTeam.players) { const p = s.players.find((x) => x.id === pid); if (p) p.wins = Math.max(0, (p.wins || 0) - 1); }
      if (prevLoserTeam)  for (const pid of prevLoserTeam.players)  { const p = s.players.find((x) => x.id === pid); if (p) p.losses = Math.max(0, (p.losses || 0) - 1); }
      if (prevMvpId) { const p = s.players.find((x) => x.id === prevMvpId); if (p) p.mvp = Math.max(0, (p.mvp || 0) - 1); }
    }

    // Apply new stats
    const winnerTeam = s.teams.find((t) => t.id === winnerId);
    const loserTeam = s.teams.find((t) => t.id === loserId);
    if (winnerTeam) for (const pid of winnerTeam.players) { const p = s.players.find((x) => x.id === pid); if (p) p.wins = (p.wins || 0) + 1; }
    if (loserTeam) for (const pid of loserTeam.players) { const p = s.players.find((x) => x.id === pid); if (p) p.losses = (p.losses || 0) + 1; }
    if (mvpId) { const p = s.players.find((x) => x.id === mvpId); if (p) p.mvp = (p.mvp || 0) + 1; }
  });
  sfx.success();
  toast("Match tamamlandy — ileri gechildi", "success");
  checkChampion();
}

/* Toggle live status from match list — does not change scores */
export function toggleMatchLive(matchId) {
  update((s) => {
    const m = s.matches.find((x) => x.id === matchId);
    if (!m || m.status === "done") return;
    m.status = m.status === "live" ? "ready" : "live";
  });
  sfx.click();
}

/* ------------------------------------------------------------ */
/* Match list render                                             */
/* ------------------------------------------------------------ */

export function renderMatches() {
  const root = document.getElementById("match-list");
  if (!root) return;
  clear(root);
  const s = getState();
  if (s.matches.length === 0) {
    root.appendChild(el("div", { class: "empty-state" }, "Heniz match yok"));
    return;
  }
  const byStatus = { live: [], ready: [], waiting: [], done: [] };
  for (const m of s.matches) {
    if (m.status === "done") byStatus.done.push(m);
    else if (m.status === "ready") byStatus.ready.push(m);
    else if (m.status === "live") byStatus.live.push(m);
    else byStatus.waiting.push(m);
  }
  const order = [...byStatus.live, ...byStatus.ready, ...byStatus.waiting, ...byStatus.done];
  for (const m of order) root.appendChild(renderMatchRow(s, m));
}

function renderMatchRow(s, m) {
  const A = s.teams.find((t) => t.id === m.teamA);
  const B = s.teams.find((t) => t.id === m.teamB);
  const stageBadge = el("div", { class: `stage ${m.status === "live" ? "live" : (m.status === "done" ? "done" : "")}` }, m.status === "live" ? "LIVE" : m.status === "done" ? "GUTARDY" : m.stage);

  const row = el("div", { class: "match-row" });
  row.appendChild(stageBadge);

  row.appendChild(el("div", { class: "teams" },
    el("div", { class: "t", style: A ? { color: A.color } : null }, A ? `[${A.tag}] ${A.name}` : "TBD"),
    el("div", { class: "vs" }, "vs"),
    el("div", { class: "t right", style: B ? { color: B.color } : null }, B ? `[${B.tag}] ${B.name}` : "TBD"),
  ));

  row.appendChild(el("div", { class: "score-big" },
    String(m.scoreA), el("span", { class: "sep" }, ":"), String(m.scoreB),
  ));

  row.appendChild(el("div", { class: "map" }, m.map ? `· ${m.map}` : (m.bo ? `BO${m.bo}` : "")));

  // Actions: Live toggle for non-done matches, Dolandyr / Uytget button
  const actionsCell = el("div", { class: "match-actions" });
  if (m.status !== "done" && A && B) {
    const liveBtn = el("button", {
      class: `btn live-btn ${m.status === "live" ? "on" : ""}`,
      title: m.status === "live" ? "Live yagdayy ayyr" : "Match-i Live diyip belle",
      onClick: (e) => { e.stopPropagation(); toggleMatchLive(m.id); },
    }, el("span", { class: "live-dot" }), m.status === "live" ? "LIVE" : "GO LIVE");
    actionsCell.appendChild(liveBtn);
  }
  actionsCell.appendChild(
    m.status === "done"
      ? el("button", {
          class: "btn ghost",
          title: "Tamamlanan match-i uytget",
          onClick: () => { if (!A || !B) { toast("Komanda yzgiderli yok", "warning"); return; } openMatchEditor(m.id); },
        }, "UYTGET")
      : el("button", { class: "btn primary", onClick: () => { if (!A || !B) { toast("Komanda yzgiderli yok", "warning"); return; } openMatchEditor(m.id); } }, "Dolandyr"),
  );
  row.appendChild(actionsCell);

  return row;
}
