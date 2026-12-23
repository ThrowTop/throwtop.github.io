import "./styles.css";
import { runUntilIdle } from "./idle-loop.js";

function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const textarea = document.createElement("textarea");
    textarea.value = text; textarea.style.position = "fixed"; textarea.style.left = "-9999px";
    document.body.appendChild(textarea); textarea.select();
    document.execCommand("copy") ? resolve() : reject(new Error("Copy failed"));
    textarea.remove();
  });
}

function announce(message) {
  const live = document.querySelector("#live");
  if (!live) return;
  live.textContent = "";
  window.setTimeout(() => { live.textContent = message; }, 10);
}

function setupCopyActions() {
  document.querySelectorAll("[data-copy]").forEach((button) => {
    let resetTimer;
    button.addEventListener("click", () => copyToClipboard(button.dataset.copy).then(() => {
      button.classList.add("is-copied"); announce(`${button.dataset.copy} copied.`);
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => button.classList.remove("is-copied"), 1400);
    }).catch(() => announce("Could not copy to the clipboard.")));
  });
}

function setupReveal() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const observer = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    target.classList.remove("is-hidden"); observer.unobserve(target);
  }), { threshold: 0.12 });
  document.querySelectorAll("[data-reveal]").forEach((element) => {
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    element.classList.add("is-hidden"); observer.observe(element);
  });
}

function setupAuroraField() {
  const canvas = document.querySelector("[data-aurora-field]");
  const context = canvas?.getContext("2d", { alpha: true });
  if (!canvas || !context) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const particles = Array.from({ length: 96 }, (_, index) => ({
    angle: (index / 96) * Math.PI * 2,
    radius: 0.18 + ((index * 17) % 53) / 100,
    speed: 0.00008 + ((index * 13) % 9) * 0.00001,
    phase: index * 1.71,
  }));
  const fillParticles = Array.from({ length: 110 }, (_, index) => ({
    angle: index * 2.39996,
    radius: 0.08 + ((index * 29) % 67) / 100,
    speed: 0.00007 + ((index * 7) % 9) * 0.00001,
    phase: index * 2.13,
    fill: true,
  }));
  let width = 0; let height = 0; let dpr = 1;
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, strength: 0, target: 0 };
  let currentBurst = 0;
  let targetBurst = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2); width = window.innerWidth; height = window.innerHeight;
    canvas.width = Math.floor(width * dpr); canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw(time = 0, burst = currentBurst) {
    const centerX = width * 0.68 + Math.sin(time * 0.00017) * width * 0.04;
    const centerY = height * 0.42 + Math.cos(time * 0.00013) * height * 0.035;
    const scale = Math.min(width, height);
    const linkDistance = scale * (0.075 + burst * 0.095);
    const stretch = 1 + burst * Math.min(0.45, Math.max(0, width / height - 1) * 0.6);
    canvas.style.setProperty("--field-end", (burst * 0.85).toFixed(3));
    context.clearRect(0, 0, width, height); context.globalCompositeOperation = "lighter";
    const glow = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, scale * 0.7);
    glow.addColorStop(0, "rgba(255, 92, 46, 0.12)"); glow.addColorStop(0.42, "rgba(255, 92, 46, 0.035)"); glow.addColorStop(1, "rgba(255, 92, 46, 0)");
    context.fillStyle = glow; context.fillRect(0, 0, width, height); context.lineWidth = 1;
    for (let ring = 1; ring <= 5; ring += 1) {
      const radius = scale * (0.08 + ring * 0.085) * (0.55 + burst * 1.25) + Math.sin(time * 0.00045 + ring) * 5;
      context.beginPath(); context.arc(centerX, centerY, radius, 0, Math.PI * 2);
      context.strokeStyle = `rgba(255, 92, 46, ${0.13 - ring * 0.018 + burst * 0.03})`; context.stroke();
    }
    const visible = burst > 0.01 ? [...particles, ...fillParticles] : particles;
    const points = visible.map((particle) => {
      const angle = particle.angle + time * particle.speed;
      const wobble = Math.sin(time * 0.0007 + particle.phase) * scale * 0.012;
      const radius = scale * particle.radius * (0.38 + burst * 1.05) + wobble;
      const x = centerX + Math.cos(angle) * radius * stretch;
      const y = centerY + Math.sin(angle) * radius * (0.58 + burst * 0.42);
      const dx = x - pointer.x; const dy = y - pointer.y;
      const distance = Math.hypot(dx, dy) || 1;
      const near = Math.max(0, 1 - distance / 200) * pointer.strength;
      const push = (near * near * 34) / distance;
      return { x: x + dx * push, y: y + dy * push, near, strength: particle.fill ? burst : 1 };
    });
    for (let index = 0; index < points.length; index += 1) for (let next = index + 1; next < points.length; next += 1) {
      const distance = Math.hypot(points[index].x - points[next].x, points[index].y - points[next].y);
      if (distance > linkDistance) continue;
      context.beginPath(); context.moveTo(points[index].x, points[index].y); context.lineTo(points[next].x, points[next].y);
      context.strokeStyle = `rgba(255, 92, 46, ${(1 - distance / linkDistance) * (0.1 + burst * 0.12) * points[index].strength * points[next].strength * (1 + (points[index].near + points[next].near) * 2)})`; context.stroke();
    }
    points.forEach((point, index) => {
      const size = 1 + (index % 4 === 0 ? 1 : 0) + burst * 0.8;
      context.fillStyle = `rgba(255, ${132 + (index % 4) * 8}, 70, ${(0.42 + (index % 5) * 0.045) * point.strength * (1 + point.near)})`;
      context.fillRect(point.x - size / 2, point.y - size / 2, size, size);
    });
    context.globalCompositeOperation = "source-over";
  }
  function getScrollBurst() {
    const scrollRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(1, Math.max(0, window.scrollY / scrollRange));
  }
  function updateBurst() {
    targetBurst = getScrollBurst();
    if (reducedMotion) { currentBurst = targetBurst; draw(0, currentBurst); }
  }
  if (!reducedMotion) {
    runUntilIdle((time) => {
      currentBurst += (targetBurst - currentBurst) * 0.11;
      pointer.x += (pointer.targetX - pointer.x) * 0.12;
      pointer.y += (pointer.targetY - pointer.y) * 0.12;
      pointer.strength += (pointer.target - pointer.strength) * 0.06;
      draw(time, currentBurst);
    });
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse") return;
      pointer.targetX = event.clientX; pointer.targetY = event.clientY;
      if (pointer.strength < 0.01) { pointer.x = pointer.targetX; pointer.y = pointer.targetY; }
      pointer.target = 1;
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { pointer.target = 0; });
  }
  resize();
  targetBurst = getScrollBurst();
  draw(0, reducedMotion ? targetBurst : 0);
  window.addEventListener("resize", () => { resize(); updateBurst(); }, { passive: true });
  window.addEventListener("scroll", updateBurst, { passive: true });
}

setupCopyActions();
setupReveal();
setupAuroraField();
