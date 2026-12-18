// "Recently on GitHub": recent repos and push commits from the public GitHub API.
// - Fetched lazily, when #activity nears the viewport.
// - Unauthenticated calls are limited to 60/hour per IP, so responses are cached in
//   localStorage for 30 minutes. The cache is rendered first; on error the last cache
//   (even if stale) is shown, otherwise a friendly fallback.
// - Everything from the API is written with textContent (via el() from main.js).

(function () {
  const section = document.getElementById("activity");
  const root = section && section.querySelector(".activity");
  if (!root || typeof el !== "function") return;

  const USER = "WJMcCartney";
  const PROFILE_URL = `https://github.com/${USER}`;
  const REPOS_URL = `https://api.github.com/users/${USER}/repos?sort=pushed&per_page=6&type=owner`;
  const EVENTS_URL = `https://api.github.com/users/${USER}/events/public?per_page=30`;
  const CACHE_KEY = "gh-activity-v1";
  const CACHE_TTL_MS = 30 * 60 * 1000;
  const TIMEOUT_MS = 8000;
  const MAX_REPOS = 6;
  const MAX_COMMITS = 5;

  const rtf = typeof Intl !== "undefined" && Intl.RelativeTimeFormat
    ? new Intl.RelativeTimeFormat("en", { numeric: "auto" }) : null;

  // ---- helpers -------------------------------------------------------------

  function relativeTime(iso) {
    const then = Date.parse(iso);
    if (Number.isNaN(then)) return "";
    const seconds = Math.round((then - Date.now()) / 1000); // negative = past
    const abs = Math.abs(seconds);
    const steps = [["minute", 60], ["hour", 3600], ["day", 86400], ["month", 2592000], ["year", 31536000]];
    let unit = "minute";
    let divisor = 60;
    for (const [name, size] of steps) {
      if (abs >= size) { unit = name; divisor = size; }
    }
    if (abs < 60) return "just now";
    const value = Math.round(seconds / divisor);
    return rtf ? rtf.format(value, unit) : `${Math.abs(value)} ${unit}${Math.abs(value) === 1 ? "" : "s"} ago`;
  }

  function isGithubUrl(url) {
    return typeof url === "string" && url.startsWith("https://github.com/");
  }

  // Keep only the fields we render, so the cache stays small and the render code
  // never has to trust the raw API shape.
  function slimRepos(data) {
    if (!Array.isArray(data)) throw new Error("repos: unexpected response");
    return data
      .filter((repo) => repo && !repo.fork && isGithubUrl(repo.html_url))
      .slice(0, MAX_REPOS)
      .map((repo) => ({
        name: String(repo.name || ""),
        url: repo.html_url,
        description: repo.description ? String(repo.description) : "",
        language: repo.language ? String(repo.language) : "",
        stars: Number(repo.stargazers_count) || 0,
        pushed: String(repo.pushed_at || repo.updated_at || ""),
      }));
  }

  function slimCommits(data) {
    if (!Array.isArray(data)) throw new Error("events: unexpected response");
    const out = [];
    for (const event of data) {
      if (!event || event.type !== "PushEvent" || !event.repo || !event.repo.name) continue;
      const commits = event.payload && Array.isArray(event.payload.commits) ? event.payload.commits : [];
      const last = commits[commits.length - 1];
      // GitHub may omit commit details from event payloads; still show that a push happened.
      const message = last && last.message ? String(last.message).split("\n")[0] : "Pushed new commits";
      out.push({ repo: String(event.repo.name), message, at: String(event.created_at || "") });
      if (out.length >= MAX_COMMITS) break;
    }
    return out;
  }

  // ---- cache ---------------------------------------------------------------

  function readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (cached && typeof cached.t === "number" && Array.isArray(cached.repos) && Array.isArray(cached.commits)) return cached;
    } catch (e) { /* missing, corrupt or blocked */ }
    return null;
  }

  function writeCache(repos, commits) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), repos, commits })); } catch (e) { /* storage full or blocked */ }
  }

  // ---- fetching ------------------------------------------------------------

  async function getJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, { headers: { Accept: "application/vnd.github+json" }, signal: controller.signal });
      // 403/429 is how the API signals a rate limit; treated like any other failure.
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchFresh() {
    const [repos, events] = await Promise.all([getJson(REPOS_URL), getJson(EVENTS_URL)]);
    return { repos: slimRepos(repos), commits: slimCommits(events) };
  }

  // ---- rendering -----------------------------------------------------------

  function skeleton() {
    const bar = (width) => el("span", { class: "skeleton-line", style: `width:${width}` });
    const repoCard = () => el("div", { class: "card repo-card skeleton" }, bar("55%"), bar("90%"), bar("35%"));
    const items = Array.from({ length: 3 }, () => el("li", { class: "skeleton" }, bar("70%"), bar("30%")));
    return [
      el("div", { class: "repo-grid", "aria-hidden": "true" }, repoCard(), repoCard(), repoCard()),
      el("div", { class: "card commit-card", "aria-hidden": "true" }, el("ul", { class: "commit-list" }, ...items)),
    ];
  }

  function repoCard(repo) {
    const meta = el("div", { class: "repo-meta" });
    if (repo.language) meta.append(el("span", {}, repo.language));
    meta.append(el("span", {}, `\u2605 ${repo.stars}`));
    const when = relativeTime(repo.pushed);
    if (when) meta.append(el("span", {}, `updated ${when}`));
    return el("article", { class: "card repo-card" },
      el("h3", {}, el("a", { href: repo.url, target: "_blank", rel: "noopener" }, repo.name)),
      el("p", {}, repo.description || "No description yet."),
      meta,
    );
  }

  function commitItem(commit) {
    const when = relativeTime(commit.at);
    return el("li", {},
      el("div", { class: "commit-message" }, commit.message),
      el("div", { class: "commit-meta" },
        el("a", { href: `https://github.com/${commit.repo}`, target: "_blank", rel: "noopener" }, commit.repo),
        when ? ` \u00b7 ${when}` : null,
      ),
    );
  }

  function render(data, stale) {
    const nodes = [];
    if (data.repos.length) nodes.push(el("div", { class: "repo-grid" }, ...data.repos.map(repoCard)));
    if (data.commits.length) {
      nodes.push(el("div", { class: "card commit-card" },
        el("h3", {}, "Latest commits"),
        el("ul", { class: "commit-list" }, ...data.commits.map(commitItem)),
      ));
    }
    if (!nodes.length) return renderFallback("Nothing public to show yet.");
    if (stale) nodes.push(el("p", { class: "muted activity-note" }, "Showing saved results; GitHub couldn't be reached just now."));
    nodes.push(el("p", { class: "muted activity-note" },
      el("a", { href: PROFILE_URL, target: "_blank", rel: "noopener" }, "See everything on GitHub \u2192")));
    root.replaceChildren(...nodes);
    root.removeAttribute("aria-busy");
  }

  function renderFallback(message) {
    root.replaceChildren(el("div", { class: "card activity-fallback" },
      el("p", {}, message),
      el("a", { class: "btn small primary", href: PROFILE_URL, target: "_blank", rel: "noopener" }, "View my GitHub profile")));
    root.removeAttribute("aria-busy");
  }

  // ---- flow ----------------------------------------------------------------

  async function load() {
    const cached = readCache();
    const fresh = cached && Date.now() - cached.t < CACHE_TTL_MS;

    if (cached) render(cached, false);
    else { root.replaceChildren(...skeleton()); root.setAttribute("aria-busy", "true"); }
    if (fresh) return;

    try {
      const data = await fetchFresh();
      writeCache(data.repos, data.commits);
      render(data, false);
    } catch (error) {
      console.warn("GitHub activity unavailable:", error);
      if (cached) render(cached, true);
      else renderFallback("Couldn't load live GitHub activity right now (it may be rate limited).");
    }
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    load();
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); start(); }
    }, { rootMargin: "400px 0px" });
    observer.observe(section);
  } else {
    start();
  }
})();
