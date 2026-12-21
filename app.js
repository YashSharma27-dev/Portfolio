(() => {
  "use strict";

  const DATA = window.PORTFOLIO_DATA;
  const ICONS = window.SKILL_ICONS || {};
  const $ = (id) => document.getElementById(id);

  const STORAGE_KEY = "nitd_portfolio_state_v4";
  const GH_CACHE_KEY = "nitd_portfolio_gh_v5";
  const LC_CACHE_KEY = "nitd_portfolio_lc_v2";

  const LANG_COLORS = {
    JavaScript: "#eab308",
    TypeScript: "#2563eb",
    Python: "#0284c7",
    "C++": "#e11d48",
    C: "#64748b",
    Java: "#c2410c",
    HTML: "#ea580c",
    CSS: "#7c3aed",
    Go: "#0891b2",
    Rust: "#b45309",
    Shell: "#16a34a",
    "Jupyter Notebook": "#ea580c"
  };

  const RANKS = [
    { min: 0, name: "Visitor" },
    { min: 35, name: "Explorer" },
    { min: 80, name: "Builder" },
    { min: 140, name: "Architect" },
    { min: 200, name: "Fellow" }
  ];

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    if (!url || !String(url).trim()) return "";
    try {
      const parsed = new URL(String(url).trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  }

  function loadState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          theme: state.theme,
          bgMode: state.bgMode,
          sound: state.sound,
          xp: state.xp,
          unlocked: Array.from(state.unlocked),
          snakeHigh: state.snakeHigh,
          typeBest: state.typeBest,
          customName: state.customName,
          customEmail: state.customEmail,
          githubUsername: state.githubUsername,
          leetcodeUsername: state.leetcodeUsername
        })
      );
    } catch {
      /* ignore storage errors */
    }
  }

  const saved = loadState();
  const validThemes = ["light", "dark", "stone", "slate"];

  const initialRepos = Array.isArray(DATA.featuredProjects) ? [...DATA.featuredProjects] : [];
  const initialLangStats = {};
  for (const r of initialRepos) {
    if (r.language) initialLangStats[r.language] = (initialLangStats[r.language] || 0) + 1;
  }

  const state = {
    theme: validThemes.includes(saved.theme) ? saved.theme : "light",
    bgMode: ["dev", "off"].includes(saved.bgMode) ? saved.bgMode : "dev",
    sound: Boolean(saved.sound),
    xp: Number(saved.xp) || 0,
    unlocked: new Set(Array.isArray(saved.unlocked) ? saved.unlocked : []),
    snakeHigh: Number(saved.snakeHigh) || 0,
    typeBest: Number(saved.typeBest) || 0,
    customName: saved.customName || "",
    customEmail: saved.customEmail || "",
    githubUsername: saved.githubUsername || DATA.profile.githubUsername || "",
    leetcodeUsername: saved.leetcodeUsername || DATA.profile.leetcodeUsername || "",
    lcStats: DATA.leetcodeSnapshot || null,
    dsaView: "combined",
    ghUser: DATA.profile.githubUsername
      ? {
          login: DATA.profile.githubUsername,
          name: DATA.profile.name,
          bio: DATA.profile.bio,
          avatar_url: DATA.profile.avatarUrl || "",
          public_repos: DATA.profile.publicRepoCount || initialRepos.length
        }
      : null,
    repos: initialRepos,
    publicRepoCount: DATA.profile.publicRepoCount || initialRepos.length,
    liveSynced: initialRepos.length > 0 && Boolean(DATA.profile.githubUsername),
    langStats: initialLangStats,
    skillFilter: "All",
    projectFilter: "All",
    projectSearch: "",
    courseFilter: "All",
    activeCourseCode: DATA.coursework[0]?.code || "",
    aiConfig: { endpoint: "", model: "", key: "" },
    cmdHistory: [],
    cmdIndex: -1
  };

  function getCssVar(name, fallback = "#2563eb") {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  }

  /* ---------------- Optional Subtle UI Sound ---------------- */
  let audioCtx = null;
  function beep(freq = 540, duration = 0.04, type = "sine", gainVal = 0.022) {
    if (!state.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      /* ignore audio block */
    }
  }

  /* ---------------- XP, Badges & Toasts ---------------- */
  function showToast(title, detail = "") {
    const container = $("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<strong>${esc(title)}</strong>${detail ? ` — ${esc(detail)}` : ""}`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function unlockAchievement(id) {
    if (state.unlocked.has(id)) return;
    const ach = DATA.achievements.find((a) => a.id === id);
    if (!ach) return;
    state.unlocked.add(id);
    state.xp += ach.xp;
    saveState();
    beep(660, 0.06, "sine", 0.025);
    showToast(`Badge unlocked: ${ach.label}`, `+${ach.xp} XP`);
    renderXP();
  }

  function addXP(amount) {
    state.xp += amount;
    saveState();
    renderXP();
  }

  function getCurrentRank() {
    let current = RANKS[0];
    let next = RANKS[1];
    for (let i = 0; i < RANKS.length; i++) {
      if (state.xp >= RANKS[i].min) {
        current = RANKS[i];
        next = RANKS[i + 1] || null;
      }
    }
    const level = RANKS.indexOf(current) + 1;
    const pct = next
      ? Math.min(100, Math.round(((state.xp - current.min) / (next.min - current.min)) * 100))
      : 100;
    return { level, name: current.name, pct };
  }

  function renderXP() {
    const { level, name, pct } = getCurrentRank();
    $("xp-level").textContent = `Lvl ${level}`;
    $("xp-value").textContent = `${state.xp} XP`;
    $("rank-name").textContent = name;
    $("xp-progress").style.width = `${Math.max(6, pct)}%`;

    $("achievement-chips").innerHTML = DATA.achievements
      .map(
        (a) =>
          `<span class="ach-chip ${state.unlocked.has(a.id) ? "unlocked" : ""}" title="+${a.xp} XP">${
            state.unlocked.has(a.id) ? "✓ " : ""
          }${esc(a.label)}</span>`
      )
      .join("");
  }

  /* ---------------- Theme Management ---------------- */
  function setTheme(themeName, track = true) {
    if (!validThemes.includes(themeName)) return;
    state.theme = themeName;
    document.documentElement.setAttribute("data-theme", themeName);
    document.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setTheme === themeName);
    });
    $("theme-icon").textContent = themeName === "dark" ? "☀" : "☾";
    drawRadar();
    saveState();
    if (track) {
      beep(520, 0.035);
      unlockAchievement("theme");
    }
  }

  function setBgMode(mode) {
    state.bgMode = mode === "off" ? "off" : "dev";
    saveState();
  }

  /* ---------------- Minimal Developer Token Animation Canvas ---------------- */
  function initDevCanvas() {
    const canvas = $("bg-canvas");
    const ctx = canvas.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tokens = ["{ }", "</>", "=>", "()", "[]", "fn", "git", "&&", "::", "API", "SQL", "O(n)"];
    let width = 0;
    let height = 0;
    const pointer = { x: -999, y: -999 };

    const floaters = Array.from({ length: 18 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.00018 + Math.random() * 0.00022,
      vx: (Math.random() - 0.5) * 0.00009,
      label: tokens[i % tokens.length],
      size: 11 + (i % 3) * 1.5,
      alpha: 0.08 + Math.random() * 0.08
    }));

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    });

    function frame() {
      ctx.clearRect(0, 0, width, height);
      if (state.bgMode === "dev" && !reduced) {
        const ink = state.theme === "dark" ? "#93c5fd" : getCssVar("--text", "#111113");
        const accent = getCssVar("--accent-2", "#2563eb");

        ctx.font = "500 12px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        for (let i = 0; i < floaters.length; i++) {
          const f = floaters[i];
          f.y -= f.vy;
          f.x += f.vx;
          if (f.y < -0.05) {
            f.y = 1.05;
            f.x = Math.random();
          }
          if (f.x < -0.05) f.x = 1.05;
          if (f.x > 1.05) f.x = -0.05;

          const px = f.x * width;
          const py = f.y * height;

          // Subtle connection line near pointer
          const dist = Math.hypot(px - pointer.x, py - pointer.y);
          if (dist < 160) {
            ctx.strokeStyle = accent;
            ctx.globalAlpha = (1 - dist / 160) * 0.14;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }

          ctx.fillStyle = ink;
          ctx.globalAlpha = dist < 160 ? f.alpha + 0.14 : f.alpha;
          ctx.font = `500 ${f.size}px JetBrains Mono, monospace`;
          ctx.fillText(f.label, px, py);
        }
        ctx.globalAlpha = 1;
      }
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  /* ---------------- Dynamic Live Clock & Activity Strip ---------------- */
  function initLiveClock() {
    const el = $("live-clock");
    if (!el) return;
    function update() {
      try {
        const t = new Intl.DateTimeFormat("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).format(new Date());
        el.textContent = `Delhi, IN · ${t} IST`;
      } catch {
        el.textContent = "Delhi, IN · IST";
      }
    }
    update();
    setInterval(update, 1000);
  }

  function initLiveStrip() {
    const tabs = document.querySelectorAll("[data-live-tab]");
    const panes = document.querySelectorAll("[data-live-pane]");
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const name = tab.dataset.liveTab;
        tabs.forEach((t) => {
          const active = t.dataset.liveTab === name;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        panes.forEach((p) => {
          const show = p.dataset.livePane === name;
          p.classList.toggle("active", show);
          p.hidden = !show;
        });
        beep(500, 0.025);
      });
    });

    // Populate Systems Feed with Yash's top verified projects
    const feedRow = $("live-feed-row");
    if (feedRow) {
      const top = (DATA.featuredProjects || []).slice(0, 3);
      feedRow.innerHTML = top
        .map(
          (p) => `
            <div class="feed-item">
              <div>
                <strong>${esc(p.name)}</strong>
                <small>${esc((p.topics || []).slice(0, 3).join(" · ") || p.language)}</small>
              </div>
              <span class="feed-pill">${esc(p.category)}</span>
            </div>
          `
        )
        .join("");
    }

    // Populate Focus Pulse animated equalizer bars
    const wave = $("live-wave-bars");
    if (wave) {
      wave.innerHTML = Array.from({ length: 28 }, (_, i) => {
        const dur = (0.9 + (i % 5) * 0.24).toFixed(2);
        const delay = ((i % 7) * 0.14).toFixed(2);
        return `<i style="--dur:${dur}s;--delay:${delay}s"></i>`;
      }).join("");
    }

    // Live auto-typing code feed
    const codeEl = $("live-code-stream");
    if (!codeEl) return;
    const snippets = [
      `kafka.produce("weather-stream", { hdfs: "active", pyspark: "batch-ready" });`,
      `loadBalancer.route(req, { strategy: "ip-hash+weights", rateLimit: true });`,
      `app.get("/api/projects", async (req, res) => res.json(await db.all("SELECT * FROM repos")));`,
      `model.predict(nutritionalFeatures) // Mess Food Suggestion System (Python ML)`
    ];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      codeEl.textContent = snippets[0];
      return;
    }
    let idx = 0;
    let c = 0;
    let del = false;
    function tickCode() {
      const s = snippets[idx];
      codeEl.textContent = s.slice(0, c);
      if (!del && c < s.length) {
        c++;
        setTimeout(tickCode, 28);
      } else if (!del && c === s.length) {
        del = true;
        setTimeout(tickCode, 2200);
      } else if (del && c > 0) {
        c -= 2;
        setTimeout(tickCode, 14);
      } else {
        del = false;
        c = 0;
        idx = (idx + 1) % snippets.length;
        setTimeout(tickCode, 260);
      }
    }
    tickCode();
  }

  /* ---------------- Cursor Spring Ring, Spotlight, Tilt & Magnetic ---------------- */
  function initCursorPhysics() {
    const isFine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isFine || reduced) return;

    const ring = $("cursor-ring");
    const dot = $("cursor-dot");
    let tx = -100, ty = -100;
    let rx = -100, ry = -100;
    let visible = false;

    const spotlightSel = ".hero-card, .skill-card, .project-card, .course-node, .game-card, .footer-card, .live-strip, .lc-card, .resume-card, .sgpa-card";
    const tiltSel = ".hero-card, .skill-card, .project-card, .game-card";
    const hoverSel = "a, button, input, .skill-card, .project-card, .course-node";
    let activeTilt = null;

    window.addEventListener("pointermove", (e) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!visible) {
        visible = true;
        ring.style.opacity = "1";
        dot.style.opacity = "1";
      }
      dot.style.left = `${tx}px`;
      dot.style.top = `${ty}px`;

      // Cursor spotlight glow
      const spot = e.target.closest(spotlightSel);
      if (spot) {
        const rect = spot.getBoundingClientRect();
        spot.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        spot.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }

      // Subtle 3D tilt on cards
      const card = e.target.closest(tiltSel);
      if (activeTilt && activeTilt !== card) {
        activeTilt.style.transform = "";
        activeTilt = null;
      }
      if (card && (card.classList.contains("in-view") || card.classList.contains("hero-card") || card.classList.contains("game-card"))) {
        const rect = card.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        const deg = card.classList.contains("hero-card") ? 4 : 5;
        card.style.transform = `perspective(700px) rotateX(${(-py * deg).toFixed(2)}deg) rotateY(${(px * deg).toFixed(2)}deg) translateY(-2px)`;
        activeTilt = card;
      }

      // Expand ring on interactive hover
      ring.classList.toggle("active", Boolean(e.target.closest(hoverSel)));
    });

    window.addEventListener("pointerleave", () => {
      visible = false;
      ring.style.opacity = "0";
      dot.style.opacity = "0";
      if (activeTilt) {
        activeTilt.style.transform = "";
        activeTilt = null;
      }
    });

    // Magnetic subtle pull on primary buttons
    document.querySelectorAll(".btn-primary, .ai-fab").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.16;
        btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "";
      });
    });

    function loop() {
      rx += (tx - rx) * 0.18;
      ry += (ty - ry) * 0.18;
      ring.style.left = `${rx}px`;
      ring.style.top = `${ry}px`;
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  /* ---------------- Scroll Progress & Parallax ---------------- */
  function initScrollMotion() {
    const bar = $("scroll-progress");
    const heroCopy = document.querySelector(".hero-copy");
    const heroCard = document.querySelector(".hero-card");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        if (bar) bar.style.width = `${Math.min(100, (y / max) * 100).toFixed(2)}%`;

        if (!reduced && document.body.classList.contains("hero-ready") && y < 700) {
          if (heroCopy) heroCopy.style.transform = `translateY(${(y * 0.08).toFixed(1)}px)`;
          if (heroCard) heroCard.style.transform = `translateY(${(-y * 0.05).toFixed(1)}px)`;
        }
        ticking = false;
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------------- Smooth Scroll Reveals ---------------- */
  let itemObserver = null;

  function observeRevealItems() {
    const items = document.querySelectorAll(".skill-card, .project-card, .course-node, .game-card, .lc-card, .resume-card, .sgpa-card");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      items.forEach((el) => el.classList.add("reveal-item", "in-view"));
      return;
    }
    if (!itemObserver) {
      itemObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in-view");
              itemObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.02, rootMargin: "0px 0px -8px 0px" }
      );
    }
    items.forEach((el, idx) => {
      if (!el.classList.contains("reveal-item")) {
        el.classList.add("reveal-item");
        el.style.setProperty("--stagger-d", `${(idx % 6) * 45}ms`);
        itemObserver.observe(el);
      }
    });
  }

  function initScrollReveals() {
    const targets = document.querySelectorAll(".section-head, .reveal, .radar-panel, .course-inspector, .terminal-window");
    targets.forEach((el) => el.classList.add("reveal"));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      targets.forEach((el) => el.classList.add("in-view"));
      observeRevealItems();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.02, rootMargin: "0px 0px -10px 0px" }
    );
    targets.forEach((el) => observer.observe(el));
    observeRevealItems();
  }

  /* ---------------- Typewriter Role Subtitle ---------------- */
  function initTypewriter() {
    const el = $("typed-role");
    const roles = DATA.profile.roles;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = roles[0];
      return;
    }
    let roleIdx = 0;
    let charIdx = 0;
    let deleting = false;

    function tick() {
      const word = roles[roleIdx];
      el.textContent = word.slice(0, charIdx);
      if (!deleting && charIdx < word.length) {
        charIdx++;
        setTimeout(tick, 52);
      } else if (!deleting && charIdx === word.length) {
        deleting = true;
        setTimeout(tick, 2000);
      } else if (deleting && charIdx > 0) {
        charIdx--;
        setTimeout(tick, 26);
      } else {
        deleting = false;
        roleIdx = (roleIdx + 1) % roles.length;
        setTimeout(tick, 320);
      }
    }
    tick();
  }

  /* ---------------- Profile & Overview Card ---------------- */
  function animateCounter(el, target) {
    const start = Number(el.textContent) || 0;
    if (start === target) {
      el.textContent = target;
      return;
    }
    const t0 = performance.now();
    const dur = 420;
    function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(start + (target - start) * p);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderProfile() {
    const isOwner =
      !state.githubUsername ||
      state.githubUsername.toLowerCase() === (DATA.profile.githubUsername || "").toLowerCase();
    const displayName =
      state.customName ||
      (isOwner ? DATA.profile.name : state.ghUser?.name || state.ghUser?.login) ||
      DATA.profile.name;
    const handle = DATA.profile.brandHandle || state.githubUsername;
    const email = state.customEmail || state.ghUser?.email || DATA.profile.email;

    $("brand-handle").textContent = handle;
    $("hero-status").textContent = DATA.profile.status;
    $("hero-name").textContent = displayName;
    document.title = `${displayName} — Portfolio · NIT Delhi`;
    $("terminal-title").textContent = `${handle} — console`;

    $("hero-bio").textContent = DATA.profile.bio;

    $("card-handle").textContent = state.githubUsername
      ? `@${state.githubUsername}`
      : "@your-github-handle";
    $("card-institution").textContent = `${DATA.profile.shortInstitution} · B.Tech CSE`;

    const avatarEl = $("hero-avatar");
    if (state.ghUser?.avatar_url && safeUrl(state.ghUser.avatar_url)) {
      avatarEl.innerHTML = `<img src="${esc(safeUrl(state.ghUser.avatar_url))}" alt="${esc(displayName)} avatar" />`;
    } else {
      const initials = displayName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("") || "CS";
      avatarEl.innerHTML = `<span class="avatar-mono">${esc(initials)}</span>`;
    }

    const pill = $("gh-status-pill");
    if (state.liveSynced) {
      pill.textContent = "Live GitHub";
      pill.classList.add("connected");
      $("sync-banner").classList.add("hidden");
    } else {
      pill.textContent = "Preview Mode";
      pill.classList.remove("connected");
      $("sync-banner").classList.remove("hidden");
    }

    const totalStars = state.repos.reduce((sum, r) => sum + (r.stars || 0), 0);
    const repoCount = state.ghUser?.public_repos || state.publicRepoCount || (state.liveSynced ? state.repos.length : 0);
    animateCounter($("stat-repos"), repoCount);
    animateCounter($("stat-stars"), totalStars);
    animateCounter($("stat-skills"), DATA.skills.length);
    animateCounter($("stat-courses"), DATA.coursework.length);

    renderLangMeter();
    renderFooterLinks(email);
  }

  function renderLangMeter() {
    let entries = Object.entries(state.langStats);
    if (!entries.length) {
      entries = [
        ["C++", 36],
        ["Python", 30],
        ["JavaScript", 22],
        ["SQL", 12]
      ];
    }
    entries.sort((a, b) => b[1] - a[1]);
    const top = entries.slice(0, 4);
    const total = top.reduce((s, [, v]) => s + v, 0) || 1;

    $("top-lang-label").textContent = top.slice(0, 3).map(([k]) => k).join(" · ");
    $("lang-bar").innerHTML = top
      .map(([lang, count]) => {
        const pct = Math.max(4, (count / total) * 100);
        const col = LANG_COLORS[lang] || "var(--accent-2)";
        return `<div class="meter-seg" style="width:${pct.toFixed(1)}%;background:${col}" title="${esc(lang)}"></div>`;
      })
      .join("");

    $("lang-legend").innerHTML = top
      .map(([lang, count]) => {
        const pct = Math.round((count / total) * 100);
        const col = LANG_COLORS[lang] || "var(--accent-2)";
        return `<span class="legend-item"><i class="legend-dot" style="background:${col}"></i>${esc(lang)} ${pct}%</span>`;
      })
      .join("");
  }

  function renderFooterLinks(email) {
    const links = [];
    if (state.githubUsername) {
      links.push({
        label: `GitHub (@${state.githubUsername})`,
        href: `https://github.com/${encodeURIComponent(state.githubUsername)}`
      });
    } else {
      links.push({ label: "Connect GitHub", action: "sync" });
    }
    if (DATA.profile.linkedin && safeUrl(DATA.profile.linkedin)) {
      links.push({ label: "LinkedIn", href: safeUrl(DATA.profile.linkedin) });
    }
    if (state.leetcodeUsername) {
      links.push({
        label: `LeetCode (@${state.leetcodeUsername})`,
        href: `https://leetcode.com/u/${encodeURIComponent(state.leetcodeUsername)}/`
      });
    }
    if (DATA.profile.launchpadUrl && safeUrl(DATA.profile.launchpadUrl)) {
      links.push({ label: "Launchpad CCBP", href: safeUrl(DATA.profile.launchpadUrl) });
    }
    if (email) {
      links.push({ label: email, href: `mailto:${encodeURIComponent(email)}` });
    }
    if (DATA.profile.resumeUrl) {
      links.push({ label: "Resume PDF ↓", action: "resume" });
    }
    links.push({ label: "Ask Assistant", action: "ai" });

    $("footer-links").innerHTML = links
      .map((l) => {
        if (l.action === "sync") {
          return `<button type="button" class="btn btn-primary btn-sm" id="footer-sync-btn">${esc(l.label)}</button>`;
        }
        if (l.action === "resume") {
          return `<button type="button" class="btn btn-primary btn-sm" id="footer-resume-btn">${esc(l.label)}</button>`;
        }
        if (l.action === "ai") {
          return `<button type="button" class="btn btn-outline btn-sm" id="footer-ai-btn">${esc(l.label)}</button>`;
        }
        return `<a class="btn btn-outline btn-sm" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`;
      })
      .join("");

    $("footer-sync-btn")?.addEventListener("click", () => openModal("sync-modal"));
    $("footer-resume-btn")?.addEventListener("click", handleResumeDownload);
    $("footer-ai-btn")?.addEventListener("click", () => toggleAI(true));
  }

  /* ---------------- Skills & Radar ---------------- */
  function getSkillLevel(skill) {
    if (!state.liveSynced) return { level: skill.level, liveCount: 0 };
    let liveCount = 0;
    for (const [lang, count] of Object.entries(state.langStats)) {
      const low = lang.toLowerCase();
      if (skill.name.toLowerCase() === low || (skill.match || []).includes(low)) {
        liveCount += count;
      }
    }
    const boosted = Math.min(99, skill.level + Math.min(12, liveCount * 2));
    return { level: boosted, liveCount };
  }

  function renderSkills() {
    const cats = ["All", ...new Set(DATA.skills.map((s) => s.category))];
    $("skill-filters").innerHTML = cats
      .map(
        (c) =>
          `<button type="button" class="chip ${state.skillFilter === c ? "active" : ""}" data-skill-cat="${esc(c)}">${esc(c)}</button>`
      )
      .join("");

    $("skill-filters").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.skillFilter = btn.dataset.skillCat;
        beep(480, 0.025);
        renderSkills();
      });
    });

    const filtered =
      state.skillFilter === "All"
        ? DATA.skills
        : DATA.skills.filter((s) => s.category === state.skillFilter);

    $("skills-grid").innerHTML = filtered
      .map((s) => {
        const { level, liveCount } = getSkillLevel(s);
        return `
          <article class="skill-card">
            <div class="skill-top">
              <div class="skill-symbol" aria-hidden="true">${ICONS[s.icon] || ICONS.term}</div>
              <span class="skill-pct">${level}%</span>
            </div>
            <div class="skill-name">${esc(s.name)}</div>
            <div class="skill-cat">${esc(s.category)}</div>
            <div class="skill-bar"><i style="--bar-w:${level}%"></i></div>
            ${liveCount ? `<span class="skill-badge">● ${liveCount} repo${liveCount > 1 ? "s" : ""}</span>` : ""}
          </article>
        `;
      })
      .join("");

    observeRevealItems();
    drawRadar();
  }

  function drawRadar() {
    const canvas = $("radar-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = 104;
    ctx.clearRect(0, 0, w, h);

    const cats = [...new Set(DATA.skills.map((s) => s.category))];
    const values = cats.map((cat) => {
      const list = DATA.skills.filter((s) => s.category === cat);
      const avg = list.reduce((sum, s) => sum + getSkillLevel(s).level, 0) / (list.length || 1);
      return avg / 100;
    });

    const accent = getCssVar("--accent-2", "#2563eb");
    const borderCol = getCssVar("--border-strong", "#d4d4d1");
    const mutedCol = getCssVar("--muted", "#64666e");
    const angleStep = (Math.PI * 2) / cats.length;

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1;
    for (let ring = 1; ring <= 4; ring++) {
      const rr = (r * ring) / 4;
      ctx.beginPath();
      cats.forEach((_, i) => {
        const a = -Math.PI / 2 + i * angleStep;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
    }

    ctx.font = "500 11px Inter, sans-serif";
    ctx.fillStyle = mutedCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    cats.forEach((cat, i) => {
      const a = -Math.PI / 2 + i * angleStep;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
      ctx.fillText(cat, cx + Math.cos(a) * (r + 28), cy + Math.sin(a) * (r + 24));
    });

    ctx.beginPath();
    values.forEach((val, i) => {
      const a = -Math.PI / 2 + i * angleStep;
      const x = cx + Math.cos(a) * r * val;
      const y = cy + Math.sin(a) * r * val;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.14;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    values.forEach((val, i) => {
      const a = -Math.PI / 2 + i * angleStep;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * val, cy + Math.sin(a) * r * val, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
    });
  }

  /* ---------------- Projects ---------------- */
  function categorizeRepo(repo) {
    const text = `${repo.name} ${repo.description || ""} ${(repo.topics || []).join(" ")} ${repo.language || ""}`.toLowerCase();
    if (/(ai|ml|llm|rag|gpt|neural|deep|nlp|torch|tensor|vision|model|data)/.test(text)) return "AI";
    if (/(os|kernel|compiler|linux|shell|network|socket|tcp|distributed|system|c\+\+|rust)/.test(text)) return "Systems";
    return "Web";
  }

  function renderProjects() {
    const filterList = ["All", "AI", "Web", "Systems"];
    const langs = [...new Set(state.repos.map((r) => r.language).filter(Boolean))].slice(0, 4);
    const chips = [...filterList, ...langs.filter((l) => !filterList.includes(l))];

    $("project-filters").innerHTML = chips
      .map(
        (c) =>
          `<button type="button" class="chip ${state.projectFilter === c ? "active" : ""}" data-proj-cat="${esc(c)}">${esc(c)}</button>`
      )
      .join("");

    $("project-filters").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.projectFilter = btn.dataset.projCat;
        beep(480, 0.025);
        renderProjects();
      });
    });

    const q = state.projectSearch.trim().toLowerCase();
    const filtered = state.repos.filter((repo) => {
      const matchesCat =
        state.projectFilter === "All" ||
        repo.category === state.projectFilter ||
        repo.language === state.projectFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      const hay = `${repo.name} ${repo.description} ${repo.language} ${(repo.topics || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      $("projects-grid").innerHTML = `<div class="project-card"><p class="proj-desc">No projects matched your search.</p></div>`;
      return;
    }

    $("projects-grid").innerHTML = filtered
      .map((r) => {
        const repoUrl = safeUrl(r.html_url);
        const liveUrl = safeUrl(r.homepage);
        const col = LANG_COLORS[r.language] || "var(--accent-2)";
        const topics = (r.topics || []).slice(0, 4);
        return `
          <article class="project-card">
            <div>
              <div class="proj-head">
                <h3 class="proj-title">${esc(r.name)}</h3>
                <span class="proj-badge ${r.isDemo ? "demo" : ""}">${r.isDemo ? "Slot" : esc(r.category || "Code")}</span>
              </div>
              <p class="proj-desc">${esc(r.description || "No description provided yet on GitHub.")}</p>
              <div class="tag-row">
                ${r.language ? `<span class="tag"><i class="legend-dot" style="display:inline-block;margin-right:5px;background:${col}"></i>${esc(r.language)}</span>` : ""}
                ${topics.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}
              </div>
            </div>
            <div class="proj-foot">
              <span>★ ${Number(r.stars) || 0} &nbsp; ⑂ ${Number(r.forks) || 0}</span>
              <div class="proj-links">
                ${liveUrl ? `<a href="${esc(liveUrl)}" target="_blank" rel="noopener noreferrer">Live ↗</a>` : ""}
                ${repoUrl ? `<a href="${esc(repoUrl)}" target="_blank" rel="noopener noreferrer">${r.isDemo ? "GitHub ↗" : "Source ↗"}</a>` : ""}
              </div>
            </div>
          </article>
        `;
      })
      .join("");
    observeRevealItems();
  }

  /* ---------------- Coursework ---------------- */
  function renderCoursework() {
    const domains = ["All", ...new Set(DATA.coursework.map((c) => c.domain))];
    $("course-filters").innerHTML = domains
      .map(
        (d) =>
          `<button type="button" class="chip ${state.courseFilter === d ? "active" : ""}" data-course-cat="${esc(d)}">${esc(d)}</button>`
      )
      .join("");

    $("course-filters").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.courseFilter = btn.dataset.courseCat;
        beep(440, 0.025);
        renderCoursework();
      });
    });

    const filtered =
      state.courseFilter === "All"
        ? DATA.coursework
        : DATA.coursework.filter((c) => c.domain === state.courseFilter);

    $("course-grid").innerHTML = filtered
      .map(
        (c) => `
          <button type="button" class="course-node ${state.activeCourseCode === c.code ? "active" : ""}" data-course-code="${esc(c.code)}">
            <div class="course-code">
              <span>${esc(c.code)}</span>
              <span>${esc(c.level)}</span>
            </div>
            <div class="course-name">${esc(c.title)}</div>
            <div class="course-meta">${esc(c.domain)} · ${c.topics.length} topics</div>
          </button>
        `
      )
      .join("");

    $("course-grid").querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeCourseCode = btn.dataset.courseCode;
        beep(560, 0.03);
        unlockAchievement("explorer");
        renderCoursework();
      });
    });

    observeRevealItems();

    const selected = DATA.coursework.find((c) => c.code === state.activeCourseCode) || DATA.coursework[0];
    if (selected) {
      $("inspector-code").textContent = `${selected.code} · ${selected.level}`;
      $("inspector-title").textContent = selected.title;
      $("inspector-desc").textContent = selected.summary;
      $("inspector-topics").innerHTML = selected.topics.map((t) => `<li>${esc(t)}</li>`).join("");
      $("inspector-skills").innerHTML = selected.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("");
    }
  }

  /* ---------------- Semester vs SGPA Interactive Chart ---------------- */
  function initSgpaChart() {
    const raw = Array.isArray(DATA.sgpaTrajectory) ? DATA.sgpaTrajectory : [];
    const svg = $("sgpa-svg");
    const stage = $("sgpa-chart-stage");
    const tooltip = $("sgpa-tooltip");
    const pillsEl = $("sgpa-pills");
    const readoutEl = $("sgpa-readout");
    const scaleBtn = $("sgpa-scale-toggle");
    const replayBtn = $("sgpa-replay");
    const card = $("sgpa-card");
    if (!svg || !stage || !raw.length) return;

    const points = raw.map((d, i) => ({
      semester: Number(d.semester),
      sgpa: Number(d.sgpa),
      delta: i === 0 ? 0 : Number((d.sgpa - raw[i - 1].sgpa).toFixed(2))
    }));

    const n = points.length;
    const avg = points.reduce((s, p) => s + p.sgpa, 0) / n;
    const first = points[0];
    const last = points[n - 1];
    const overallGain = last.sgpa - first.sgpa;
    const overallPct = first.sgpa > 0 ? (overallGain / first.sgpa) * 100 : 0;

    let minIdx = 0;
    let maxIdx = 0;
    points.forEach((p, i) => {
      if (p.sgpa < points[minIdx].sgpa) minIdx = i;
      if (p.sgpa > points[maxIdx].sgpa) maxIdx = i;
    });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const SVG_NS = "http://www.w3.org/2000/svg";

    const chartState = {
      mode: "line",       // "line" | "bar"
      fullScale: false,   // false: [5.5, 8.5], true: [0, 10]
      yMin: 5.5,
      yMax: 8.5,
      activeIdx: null,
      pinnedIdx: n - 1,
      hasAnimated: false,
      animRaf: 0,
      width: 0,
      height: 0
    };

    const setEl = (tag, attrs = {}) => {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
      return el;
    };

    const fmtSigned = (v, digits = 2) => `${v >= 0 ? "+" : ""}${v.toFixed(digits)}`;

    function getStatusTag(idx) {
      if (idx === maxIdx) return "Peak";
      if (idx === 0) return "Baseline";
      if (idx === minIdx) return "Trough";
      if (points[idx - 1].sgpa < 7 && points[idx].sgpa >= 7) return "Crossed 7.0";
      if (points[idx].delta > 0.05) return "Rising";
      if (points[idx].delta < -0.05) return "Dip";
      return "Steady";
    }

    function animateKpis() {
      const latestEl = $("sgpa-kpi-latest");
      const stepEl = $("sgpa-kpi-step");
      const peakEl = $("sgpa-kpi-peak");
      const peakSemEl = $("sgpa-kpi-peak-sem");
      const avgEl = $("sgpa-kpi-avg");
      const countEl = $("sgpa-kpi-count");
      const gainEl = $("sgpa-kpi-gain");
      const pctEl = $("sgpa-kpi-pct");

      if (peakSemEl) peakSemEl.textContent = `Sem ${points[maxIdx].semester}`;
      if (countEl) countEl.textContent = `${n} sems`;
      if (stepEl) {
        stepEl.textContent = fmtSigned(last.delta);
        stepEl.className = `sgpa-delta ${last.delta > 0 ? "up" : last.delta < 0 ? "down" : "flat"}`;
      }
      if (pctEl) {
        pctEl.textContent = `${overallPct >= 0 ? "+" : ""}${overallPct.toFixed(1)}%`;
        pctEl.className = `sgpa-delta ${overallPct > 0 ? "up" : overallPct < 0 ? "down" : "flat"}`;
      }

      if (reduced) {
        if (latestEl) latestEl.textContent = last.sgpa.toFixed(2);
        if (peakEl) peakEl.textContent = points[maxIdx].sgpa.toFixed(2);
        if (avgEl) avgEl.textContent = avg.toFixed(2);
        if (gainEl) gainEl.textContent = fmtSigned(overallGain);
        return;
      }

      const start = performance.now();
      const dur = 820;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const e = 1 - Math.pow(1 - t, 3);
        if (latestEl) latestEl.textContent = (last.sgpa * e).toFixed(2);
        if (peakEl) peakEl.textContent = (points[maxIdx].sgpa * e).toFixed(2);
        if (avgEl) avgEl.textContent = (avg * e).toFixed(2);
        if (gainEl) gainEl.textContent = fmtSigned(overallGain * e);
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    function updateReadout(idx) {
      if (!readoutEl) return;
      const p = points[idx];
      if (!p) return;
      const vsAvg = p.sgpa - avg;
      const deltaTxt = idx === 0
        ? "baseline semester"
        : `${fmtSigned(p.delta)} vs Sem ${points[idx - 1].semester}`;
      readoutEl.innerHTML =
        `<strong>Sem ${p.semester}: ${p.sgpa.toFixed(2)}</strong> · ${esc(deltaTxt)} · ${esc(fmtSigned(vsAvg))} vs avg`;
    }

    function renderPills() {
      if (!pillsEl) return;
      pillsEl.innerHTML = points
        .map((p, i) => {
          const dotCls = i === maxIdx ? "peak" : i === 0 ? "" : p.delta > 0 ? "up" : p.delta < 0 ? "down" : "";
          const active = (chartState.activeIdx ?? chartState.pinnedIdx) === i;
          return `<button type="button" class="sgpa-pill ${active ? "active" : ""}" data-sgpa-idx="${i}" aria-pressed="${chartState.pinnedIdx === i}">
            <span class="sgpa-pill-dot ${dotCls}" aria-hidden="true"></span>
            <span>S${p.semester}</span>
            <span>${p.sgpa.toFixed(2)}</span>
          </button>`;
        })
        .join("");

      pillsEl.querySelectorAll(".sgpa-pill").forEach((btn) => {
        const idx = Number(btn.dataset.sgpaIdx);
        btn.addEventListener("pointerenter", () => setHighlight(idx, true));
        btn.addEventListener("pointerleave", () => setHighlight(null, false));
        btn.addEventListener("focus", () => setHighlight(idx, true));
        btn.addEventListener("blur", () => setHighlight(null, false));
        btn.addEventListener("click", () => {
          chartState.pinnedIdx = idx;
          setHighlight(idx, true);
          syncPills();
          updateReadout(idx);
          beep(440 + idx * 35, 0.028, "triangle", 0.015);
        });
      });
    }

    function syncPills() {
      if (!pillsEl) return;
      const focusIdx = chartState.activeIdx ?? chartState.pinnedIdx;
      pillsEl.querySelectorAll(".sgpa-pill").forEach((btn) => {
        const idx = Number(btn.dataset.sgpaIdx);
        btn.classList.toggle("active", idx === focusIdx);
        btn.setAttribute("aria-pressed", String(idx === chartState.pinnedIdx));
      });
    }

    // Fritsch-Carlson monotone cubic Hermite spline (prevents overshoot)
    function buildMonotonePath(coords) {
      const len = coords.length;
      if (len === 0) return "";
      if (len === 1) return `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
      const m = [];
      for (let i = 0; i < len - 1; i++) {
        m.push((coords[i + 1].y - coords[i].y) / (coords[i + 1].x - coords[i].x));
      }
      const d = new Array(len).fill(0);
      d[0] = m[0];
      d[len - 1] = m[len - 2];
      for (let i = 1; i < len - 1; i++) {
        d[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
      }
      for (let i = 0; i < len - 1; i++) {
        if (Math.abs(m[i]) < 1e-9) {
          d[i] = 0;
          d[i + 1] = 0;
        } else {
          const a = d[i] / m[i];
          const b = d[i + 1] / m[i];
          const s = a * a + b * b;
          if (s > 9) {
            const tau = 3 / Math.sqrt(s);
            d[i] = tau * a * m[i];
            d[i + 1] = tau * b * m[i];
          }
        }
      }
      let path = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
      for (let i = 0; i < len - 1; i++) {
        const dx = (coords[i + 1].x - coords[i].x) / 3;
        const cp1x = coords[i].x + dx;
        const cp1y = coords[i].y + d[i] * dx;
        const cp2x = coords[i + 1].x - dx;
        const cp2y = coords[i + 1].y - d[i + 1] * dx;
        path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${coords[i + 1].x.toFixed(2)} ${coords[i + 1].y.toFixed(2)}`;
      }
      return path;
    }

    function getMetrics() {
      const w = Math.max(280, Math.round(stage.clientWidth || 720));
      const h = Math.max(190, Math.round(stage.clientHeight || 228));
      const narrow = w < 500;
      const pad = { top: 28, right: narrow ? 56 : 70, bottom: 32, left: narrow ? 36 : 46 };
      const plotW = w - pad.left - pad.right;
      const plotH = h - pad.top - pad.bottom;
      const bottom = pad.top + plotH;
      const span = Math.max(0.1, chartState.yMax - chartState.yMin);
      const yOf = (val) => pad.top + (1 - (val - chartState.yMin) / span) * plotH;
      const xOf = (idx) => {
        if (chartState.mode === "bar") {
          const step = plotW / n;
          return pad.left + step * idx + step / 2;
        }
        return n === 1 ? pad.left + plotW / 2 : pad.left + (plotW * idx) / (n - 1);
      };
      const coords = points.map((p, i) => ({ x: xOf(i), y: yOf(p.sgpa), p, i }));
      return { w, h, narrow, pad, plotW, plotH, bottom, yOf, xOf, coords };
    }

    function getTicks() {
      return chartState.fullScale
        ? [0, 2, 4, 6, 8, 10]
        : [5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.5];
    }

    // Stored references for snappy hover/crosshair updates without rebuilding SVG
    let refs = {
      coords: [],
      metrics: null,
      crosshair: null,
      xLabels: [],
      nodeGroups: [],
      nodeVals: [],
      bars: [],
      barVals: []
    };

    function showTooltip(idx) {
      if (!tooltip || !refs.coords[idx] || !refs.metrics) return;
      const { x, y, p } = refs.coords[idx];
      const { w, h } = refs.metrics;
      const vsAvg = p.sgpa - avg;
      const dCls = idx === 0 ? "flat" : p.delta > 0 ? "up" : p.delta < 0 ? "down" : "flat";
      const dTxt = idx === 0 ? "Baseline" : `${fmtSigned(p.delta)} vs S${points[idx - 1].semester}`;
      tooltip.innerHTML = `
        <div class="sgpa-tt-top">
          <span>Semester ${p.semester}</span>
          <span class="sgpa-tt-tag">${esc(getStatusTag(idx))}</span>
        </div>
        <div class="sgpa-tt-score">
          <strong>${p.sgpa.toFixed(2)}</strong>
          <small>/ 10.00</small>
        </div>
        <div class="sgpa-tt-meta">
          <span class="sgpa-delta ${dCls}">${esc(dTxt)}</span>
          <span>${esc(fmtSigned(vsAvg))} avg</span>
        </div>
      `;
      tooltip.hidden = false;
      const tw = tooltip.offsetWidth || 164;
      const th = tooltip.offsetHeight || 76;
      const left = Math.min(Math.max(8, x - tw / 2), w - tw - 8);
      const topAbove = y - th - 14;
      const top = topAbove >= 8 ? topAbove : Math.min(h - th - 8, y + 16);
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    }

    function setHighlight(idx, showTip) {
      chartState.activeIdx = idx;
      if (refs.crosshair) {
        if (idx !== null && refs.coords[idx]) {
          refs.crosshair.setAttribute("x1", refs.coords[idx].x.toFixed(2));
          refs.crosshair.setAttribute("x2", refs.coords[idx].x.toFixed(2));
          refs.crosshair.classList.add("show");
        } else {
          refs.crosshair.classList.remove("show");
        }
      }
      refs.xLabels.forEach((lbl, i) => lbl.classList.toggle("active", idx === i));
      refs.nodeGroups.forEach((g, i) => {
        g.classList.toggle("active", idx === i);
        g.classList.toggle("dimmed", idx !== null && idx !== i);
      });
      refs.nodeVals.forEach((t, i) => t.classList.toggle("active", idx === i));
      refs.bars.forEach((b, i) => b.classList.toggle("dimmed", idx !== null && idx !== i));
      refs.barVals.forEach((t, i) => t.classList.toggle("active", idx === i));

      if (showTip && idx !== null) {
        showTooltip(idx);
        updateReadout(idx);
      } else {
        if (tooltip) tooltip.hidden = true;
        updateReadout(chartState.pinnedIdx);
      }
      syncPills();
    }

    function cancelAnim() {
      if (chartState.animRaf) {
        cancelAnimationFrame(chartState.animRaf);
        chartState.animRaf = 0;
      }
    }

    function renderChart(animate = false) {
      cancelAnim();
      const metrics = getMetrics();
      const { w, h, narrow, pad, plotW, plotH, bottom, yOf, coords } = metrics;
      chartState.width = w;
      chartState.height = h;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(h));
      svg.classList.toggle("is-narrow", narrow);
      svg.classList.remove("is-complete");
      svg.innerHTML = "";
      if (tooltip) tooltip.hidden = true;

      const doAnim = animate && !reduced;

      // Defs: gradients + clipPath
      const defs = setEl("defs");
      const areaGrad = setEl("linearGradient", { id: "sgpa-area-grad", x1: "0", y1: "0", x2: "0", y2: "1" });
      areaGrad.appendChild(setEl("stop", { offset: "0%", "stop-color": "var(--accent-2)", "stop-opacity": "0.24" }));
      areaGrad.appendChild(setEl("stop", { offset: "100%", "stop-color": "var(--accent-2)", "stop-opacity": "0.01" }));
      defs.appendChild(areaGrad);

      const barGrad = setEl("linearGradient", { id: "sgpa-bar-grad", x1: "0", y1: "0", x2: "0", y2: "1" });
      barGrad.appendChild(setEl("stop", { offset: "0%", "stop-color": "var(--accent-2)", "stop-opacity": "0.95" }));
      barGrad.appendChild(setEl("stop", { offset: "100%", "stop-color": "var(--accent-2)", "stop-opacity": "0.35" }));
      defs.appendChild(barGrad);

      const clip = setEl("clipPath", { id: "sgpa-reveal-clip" });
      const clipRect = setEl("rect", {
        x: pad.left - 4,
        y: 0,
        width: doAnim ? 0 : plotW + 12,
        height: h
      });
      clip.appendChild(clipRect);
      defs.appendChild(clip);
      svg.appendChild(defs);

      // Horizontal gridlines & Y labels
      const gridG = setEl("g");
      const ticks = getTicks();
      ticks.forEach((tv) => {
        const yy = yOf(tv);
        if (yy < pad.top - 2 || yy > bottom + 2) return;
        const isBase = Math.abs(tv - chartState.yMin) < 0.01;
        gridG.appendChild(
          setEl("line", {
            x1: pad.left,
            y1: yy.toFixed(2),
            x2: w - pad.right,
            y2: yy.toFixed(2),
            class: isBase ? "sgpa-baseline" : "sgpa-grid-line"
          })
        );
        const lbl = setEl("text", {
          x: pad.left - 8,
          y: (yy + 3.5).toFixed(2),
          "text-anchor": "end",
          class: "sgpa-axis-label"
        });
        lbl.textContent = chartState.fullScale ? tv.toFixed(0) : tv.toFixed(1);
        gridG.appendChild(lbl);
      });
      svg.appendChild(gridG);

      // Average reference line with right-gutter axis pill (never collides with curve, bars, or labels)
      const avgY = yOf(avg);
      const avgG = setEl("g", { opacity: doAnim ? "0" : "1" });
      avgG.style.transition = "opacity 0.45s ease";
      avgG.appendChild(
        setEl("line", {
          x1: pad.left,
          y1: avgY.toFixed(2),
          x2: w - pad.right,
          y2: avgY.toFixed(2),
          class: "sgpa-avg-line"
        })
      );
      const avgText = `Avg ${avg.toFixed(2)}`;
      const pillW = narrow ? 50 : 60;
      const pillH = 17;
      const pillX = w - pad.right + 5;
      const pillY = Math.max(4, Math.min(h - pillH - 4, avgY - pillH / 2));
      avgG.appendChild(
        setEl("rect", {
          x: pillX.toFixed(2),
          y: pillY.toFixed(2),
          width: pillW,
          height: pillH,
          rx: 5,
          class: "sgpa-avg-pill"
        })
      );
      const avgTag = setEl("text", {
        x: (pillX + pillW / 2).toFixed(2),
        y: (pillY + 11.7).toFixed(2),
        "text-anchor": "middle",
        class: "sgpa-avg-tag"
      });
      avgTag.textContent = avgText;
      avgG.appendChild(avgTag);
      svg.appendChild(avgG);

      // Crosshair line
      const crosshair = setEl("line", {
        x1: coords[n - 1].x.toFixed(2),
        y1: pad.top,
        x2: coords[n - 1].x.toFixed(2),
        y2: bottom.toFixed(2),
        class: "sgpa-crosshair"
      });
      svg.appendChild(crosshair);

      // X-axis semester labels
      const xLabels = coords.map((c) => {
        const t = setEl("text", {
          x: c.x.toFixed(2),
          y: (bottom + 20).toFixed(2),
          "text-anchor": "middle",
          class: "sgpa-x-label"
        });
        t.textContent = narrow ? `S${c.p.semester}` : `Sem ${c.p.semester}`;
        svg.appendChild(t);
        return t;
      });

      const nodeGroups = [];
      const nodeVals = [];
      const bars = [];
      const barVals = [];

      if (chartState.mode === "line") {
        const lineD = buildMonotonePath(coords);
        const areaD = `${lineD} L ${coords[n - 1].x.toFixed(2)} ${bottom.toFixed(2)} L ${coords[0].x.toFixed(2)} ${bottom.toFixed(2)} Z`;

        const areaPath = setEl("path", {
          d: areaD,
          fill: "url(#sgpa-area-grad)",
          "clip-path": "url(#sgpa-reveal-clip)"
        });
        svg.appendChild(areaPath);

        const glowPath = setEl("path", {
          d: lineD,
          class: "sgpa-curve-glow",
          "clip-path": "url(#sgpa-reveal-clip)"
        });
        svg.appendChild(glowPath);

        const linePath = setEl("path", { d: lineD, class: "sgpa-curve" });
        svg.appendChild(linePath);

        const totalLen = linePath.getTotalLength();
        if (doAnim) {
          linePath.style.strokeDasharray = `${totalLen}`;
          linePath.style.strokeDashoffset = `${totalLen}`;
        }

        // Data points
        coords.forEach((c, i) => {
          const g = setEl("g", { class: doAnim ? "sgpa-node-group" : "sgpa-node-group revealed" });
          const halo = setEl("circle", { cx: c.x.toFixed(2), cy: c.y.toFixed(2), r: "8", class: "sgpa-node-halo" });
          g.appendChild(halo);
          if (i === maxIdx) {
            g.appendChild(setEl("circle", { cx: c.x.toFixed(2), cy: c.y.toFixed(2), r: "5", class: "sgpa-peak-pulse" }));
          }
          const dot = setEl("circle", {
            cx: c.x.toFixed(2),
            cy: c.y.toFixed(2),
            r: i === maxIdx ? "5" : "4.2",
            class: "sgpa-node-dot"
          });
          if (doAnim) dot.style.opacity = "0";
          g.appendChild(dot);

          const labelOffsetY = (i === minIdx) ? 17 : -11;
          const valLbl = setEl("text", {
            x: c.x.toFixed(2),
            y: Math.max(13, c.y + labelOffsetY).toFixed(2),
            "text-anchor": "middle",
            class: "sgpa-node-val",
            opacity: doAnim ? "0" : "1"
          });
          valLbl.textContent = c.p.sgpa.toFixed(2);
          g.appendChild(valLbl);

          const hit = setEl("circle", { cx: c.x.toFixed(2), cy: c.y.toFixed(2), r: "16", class: "sgpa-node-hit" });
          g.appendChild(hit);

          svg.appendChild(g);
          nodeGroups.push(g);
          nodeVals.push(valLbl);
        });

        const leadDot = setEl("circle", {
          cx: coords[0].x.toFixed(2),
          cy: coords[0].y.toFixed(2),
          r: "4.8",
          class: "sgpa-lead-dot",
          opacity: doAnim ? "1" : "0"
        });
        svg.appendChild(leadDot);

        if (doAnim) {
          const revealed = new Array(n).fill(false);
          const start = performance.now();
          const dur = 1150;
          const step = (now) => {
            const t = Math.min(1, (now - start) / dur);
            const e = 1 - Math.pow(1 - t, 3);
            const pt = linePath.getPointAtLength(e * totalLen);
            linePath.style.strokeDashoffset = `${totalLen * (1 - e)}`;
            clipRect.setAttribute("width", String(Math.max(0, pt.x - (pad.left - 4))));
            leadDot.setAttribute("cx", pt.x.toFixed(2));
            leadDot.setAttribute("cy", pt.y.toFixed(2));

            if (t >= 0.38) avgG.setAttribute("opacity", "1");

            coords.forEach((c, i) => {
              if (!revealed[i] && (pt.x >= c.x - 1.5 || t >= 0.99)) {
                revealed[i] = true;
                nodeGroups[i].classList.add("revealed");
                const dot = nodeGroups[i].querySelector(".sgpa-node-dot");
                if (dot) dot.style.opacity = "1";
                nodeVals[i].setAttribute("opacity", "1");
              }
            });

            if (t < 1) {
              chartState.animRaf = requestAnimationFrame(step);
            } else {
              clipRect.setAttribute("width", String(plotW + 12));
              leadDot.setAttribute("opacity", "0");
              svg.classList.add("is-complete");
              chartState.animRaf = 0;
            }
          };
          chartState.animRaf = requestAnimationFrame(step);
        } else {
          svg.classList.add("is-complete");
        }
      } else {
        // Bars mode
        const step = plotW / n;
        const barW = Math.min(54, Math.max(18, step * 0.56));
        const barRefs = [];

        coords.forEach((c, i) => {
          const targetH = Math.max(2, bottom - c.y);
          const x = c.x - barW / 2;
          const rect = setEl("rect", {
            x: x.toFixed(2),
            y: (doAnim ? bottom : c.y).toFixed(2),
            width: barW.toFixed(2),
            height: (doAnim ? 0 : targetH).toFixed(2),
            rx: "7",
            ry: "7",
            fill: "url(#sgpa-bar-grad)",
            class: "sgpa-bar"
          });
          if (i === maxIdx) {
            rect.setAttribute("stroke", "var(--accent-2)");
            rect.setAttribute("stroke-width", "1.4");
          }
          svg.appendChild(rect);

          const valLbl = setEl("text", {
            x: c.x.toFixed(2),
            y: Math.max(13, c.y - 8).toFixed(2),
            "text-anchor": "middle",
            class: "sgpa-bar-val",
            opacity: doAnim ? "0" : "1"
          });
          valLbl.textContent = c.p.sgpa.toFixed(2);
          svg.appendChild(valLbl);

          bars.push(rect);
          barVals.push(valLbl);
          barRefs.push({ rect, valLbl, targetY: c.y, targetH, delay: i * 55 });
        });

        if (doAnim) {
          avgG.setAttribute("opacity", "1");
          const start = performance.now();
          const barDur = 540;
          const totalDur = barDur + (n - 1) * 55;
          const stepBars = (now) => {
            const elapsed = now - start;
            barRefs.forEach((br) => {
              const local = Math.max(0, Math.min(1, (elapsed - br.delay) / barDur));
              // subtle spring overshoot easeOutBack-lite
              const c1 = 0.9;
              const e = local === 1 ? 1 : 1 + (c1 + 1) * Math.pow(local - 1, 3) + c1 * Math.pow(local - 1, 2);
              const curH = Math.max(0, br.targetH * e);
              const curY = bottom - curH;
              br.rect.setAttribute("y", curY.toFixed(2));
              br.rect.setAttribute("height", curH.toFixed(2));
              if (local > 0.55) {
                br.valLbl.setAttribute("opacity", String(Math.min(1, (local - 0.55) / 0.45)));
              }
            });
            if (elapsed < totalDur) {
              chartState.animRaf = requestAnimationFrame(stepBars);
            } else {
              svg.classList.add("is-complete");
              chartState.animRaf = 0;
            }
          };
          chartState.animRaf = requestAnimationFrame(stepBars);
        } else {
          svg.classList.add("is-complete");
        }
      }

      refs = { coords, metrics, crosshair, xLabels, nodeGroups, nodeVals, bars, barVals };
      updateReadout(chartState.pinnedIdx);
      syncPills();
    }

    function animateScale(toFull) {
      cancelAnim();
      const targetMin = toFull ? 0 : 5.5;
      const targetMax = toFull ? 10 : 8.5;
      chartState.fullScale = toFull;
      if (scaleBtn) {
        scaleBtn.textContent = toFull ? "Scale: 0–10" : "Scale: 5.5–8.5";
        scaleBtn.classList.toggle("active", toFull);
        scaleBtn.setAttribute("aria-pressed", String(toFull));
      }
      if (reduced) {
        chartState.yMin = targetMin;
        chartState.yMax = targetMax;
        renderChart(false);
        return;
      }
      const startMin = chartState.yMin;
      const startMax = chartState.yMax;
      const start = performance.now();
      const dur = 460;
      const stepScale = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        chartState.yMin = startMin + (targetMin - startMin) * e;
        chartState.yMax = startMax + (targetMax - startMax) * e;
        renderChart(false);
        if (t < 1) {
          chartState.animRaf = requestAnimationFrame(stepScale);
        } else {
          chartState.yMin = targetMin;
          chartState.yMax = targetMax;
          renderChart(false);
          chartState.animRaf = 0;
        }
      };
      chartState.animRaf = requestAnimationFrame(stepScale);
    }

    // Pointer scrubbing across the whole chart stage
    function findNearest(clientX) {
      if (!refs.coords.length) return null;
      const rect = svg.getBoundingClientRect();
      const sx = clientX - rect.left;
      let best = 0;
      let bestDist = Infinity;
      refs.coords.forEach((c, i) => {
        const dist = Math.abs(c.x - sx);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      return best;
    }

    stage.addEventListener("pointermove", (e) => {
      const idx = findNearest(e.clientX);
      if (idx !== null) setHighlight(idx, true);
    });
    stage.addEventListener("pointerleave", () => setHighlight(null, false));
    stage.addEventListener("click", (e) => {
      const idx = findNearest(e.clientX);
      if (idx !== null) {
        chartState.pinnedIdx = idx;
        setHighlight(idx, true);
        beep(440 + idx * 35, 0.028, "triangle", 0.015);
      }
    });

    // Mode tabs (Line / Bars)
    document.querySelectorAll("[data-sgpa-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.sgpaMode;
        if (mode === chartState.mode) return;
        chartState.mode = mode;
        document.querySelectorAll("[data-sgpa-mode]").forEach((b) => {
          const on = b.dataset.sgpaMode === mode;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", String(on));
        });
        renderChart(true);
        beep(520, 0.03, "sine", 0.016);
      });
    });

    // Scale toggle (Focused 5.5–8.5 / Full 0–10)
    if (scaleBtn) {
      scaleBtn.addEventListener("click", () => {
        animateScale(!chartState.fullScale);
        beep(480, 0.03, "sine", 0.015);
      });
    }

    // Replay button
    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        replayBtn.classList.add("spinning");
        setTimeout(() => replayBtn.classList.remove("spinning"), 360);
        animateKpis();
        renderChart(true);
        beep(580, 0.035, "triangle", 0.016);
      });
    }

    renderPills();
    // Initial render in resting state (if already in view, animate via observer immediately)
    renderChart(false);

    // ResizeObserver for crisp 1:1 responsive text at every viewport width
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => {
        const nw = Math.round(stage.clientWidth || 0);
        if (nw > 0 && Math.abs(nw - chartState.width) > 4) {
          renderChart(false);
        }
      });
      ro.observe(stage);
    }

    // Scroll-triggered entrance animation
    if (reduced || !("IntersectionObserver" in window)) {
      chartState.hasAnimated = true;
      animateKpis();
      renderChart(false);
    } else {
      const target = card || stage;
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !chartState.hasAnimated) {
              chartState.hasAnimated = true;
              animateKpis();
              renderChart(true);
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.22 }
      );
      io.observe(target);
    }
  }

  /* ---------------- Live GitHub Sync ---------------- */
  async function syncGitHub(username, feedbackEl = null, silent = false) {
    const clean = String(username || "").trim().replace(/^@/, "");
    if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(clean)) {
      if (feedbackEl) {
        feedbackEl.className = "sync-feedback err";
        feedbackEl.textContent = "Enter a valid GitHub username (letters, numbers, hyphens).";
      }
      return false;
    }

    if (feedbackEl) {
      feedbackEl.className = "sync-feedback";
      feedbackEl.textContent = `Fetching public repositories for @${clean}...`;
    }

    try {
      const [userRes, reposRes] = await Promise.all([
        fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`),
        fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?sort=updated&per_page=100`)
      ]);

      if (!userRes.ok) {
        if (userRes.status === 403 && userRes.headers.get("X-RateLimit-Remaining") === "0") {
          const resetUnix = Number(userRes.headers.get("X-RateLimit-Reset")) || 0;
          const minsLeft = resetUnix ? Math.max(1, Math.ceil((resetUnix * 1000 - Date.now()) / 60000)) : 60;
          if (clean.toLowerCase() === (DATA.profile.githubUsername || "").toLowerCase() && feedbackEl) {
            feedbackEl.className = "sync-feedback";
            feedbackEl.textContent = `GitHub rate limit reached (60/hr per IP, resets in ~${minsLeft} min). Showing your saved snapshot (${state.publicRepoCount} repos) in the meantime.`;
            return false;
          }
          throw new Error(`GitHub rate limit reached (60/hr per IP). Resets in ~${minsLeft} min.`);
        }
        throw new Error(userRes.status === 404 ? `GitHub user "@${clean}" not found.` : `GitHub API returned ${userRes.status}.`);
      }
      if (!reposRes.ok) {
        if (reposRes.status === 403) {
          const resetUnix = Number(reposRes.headers.get("X-RateLimit-Reset")) || 0;
          const minsLeft = resetUnix ? Math.max(1, Math.ceil((resetUnix * 1000 - Date.now()) / 60000)) : 60;
          throw new Error(`GitHub rate limit reached (60/hr per IP). Resets in ~${minsLeft} min.`);
        }
        throw new Error(`Could not fetch repositories (HTTP ${reposRes.status}).`);
      }

      const userData = await userRes.json();
      const rawRepos = await reposRes.json();
      if (!Array.isArray(rawRepos)) throw new Error("Unexpected response from GitHub.");

      const rawByName = new Map(rawRepos.map((r) => [r.name, r]));
      const isOwnerAccount =
        DATA.profile.githubUsername &&
        clean.toLowerCase() === DATA.profile.githubUsername.toLowerCase() &&
        Array.isArray(DATA.featuredProjects) &&
        DATA.featuredProjects.length > 0;

      let repos;
      if (isOwnerAccount) {
        repos = DATA.featuredProjects.map((fp) => {
          const live = rawByName.get(fp.repoKey);
          if (!live) return { ...fp };
          return {
            ...fp,
            stars: live.stargazers_count || 0,
            forks: live.forks_count || 0,
            html_url: live.html_url || fp.html_url,
            homepage: live.homepage || fp.homepage,
            topics: Array.isArray(live.topics) && live.topics.length ? live.topics : fp.topics,
            language: fp.language || live.language || ""
          };
        });
      } else {
        repos = rawRepos
          .filter((r) => !r.fork || r.stargazers_count > 0)
          .sort((a, b) => (b.stargazers_count - a.stargazers_count) || (new Date(b.updated_at) - new Date(a.updated_at)))
          .map((r) => ({
            name: r.name,
            description: r.description || "",
            language: r.language || "",
            topics: Array.isArray(r.topics) ? r.topics : [],
            stars: r.stargazers_count || 0,
            forks: r.forks_count || 0,
            html_url: r.html_url,
            homepage: r.homepage || "",
            category: categorizeRepo(r),
            isDemo: false
          }));
      }

      const langStats = {};
      for (const r of repos) {
        if (r.language) langStats[r.language] = (langStats[r.language] || 0) + 1;
      }

      state.githubUsername = clean;
      state.ghUser = {
        login: userData.login,
        name: isOwnerAccount ? DATA.profile.name : userData.name,
        bio: userData.bio,
        avatar_url: userData.avatar_url,
        email: userData.email,
        public_repos: userData.public_repos || rawRepos.length
      };
      state.publicRepoCount = state.ghUser.public_repos;
      state.repos = repos.length ? repos : [...initialRepos];
      state.langStats = langStats;
      state.liveSynced = repos.length > 0;

      try {
        localStorage.setItem(
          GH_CACHE_KEY,
          JSON.stringify({ username: clean, ghUser: state.ghUser, repos: state.repos, langStats, ts: Date.now() })
        );
      } catch {
        /* ignore cache failure */
      }

      saveState();
      renderProfile();
      renderSkills();
      renderProjects();
      if (!silent) {
        unlockAchievement("sync");
        showToast("GitHub connected", `${state.publicRepoCount} public repos · ${repos.length} featured`);
      }
      if (feedbackEl) {
        feedbackEl.className = "sync-feedback";
        feedbackEl.textContent = `Connected — loaded ${repos.length} public repositories.`;
      }
      return true;
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.className = "sync-feedback err";
        feedbackEl.textContent = err.message || "Sync failed. Check connection or rate limits.";
      }
      return false;
    }
  }

  function restoreCachedGitHub() {
    try {
      const cache = JSON.parse(localStorage.getItem(GH_CACHE_KEY) || "null");
      if (cache && cache.username && cache.username === state.githubUsername && Array.isArray(cache.repos)) {
        state.ghUser = cache.ghUser;
        state.repos = cache.repos;
        state.langStats = cache.langStats || {};
        state.liveSynced = cache.repos.some((r) => !r.isDemo);
      }
    } catch {
      /* ignore */
    }
  }

  /* ---------------- Command Console ---------------- */
  function appendTerm(text, cls = "out") {
    const out = $("terminal-output");
    const div = document.createElement("div");
    div.className = `term-line ${cls}`;
    div.textContent = text;
    out.appendChild(div);
    out.scrollTop = out.scrollHeight;
  }

  function buildPitch() {
    const name = state.customName || state.ghUser?.name || "This candidate";
    const topSkills = DATA.skills.slice(0, 6).map((s) => s.name).join(", ");
    const repoNote = state.liveSynced
      ? `${state.publicRepoCount || state.repos.length} public GitHub repos`
      : "a GitHub-syncable project showcase";
    const dsaNote = state.lcStats
      ? `, ${(state.lcStats.totalSolved || 0) + (DATA.launchpadSnapshot?.totalSolved || 0)} DSA problems solved (${state.lcStats.totalSolved} LeetCode + ${DATA.launchpadSnapshot?.totalSolved || 0} NxtWave Launchpad)`
      : "";
    return `${name} is a final-year B.Tech CSE student at NIT Delhi skilled in ${topSkills}. Solid foundation in DSA, OS, DBMS, Networks, AI/ML & Systems, paired with ${repoNote}${dsaNote}. Open to SDE, Full-Stack & AI/ML roles.`;
  }

  async function runCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    state.cmdHistory.push(cmd);
    state.cmdIndex = state.cmdHistory.length;
    appendTerm(`› ${cmd}`, "cmd");
    beep(560, 0.025);
    unlockAchievement("terminal");

    const parts = cmd.split(/\s+/);
    const base = parts[0].toLowerCase();
    const arg = parts.slice(1).join(" ");

    switch (base) {
      case "help":
        appendTerm(
          [
            "Commands:",
            "  help              List available commands",
            "  whoami            Show profile & NIT Delhi status",
            "  skills            List technical skills",
            "  courses           List B.Tech CSE coursework",
            "  projects          Show loaded repositories",
            "  sync <username>   Pull live repos from GitHub",
            "  pitch             Generate 30-second summary",
            "  theme <name>      light | dark | stone | slate",
            "  motion [off]      Toggle subtle floating code tokens",
            "  lab               Jump to interactive System Design Lab",
            "  ai <question>     Ask the portfolio assistant",
            "  clear             Clear console output"
          ].join("\n")
        );
        break;
      case "whoami":
      case "about":
        appendTerm(`${state.customName || state.ghUser?.name || DATA.profile.name} · ${DATA.profile.degree}\nInstitution: ${DATA.profile.institution} (${DATA.profile.year})\nGitHub: ${state.githubUsername ? `@${state.githubUsername}` : "Not connected — try `sync <username>`"}\nStatus: ${getCurrentRank().name} (${state.xp} XP)`);
        break;
      case "skills":
        appendTerm(DATA.skills.map((s) => `• ${s.name} (${s.category}) — ${getSkillLevel(s).level}%`).join("\n"));
        break;
      case "courses":
      case "coursework":
        appendTerm(DATA.coursework.map((c) => `${c.code}  ${c.title} (${c.domain})`).join("\n"));
        break;
      case "projects":
        appendTerm(
          state.repos
            .slice(0, 10)
            .map((r) => `• ${r.name} [${r.language || "Multi"}] ★${r.stars} — ${r.description.slice(0, 72)}`)
            .join("\n")
        );
        break;
      case "sync":
        if (!arg) {
          appendTerm("Usage: sync <github-username>", "err");
        } else {
          appendTerm(`Fetching github.com/${arg}...`, "dim");
          const ok = await syncGitHub(arg);
          appendTerm(ok ? `Synced ${state.repos.length} repositories for @${arg}.` : `Sync failed for @${arg}.`, ok ? "out" : "err");
        }
        break;
      case "pitch":
        appendTerm(buildPitch());
        break;
      case "theme":
        if (validThemes.includes(arg.toLowerCase())) {
          setTheme(arg.toLowerCase());
          appendTerm(`Theme changed to "${arg.toLowerCase()}".`);
        } else {
          appendTerm("Usage: theme <light|dark|stone|slate>", "err");
        }
        break;
      case "motion":
        if (arg.toLowerCase() === "off") {
          setBgMode("off");
          appendTerm("Background motion turned off.");
        } else {
          setBgMode("dev");
          appendTerm("Subtle developer token animation enabled.");
        }
        break;
      case "lab":
      case "play":
      case "game":
        document.getElementById("arcade").scrollIntoView({ behavior: "smooth" });
        appendTerm("Scrolling to System Design Lab...");
        break;
      case "ai":
        if (!arg) {
          toggleAI(true);
          appendTerm("Opened assistant drawer.");
        } else {
          toggleAI(true);
          sendAIMessage(arg);
        }
        break;
      case "clear":
        $("terminal-output").innerHTML = "";
        break;
      default:
        appendTerm(`Unknown command: ${base}. Type 'help' to see available commands.`, "err");
    }
  }

  /* ---------------- Portfolio Assistant ---------------- */
  function appendAIMsg(text, role = "bot") {
    const box = $("ai-messages");
    const div = document.createElement("div");
    div.className = `ai-msg ${role}`;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function localAIReply(query) {
    const q = query.toLowerCase();
    if (/(pitch|summary|intro|recruiter|about|who)/.test(q)) {
      return buildPitch();
    }
    if (/(certif|hackathon|achieve|activity|yoga|tutor|nxtwave|launchpad|ccbp|education|cgpa|sgpa|sgpa|semester|school|12th|10th)/.test(q)) {
      return `Highlights from Yash's resume & Launchpad:\n• NIT Delhi — B.Tech CSE (2023–Present, First Division) | Class XII: 93% | Class X: 88%\n• Semester SGPA (Sem 1–7): 6.50 → 6.30 → 6.20 → 6.25 → 7.00 → 7.01 → 7.85 (Avg: 6.73, +1.35 growth)\n• 644 DSA problems solved: 374 on LeetCode + 270 on NxtWave Launchpad\n• Launchpad top courses: Building REST APIs with Flask (100%), Databases (84%), DSA (62%), Java (62%)\n• Hackathon: Smart Code Web 1.0 (24h full-stack build, backend API & DB integration)\n• Activities: Home Tutor (Jan 2024–Present) & NIT Delhi Yoga Team Member (2023–Present)`;
    }
    if (/(leetcode|dsa|problem|streak|rank|solved)/.test(q) && state.lcStats) {
      const lp = DATA.launchpadSnapshot;
      const combined = lp ? state.lcStats.totalSolved + lp.totalSolved : state.lcStats.totalSolved;
      return `Combined DSA Total: ${combined} problems solved!\n• LeetCode (@${state.leetcodeUsername}): ${state.lcStats.totalSolved} (${state.lcStats.easySolved} Easy, ${state.lcStats.mediumSolved} Medium, ${state.lcStats.hardSolved} Hard) · Rank #${Number(state.lcStats.ranking).toLocaleString()} · ${state.lcStats.acceptanceRate}% acceptance · ${state.lcStats.streak}d max streak\n${lp ? `• NxtWave Launchpad: ${lp.totalSolved}/${lp.totalAvailable} (${lp.easySolved} Easy, ${lp.mediumSolved} Medium, ${lp.hardSolved} Hard) · ${lp.activeDays} active days` : ""}`;
    }
    if (/(course|subject|syllabus|nit|degree|b\.?tech|dsa|os|dbms|network|compiler)/.test(q)) {
      const matched = DATA.coursework.find((c) =>
        q.includes(c.title.toLowerCase()) ||
        (q.includes("dsa") && c.code === "CS-CORE 01") ||
        (q.includes("os") && c.code === "CS-CORE 02") ||
        (q.includes("dbms") && c.code === "CS-CORE 03") ||
        (q.includes("network") && c.code === "CS-CORE 04") ||
        (q.includes("compiler") && c.code === "CS-SYS 07")
      );
      if (matched) {
        return `${matched.title} (${matched.code}): ${matched.summary}\nTopics:\n- ${matched.topics.join("\n- ")}`;
      }
      return `NIT Delhi B.Tech CSE coursework includes ${DATA.coursework.length} subjects:\n${DATA.coursework.map((c) => `• ${c.title}`).join("\n")}`;
    }
    if (/(project|repo|github|build|portfolio)/.test(q)) {
      if (!state.liveSynced) {
        return "Currently showing starter slots. Click 'GitHub' in the top bar (or run `sync <username>` in the console) to pull live public repositories.";
      }
      return `Loaded ${state.repos.length} GitHub repositories:\n${state.repos.slice(0, 5).map((r) => `• ${r.name} (${r.language || "Multi"}, ★${r.stars}): ${r.description || "View on GitHub."}`).join("\n")}`;
    }
    if (/(skill|stack|language|tech|tool|python|c\+\+|react|ai|ml)/.test(q)) {
      const grouped = ["Languages", "Web", "Systems", "AI / Data", "DevOps"].map(
        (cat) => `${cat}: ${DATA.skills.filter((s) => s.category === cat).map((s) => s.name).join(", ")}`
      );
      return grouped.join("\n");
    }
    if (/(hire|role|intern|job|open|contact|email)/.test(q)) {
      const contact = state.customEmail || DATA.profile.email || "the GitHub or contact links in the footer";
      return `Open to SDE, Full-Stack, AI/ML & Systems roles (internships and full-time). Reach out via ${contact}.`;
    }
    if (/(game|lab|sim|load balancer|cache|lru|pipeline|kafka|hdfs|badge|xp)/.test(q)) {
      return `Scroll to the System Design Lab to test an interactive HTTP Load Balancer (Weighted, Round Robin, IP Hash, node failover & 429 rate limiting), an LRU Cache-Aside simulator, and a 5-stage Kafka → HDFS → PySpark → MLlib → Streamlit pipeline tracer. Current score: ${state.xp} XP (${getCurrentRank().name}).`;
    }
    return `Ask me about:\n• A 30-second summary\n• NIT Delhi B.Tech CSE coursework (e.g. OS, DSA, DBMS)\n• Skills and tech stack\n• Synced GitHub projects\nYou can also click "API" above to connect your own LLM endpoint.`;
  }

  async function sendAIMessage(text) {
    const clean = text.trim();
    if (!clean) return;
    appendAIMsg(clean, "user");
    unlockAchievement("ai");
    beep(520, 0.025);

    if (state.aiConfig.endpoint && state.aiConfig.key && safeUrl(state.aiConfig.endpoint)) {
      appendAIMsg("Thinking...", "bot");
      const pending = $("ai-messages").lastElementChild;
      try {
        const systemCtx = `You are a concise portfolio assistant for a final-year B.Tech CSE student at NIT Delhi.\n${buildPitch()}\nSkills: ${DATA.skills.map((s) => s.name).join(", ")}.\nCoursework: ${DATA.coursework.map((c) => c.title).join(", ")}.\nProjects: ${state.repos.slice(0, 8).map((r) => `${r.name} (${r.language})`).join(", ")}.`;
        const res = await fetch(state.aiConfig.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${state.aiConfig.key}`
          },
          body: JSON.stringify({
            model: state.aiConfig.model || "gpt-4o-mini",
            messages: [
              { role: "system", content: systemCtx },
              { role: "user", content: clean }
            ]
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        pending.textContent = json.choices?.[0]?.message?.content?.trim() || "No response returned.";
      } catch (err) {
        pending.textContent = `Live API failed (${err.message}). Using built-in answer:\n\n${localAIReply(clean)}`;
      }
      return;
    }

    setTimeout(() => appendAIMsg(localAIReply(clean), "bot"), 160);
  }

  function toggleAI(force) {
    const drawer = $("ai-drawer");
    const open = typeof force === "boolean" ? force : drawer.hidden;
    drawer.hidden = !open;
    if (open) {
      $("ai-input").focus();
      if (!$("ai-messages").children.length) {
        appendAIMsg("Hi! I can share a quick summary, walk through NIT Delhi CSE coursework, list skills, or summarize synced GitHub projects.");
      }
    }
  }

  /* ---------------- Modals & Command Palette ---------------- */
  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    if (id === "sync-modal") {
      $("sync-username").value = state.githubUsername;
      $("sync-name").value = state.customName;
      $("sync-email").value = state.customEmail;
      $("sync-feedback").textContent = "";
      setTimeout(() => $("sync-username").focus(), 40);
    }
    if (id === "lc-modal") {
      $("lc-username-input").value = state.leetcodeUsername;
      $("lc-feedback").textContent = "";
      setTimeout(() => $("lc-username-input").focus(), 40);
    }
    if (id === "palette-modal") {
      $("palette-input").value = "";
      renderPalette("");
      setTimeout(() => $("palette-input").focus(), 40);
    }
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  const PALETTE_ACTIONS = [
    { label: "Go to Skills", hint: "#skills", run: () => location.hash = "#skills" },
    { label: "Go to Projects", hint: "#projects", run: () => location.hash = "#projects" },
    { label: "Go to Coursework", hint: "#coursework", run: () => location.hash = "#coursework" },
    { label: "Go to Semester vs SGPA Graph", hint: "#sgpa", run: () => location.hash = "#sgpa" },
    { label: "Go to LeetCode Activity", hint: "#leetcode", run: () => location.hash = "#leetcode" },
    { label: "Go to Resume & Download", hint: "#resume", run: () => location.hash = "#resume" },
    { label: "Action: Download / Preview Resume", hint: "CV", run: () => handleResumeDownload() },
    { label: "Action: Connect LeetCode", hint: "DSA", run: () => openModal("lc-modal") },
    { label: "Go to Command Console", hint: "#console", run: () => location.hash = "#terminal-section" },
    { label: "Go to System Design Lab", hint: "#lab", run: () => location.hash = "#arcade" },
    { label: "Connect GitHub", hint: "Sync", run: () => openModal("sync-modal") },
    { label: "Open Portfolio Assistant", hint: "AI", run: () => toggleAI(true) },
    { label: "Theme: Paper (Light)", hint: "Theme", run: () => setTheme("light") },
    { label: "Theme: Obsidian (Dark)", hint: "Theme", run: () => setTheme("dark") },
    { label: "Theme: Warm (Stone)", hint: "Theme", run: () => setTheme("stone") },
    { label: "Theme: Slate (Cobalt)", hint: "Theme", run: () => setTheme("slate") },
    { label: "Replay Entry Animation", hint: "Intro", run: () => runIntro(true) },
    { label: "Toggle Background Motion", hint: "FX", run: () => setBgMode(state.bgMode === "dev" ? "off" : "dev") },
    { label: "Toggle UI Sound", hint: "Audio", run: () => toggleSound() }
  ];

  function renderPalette(query) {
    const q = query.trim().toLowerCase();
    const items = PALETTE_ACTIONS.filter(
      (a) => !q || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
    $("palette-list").innerHTML = items
      .map(
        (item, idx) =>
          `<li><button type="button" data-pal-idx="${idx}" class="${idx === 0 ? "selected" : ""}"><span>${esc(item.label)}</span><span class="mono-dim">${esc(item.hint)}</span></button></li>`
      )
      .join("");
    $("palette-list").querySelectorAll("button").forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        closeModal("palette-modal");
        items[idx].run();
      });
    });
  }

  function toggleSound() {
    state.sound = !state.sound;
    $("sound-icon").textContent = state.sound ? "Sound On" : "Sound Off";
    $("sound-toggle").classList.toggle("active", state.sound);
    $("sound-toggle").setAttribute("aria-pressed", String(state.sound));
    saveState();
    if (state.sound) beep(620, 0.045, "sine");
  }

  /* ---------------- System Lab 1: HTTP Load Balancer Simulator ---------------- */
  function initLoadBalancerLab() {
    const algoExplain = {
      weighted: "<strong>Weighted routing</strong> sends more traffic to higher-capacity servers (A:3, B:2, C:1). Click any server node below to simulate a crash &amp; watch failover.",
      rr: "<strong>Round Robin</strong> distributes incoming requests evenly across healthy nodes in strict rotation — simple and fair when all servers match in size.",
      iphash: "<strong>IP Hash (sticky sessions)</strong> hashes the client IP so repeat requests from the same user consistently hit the same backend node."
    };

    const weights = [3, 2, 1];
    const weightedRing = [0, 0, 0, 1, 1, 2];
    const nodes = [
      { name: "Node A", up: true, count: 0 },
      { name: "Node B", up: true, count: 0 },
      { name: "Node C", up: true, count: 0 }
    ];
    const clients = ["192.168.1.4", "10.0.4.12", "172.16.0.8", "10.0.2.99", "192.168.1.21"];

    let algo = "weighted";
    let rrPtr = 0;
    let wPtr = 0;
    let served = 0;
    let limited = 0;
    let reqTimes = []; // sliding window (10 reqs / 4s)
    let autoTimer = null;

    function logLine(text, cls = "log-ok") {
      const box = $("lb-log");
      if (!box) return;
      if (box.querySelector(".mono-dim")) box.innerHTML = "";
      const row = document.createElement("div");
      row.className = cls;
      row.textContent = text;
      box.prepend(row);
      while (box.children.length > 24) box.lastElementChild.remove();
    }

    function updateUI(flashIdx = -1, throttled = false) {
      $("lb-stats-pill").textContent = `${served} served · ${limited} limited`;
      const now = Date.now();
      reqTimes = reqTimes.filter((t) => now - t < 4000);
      const rlEl = $("lb-limiter");
      rlEl.classList.toggle("throttled", throttled);
      $("lb-rl-state").textContent = throttled ? `429 (${reqTimes.length}/10)` : `OK (${reqTimes.length}/10)`;

      const total = Math.max(1, served);
      nodes.forEach((n, i) => {
        const el = document.querySelector(`[data-lb-node="${i}"]`);
        if (!el) return;
        el.classList.toggle("down", !n.up);
        el.classList.toggle("healthy", n.up);
        if (i === flashIdx) {
          el.classList.remove("flash");
          void el.offsetWidth;
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 260);
        }
        $("lb-state-" + i).textContent = n.up ? "UP" : "DOWN";
        const pct = Math.round((n.count / total) * 100);
        $("lb-bar-" + i).style.width = `${served ? pct : 0}%`;
        $("lb-cnt-" + i).textContent = `${n.count} reqs (${served ? pct : 0}%)`;
      });
    }

    function hashIP(ip) {
      let h = 0;
      for (let i = 0; i < ip.length; i++) h = (h * 31 + ip.charCodeAt(i)) >>> 0;
      return h;
    }

    function pickNode(ip) {
      const alive = nodes.map((n, i) => (n.up ? i : -1)).filter((i) => i >= 0);
      if (!alive.length) return -1;

      if (algo === "rr") {
        for (let k = 0; k < nodes.length; k++) {
          const idx = rrPtr % nodes.length;
          rrPtr++;
          if (nodes[idx].up) return idx;
        }
      } else if (algo === "iphash") {
        const start = hashIP(ip) % nodes.length;
        for (let k = 0; k < nodes.length; k++) {
          const idx = (start + k) % nodes.length;
          if (nodes[idx].up) return idx;
        }
      } else {
        for (let k = 0; k < weightedRing.length; k++) {
          const idx = weightedRing[wPtr % weightedRing.length];
          wPtr++;
          if (nodes[idx].up) return idx;
        }
      }
      return alive[0];
    }

    function sendRequest() {
      const ip = clients[Math.floor(Math.random() * clients.length)];
      $("lb-last-client").textContent = ip;
      const now = Date.now();
      reqTimes = reqTimes.filter((t) => now - t < 4000);

      if (reqTimes.length >= 10) {
        limited++;
        logLine(`429 TOO MANY REQUESTS · ${ip} blocked by rate limiter`, "log-err");
        beep(240, 0.05, "sine", 0.018);
        updateUI(-1, true);
        return;
      }

      reqTimes.push(now);
      const idx = pickNode(ip);
      if (idx === -1) {
        logLine(`503 SERVICE UNAVAILABLE · all backend nodes are DOWN`, "log-warn");
        updateUI(-1, false);
        return;
      }
      nodes[idx].count++;
      served++;
      logLine(`200 OK · ${ip} → ${nodes[idx].name} (${algo})`, "log-ok");
      beep(620 + idx * 55, 0.028, "sine", 0.016);
      if (served >= 5) unlockAchievement("lb_sim");
      updateUI(idx, false);
    }

    document.querySelectorAll("[data-lb-algo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        algo = btn.dataset.lbAlgo;
        document.querySelectorAll("[data-lb-algo]").forEach((b) => b.classList.toggle("active", b === btn));
        $("lb-explain").innerHTML = algoExplain[algo];
        beep(480, 0.025);
      });
    });

    document.querySelectorAll("[data-lb-node]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.lbNode);
        nodes[i].up = !nodes[i].up;
        logLine(`${nodes[i].name} health check → ${nodes[i].up ? "RECOVERED (UP)" : "FAILED (DOWN) — rerouting"}`, nodes[i].up ? "log-ok" : "log-warn");
        updateUI();
        beep(nodes[i].up ? 660 : 280, 0.04);
      });
    });

    $("lb-send-one")?.addEventListener("click", sendRequest);
    $("lb-burst")?.addEventListener("click", () => {
      for (let i = 0; i < 12; i++) setTimeout(sendRequest, i * 65);
    });
    $("lb-auto")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
        btn.textContent = "Auto: Off";
        btn.classList.remove("active");
        btn.setAttribute("aria-pressed", "false");
      } else {
        autoTimer = setInterval(sendRequest, 950);
        btn.textContent = "Auto: On";
        btn.classList.add("active");
        btn.setAttribute("aria-pressed", "true");
        sendRequest();
      }
    });

    void weights;
    updateUI();
  }

  /* ---------------- System Lab 2: LRU Cache & Big Data Pipeline ---------------- */
  function initArchitectureExplorer() {
    // Sub-tab switching
    document.querySelectorAll("[data-arch-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.archTab;
        document.querySelectorAll("[data-arch-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        $("arch-pane-cache").hidden = target !== "cache";
        $("arch-pane-pipeline").hidden = target !== "pipeline";
        beep(500, 0.025);
      });
    });

    // LRU Cache Simulator (capacity 4)
    const CAP = 4;
    let cache = []; // index 0 = MRU, end = LRU
    let hits = 0;
    let misses = 0;
    let totalMs = 0;
    let lastEvent = null;

    function renderCache() {
      const slotsEl = $("cache-slots");
      if (!slotsEl) return;
      const html = [];
      for (let i = 0; i < CAP; i++) {
        const key = cache[i];
        if (key) {
          const cls = lastEvent?.key === key ? (lastEvent.hit ? "filled hit" : "filled miss") : "filled";
          const role = i === 0 ? "MRU" : i === cache.length - 1 ? "LRU" : `Slot ${i + 1}`;
          html.push(`<div class="cache-slot ${cls}"><span>${esc(key)}</span><small>${role}</small></div>`);
        } else {
          html.push(`<div class="cache-slot"><span>Empty</span><small>Slot ${i + 1}</small></div>`);
        }
      }
      slotsEl.innerHTML = html.join("");
      const total = hits + misses;
      $("cache-hit-rate").textContent = `Hit Rate: ${total ? Math.round((hits / total) * 100) : 0}%`;
      $("cache-hm").textContent = `${hits} / ${misses}`;
      $("cache-lat").textContent = total ? `${(totalMs / total).toFixed(1)} ms` : "—";
    }

    document.querySelectorAll("[data-cache-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.cacheKey;
        const pos = cache.indexOf(key);
        if (pos >= 0) {
          hits++;
          totalMs += 2;
          cache.splice(pos, 1);
          cache.unshift(key);
          lastEvent = { key, hit: true };
          $("cache-last").textContent = "HIT (2 ms)";
          $("cache-note").textContent = `${key} served from memory and promoted to MRU.`;
          beep(720, 0.03, "sine", 0.018);
        } else {
          misses++;
          totalMs += 48;
          let evicted = "";
          if (cache.length >= CAP) evicted = cache.pop();
          cache.unshift(key);
          lastEvent = { key, hit: false };
          $("cache-last").textContent = "MISS (48 ms)";
          $("cache-note").textContent = evicted
            ? `Fetched ${key} from DB; evicted LRU key ${evicted}.`
            : `Fetched ${key} from DB and cached in memory.`;
          beep(380, 0.04, "sine", 0.018);
        }
        if (hits + misses >= 4) unlockAchievement("cache_sim");
        renderCache();
      });
    });

    $("cache-reset")?.addEventListener("click", () => {
      cache = [];
      hits = 0;
      misses = 0;
      totalMs = 0;
      lastEvent = null;
      $("cache-last").textContent = "—";
      $("cache-note").textContent = "Cache cleared. Click any key above to simulate reads.";
      renderCache();
    });

    renderCache();

    // Big Data Pipeline Tracer (from Yash's weather-data-analytics project)
    const stages = [
      {
        title: "01 · Apache Kafka — Event Ingestion",
        body: "Decouples live weather producers from downstream storage using partitioned topics, smoothing traffic spikes without dropping telemetry.",
        tags: ["Throughput: High", "Durability: Log-backed", "Role: Streaming Buffer"]
      },
      {
        title: "02 · Hadoop HDFS — Distributed Storage",
        body: "Stores historical weather datasets across replicated blocks for fault-tolerant parallel reads. Designed for large sequential batch scans rather than random point updates.",
        tags: ["Replication: 3× typical", "Optimized for: Batch", "Fault-Tolerant"]
      },
      {
        title: "03 · PySpark — Distributed Processing",
        body: "Executes in-memory transformations, window aggregations, and cleaning across partitions far faster than traditional disk-bound MapReduce.",
        tags: ["Engine: In-Memory DAG", "Language: Python", "Scales Horizontally"]
      },
      {
        title: "04 · PySpark MLlib — Predictive Modeling",
        body: "Trains scalable regression & forecasting models directly over distributed DataFrames without pulling gigabytes onto a single machine.",
        tags: ["No Bottleneck", "Batch Scoring", "Feature Pipelines"]
      },
      {
        title: "05 · Streamlit — Interactive Dashboard",
        body: "Serves clean real-time charts and predicted weather insights straight to end users while hiding cluster complexity behind a lightweight UI.",
        tags: ["Low-Friction UI", "Fast Iteration", "End-to-End Analytics"]
      }
    ];

    let activeStage = 0;
    function renderStage(idx, tracedSet = null) {
      activeStage = idx;
      document.querySelectorAll("[data-pipe-idx]").forEach((el) => {
        const i = Number(el.dataset.pipeIdx);
        el.classList.toggle("active", i === idx);
        if (tracedSet) el.classList.toggle("traced", tracedSet.has(i));
      });
      const st = stages[idx];
      $("pipe-detail").innerHTML = `
        <h4>${esc(st.title)}</h4>
        <p>${esc(st.body)}</p>
        <div class="tag-row">${st.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
      `;
    }

    document.querySelectorAll("[data-pipe-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        renderStage(Number(el.dataset.pipeIdx));
        unlockAchievement("cache_sim");
        beep(540, 0.025);
      });
    });

    let tracing = false;
    $("pipe-trace-btn")?.addEventListener("click", () => {
      if (tracing) return;
      tracing = true;
      const done = new Set();
      $("pipe-run-status").textContent = "Tracing weather event through cluster...";
      stages.forEach((_, i) => {
        setTimeout(() => {
          done.add(i);
          renderStage(i, done);
          beep(460 + i * 70, 0.03, "sine", 0.015);
          if (i === stages.length - 1) {
            $("pipe-run-status").textContent = "Event delivered end-to-end (Kafka → Streamlit).";
            unlockAchievement("cache_sim");
            tracing = false;
          }
        }, i * 380);
      });
    });

    renderStage(activeStage);
  }

  /* ---------------- Scroll Spy ---------------- */
  function initScrollSpy() {
    const sections = ["hero", "skills", "projects", "coursework", "leetcode", "resume", "terminal-section", "arcade"];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const activeId = entry.target.id === "hero" ? "" : entry.target.id;
            document.querySelectorAll(".hud-nav a").forEach((a) => {
              a.classList.toggle("active", Boolean(activeId) && a.dataset.nav === activeId);
            });
          }
        });
      },
      { rootMargin: "-35% 0px -55% 0px" }
    );
    sections.forEach((id) => {
      const el = $(id);
      if (el) observer.observe(el);
    });
  }

  /* ---------------- LeetCode Activity ---------------- */
  function renderHeatmap(calendarObj = null) {
    const grid = $("lc-heatmap");
    if (!grid) return;
    const totalCells = 140; // 20 weeks × 7 days
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const countsByDay = {};
    if (calendarObj && typeof calendarObj === "object") {
      for (const [ts, cnt] of Object.entries(calendarObj)) {
        const d = new Date(Number(ts) * 1000);
        const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
        countsByDay[key] = (countsByDay[key] || 0) + Number(cnt);
      }
    }
    const cells = [];
    for (let i = totalCells - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
      const count = countsByDay[key] || 0;
      const lvl = count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
      const label = d.toISOString().slice(0, 10);
      cells.push(`<span class="hm-cell ${lvl ? `lvl-${lvl}` : ""}" title="${esc(label)}: ${count} submission${count === 1 ? "" : "s"}"></span>`);
    }
    grid.innerHTML = cells.join("");
  }

  function renderLaunchpadDetails() {
    const lp = DATA.launchpadSnapshot;
    const coursesEl = $("lp-courses-list");
    const topicsEl = $("lp-topics-list");
    if (!lp) return;
    if (coursesEl) {
      coursesEl.innerHTML = lp.courses
        .map(
          (c) => `
            <div class="lp-course-row">
              <div class="lc-bar-head"><span>${esc(c.name)}</span><strong>${c.pct}%</strong></div>
              <div class="lc-track"><i style="width:${c.pct}%"></i></div>
            </div>
          `
        )
        .join("");
    }
    if (topicsEl) {
      topicsEl.innerHTML = lp.topTopics
        .map((t) => `<span class="lp-topic-pill">${esc(t.name)}<span>×${t.count}</span></span>`)
        .join("");
    }
  }

  function renderLeetCode() {
    const lc = state.lcStats;
    const lp = DATA.launchpadSnapshot;
    const view = state.dsaView || "combined";
    const user = state.leetcodeUsername;
    const banner = $("lc-banner");
    const profileLink = $("lc-profile-link");

    document.querySelectorAll("[data-dsa-view]").forEach((btn) => {
      const active = btn.dataset.dsaView === view;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    if (user && profileLink) {
      profileLink.href = `https://leetcode.com/u/${encodeURIComponent(user)}/`;
      profileLink.hidden = false;
    }

    renderLaunchpadDetails();

    if (!lc && !lp) {
      $("lc-status-pill").textContent = "Not connected";
      banner.classList.remove("hidden");
      renderHeatmap(null);
      return;
    }

    banner.classList.add("hidden");

    const lcTotal = Number(lc?.totalSolved) || 0;
    const lcEasy = Number(lc?.easySolved) || 0;
    const lcMed = Number(lc?.mediumSolved) || 0;
    const lcHard = Number(lc?.hardSolved) || 0;
    const lpTotal = Number(lp?.totalSolved) || 0;
    const lpEasy = Number(lp?.easySolved) || 0;
    const lpMed = Number(lp?.mediumSolved) || 0;
    const lpHard = Number(lp?.hardSolved) || 0;

    // Update tab labels dynamically in case live LeetCode refresh changes counts
    const tComb = document.querySelector('[data-dsa-view="combined"]');
    const tLc = document.querySelector('[data-dsa-view="leetcode"]');
    const tLp = document.querySelector('[data-dsa-view="launchpad"]');
    if (tComb) tComb.textContent = `Combined (${lcTotal + lpTotal})`;
    if (tLc) tLc.textContent = `LeetCode (${lcTotal})`;
    if (tLp) tLp.textContent = `Launchpad (${lpTotal})`;

    let total, easy, med, hard, totalEasy, totalMed, totalHard, pill, handleLabel;
    if (view === "leetcode" && lc) {
      total = lcTotal; easy = lcEasy; med = lcMed; hard = lcHard;
      totalEasy = Number(lc.totalEasy) || Math.max(easy, 1);
      totalMed = Number(lc.totalMedium) || Math.max(med, 1);
      totalHard = Number(lc.totalHard) || Math.max(hard, 1);
      pill = "LeetCode";
      handleLabel = `@${user}`;
      $("lc-rank").textContent = lc.ranking ? `#${Number(lc.ranking).toLocaleString()}` : "—";
      $("lc-accept").textContent = lc.acceptanceRate != null ? `${Number(lc.acceptanceRate).toFixed(1)}%` : "—";
      $("lc-streak").textContent = lc.streak != null ? `${lc.streak}d` : "—";
      $("lc-active-days").textContent = lc.totalActiveDays != null ? `${lc.totalActiveDays}` : "—";
    } else if (view === "launchpad" && lp) {
      total = lpTotal; easy = lpEasy; med = lpMed; hard = lpHard;
      totalEasy = lp.totalEasy; totalMed = lp.totalMedium; totalHard = lp.totalHard;
      pill = "NxtWave Launchpad";
      handleLabel = `Launchpad CCBP`;
      $("lc-rank").textContent = `${lpTotal}/${lp.totalAvailable}`;
      $("lc-accept").textContent = `${Math.round((lpTotal / lp.totalAvailable) * 100)}%`;
      $("lc-streak").textContent = `${lp.streak}d`;
      $("lc-active-days").textContent = `${lp.activeDays}`;
    } else {
      total = lcTotal + lpTotal;
      easy = lcEasy + lpEasy;
      med = lcMed + lpMed;
      hard = lcHard + lpHard;
      totalEasy = (Number(lc?.totalEasy) || 0) + (lp?.totalEasy || 0) || Math.max(easy, 1);
      totalMed = (Number(lc?.totalMedium) || 0) + (lp?.totalMedium || 0) || Math.max(med, 1);
      totalHard = (Number(lc?.totalHard) || 0) + (lp?.totalHard || 0) || Math.max(hard, 1);
      pill = "LeetCode + Launchpad";
      handleLabel = `${lcTotal} LC + ${lpTotal} LP`;
      $("lc-rank").textContent = lc?.ranking ? `#${Number(lc.ranking).toLocaleString()}` : "—";
      $("lc-accept").textContent = lc?.acceptanceRate != null ? `${Number(lc.acceptanceRate).toFixed(1)}%` : "—";
      $("lc-streak").textContent = lc?.streak != null ? `${lc.streak}d` : "—";
      $("lc-active-days").textContent = `${lc?.totalActiveDays || 0} / ${lp?.activeDays || 0}`;
    }

    $("lc-status-pill").textContent = pill;
    $("lc-handle-label").textContent = handleLabel;
    $("lc-total").textContent = total;
    $("lc-easy-val").textContent = `${easy} / ${totalEasy}`;
    $("lc-med-val").textContent = `${med} / ${totalMed}`;
    $("lc-hard-val").textContent = `${hard} / ${totalHard}`;

    $("lc-easy-bar").style.width = `${Math.min(100, (easy / totalEasy) * 100).toFixed(1)}%`;
    $("lc-med-bar").style.width = `${Math.min(100, (med / totalMed) * 100).toFixed(1)}%`;
    $("lc-hard-bar").style.width = `${Math.min(100, (hard / totalHard) * 100).toFixed(1)}%`;

    const circ = 2 * Math.PI * 48;
    const denom = Math.max(total, 1);
    const lenE = (easy / denom) * circ;
    const lenM = (med / denom) * circ;
    const lenH = (hard / denom) * circ;

    $("lc-arc-easy").style.strokeDasharray = `${lenE.toFixed(1)} ${circ.toFixed(1)}`;
    $("lc-arc-easy").style.strokeDashoffset = "0";
    $("lc-arc-med").style.strokeDasharray = `${lenM.toFixed(1)} ${circ.toFixed(1)}`;
    $("lc-arc-med").style.strokeDashoffset = `${(-lenE).toFixed(1)}`;
    $("lc-arc-hard").style.strokeDasharray = `${lenH.toFixed(1)} ${circ.toFixed(1)}`;
    $("lc-arc-hard").style.strokeDashoffset = `${(-(lenE + lenM)).toFixed(1)}`;

    renderHeatmap(lc?.submissionCalendar || null);
  }

  function restoreCachedLeetCode() {
    try {
      const cache = JSON.parse(localStorage.getItem(LC_CACHE_KEY) || "null");
      if (cache && cache.username && cache.username === state.leetcodeUsername && cache.stats) {
        state.lcStats = cache.stats;
      }
    } catch {
      /* ignore */
    }
  }

  async function syncLeetCode(username, feedbackEl = null, silent = false) {
    const clean = String(username || "")
      .trim()
      .replace(/^https?:\/\/(www\.)?leetcode\.com\/(u\/)?/i, "")
      .replace(/\/.*$/, "")
      .replace(/^@/, "");
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(clean)) {
      if (feedbackEl) {
        feedbackEl.className = "sync-feedback err";
        feedbackEl.textContent = "Enter a valid LeetCode username or profile URL.";
      }
      return false;
    }

    if (feedbackEl) {
      feedbackEl.className = "sync-feedback";
      feedbackEl.textContent = `Fetching LeetCode stats for @${clean}...`;
    }

    try {
      let stats = null;
      // Primary: alfa-leetcode-api (also returns calendar heatmap!)
      try {
        const [profRes, solvedRes, calRes] = await Promise.all([
          fetch(`https://alfa-leetcode-api.onrender.com/${encodeURIComponent(clean)}`),
          fetch(`https://alfa-leetcode-api.onrender.com/${encodeURIComponent(clean)}/solved`),
          fetch(`https://alfa-leetcode-api.onrender.com/${encodeURIComponent(clean)}/calendar`)
        ]);
        if (solvedRes.ok) {
          const solved = await solvedRes.json();
          const prof = profRes.ok ? await profRes.json() : {};
          const cal = calRes.ok ? await calRes.json() : {};
          let calendarObj = null;
          if (cal?.submissionCalendar) {
            calendarObj = typeof cal.submissionCalendar === "string"
              ? JSON.parse(cal.submissionCalendar)
              : cal.submissionCalendar;
          }
          if (solved && typeof solved.solvedProblem === "number") {
            stats = {
              totalSolved: solved.solvedProblem,
              easySolved: solved.easySolved || 0,
              mediumSolved: solved.mediumSolved || 0,
              hardSolved: solved.hardSolved || 0,
              ranking: prof.ranking || null,
              acceptanceRate: null,
              streak: cal.streak ?? null,
              totalActiveDays: cal.totalActiveDays ?? null,
              submissionCalendar: calendarObj
            };
          }
        }
      } catch {
        /* try fallback API */
      }

      // Fallback: leetcode-stats-api
      if (!stats) {
        const res = await fetch(`https://leetcode-stats-api.herokuapp.com/${encodeURIComponent(clean)}`);
        if (!res.ok) throw new Error(`LeetCode API returned ${res.status}.`);
        const d = await res.json();
        if (d.status !== "success") throw new Error(d.message || `User "@${clean}" not found.`);
        stats = {
          totalSolved: d.totalSolved || 0,
          easySolved: d.easySolved || 0,
          mediumSolved: d.mediumSolved || 0,
          hardSolved: d.hardSolved || 0,
          totalEasy: d.totalEasy || 0,
          totalMedium: d.totalMedium || 0,
          totalHard: d.totalHard || 0,
          ranking: d.ranking || null,
          acceptanceRate: d.acceptanceRate ?? null,
          streak: null,
          totalActiveDays: null,
          submissionCalendar: d.submissionCalendar || null
        };
      }

      const prev = clean === DATA.profile.leetcodeUsername ? (DATA.leetcodeSnapshot || {}) : {};
      state.leetcodeUsername = clean;
      state.lcStats = {
        totalSolved: stats.totalSolved ?? prev.totalSolved ?? 0,
        easySolved: stats.easySolved ?? prev.easySolved ?? 0,
        mediumSolved: stats.mediumSolved ?? prev.mediumSolved ?? 0,
        hardSolved: stats.hardSolved ?? prev.hardSolved ?? 0,
        totalEasy: stats.totalEasy ?? prev.totalEasy ?? 0,
        totalMedium: stats.totalMedium ?? prev.totalMedium ?? 0,
        totalHard: stats.totalHard ?? prev.totalHard ?? 0,
        ranking: stats.ranking ?? prev.ranking ?? null,
        acceptanceRate: stats.acceptanceRate ?? prev.acceptanceRate ?? null,
        streak: stats.streak ?? prev.streak ?? null,
        totalActiveDays: stats.totalActiveDays ?? prev.totalActiveDays ?? null,
        submissionCalendar: stats.submissionCalendar || prev.submissionCalendar || null
      };
      try {
        localStorage.setItem(LC_CACHE_KEY, JSON.stringify({ username: clean, stats: state.lcStats, ts: Date.now() }));
      } catch {
        /* ignore */
      }
      saveState();
      renderLeetCode();
      if (!silent) showToast("LeetCode connected", `${stats.totalSolved} problems solved (@${clean})`);
      if (feedbackEl) {
        feedbackEl.className = "sync-feedback";
        feedbackEl.textContent = `Connected — ${stats.totalSolved} problems solved!`;
      }
      return true;
    } catch (err) {
      if (feedbackEl) {
        feedbackEl.className = "sync-feedback err";
        feedbackEl.textContent = err.message || "Could not fetch LeetCode right now.";
      }
      return false;
    }
  }

  /* ---------------- Resume Preview, Highlights & Direct PDF Download ---------------- */
  function renderHighlights() {
    const eduEl = $("education-list");
    if (eduEl && Array.isArray(DATA.education)) {
      eduEl.innerHTML = DATA.education
        .map(
          (e) => `
            <div class="edu-item">
              <div class="edu-head">
                <span>${esc(e.school)}</span>
                <span class="edu-period">${esc(e.period)}</span>
              </div>
              <p class="edu-sub">${esc(e.detail)}</p>
            </div>
          `
        )
        .join("");
    }
    const hlEl = $("highlights-list");
    if (hlEl && Array.isArray(DATA.highlights)) {
      hlEl.innerHTML = DATA.highlights
        .map(
          (h) => `
            <div class="hl-item">
              <span class="hl-tag">${esc(h.tag)}</span>
              <strong>${esc(h.title)}</strong>
              <p>${esc(h.detail)}</p>
            </div>
          `
        )
        .join("");
    }
  }

  function buildResumeSheet() {
    const sheet = $("resume-sheet");
    if (!sheet) return;
    const name = state.customName || DATA.profile.name;
    const email = state.customEmail || DATA.profile.email;
    const contacts = [
      DATA.profile.location,
      email || "",
      state.githubUsername ? `github.com/${state.githubUsername}` : "",
      DATA.profile.linkedin ? "linkedin.com/in/yash-sharma-030a60259" : "",
      state.leetcodeUsername ? `leetcode.com/u/${state.leetcodeUsername}` : ""
    ].filter(Boolean);

    const groupedSkills = ["Languages", "Web", "Systems", "AI / Data", "DevOps"]
      .map((cat) => `<p><strong>${esc(cat)}:</strong> ${DATA.skills.filter((s) => s.category === cat).map((s) => esc(s.name)).join(", ")}</p>`)
      .join("");

    const topProjects = state.repos.slice(0, 5)
      .map((r) => `<li><strong>${esc(r.name)}</strong> (${esc(r.language || "Multi")}) — ${esc(r.description)}</li>`)
      .join("");

    const eduRows = (DATA.education || [])
      .map((e) => `<p><strong>${esc(e.school)}</strong> (${esc(e.period)}) — ${esc(e.detail)}</p>`)
      .join("");

    const hlRows = (DATA.highlights || [])
      .map((h) => `<li><strong>${esc(h.title)}:</strong> ${esc(h.detail)}</li>`)
      .join("");

    const lcLine = state.lcStats
      ? `<p><strong>Combined DSA:</strong> ${state.lcStats.totalSolved + (DATA.launchpadSnapshot?.totalSolved || 0)} solved — LeetCode: ${state.lcStats.totalSolved} (${state.lcStats.easySolved}E / ${state.lcStats.mediumSolved}M / ${state.lcStats.hardSolved}H, Rank #${Number(state.lcStats.ranking).toLocaleString()}) + NxtWave Launchpad: ${DATA.launchpadSnapshot?.totalSolved || 0}</p>`
      : "";

    sheet.innerHTML = `
      <h2>${esc(name)}</h2>
      <div class="rs-contact">${contacts.map(esc).join(" &nbsp;·&nbsp; ")}</div>
      <h4>Summary</h4>
      <p>${esc(DATA.profile.bio)}</p>
      <h4>Education</h4>
      ${eduRows}
      <h4>Technical Skills</h4>
      ${groupedSkills}
      <h4>Selected Projects</h4>
      <ul>${topProjects}</ul>
      <h4>Achievements, Certifications &amp; Activities</h4>
      <ul>${hlRows}</ul>
      ${lcLine ? `<h4>Problem Solving</h4>${lcLine}` : ""}
    `;
  }

  function openResumePreview() {
    buildResumeSheet();
    openModal("resume-modal");
  }

  function handleResumeDownload() {
    const url = DATA.profile.resumeUrl;
    if (url) {
      const a = document.createElement("a");
      a.href = url;
      a.download = "Yash_Sharma_Resume.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast("Downloading resume", "Yash_Sharma_Resume.pdf");
      return;
    }
    buildResumeSheet();
    openModal("resume-modal");
    showToast("Resume ready", "Click 'Download PDF' to save");
  }

  /* ---------------- Wire UI Events ---------------- */
  function wireUI() {
    document.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.addEventListener("click", () => setTheme(btn.dataset.setTheme));
    });

    $("theme-quick-toggle").addEventListener("click", () => {
      setTheme(state.theme === "dark" ? "light" : "dark");
    });

    $("sound-icon").textContent = state.sound ? "Sound On" : "Sound Off";
    $("sound-toggle").classList.toggle("active", state.sound);
    $("sound-toggle").setAttribute("aria-pressed", String(state.sound));
    $("sound-toggle").addEventListener("click", toggleSound);
    $("replay-intro")?.addEventListener("click", () => runIntro(true));

    // Resume direct download / preview triggers
    ["nav-resume-btn", "hero-resume-btn", "resume-download-btn", "resume-chip-dl", "mobile-resume-btn"].forEach((id) => {
      $(id)?.addEventListener("click", () => {
        $("mobile-nav").hidden = true;
        handleResumeDownload();
      });
    });
    ["resume-preview-btn", "resume-chip-preview"].forEach((id) => {
      $(id)?.addEventListener("click", openResumePreview);
    });
    $("resume-print-btn")?.addEventListener("click", () => window.print());

    if (DATA.profile.resumeUrl) {
      $("resume-source-note").textContent = "Original PDF attached · one-click download saves Yash_Sharma_Resume.pdf";
    }

    // DSA platform switcher (Combined / LeetCode / Launchpad)
    document.querySelectorAll("[data-dsa-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dsaView = btn.dataset.dsaView;
        beep(480, 0.025);
        renderLeetCode();
      });
    });

    // LeetCode modal triggers
    ["open-lc-sync", "lc-banner-btn"].forEach((id) => {
      $(id)?.addEventListener("click", () => openModal("lc-modal"));
    });
    $("lc-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = $("lc-username-input").value.trim();
      const fb = $("lc-feedback");
      if (!val) return;
      const btn = $("lc-submit");
      btn.disabled = true;
      const ok = await syncLeetCode(val, fb);
      btn.disabled = false;
      if (ok) setTimeout(() => closeModal("lc-modal"), 600);
    });
    $("lc-reset")?.addEventListener("click", () => {
      state.leetcodeUsername = "";
      state.lcStats = null;
      localStorage.removeItem(LC_CACHE_KEY);
      saveState();
      renderLeetCode();
      closeModal("lc-modal");
      showToast("LeetCode cleared", "Connect anytime to display live stats");
    });

    ["open-sync", "hero-sync-btn", "projects-sync-btn", "banner-sync-btn", "mobile-sync-btn"].forEach((id) => {
      $(id)?.addEventListener("click", () => {
        $("mobile-nav").hidden = true;
        openModal("sync-modal");
      });
    });

    $("ai-fab").addEventListener("click", () => toggleAI());
    $("ai-close").addEventListener("click", () => toggleAI(false));
    $("hero-ai-btn").addEventListener("click", () => toggleAI(true));
    $("ai-config-btn").addEventListener("click", () => {
      $("ai-api-panel").hidden = !$("ai-api-panel").hidden;
    });
    $("ai-save-api").addEventListener("click", () => {
      state.aiConfig = {
        endpoint: $("ai-endpoint").value.trim(),
        model: $("ai-model").value.trim(),
        key: $("ai-key").value.trim()
      };
      const live = Boolean(state.aiConfig.endpoint && state.aiConfig.key);
      $("ai-mode-label").textContent = live ? `Live API · ${state.aiConfig.model || "custom"}` : "Built-in Q&A · Runs locally";
      $("ai-api-panel").hidden = true;
      showToast(live ? "Live API connected" : "Built-in assistant active", live ? "Key stays in session memory" : "");
    });
    $("ai-clear-api").addEventListener("click", () => {
      state.aiConfig = { endpoint: "", model: "", key: "" };
      $("ai-endpoint").value = "";
      $("ai-model").value = "";
      $("ai-key").value = "";
      $("ai-mode-label").textContent = "Built-in Q&A · Runs locally";
      $("ai-api-panel").hidden = true;
    });

    document.querySelectorAll("[data-ask]").forEach((btn) => {
      btn.addEventListener("click", () => sendAIMessage(btn.dataset.ask));
    });

    $("ai-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = $("ai-input").value;
      $("ai-input").value = "";
      sendAIMessage(val);
    });

    $("sync-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const enteredName = $("sync-name").value.trim();
      state.customName = /^github\s*profile$/i.test(enteredName) ? "" : enteredName;
      state.customEmail = $("sync-email").value.trim();
      const user = $("sync-username").value.trim();
      const fb = $("sync-feedback");
      if (!user) {
        saveState();
        renderProfile();
        closeModal("sync-modal");
        return;
      }
      const btn = $("sync-submit");
      btn.disabled = true;
      const ok = await syncGitHub(user, fb);
      btn.disabled = false;
      if (ok) setTimeout(() => closeModal("sync-modal"), 600);
    });

    $("sync-reset").addEventListener("click", () => {
      state.githubUsername = DATA.profile.githubUsername || "";
      state.customName = "";
      state.customEmail = "";
      state.ghUser = DATA.profile.githubUsername
        ? {
            login: DATA.profile.githubUsername,
            name: DATA.profile.name,
            bio: DATA.profile.bio,
            avatar_url: DATA.profile.avatarUrl || "",
            public_repos: DATA.profile.publicRepoCount || initialRepos.length
          }
        : null;
      state.repos = [...initialRepos];
      state.publicRepoCount = DATA.profile.publicRepoCount || initialRepos.length;
      state.langStats = { ...initialLangStats };
      state.liveSynced = initialRepos.length > 0;
      localStorage.removeItem(GH_CACHE_KEY);
      saveState();
      renderProfile();
      renderSkills();
      renderProjects();
      closeModal("sync-modal");
      showToast("Reset complete", "Default curated profile restored");
    });

    document.querySelectorAll("[data-close-modal]").forEach((el) => {
      el.addEventListener("click", () => closeModal(el.dataset.closeModal));
    });

    $("open-palette").addEventListener("click", () => openModal("palette-modal"));
    $("palette-input").addEventListener("input", (e) => renderPalette(e.target.value));
    $("palette-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        $("palette-list").querySelector("button")?.click();
      }
    });

    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        $("palette-modal").hidden ? openModal("palette-modal") : closeModal("palette-modal");
      }
      if (e.key === "Escape") {
        closeModal("palette-modal");
        closeModal("sync-modal");
        closeModal("lc-modal");
        closeModal("resume-modal");
        toggleAI(false);
      }
    });

    $("project-search").addEventListener("input", (e) => {
      state.projectSearch = e.target.value;
      renderProjects();
    });

    appendTerm("Portfolio Console — ready", "out");
    appendTerm("Type 'help' for commands, or 'sync <github-username>' to load live repositories.", "dim");

    $("terminal-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("terminal-input");
      const val = input.value;
      input.value = "";
      runCommand(val);
    });

    $("terminal-input").addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" && state.cmdHistory.length) {
        e.preventDefault();
        state.cmdIndex = Math.max(0, state.cmdIndex - 1);
        e.target.value = state.cmdHistory[state.cmdIndex] || "";
      } else if (e.key === "ArrowDown" && state.cmdHistory.length) {
        e.preventDefault();
        state.cmdIndex = Math.min(state.cmdHistory.length, state.cmdIndex + 1);
        e.target.value = state.cmdHistory[state.cmdIndex] || "";
      }
    });

    document.querySelectorAll("[data-cmd]").forEach((btn) => {
      btn.addEventListener("click", () => runCommand(btn.dataset.cmd));
    });

    $("xp-pill").addEventListener("click", () => {
      document.getElementById("skills").scrollIntoView({ behavior: "smooth" });
      showToast(`${getCurrentRank().name}`, `${state.unlocked.size}/${DATA.achievements.length} badges unlocked`);
    });
    $("open-arcade-link").addEventListener("click", () => {
      document.getElementById("arcade").scrollIntoView({ behavior: "smooth" });
    });

    $("menu-toggle").addEventListener("click", () => {
      const nav = $("mobile-nav");
      const opening = nav.hidden;
      nav.hidden = !opening;
      $("menu-toggle").setAttribute("aria-expanded", String(opening));
    });
    $("mobile-nav").querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        $("mobile-nav").hidden = true;
      });
    });
  }

  /* ---------------- Randomized Minimal Developer Entry Intro ---------------- */
  let lastIntroMode = -1;
  let activeIntroCancel = null;

  function runIntro(forceNew = false) {
    const overlay = $("intro-overlay");
    const canvas = $("intro-canvas");
    const ringFill = $("intro-ring-fill");
    const wordmark = $("intro-wordmark");
    const monogram = $("intro-monogram");
    const sub = $("intro-sub");
    const modePill = $("intro-mode-pill");
    const skipBtn = $("intro-skip");
    if (!overlay || !canvas) return;

    if (typeof activeIntroCancel === "function") activeIntroCancel();

    const isOwner =
      !state.githubUsername ||
      state.githubUsername.toLowerCase() === (DATA.profile.githubUsername || "").toLowerCase();
    const displayName =
      state.customName ||
      (isOwner ? DATA.profile.name : state.ghUser?.name || state.ghUser?.login) ||
      DATA.profile.name;
    const initials = displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "CS";

    const avatarUrl = state.ghUser?.avatar_url || DATA.profile.avatarUrl || "";
    const introAvatar = $("intro-avatar");
    if (introAvatar) {
      if (avatarUrl && safeUrl(avatarUrl)) {
        introAvatar.innerHTML = `<img src="${esc(safeUrl(avatarUrl))}" alt="${esc(displayName)}" />`;
      } else {
        introAvatar.innerHTML = `<span class="intro-monogram">${esc(initials)}</span>`;
      }
    } else if (monogram) {
      monogram.textContent = initials;
    }
    sub.textContent = `${DATA.profile.shortInstitution} · ${DATA.profile.degree}`;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      overlay.classList.add("hidden");
      document.body.classList.remove("intro-active");
      document.body.classList.add("hero-ready");
      return;
    }

    const modes = [
      { id: "nodes", label: "Composing architecture nodes" },
      { id: "morph", label: "Compiling developer profile" },
      { id: "wave", label: "Initializing interactive grid" }
    ];

    let pick = Math.floor(Math.random() * modes.length);
    if (forceNew && modes.length > 1 && pick === lastIntroMode) {
      pick = (pick + 1 + Math.floor(Math.random() * (modes.length - 1))) % modes.length;
    }
    lastIntroMode = pick;
    const mode = modes[pick];
    modePill.textContent = mode.label;

    document.body.classList.remove("hero-ready");
    document.body.classList.add("intro-active");
    overlay.classList.remove("hidden", "leaving");
    ringFill.style.strokeDashoffset = "339.3";
    wordmark.textContent = displayName;

    const ctx = canvas.getContext("2d");
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);

    const accent = getCssVar("--accent-2", "#2563eb");
    const ink = getCssVar("--text", "#111113");
    const borderCol = getCssVar("--border-strong", "#d4d4d1");
    const glyphs = ["{ }", "</>", "=>", "()", "[]", "fn", "git", "API", "SQL", "&&"];
    const scrambleChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/<>{}";

    const nodeSeeds = Array.from({ length: 42 }, (_, i) => ({
      angle: Math.random() * Math.PI * 2,
      startDist: 0.25 + Math.random() * 0.42,
      targetRadius: 88 + (i % 3) * 44,
      targetAngle: (i / 42) * Math.PI * 2 + Math.random() * 0.2,
      r: 2.2 + Math.random() * 2.5
    }));

    const morphSeeds = Array.from({ length: 24 }, (_, i) => ({
      angle: (i / 24) * Math.PI * 2 + Math.random() * 0.3,
      speed: 0.3 + Math.random() * 0.7,
      radius: 0.14 + Math.random() * 0.34,
      label: glyphs[i % glyphs.length]
    }));

    const waveSeed = Math.random() * Math.PI * 2;
    const duration = 1850;
    const startTime = performance.now();
    let rafId = 0;
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeySkip);
      overlay.removeEventListener("click", finish);
      skipBtn.removeEventListener("click", onSkipClick);

      ringFill.style.strokeDashoffset = "0";
      wordmark.textContent = displayName;
      overlay.classList.add("leaving");
      document.body.classList.remove("intro-active");
      document.body.classList.add("hero-ready");

      setTimeout(() => {
        if (overlay.classList.contains("leaving")) overlay.classList.add("hidden");
      }, 820);
    };

    const onSkipClick = (e) => {
      e.stopPropagation();
      finish();
    };
    const onKeySkip = (e) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish();
    };

    activeIntroCancel = () => {
      finished = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeySkip);
      overlay.removeEventListener("click", finish);
      skipBtn.removeEventListener("click", onSkipClick);
    };

    skipBtn.addEventListener("click", onSkipClick);
    overlay.addEventListener("click", finish);
    window.addEventListener("keydown", onKeySkip);

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    function drawFrame(now) {
      if (finished) return;
      const raw = Math.min(1, (now - startTime) / duration);
      const t = easeOutCubic(raw);

      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;
      const maxDim = Math.max(width, height);

      // Update circular ring stroke around photo
      ringFill.style.strokeDashoffset = String((339.3 * (1 - t)).toFixed(1));

      if (mode.id === "nodes") {
        const pts = nodeSeeds.map((n) => {
          const curA = n.angle + (n.targetAngle - n.angle) * t + (1 - t) * 0.6;
          const sx = cx + Math.cos(curA) * n.startDist * maxDim * 0.52;
          const sy = cy + Math.sin(curA) * n.startDist * maxDim * 0.42;
          const tx = cx + Math.cos(n.targetAngle) * n.targetRadius;
          const ty = cy + Math.sin(n.targetAngle) * n.targetRadius;
          return { x: sx + (tx - sx) * t, y: sy + (ty - sy) * t, r: n.r };
        });

        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
            if (d < 130) {
              ctx.strokeStyle = i % 3 === 0 ? accent : borderCol;
              ctx.globalAlpha = (1 - d / 130) * (0.28 + t * 0.28);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(pts[i].x, pts[i].y);
              ctx.lineTo(pts[j].x, pts[j].y);
              ctx.stroke();
            }
          }
        }
        pts.forEach((p, idx) => {
          ctx.globalAlpha = 0.55 + t * 0.4;
          ctx.fillStyle = idx % 4 === 0 ? accent : ink;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      } else if (mode.id === "morph") {
        // Softly orbiting developer glyphs
        ctx.font = "500 13px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        morphSeeds.forEach((m, i) => {
          const a = m.angle + raw * m.speed * 1.4;
          const r = m.radius * maxDim * (1.15 - t * 0.35);
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r * 0.72;
          ctx.fillStyle = i % 3 === 0 ? accent : ink;
          ctx.globalAlpha = (1 - raw * 0.55) * 0.28;
          ctx.fillText(m.label, x, y);
        });
        ctx.globalAlpha = 1;

        // Character scramble settle into owner's name
        const settled = Math.floor(t * displayName.length * 1.18);
        wordmark.textContent = displayName
          .split("")
          .map((ch, i) => {
            if (ch === " ") return " ";
            if (i < settled) return ch;
            return scrambleChars[(i * 7 + Math.floor(now / 50)) % scrambleChars.length];
          })
          .join("");
      } else {
        // Architectural dot-grid sine ripple wave
        const step = 36;
        const maxR = Math.hypot(cx, cy);
        for (let x = step / 2; x < width; x += step) {
          for (let y = step / 2; y < height; y += step) {
            const d = Math.hypot(x - cx, y - cy);
            const norm = d / maxR;
            const wave = Math.sin(norm * 10 - raw * 9 + waveSeed);
            const radius = Math.max(0.8, 1.8 + wave * 1.9 * (1 - raw * 0.25));
            const isCrest = wave > 0.6;
            ctx.fillStyle = isCrest ? accent : borderCol;
            ctx.globalAlpha = isCrest ? 0.45 * (1 - raw * 0.3) : 0.38 * (1 - raw * 0.4);
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        setTimeout(finish, 180);
      }
    }

    rafId = requestAnimationFrame(drawFrame);
  }

  function init() {
    restoreCachedGitHub();
    restoreCachedLeetCode();
    setTheme(state.theme, false);
    renderProfile();
    renderSkills();
    renderProjects();
    renderCoursework();
    initSgpaChart();
    renderLeetCode();
    renderHighlights();
    renderXP();
    initDevCanvas();
    initLiveClock();
    initLiveStrip();
    initCursorPhysics();
    initScrollMotion();
    initTypewriter();
    initLoadBalancerLab();
    initArchitectureExplorer();
    initScrollSpy();
    initScrollReveals();
    wireUI();
    runIntro(false);

    // Only auto-fetch GitHub if no pre-wired snapshot is already loaded (avoids burning 60/hr API limit!)
    if (state.githubUsername && !state.liveSynced) {
      syncGitHub(state.githubUsername, null, true);
    }
    if (state.leetcodeUsername && !state.lcStats) {
      syncLeetCode(state.leetcodeUsername, null, true);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
