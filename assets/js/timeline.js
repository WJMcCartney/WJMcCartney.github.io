// Draws the experience timeline line as you scroll through it and lights each dot
// once the line reaches it. Reduced motion is handled in CSS (finished state).

(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const list = document.querySelector(".timeline");
  if (!list) return;

  const items = [...list.children];
  const READ_LINE = 0.6; // the line is drawn down to this fraction of the viewport height
  const DOT_OFFSET = 26; // px from the top of an entry to its dot (see style.css)
  let ticking = false;

  function update() {
    ticking = false;
    const rect = list.getBoundingClientRect();
    const drawn = Math.min(Math.max(innerHeight * READ_LINE - rect.top, 0), rect.height);
    list.style.setProperty("--progress", rect.height ? (drawn / rect.height).toFixed(4) : "0");
    for (const item of items) {
      item.classList.toggle("is-lit", drawn >= item.offsetTop + DOT_OFFSET);
    }
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll, { passive: true });
  update();
})();
