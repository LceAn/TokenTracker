// This fork: a burst of paper for a badge earned, drawn on a canvas of its own
// for a moment and gone. Still under reduced motion, and only where the app's
// switch for it is on (the one that sets off the celebration when a limit
// resets). The paper takes the metals of the coins.
import { TIER_PALETTE } from "./tier-palette.js";

function reducedMotion() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// The metals, gold to silver, with the accent of a worn theme among them when there is one.
function paperColours() {
  const metals = [TIER_PALETTE.gold.face[0], TIER_PALETTE.diamond.face[1], TIER_PALETTE.bronze.face[0], TIER_PALETTE.silver.face[0]];
  if (typeof document === "undefined") return metals;
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--tt-rgb-brand-500").trim();
  return accent && /^\d+ \d+ \d+$/.test(accent) ? [...metals, `rgb(${accent})`] : metals;
}

/**
 * Lets the paper fall from above the middle of the window. Resolves to nothing
 * and asks for nothing back; returns whether any was let go.
 */
export function burstConfetti({ count = 90, seconds = 2.8 } = {}) {
  if (typeof document === "undefined" || typeof requestAnimationFrame !== "function") return false;
  if (reducedMotion()) return false;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000;";
  document.body.appendChild(canvas);
  const context = canvas.getContext("2d");
  if (!context) {
    canvas.remove();
    return false;
  }
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  context.scale(ratio, ratio);
  const colours = paperColours();
  const papers = Array.from({ length: count }, function spawn(unused, index) {
    return {
      x: width * (0.2 + Math.random() * 0.6),
      y: -20 - Math.random() * 60,
      vx: (Math.random() - 0.5) * 3.4,
      vy: 2 + Math.random() * 3.5,
      w: 5 + Math.random() * 5,
      h: 8 + Math.random() * 7,
      turn: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      sway: Math.random() * Math.PI * 2,
      colour: colours[index % colours.length],
    };
  });
  const start = performance.now();
  function draw(now) {
    const over = (now - start) / 1000 > seconds;
    context.clearRect(0, 0, width, height);
    let falling = 0;
    for (const paper of papers) {
      if (paper.y > height + 24) continue;
      falling += 1;
      if (!over) {
        paper.sway += 0.08;
        paper.x += paper.vx + Math.sin(paper.sway) * 0.8;
        paper.y += paper.vy;
        paper.vy = Math.min(paper.vy + 0.04, 6.5);
        paper.turn += paper.spin;
      }
      // A paper seen edge-on is a sliver: that is the flutter.
      const edge = 0.25 + 0.75 * Math.abs(Math.cos(paper.sway * 1.3));
      context.save();
      context.translate(paper.x, paper.y);
      context.rotate(paper.turn);
      context.scale(1, edge);
      context.fillStyle = paper.colour;
      context.fillRect(-paper.w / 2, -paper.h / 2, paper.w, paper.h);
      context.restore();
    }
    if (falling === 0) {
      canvas.remove();
      return;
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  return true;
}
