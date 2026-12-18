// Light/dark theme toggle. The saved theme is applied by the inline script in <head>
// (no flash); this file wires up the button, persistence and the animated switch.

(function () {
  const root = document.documentElement;
  const button = document.querySelector(".theme-toggle");
  if (!button) return;

  const prefersDark = matchMedia("(prefers-color-scheme: dark)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function currentTheme() {
    return root.dataset.theme || (prefersDark.matches ? "dark" : "light");
  }

  // Sync everything that mirrors the theme: button state, <meta theme-color>, listeners.
  function sync() {
    const theme = currentTheme();
    const dark = theme === "dark";
    button.setAttribute("aria-pressed", String(dark));
    button.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    if (themeColor) themeColor.content = getComputedStyle(root).getPropertyValue("--bg").trim() || themeColor.content;
    document.dispatchEvent(new CustomEvent("theme:change", { detail: { theme } }));
  }

  function setTheme(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem("theme", theme); } catch (e) { /* storage blocked: still switch */ }
    sync();
  }

  button.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";

    if (!document.startViewTransition || reducedMotion.matches) {
      setTheme(next);
      return;
    }

    // Circular reveal growing from the button.
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));

    const transition = document.startViewTransition(() => setTheme(next));
    transition.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 500, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    }).catch(() => { /* transition skipped: the swap already happened */ });
  });

  // Following the system (no saved choice): react when the OS preference changes.
  prefersDark.addEventListener("change", () => { if (!root.dataset.theme) sync(); });

  // Initial state; the event lets scripts that loaded earlier pick up the real theme.
  sync();
})();
