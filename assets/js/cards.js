// Cursor glow and tilt on project cards. Uses event delegation on the grid, so cards
// that main.js re-creates or re-orders need no re-binding. Mouse pointers only.

(function () {
  const grid = document.getElementById("project-grid");
  if (!grid) return;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const MAX_TILT = 6; // degrees

  function cardFor(event) {
    return event.pointerType === "mouse" && event.target instanceof Element ? event.target.closest(".project") : null;
  }

  grid.addEventListener("pointermove", (event) => {
    const card = cardFor(event);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    card.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    card.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    // The glow may stay with reduced motion; the tilt may not.
    if (reducedMotion.matches) return;
    card.style.setProperty("--ry", `${((x - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
    card.style.setProperty("--rx", `${(-(y - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
  });

  // pointerleave does not bubble, but it still passes through the capture phase.
  grid.addEventListener("pointerleave", (event) => {
    const card = cardFor(event);
    if (!card) return;
    card.style.removeProperty("--rx");
    card.style.removeProperty("--ry");
  }, true);
})();
