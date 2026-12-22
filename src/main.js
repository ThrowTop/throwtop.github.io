import "./styles.css";
import { brandIcons } from "./brand-icons.js";
import { renderFooter, renderHeader } from "./chrome.js";
import { cs2Settings, links, posts, profile, projects, schema, setup } from "./data.js";

const icons = {
  copy: '<svg class="action-icon" data-copy-label viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>',
  check: '<svg class="action-icon" data-copied-label viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"></path></svg>',
  external: '<svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><path d="M15 3h6v6"></path><path d="M10 14 21 3"></path></svg>',
};

const brandIcon = (name) => `<svg class="brand-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${brandIcons[name]}"></path></svg>`;
const copyIcon = `<span class="copy-state" aria-hidden="true">${icons.copy}${icons.check}</span>`;

function renderSocialLink(link) {
  return `<a href="${link.href}" target="_blank" rel="noopener noreferrer" class="social-link">
    <span class="social-label">${brandIcon(link.icon)}<span>${link.label}</span></span>
  </a>`;
}

function renderProject(project, index) {
  const number = String(index + 1).padStart(2, "0");
  if (project.image) {
    const { src, alt, width, height } = project.image;
    return `<li class="project-feature">
      <div class="feature-copy">
        <span class="project-number">${number}</span><h3 class="project-name">${project.name}</h3>
        <p class="project-description">${project.description}</p>
        <div class="feature-links">${project.links.map((link) => `<a class="social-link" href="${link.href}"${link.href.startsWith("/") ? "" : ' target="_blank" rel="noopener noreferrer"'}>${link.label}</a>`).join("")}</div>
      </div>
      <img class="feature-shot" src="${src}" alt="${alt}" width="${width}" height="${height}" loading="lazy" decoding="async">
    </li>`;
  }
  return `<li><a href="${project.href}" target="_blank" rel="noopener noreferrer" class="project-row">
    <span class="project-number">${number}</span><span class="project-name">${project.name}</span>
    <span class="project-description">${project.description}</span>
    <span class="project-action" aria-hidden="true">OPEN ${icons.external}</span>
  </a></li>`;
}

function renderPost(post) {
  return `<li><a href="${post.href}" class="project-row post-row">
    <time class="project-number" datetime="${post.date}">${post.date}</time><span class="project-name">${post.title}</span>
    <span class="project-description">${post.description}</span>
    <span class="project-action" aria-hidden="true">READ</span>
  </a></li>`;
}

function renderDataRows(items) {
  return items.map(([label, value]) => `<div class="data-row"><dt>${label}</dt><dd>${value}</dd></div>`).join("");
}

function renderStats(items) {
  return items.map(([label, value, note]) => `<div class="stat"><dt>${label}</dt><dd class="stat-value">${value}</dd>${note ? `<dd class="stat-note">${note}</dd>` : ""}</div>`).join("");
}

function renderApp() {
  document.querySelector("#app").innerHTML = `
    <canvas class="aurora-field" data-aurora-field aria-hidden="true"></canvas>
    <div class="ambient-line" aria-hidden="true"></div>
    <div class="site-shell">
      ${renderHeader("#top")}
      <main id="top">
        <section class="intro section-grid" aria-labelledby="intro-title">
          <p class="section-index" data-reveal>00 / PROFILE</p>
          <div class="intro-copy" data-reveal>
            <h1 id="intro-title">${profile.name.toUpperCase()}</h1>
            <p class="intro-summary">${profile.description.join(" ")}</p>
            <nav class="social-nav" aria-label="Social links">
              <button type="button" class="social-link discord-copy" data-copy="${profile.discord}">
                <span class="social-label">${brandIcon("discord")}<span>Discord / ${profile.discord}</span></span>${copyIcon}
              </button>${links.map(renderSocialLink).join("")}
            </nav>
          </div>
          <a href="${profile.avatar}" target="_blank" rel="noopener noreferrer" class="portrait" data-reveal aria-label="Open profile image">
            <img src="${profile.portrait}" alt="ThrowTop profile mark" width="560" height="560"><span class="portrait-label">THROW / ${profile.steamLevel}</span>
          </a>
        </section>
        <section id="projects" class="work-section section-grid" aria-labelledby="work-title">
          <div class="section-heading" data-reveal><div class="heading-sticky"><p class="section-index">01 / SELECTED WORK</p><h2 id="work-title">PROJECTS</h2></div></div>
          <ul class="project-list" data-reveal>${projects.map(renderProject).join("")}</ul>
        </section>
        <section id="writing" class="work-section section-grid" aria-labelledby="writing-title">
          <div class="section-heading" data-reveal><div class="heading-sticky"><p class="section-index">02 / BLOG</p><h2 id="writing-title">WRITING</h2></div></div>
          <ul class="project-list" data-reveal>${posts.map(renderPost).join("")}</ul>
        </section>
        <section class="loadout-section section-grid" aria-labelledby="loadout-title">
          <div class="section-heading" data-reveal><div class="heading-sticky"><p class="section-index">03 / LOADOUT</p><h2 id="loadout-title">SYSTEM<br>SPEC</h2></div></div>
          <div class="loadout-content" data-reveal>
            <article class="data-panel cs-panel"><div class="panel-heading"><h3>CS2 SETTINGS</h3><span>COMPETITIVE</span></div><dl class="stats">${renderStats(cs2Settings)}</dl></article>
            ${setup.map((group, index) => `<article class="data-panel"><div class="panel-heading"><h3>${group.title.toUpperCase()}</h3><span>0${index + 1}</span></div><dl>${renderDataRows(group.items)}</dl></article>`).join("")}
          </div>
        </section>
      </main>
      ${renderFooter()}
    </div>`;
  const jsonLd = document.createElement("script");
  jsonLd.type = "application/ld+json";
  jsonLd.textContent = JSON.stringify(schema);
  document.body.appendChild(jsonLd);
}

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
  const elements = [...document.querySelectorAll("[data-reveal]")];
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    elements.forEach((element) => element.classList.add("is-visible")); return;
  }
  const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-visible"); observer.unobserve(entry.target);
  }), { threshold: 0.12 });
  elements.forEach((element) => observer.observe(element));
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
    const animate = (time) => {
      currentBurst += (targetBurst - currentBurst) * 0.11;
      pointer.x += (pointer.targetX - pointer.x) * 0.12;
      pointer.y += (pointer.targetY - pointer.y) * 0.12;
      pointer.strength += (pointer.target - pointer.strength) * 0.06;
      draw(time, currentBurst);
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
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

renderApp();
setupCopyActions();
setupReveal();
setupAuroraField();
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
