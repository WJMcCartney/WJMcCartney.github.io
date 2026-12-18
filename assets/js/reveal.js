// Fade-and-slide-up reveal on scroll. Elements only get hidden once this script
// marks them with .reveal-target, and only when html has the .js class (see style.css).

(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const SECTION_SELECTOR = "main section:not(.hero)";
  const CARD_SELECTOR = "#skills .card, #experience .card, #contact .card";
  const PROJECT_SELECTOR = "#project-grid .project";
  const STAGGER_MS = 60;
  const MAX_DELAY_MS = 300;

  let projectsRevealed = false;

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      reveal(entry.target);
      if (entry.target.id === "projects") projectsRevealed = true;
    }
  }, { threshold: 0.15, rootMargin: "0px 0px -10% 0px" });

  function reveal(el) {
    el.classList.add("is-visible");
    // Once the fade finishes, drop the hidden-state classes so hover and
    // other transitions behave normally again.
    el.addEventListener("transitionend", (event) => {
      if (event.target !== el || event.propertyName !== "opacity") return;
      el.classList.remove("reveal-target", "is-visible");
      el.style.removeProperty("--reveal-delay");
    });
  }

  // Give siblings a small staggered delay, capped so long lists do not wait forever.
  function track(elements) {
    const seen = new Map();
    for (const el of elements) {
      const index = seen.get(el.parentElement) || 0;
      seen.set(el.parentElement, index + 1);
      el.style.setProperty("--reveal-delay", `${Math.min(index * STAGGER_MS, MAX_DELAY_MS)}ms`);
      el.classList.add("reveal-target");
      observer.observe(el);
    }
  }

  // Project cards are re-created on every filter click. Before the projects
  // section has faded in, observe them; after that they simply appear.
  function trackProjects() {
    if (projectsRevealed) return;
    track([...document.querySelectorAll(PROJECT_SELECTOR)]);
  }

  track([...document.querySelectorAll(SECTION_SELECTOR), ...document.querySelectorAll(CARD_SELECTOR)]);
  trackProjects();
  document.addEventListener("projects:rendered", trackProjects);
})();
