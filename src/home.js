import { brandIcons } from "./brand-icons.js";
import { renderFooter, renderHeader } from "./chrome.js";
import { cs2Settings, links, posts, profile, projects, schema, setup } from "./data.js";

const icons = {
  copy: '<svg class="action-icon" data-copy-label viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>',
  check: '<svg class="action-icon" data-copied-label viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"></path></svg>',
  arrow: '<svg class="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16"></path><path d="m13 5 7 7-7 7"></path></svg>',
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
  const local = project.href.startsWith("/");
  return `<li><a href="${project.href}"${local ? "" : ' target="_blank" rel="noopener noreferrer"'} class="project-row">
    <span class="project-number">${number}</span><span class="project-name">${project.name}</span>
    <span class="project-description">${project.description}</span>
    <span class="project-action" aria-hidden="true">OPEN ${local ? icons.arrow : icons.external}</span>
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

export function renderHome() {
  return `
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
    </div>
    <script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}
