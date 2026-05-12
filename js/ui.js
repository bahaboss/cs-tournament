/**
 * UI helpers: DOM creation, modals, toasts, confetti, ticker.
 */

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
    else if (k === "html") node.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset" && typeof v === "object") Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

export function initials(text) {
  if (!text) return "??";
  const parts = String(text).trim().split(/[\s_-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/* Toast */
const toastRoot = () => document.getElementById("toast-root");
export function toast(message, kind = "info") {
  const root = toastRoot();
  if (!root) return;
  const node = el("div", { class: `toast ${kind}` }, message);
  root.appendChild(node);
  setTimeout(() => node.remove(), 3800);
}

/* Modal */
let activeModal = null;

export function openModal({ title, body, footer, onClose, wide = false }) {
  closeModal();
  const root = document.getElementById("modal-root");
  if (!root) return;
  root.setAttribute("aria-hidden", "false");

  const backdrop = el("div", { class: "modal-backdrop", onClick: () => closeModal() });
  const modal = el("div", { class: "modal", style: wide ? { width: "min(820px, calc(100% - 32px))" } : {} },
    el("div", { class: "head" },
      el("h2", {}, title || ""),
      el("button", { class: "close", "aria-label": "Yap", onClick: () => closeModal() }, "×"),
    ),
    el("div", { class: "body" }, body || ""),
    footer ? el("div", { class: "footer-row" }, footer) : null,
  );
  root.appendChild(backdrop);
  root.appendChild(modal);
  activeModal = { backdrop, modal, onClose };

  const onKey = (e) => { if (e.key === "Escape") closeModal(); };
  document.addEventListener("keydown", onKey);
  activeModal.removeKey = () => document.removeEventListener("keydown", onKey);
}

export function closeModal() {
  if (!activeModal) return;
  const { backdrop, modal, onClose, removeKey } = activeModal;
  backdrop.remove();
  modal.remove();
  removeKey?.();
  onClose?.();
  activeModal = null;
  document.getElementById("modal-root")?.setAttribute("aria-hidden", "true");
}

/* Confetti */
export function confetti({ duration = 2200, count = 140 } = {}) {
  const canvas = document.getElementById("confetti");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
  resize();
  window.addEventListener("resize", resize);

  const colors = ["#f5a623", "#00d4ff", "#4ade80", "#ff3da6", "#ffd93d"];
  const particles = Array.from({ length: count }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.5,
    vx: (Math.random() - 0.5) * 4,
    vy: 3 + Math.random() * 4,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.3,
    size: 4 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const start = performance.now();
  let raf;
  const frame = (t) => {
    const elapsed = t - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.5);
      ctx.restore();
    }
    if (elapsed < duration) {
      raf = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      window.removeEventListener("resize", resize);
    }
  };
  raf = requestAnimationFrame(frame);
}

/* Background animated grid */
export function startBackgroundGrid() {
  const canvas = document.getElementById("bg-grid");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.width = innerWidth * dpr;
    h = canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + "px";
    canvas.style.height = innerHeight + "px";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  // Animated grid + drifting points
  const points = Array.from({ length: 60 }, () => ({
    x: Math.random() * innerWidth,
    y: Math.random() * innerHeight,
    vx: (Math.random() - 0.5) * 0.25,
    vy: (Math.random() - 0.5) * 0.25,
  }));

  const draw = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const gridSize = 48;
    ctx.strokeStyle = "rgba(0,212,255,0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < innerWidth; x += gridSize) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, innerHeight); ctx.stroke();
    }
    for (let y = 0; y < innerHeight; y += gridSize) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(innerWidth, y); ctx.stroke();
    }
    // moving points
    for (const p of points) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > innerWidth) p.vx *= -1;
      if (p.y < 0 || p.y > innerHeight) p.vy *= -1;
      ctx.fillStyle = "rgba(245,166,35,0.4)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  };
  draw();
}

/* Counter animation */
export function animateNumber(node, from, to, duration = 600) {
  const start = performance.now();
  const tick = (t) => {
    const k = Math.min(1, (t - start) / duration);
    const eased = 1 - Math.pow(1 - k, 3);
    const v = Math.round(from + (to - from) * eased);
    node.textContent = String(v);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* Footer clock */
export function startClock() {
  const node = document.getElementById("footer-time");
  if (!node) return;
  const fmt = (n) => String(n).padStart(2, "0");
  const tick = () => {
    const d = new Date();
    node.textContent = `${fmt(d.getHours())}:${fmt(d.getMinutes())}:${fmt(d.getSeconds())}`;
  };
  tick();
  setInterval(tick, 1000);
}
