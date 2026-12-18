// Cycling typing effect under the hero name. Reduced motion keeps the first
// phrase exactly as written in the HTML.

(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const el = document.querySelector(".typing-text");
  if (!el) return;

  const PHRASES = [
    "full-stack developer",
    "2× hackathon winner",
    "data dashboard builder",
    "CS grad, Cleveland State",
    "chess instructor",
  ];
  const TYPE_MS = 60;
  const ERASE_MS = 30;
  const HOLD_MS = 1600;
  const GAP_MS = 400;

  let phrase = 0;
  let length = 0;
  let erasing = false;
  let timer = null;

  function schedule(ms) {
    timer = setTimeout(tick, ms);
  }

  function tick() {
    timer = null;
    // Stop while the tab is hidden; visibilitychange restarts the loop.
    if (document.hidden) return;

    const text = PHRASES[phrase];
    let delay;
    if (!erasing) {
      length++;
      delay = TYPE_MS;
      if (length === text.length) {
        erasing = true;
        delay = HOLD_MS;
      }
    } else {
      length--;
      delay = ERASE_MS;
      if (length === 0) {
        erasing = false;
        phrase = (phrase + 1) % PHRASES.length;
        delay = GAP_MS;
      }
    }

    el.textContent = text.slice(0, length);
    schedule(delay);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timer === null) schedule(0);
  });

  el.textContent = "";
  schedule(0);
})();
