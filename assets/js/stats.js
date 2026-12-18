// Hero stats: count the numbers up once the stats scroll into view, and flip
// the date in. Reduced motion keeps the final values that are already in the HTML.

(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const list = document.querySelector(".stats");
  if (!list) return;

  const DURATION_MS = 900;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  function countUp(span) {
    const target = Number(span.dataset.count);
    const suffix = span.dataset.suffix || "";
    const start = performance.now();
    span.textContent = `0${suffix}`;

    function frame(now) {
      const t = Math.min((now - start) / DURATION_MS, 1);
      span.textContent = `${Math.round(target * easeOutCubic(t))}${suffix}`;
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function play() {
    for (const span of list.querySelectorAll("[data-count]")) countUp(span);
    for (const span of list.querySelectorAll("[data-flip]")) span.classList.add("flip-in");
  }

  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    play();
  }, { threshold: 0.5 });
  observer.observe(list);
})();
