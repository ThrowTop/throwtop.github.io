export function renderHeader(home = "/") {
  return `<header class="site-header">
    <a class="wordmark" href="${home}" aria-label="ThrowTop, home">THROWTOP<span>/DEV</span></a>
    <nav class="header-meta" aria-label="Site"><a href="/#projects">PROJECTS</a><a href="/#writing">WRITING</a><span>C++ / WINDOWS / CS2</span></nav>
  </header>`;
}

export function renderFooter() {
  return `<footer><span>THROWTOP.DEV / ${new Date().getFullYear()}</span><span>BUILT WITH BUN + VITE + TAILWIND</span></footer>`;
}
