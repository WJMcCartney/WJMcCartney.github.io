// Project detail dialog. Opens when a project card is clicked, or when Enter/Space is
// pressed on a focused card. All content is built with DOM APIs and textContent.
// Relies on el() and formatDate() from main.js (loaded first, so they are global).

(function () {
  const dialog = document.getElementById("project-dialog");
  const grid = document.getElementById("project-grid");
  if (!dialog || !grid || typeof dialog.showModal !== "function" || typeof el !== "function") return;

  const content = dialog.querySelector(".dialog-content");
  const closeButton = dialog.querySelector(".dialog-close");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const CLOSE_FALLBACK_MS = 300;

  let projects = [];
  let opener = null;
  let closing = false;

  // main.js sends the full project list with every render.
  document.addEventListener("projects:rendered", (event) => {
    if (event.detail && Array.isArray(event.detail.projects)) projects = event.detail.projects;
  });

  function paragraphs(text) {
    return String(text || "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  }

  function section(title, node) {
    return [el("h3", {}, title), node];
  }

  function gallery(project, details) {
    const sources = [project.image, ...(details.images || [])].filter(Boolean);
    const placeholder = () => el("div", { class: "dialog-gallery placeholder", "aria-hidden": "true" }, initials(project.title));
    if (!sources.length) return placeholder();

    const strip = el("div", { class: "dialog-gallery", tabindex: "0", role: "group", "aria-label": `${project.title} screenshots` });
    sources.forEach((src, index) => {
      const img = el("img", { src, alt: `${project.title} screenshot ${index + 1}`, loading: "lazy" });
      // A broken path just drops that image; if none are left, show the placeholder.
      img.addEventListener("error", () => {
        img.remove();
        if (!strip.querySelector("img")) strip.replaceWith(placeholder());
      });
      strip.append(img);
    });
    return strip;
  }

  function build(project) {
    const details = project.details || {};
    const main = el("div", { class: "dialog-main" });

    main.append(el("h2", { id: "project-dialog-title" }, project.title));
    if (project.date) main.append(el("div", { class: "project-meta" }, formatDate(project.date)));

    const body = paragraphs(details.writeup);
    if (!body.length) body.push(project.summary || "");
    for (const text of body) if (text) main.append(el("p", {}, text));

    const chips = details.stack && details.stack.length ? details.stack : project.tags || [];
    if (chips.length) {
      main.append(...section(details.stack && details.stack.length ? "Stack" : "Tags",
        el("ul", { class: "chips" }, ...chips.map((chip) => el("li", {}, chip)))));
    }

    if (details.highlights && details.highlights.length) {
      main.append(...section("Highlights",
        el("ul", { class: "dialog-highlights" }, ...details.highlights.map((item) => el("li", {}, item)))));
    }

    const links = el("div", { class: "dialog-links" });
    if (project.demo) links.append(el("a", { class: "btn small primary", href: project.demo, target: "_blank", rel: "noopener" }, "Live demo"));
    if (project.repo) links.append(el("a", { class: "btn small", href: project.repo, target: "_blank", rel: "noopener" }, "Code"));
    if (links.childElementCount) main.append(links);

    content.replaceChildren(gallery(project, details), main);
    content.scrollTop = 0;
  }

  function open(card) {
    const project = projects.find((p) => (p.slug || p.title) === card.dataset.slug);
    if (!project || dialog.open) return;
    opener = card;
    closing = false;
    build(project);
    dialog.showModal();
    // Next frame, so the closed -> open change actually transitions.
    requestAnimationFrame(() => dialog.classList.add("is-open"));
  }

  function requestClose() {
    if (!dialog.open || closing) return;
    if (reducedMotion.matches) { dialog.close(); return; }
    closing = true;
    dialog.classList.remove("is-open");
    let done = false;
    const onEnd = (event) => { if (event.target === dialog && event.propertyName === "opacity") finish(); };
    const finish = () => {
      if (done) return;
      done = true;
      dialog.removeEventListener("transitionend", onEnd);
      dialog.close();
    };
    dialog.addEventListener("transitionend", onEnd);
    setTimeout(finish, CLOSE_FALLBACK_MS);
  }

  grid.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.target.closest("a")) return;
    const card = event.target.closest(".project");
    if (card) open(card);
  });

  grid.addEventListener("keydown", (event) => {
    if (event.target.classList && event.target.classList.contains("project") && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      open(event.target);
    }
  });

  closeButton.addEventListener("click", requestClose);
  // Esc: run the animated close instead of the browser's instant one.
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); requestClose(); });
  // The dialog itself only receives the click when the backdrop is hit (the panel fills it).
  dialog.addEventListener("click", (event) => { if (event.target === dialog) requestClose(); });

  dialog.addEventListener("close", () => {
    dialog.classList.remove("is-open");
    closing = false;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
})();
