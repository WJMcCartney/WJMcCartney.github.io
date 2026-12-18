// Hidden command terminal. Open with the backtick/tilde key, the Konami code, or by
// clicking the "WM" logo three times quickly. Esc or `exit` closes it.
// All output is built with DOM APIs / textContent. Relies on el() from main.js.

(function () {
  const dialog = document.getElementById("terminal");
  if (!dialog || typeof dialog.showModal !== "function" || typeof el !== "function") return;

  const out = dialog.querySelector(".term-out");
  const form = dialog.querySelector(".term-form");
  const input = dialog.querySelector(".term-input");
  const closeButton = dialog.querySelector(".term-close");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const PROMPT = "guest@wm:~$";
  const EMAIL = "w.j.mccartney2002@gmail.com";
  const GITHUB = "https://github.com/WJMcCartney";
  const COMMANDS = {
    help: "list the available commands",
    about: "who I am",
    projects: "list projects, or: projects <slug> to open one",
    skills: "what I work with",
    contact: "how to reach me",
    theme: "theme [light|dark] switch the colour theme",
    github: "my GitHub profile",
    chess: "a mate-in-one puzzle",
    clear: "clear the screen",
    exit: "close the terminal",
  };
  const NAMES = Object.keys(COMMANDS);

  // ---- state ---------------------------------------------------------------

  let projects = [];
  let opener = null;
  const history = [];
  let historyIndex = 0;
  let draft = "";
  let puzzleActive = false;

  document.addEventListener("projects:rendered", (event) => {
    if (event.detail && Array.isArray(event.detail.projects)) projects = event.detail.projects;
  });

  // ---- output --------------------------------------------------------------
  // Plain-text lines type out quickly unless reduced motion is on; any key skips ahead.
  // Lines made of DOM nodes (echoes, links, the board) appear at once.

  const queue = [];
  let pumping = false;
  let skipTyping = false;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const instant = () => reducedMotion.matches || skipTyping;

  function scrollDown() { out.scrollTop = out.scrollHeight; }

  async function typeInto(node, text) {
    const step = Math.max(2, Math.ceil(text.length / 40));
    for (let i = step; i < text.length + step; i += step) {
      if (instant() || !node.isConnected) break;
      node.textContent = text.slice(0, i);
      scrollDown();
      await sleep(10);
    }
    node.textContent = text;
  }

  async function pump() {
    pumping = true;
    while (queue.length) {
      const { content, cls } = queue.shift();
      const line = el("div", { class: cls ? `term-row ${cls}` : "term-row" });
      out.append(line);
      if (typeof content === "string") {
        if (instant()) line.textContent = content;
        else await typeInto(line, content);
      } else {
        line.append(...content);
      }
      scrollDown();
    }
    pumping = false;
    skipTyping = false;
  }

  function print(content, cls) {
    queue.push({ content, cls });
    if (!pumping) pump();
  }

  function printLines(lines, cls) { for (const line of lines) print(line, cls); }

  function link(href, label) {
    return el("a", { href, target: "_blank", rel: "noopener" }, label || href);
  }

  function clearScreen() {
    queue.length = 0;
    out.replaceChildren();
  }

  // ---- open / close --------------------------------------------------------

  function anotherDialogOpen() {
    return [...document.querySelectorAll("dialog[open]")].some((d) => d !== dialog);
  }

  function open() {
    if (dialog.open || anotherDialogOpen()) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    if (!out.childElementCount) {
      print("William McCartney's terminal. Type 'help' to see what it can do.");
    }
    input.focus();
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener("close", () => {
    puzzleActive = false;
    input.value = "";
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
  closeButton.addEventListener("click", close);
  // Only the backdrop hits the dialog element itself (the panel fills it).
  dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
  out.addEventListener("click", () => {
    const selection = getSelection();
    if (!selection || selection.isCollapsed) input.focus();
  });

  // ---- triggers ------------------------------------------------------------

  const KONAMI = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
  let konamiPos = 0;

  function isTyping(target) {
    return target instanceof Element && !!target.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']");
  }

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (dialog.open || isTyping(event.target)) { konamiPos = 0; return; }

    if (event.key === "`" || event.key === "~") {
      event.preventDefault();
      open();
      return;
    }

    const key = event.key.toLowerCase();
    if (key === KONAMI[konamiPos]) {
      konamiPos += 1;
      if (konamiPos === KONAMI.length) { konamiPos = 0; open(); }
    } else {
      konamiPos = key === KONAMI[0] ? 1 : 0;
    }
  });

  // Logo: three clicks within 900 ms. The first two still follow the #top link.
  const logo = document.querySelector(".logo");
  if (logo) {
    let clicks = [];
    logo.addEventListener("click", (event) => {
      const now = Date.now();
      clicks = clicks.filter((t) => now - t < 900);
      clicks.push(now);
      if (clicks.length >= 3) {
        clicks = [];
        event.preventDefault();
        open();
      }
    });
  }

  // ---- commands ------------------------------------------------------------

  function currentTheme() {
    const root = document.documentElement;
    return root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  }

  function setTheme(wanted) {
    const root = document.documentElement;
    const toggle = document.querySelector(".theme-toggle");
    if (currentTheme() === wanted) return;
    if (toggle) { toggle.click(); return; }
    root.dataset.theme = wanted;
    try { localStorage.setItem("theme", wanted); } catch (e) { /* storage blocked */ }
  }

  function findProject(query) {
    const q = query.toLowerCase();
    return projects.find((p) => (p.slug || "").toLowerCase() === q || (p.title || "").toLowerCase() === q)
      || projects.find((p) => (p.slug || "").toLowerCase().startsWith(q) || (p.title || "").toLowerCase().includes(q));
  }

  function cmdProjects(arg) {
    if (!projects.length) return print("Projects are still loading, try again in a moment.");
    if (!arg) {
      const width = Math.max(...projects.map((p) => (p.slug || p.title).length)) + 2;
      printLines(projects.map((p) => `${(p.slug || p.title).padEnd(width)}${p.title}`));
      return print("Type 'projects <slug>' to open one.", "term-dim");
    }
    const project = findProject(arg);
    if (!project) return print(`No project matches '${arg}'. Type 'projects' for the list.`);
    const slug = project.slug || project.title;
    const card = document.querySelector(`#project-grid .project[data-slug="${CSS.escape(slug)}"]`);
    if (card && document.getElementById("project-dialog")) {
      print(`Opening ${project.title}…`);
      close();
      card.click(); // project-modal.js listens for clicks on cards
      return;
    }
    print(project.title, "term-strong");
    print(project.summary || "");
  }

  function cmdSkills() {
    const groups = [...document.querySelectorAll("#skills .card")];
    if (!groups.length) return print("No skills listed.");
    for (const group of groups) {
      const name = group.querySelector("h3");
      const items = [...group.querySelectorAll("li")].map((li) => li.textContent.trim());
      print(`${name ? name.textContent.trim() : ""}: ${items.join(", ")}`);
    }
  }

  function cmdTheme(arg) {
    const lower = arg.toLowerCase();
    if (arg && lower !== "light" && lower !== "dark") return print("Usage: theme [light|dark]");
    const wanted = arg ? lower : (currentTheme() === "dark" ? "light" : "dark");
    setTheme(wanted);
    print(`Theme: ${wanted}.`);
  }

  // Chess puzzle: white to play and mate in one. Position verified by hand:
  //   black king g8 boxed in by its own pawns f7 g7 h7; white rook e1, king g1, pawns f2 g2 h2.
  //   Re8 is check along the 8th rank, the king has no flight squares (f8/h8 are covered by the
  //   rook, f7/g7/h7 are occupied) and nothing can capture or block. No other move gives mate.
  const BOARD = [
    "8 . . . . . . \u265A .",
    "7 . . . . . \u265F\uFE0E \u265F\uFE0E \u265F\uFE0E",
    "6 . . . . . . . .",
    "5 . . . . . . . .",
    "4 . . . . . . . .",
    "3 . . . . . . . .",
    "2 . . . . . \u2659 \u2659 \u2659",
    "1 . . . . \u2656 . \u2654 .",
    "  a b c d e f g h",
  ];

  function cmdChess() {
    puzzleActive = true;
    print("White to move and mate in one.", "term-strong");
    print([el("div", { class: "term-board", "aria-label": "Chess board: black king g8, pawns f7 g7 h7. White king g1, rook e1, pawns f2 g2 h2." }, BOARD.join("\n"))]);
    print("Type your move in algebraic notation (for example Nf3). 'hint' helps; other commands still work.", "term-dim");
  }

  function checkChessAnswer(raw) {
    const move = raw.replace(/[\s-]/g, "").replace(/[+#!?]+$/, "").toLowerCase();
    if (move === "re8" || move === "re1e8") {
      puzzleActive = false;
      print("Correct! Re8# is back-rank mate: the pawns trap their own king. Nicely done.", "term-strong");
    } else {
      print("Not quite, try again.");
    }
  }

  const handlers = {
    help() {
      const width = Math.max(...NAMES.map((n) => n.length)) + 2;
      printLines(NAMES.map((name) => `${name.padEnd(width)}${COMMANDS[name]}`));
    },
    about() {
      print("William McCartney: full-stack developer and Computer Science student at Cleveland State University (B.S., Math minor, Dec 2026). Two-time CSU Hackathon winner, and a chess instructor on the side.");
    },
    projects: cmdProjects,
    skills: cmdSkills,
    contact() {
      print(["email:  ", link(`mailto:${EMAIL}`, EMAIL)]);
      print(["github: ", link(GITHUB)]);
    },
    theme: cmdTheme,
    github() { print(["Profile: ", link(GITHUB), " (recent activity is in the Activity section)"]); },
    chess: cmdChess,
    clear: clearScreen,
    exit: close,
  };

  function run(line) {
    const trimmed = line.trim();
    print([el("span", { class: "term-ps" }, PROMPT), ` ${line}`], "term-echo");
    if (!trimmed) return;

    const [name, ...rest] = trimmed.split(/\s+/);
    const cmd = name.toLowerCase();
    const arg = rest.join(" ");

    if (Object.prototype.hasOwnProperty.call(handlers, cmd)) return handlers[cmd](arg);
    if (puzzleActive) {
      if (cmd === "hint") return print("The black king can't move: its own pawns box it in. Which file can your rook reach?");
      return checkChessAnswer(trimmed);
    }
    print(`command not found: ${name}. Try 'help'.`);
  }

  // ---- input: history + tab completion -------------------------------------

  function completions(value) {
    const hasSpace = /\s/.test(value);
    if (!hasSpace) {
      const matches = NAMES.filter((n) => n.startsWith(value.toLowerCase()));
      return { prefix: "", matches, isCommand: true };
    }
    const [cmd, ...rest] = value.split(/\s+/);
    const partial = rest.join(" ").toLowerCase();
    let pool = [];
    if (cmd.toLowerCase() === "projects") pool = projects.map((p) => p.slug || p.title);
    else if (cmd.toLowerCase() === "theme") pool = ["light", "dark"];
    return { prefix: `${cmd} `, matches: pool.filter((item) => item.toLowerCase().startsWith(partial)), isCommand: false };
  }

  function commonPrefix(words) {
    let prefix = words[0];
    for (const word of words) while (!word.toLowerCase().startsWith(prefix.toLowerCase())) prefix = prefix.slice(0, -1);
    return prefix;
  }

  function tabComplete() {
    const value = input.value.replace(/^\s+/, "");
    const { prefix, matches, isCommand } = completions(value);
    if (!matches.length) return;
    if (matches.length === 1) {
      const needsArg = isCommand && (matches[0] === "projects" || matches[0] === "theme");
      input.value = prefix + matches[0] + (needsArg ? " " : "");
      return;
    }
    input.value = prefix + commonPrefix(matches);
    print([el("span", { class: "term-ps" }, PROMPT), ` ${value}`], "term-echo");
    print(matches.join("  "));
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const line = input.value;
    input.value = "";
    if (line.trim() && history[history.length - 1] !== line) history.push(line);
    historyIndex = history.length;
    draft = "";
    run(line);
  });

  input.addEventListener("keydown", (event) => {
    if (pumping) skipTyping = true; // any key finishes the line being typed
    if (event.key === "Tab") {
      event.preventDefault();
      tabComplete();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!history.length || historyIndex === 0) return;
      if (historyIndex === history.length) draft = input.value;
      historyIndex -= 1;
      input.value = history[historyIndex];
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (historyIndex >= history.length) return;
      historyIndex += 1;
      input.value = historyIndex === history.length ? draft : history[historyIndex];
    } else if (event.key === "l" && event.ctrlKey) {
      event.preventDefault();
      clearScreen();
    }
  });
})();
