/**
 * Players module — CRUD + rendering.
 */

import { getState, update, uid } from "./storage.js";
import { el, clear, initials, openModal, closeModal, toast } from "./ui.js";
import { sfx } from "./sounds.js";

export const ROLES = ["AWPer", "Entry", "IGL", "Support", "Lurker"];

const DEMO_NICKS = [
  ["s1mple", "Oleksandr Kostyliev", "AWPer", 96],
  ["ZywOo", "Mathieu Herbaut", "AWPer", 95],
  ["NiKo", "Nikola Kovač", "Entry", 92],
  ["device", "Nicolai Reedtz", "AWPer", 90],
  ["m0NESY", "Ilya Osipov", "AWPer", 91],
  ["sh1ro", "Dmitry Sokolov", "Lurker", 89],
  ["donk", "Danil Kryshkovets", "Entry", 93],
  ["b1t", "Valerii Vakhovskyi", "Lurker", 87],
  ["broky", "Rares Serban", "Entry", 86],
  ["ropz", "Robin Kool", "Lurker", 88],
  ["XANTARES", "İsmailcan Dörtkardeş", "Entry", 84],
  ["FalleN", "Gabriel Toledo", "IGL", 82],
  ["karrigan", "Finn Andersen", "IGL", 81],
  ["apEX", "Dan Madesclaire", "Entry", 83],
  ["YEKINDAR", "Mareks Gaļinskis", "Entry", 85],
  ["frozen", "David Čerňanský", "Lurker", 84],
  ["torzsi", "Ádám Torzsás", "AWPer", 83],
  ["jks", "Justin Savage", "Lurker", 81],
  ["chopper", "Leonid Vishnyakov", "IGL", 80],
  ["Hobbit", "Abay Khassenov", "Support", 80],
];

export function createPlayer({ nick, name = "", role = "Entry", rating = 50 }) {
  if (!nick || !nick.trim()) throw new Error("Nick gerek");
  update((s) => {
    s.players.push({
      id: uid("p"),
      nick: nick.trim(),
      name: name.trim(),
      role,
      rating: clampRating(rating),
      wins: 0,
      losses: 0,
      mvp: 0,
    });
  });
  sfx.ok();
}

export function updatePlayer(id, patch) {
  update((s) => {
    const p = s.players.find((x) => x.id === id);
    if (!p) return;
    Object.assign(p, patch);
    if (patch.rating != null) p.rating = clampRating(patch.rating);
  });
}

export function deletePlayer(id) {
  update((s) => {
    s.players = s.players.filter((p) => p.id !== id);
    // Remove from teams
    for (const t of s.teams) t.players = t.players.filter((pid) => pid !== id);
  });
  sfx.warn();
}

export function seedDemo() {
  update((s) => {
    for (const [nick, name, role, rating] of DEMO_NICKS) {
      if (s.players.some((p) => p.nick === nick)) continue;
      s.players.push({
        id: uid("p"),
        nick, name, role,
        rating: clampRating(rating),
        wins: 0, losses: 0, mvp: 0,
      });
    }
  });
  toast(`${DEMO_NICKS.length} demo oyunchy goshuldy`, "success");
  sfx.draft();
}

export function clampRating(r) {
  const n = Number(r);
  if (Number.isNaN(n)) return 50;
  return Math.max(1, Math.min(100, Math.round(n)));
}

/* ------------------------------------------------------------ */
/* Rendering                                                     */
/* ------------------------------------------------------------ */

let playerSearchQuery = "";

export function setPlayerSearchQuery(q) {
  playerSearchQuery = (q || "").trim().toLowerCase();
  renderPlayers();
}

export function getPlayerSearchQuery() {
  return playerSearchQuery;
}

export function renderPlayers() {
  const grid = document.getElementById("player-grid");
  if (!grid) return;
  const s = getState();
  clear(grid);

  if (s.players.length === 0) {
    grid.appendChild(el("div", { class: "empty-state" }, "Heniz oyunchy yok. ‘+ Taze oyunchy’ ya-da ‘Demo doldur’ dugmesini bas."));
    return;
  }

  const q = playerSearchQuery;
  const filtered = q
    ? s.players.filter((p) =>
        (p.nick || "").toLowerCase().includes(q) ||
        (p.name || "").toLowerCase().includes(q)
      )
    : s.players;

  if (filtered.length === 0) {
    grid.appendChild(el("div", { class: "empty-state" }, `‘${q}’ boyunça gabat gelyan oyunchy yok`));
    return;
  }

  const sorted = [...filtered].sort((a, b) => b.rating - a.rating);
  sorted.forEach((p, i) => {
    const card = el("div", { class: "player-card", style: { animationDelay: `${i * 30}ms` } });

    card.appendChild(el("div", { class: "avatar" }, initials(p.nick)));

    const info = el("div", { class: "player-info" });
    info.appendChild(el("div", { class: "player-nick" }, p.nick));
    info.appendChild(el("div", { class: "player-meta" },
      el("span", { class: `role-pill role-${p.role}` }, p.role),
      el("span", {}, `RT ${p.rating}`),
      el("span", {}, `${p.wins}W / ${p.losses}L`),
      p.mvp ? el("span", {}, `MVP ×${p.mvp}`) : null,
      p.name ? el("span", {}, `· ${p.name}`) : null,
    ));
    const bar = el("div", { class: "rating-bar" }, el("i", { style: { width: "0%" } }));
    info.appendChild(bar);
    requestAnimationFrame(() => { bar.firstChild.style.width = `${p.rating}%`; });

    card.appendChild(info);

    const actions = el("div", { class: "player-actions" });
    actions.appendChild(el("button", {
      class: "icon-btn", title: "Uytget",
      onClick: () => { sfx.click(); openPlayerModal(p); },
    }, svgIcon("edit")));
    actions.appendChild(el("button", {
      class: "icon-btn danger", title: "Poz",
      onClick: () => {
        sfx.click();
        if (confirm(`${p.nick} oyunchyny pozjak — dowam et?`)) {
          deletePlayer(p.id);
        }
      },
    }, svgIcon("trash")));
    card.appendChild(actions);

    grid.appendChild(card);
  });
}

function svgIcon(name) {
  const span = el("span", { html: ICONS[name] || "" });
  return span.firstChild || span;
}

const ICONS = {
  edit: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M4 17v3h3l11-11-3-3L4 17z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="14" height="14"><path d="M4 7h16M9 7V4h6v3m-7 0v13a1 1 0 001 1h8a1 1 0 001-1V7" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

export function openPlayerModal(existing = null) {
  const editing = !!existing;
  const data = existing ? { ...existing } : { nick: "", name: "", role: "Entry", rating: 70 };

  const nickInput = el("input", { class: "in", type: "text", placeholder: "nick (mysal: s1mple)", value: data.nick, maxlength: 24 });
  const nameInput = el("input", { class: "in", type: "text", placeholder: "Hakyky at (islege bagly)", value: data.name });
  const roleSelect = el("select", { class: "in" });
  ROLES.forEach((r) => {
    const opt = el("option", { value: r }, r);
    if (r === data.role) opt.selected = true;
    roleSelect.appendChild(opt);
  });
  const ratingInput = el("input", { class: "in", type: "range", min: 1, max: 100, value: data.rating });
  const ratingLabel = el("span", { class: "v" }, `${ratingInput.value}`);
  ratingInput.addEventListener("input", () => { ratingLabel.textContent = ratingInput.value; });

  const body = el("div", { class: "form-grid" },
    el("label", { class: "field full" }, el("span", {}, "Nick"), nickInput),
    el("label", { class: "field full" }, el("span", {}, "Hakyky at (islege bagly)"), nameInput),
    el("label", { class: "field" }, el("span", {}, "Rol"), roleSelect),
    el("label", { class: "field" }, el("span", {}, "Reyting (1-100)"),
      el("div", { style: { display: "grid", gridTemplateColumns: "1fr auto", gap: "8px", alignItems: "center" } },
        ratingInput, ratingLabel,
      ),
    ),
  );

  const save = () => {
    try {
      if (editing) {
        updatePlayer(existing.id, {
          nick: nickInput.value, name: nameInput.value,
          role: roleSelect.value, rating: Number(ratingInput.value),
        });
        toast("Oyunchy uytgedildi", "success");
      } else {
        createPlayer({
          nick: nickInput.value, name: nameInput.value,
          role: roleSelect.value, rating: Number(ratingInput.value),
        });
        toast("Oyunchy goshuldy", "success");
      }
      sfx.success();
      closeModal();
    } catch (e) {
      toast(e.message || "Yalnyshlyk", "error");
      sfx.error();
    }
  };

  const footer = [
    el("button", { class: "btn ghost", onClick: () => closeModal() }, "Yatyr"),
    el("button", { class: "btn primary", onClick: save }, editing ? "Yatda sakla" : "Gosh"),
  ];

  openModal({ title: editing ? "Oyunchyny uytget" : "Taze oyunchy", body, footer });
  setTimeout(() => nickInput.focus(), 50);
}
