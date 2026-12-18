// Header nav: highlights the section in view (scrollspy) and drives the scroll progress bar.

(function () {
  const nav = document.querySelector("header.nav nav");
  if (!nav) return;

  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const sections = links
    .map((link) => document.getElementById(link.getAttribute("href").slice(1)))
    .filter(Boolean);
  const hero = document.querySelector(".hero");
  const progress = document.querySelector(".scroll-progress");

  function linkFor(id) {
    return links.find((link) => link.getAttribute("href") === `#${id}`);
  }

  let activeId = null;
  function setActive(id) {
    if (id === activeId) return;
    if (activeId) {
      const old = linkFor(activeId);
      old.classList.remove("active");
      old.removeAttribute("aria-current");
    }
    activeId = id;
    if (id) {
      const link = linkFor(id);
      link.classList.add("active");
      link.setAttribute("aria-current", "true");
    }
  }

  // A thin band across the middle of the viewport decides which section is current.
  const visible = new Set();
  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    if (hero && visible.has(hero)) return setActive(null);
    const current = sections.find((section) => visible.has(section));
    setActive(current ? current.id : null);
  }, { rootMargin: "-45% 0px -50% 0px" });

  if (hero) spy.observe(hero);
  for (const section of sections) spy.observe(section);

  if (progress) {
    let ticking = false;
    function update() {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      const value = max > 0 ? Math.min(Math.max(scrollY / max, 0), 1) : 0;
      progress.style.setProperty("--scroll", value.toFixed(4));
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll, { passive: true });
    update();
  }
})();
