/* =========================================================
   Video Editor Portfolio — main interactions
   GSAP + ScrollTrigger + Lenis, data-driven work & templates
   ========================================================= */
(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const hasGSAP = typeof window.gsap !== "undefined";
  const FPS = 24;

  const esc = (str = "") =>
    String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** frames -> HH:MM:SS:FF */
  const toTimecode = (frames) => {
    const f = Math.floor(frames % FPS);
    const s = Math.floor(frames / FPS) % 60;
    const m = Math.floor(frames / (FPS * 60)) % 60;
    const h = Math.floor(frames / (FPS * 3600));
    return [h, m, s, f].map((n) => String(n).padStart(2, "0")).join(":");
  };

  if (hasGSAP && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  /* ---------- Smooth scroll (Lenis) ---------- */
  let lenis = null;
  if (window.Lenis && !reduceMotion) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    if (hasGSAP) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  }
  const scrollTo = (target) => {
    if (lenis) lenis.scrollTo(target, { offset: -60 });
    else document.querySelector(target)?.scrollIntoView({ behavior: "smooth" });
  };

  // Anchor links
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href");
    if (id.length < 2 || !document.querySelector(id)) return;
    e.preventDefault();
    closeMenu();
    scrollTo(id);
  });

  /* ---------- Preloader ---------- */
  function runPreloader() {
    const tc = $("#tc");
    const bar = $(".preloader__bar span");
    const pre = $(".preloader");
    const done = () => {
      document.body.classList.remove("is-loading");
      introAnimation();
    };
    if (!hasGSAP || reduceMotion) { pre.remove(); done(); return; }

    const state = { f: 0 };
    const target = FPS * 3 + 17; // 00:00:03:17
    gsap.timeline()
      .to(state, {
        f: target, duration: 1.6, ease: "power2.inOut",
        onUpdate: () => { tc.textContent = toTimecode(state.f); bar.style.width = (state.f / target) * 100 + "%"; },
      })
      .to(pre, { clipPath: "inset(0 0 100% 0)", duration: 0.9, ease: "expo.inOut" }, "+=0.15")
      .add(() => { pre.remove(); done(); }, "-=0.45");
  }

  function introAnimation() {
    if (!hasGSAP || reduceMotion) return;
    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
    tl.from(".hero__title .split", { yPercent: 110, duration: 1.2, stagger: 0.1 })
      .from(".hero .eyebrow, .hero__sub, .hero__cta > *", { y: 24, opacity: 0, duration: 1, stagger: 0.08 }, "-=0.9")
      .from(".hero__frame", { opacity: 0, scale: 1.04, duration: 1.2 }, "-=1")
      .from(".timeline", { y: 40, opacity: 0, duration: 1 }, "-=0.9")
      .from(".clip", { scaleX: 0, duration: 0.8, stagger: 0.04, ease: "power3.out" }, "-=0.7")
      .from(".nav", { y: -30, opacity: 0, duration: 0.8 }, "-=1.2");
  }

  /* ---------- Running timecodes ---------- */
  function runTimecodes() {
    const hud = $("#hud-tc");
    const start = performance.now();
    const tick = (now) => {
      hud.textContent = toTimecode(((now - start) / 1000) * FPS);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    const footer = $("#footer-tc");
    const updateFooter = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? scrollY / max : 0;
      footer.textContent = "TC " + toTimecode(p * FPS * 60 * 4); // whole page = 4 minute "edit"
    };
    addEventListener("scroll", updateFooter, { passive: true });
    updateFooter();
  }

  /* ---------- Hero timeline UI ---------- */
  function buildTimeline() {
    const ruler = $("#ruler");
    for (let i = 0; i <= 10; i++) {
      const s = document.createElement("span");
      s.style.left = i * 10 + "%";
      s.textContent = "00:" + String(i * 6).padStart(2, "0");
      ruler.appendChild(s);
    }

    // Waveform
    const canvas = $(".wave");
    const draw = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w) return;
      canvas.width = w * dpr; canvas.height = h * dpr;
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.fillStyle = "rgba(31,207,142,.85)";
      for (let x = 0; x < w; x += 3) {
        const n = Math.abs(Math.sin(x * 0.05) * Math.cos(x * 0.013) + Math.sin(x * 0.21) * 0.3);
        const amp = Math.max(1, n * h * 0.42 * (0.6 + Math.random() * 0.4));
        ctx.fillRect(x, h / 2 - amp, 2, amp * 2);
      }
    };
    draw();
    addEventListener("resize", draw);

    // Playhead
    const ph = $(".timeline__playhead");
    const tl = $(".timeline");
    if (hasGSAP && !reduceMotion) {
      gsap.fromTo(ph, { x: 0 }, {
        x: () => tl.clientWidth - 52 - 12, duration: 12, ease: "none", repeat: -1,
      });
    }
  }

  /* ---------- Cursor & magnetic ---------- */
  function initCursor() {
    if (!finePointer) return;
    const cursor = $(".cursor");
    const label = $(".cursor__label");
    let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
    addEventListener("mousemove", (e) => { x = e.clientX; y = e.clientY; }, { passive: true });
    const loop = () => {
      cx += (x - cx) * 0.2; cy += (y - cy) * 0.2;
      cursor.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
      requestAnimationFrame(loop);
    };
    loop();

    document.addEventListener("mouseover", (e) => {
      const labelled = e.target.closest("[data-cursor]");
      const hoverable = e.target.closest("a, button, input, textarea, select, [data-tilt]");
      cursor.classList.toggle("is-label", !!labelled);
      cursor.classList.toggle("is-hover", !labelled && !!hoverable);
      label.textContent = labelled ? labelled.dataset.cursor : "";
    });

    if (!hasGSAP) return;
    $$("[data-magnetic]").forEach((el) => {
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.4, ease: "power3.out" });
      });
      el.addEventListener("mouseleave", () => gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, .4)" }));
    });
  }

  /* ---------- Nav ---------- */
  const burger = $(".nav__burger");
  const menu = $(".mobile-menu");
  function closeMenu() {
    menu.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
    menu.setAttribute("aria-hidden", "true");
  }
  function initNav() {
    const nav = $(".nav");
    addEventListener("scroll", () => nav.classList.toggle("is-scrolled", scrollY > 40), { passive: true });
    burger.addEventListener("click", () => {
      const open = !menu.classList.contains("is-open");
      menu.classList.toggle("is-open", open);
      burger.setAttribute("aria-expanded", String(open));
      menu.setAttribute("aria-hidden", String(!open));
    });

    const links = $$(".nav__links a");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) links.forEach((l) => l.classList.toggle("is-active", l.getAttribute("href") === "#" + en.target.id));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("main section[id]").forEach((s) => io.observe(s));
  }

  /* ---------- Data ---------- */
  // data/data.js embeds the same JSON so the site also works when index.html is opened by double-click
  const EMBEDDED = window.PORTFOLIO_DATA || {};
  const embeddedFor = (url) => EMBEDDED[url.replace(/^.*\//, "").replace(/\.json$/, "")];

  async function loadJSON(url) {
    if (location.protocol === "file:" && embeddedFor(url)) return embeddedFor(url);
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(res.status);
      return await res.json();
    } catch (err) {
      if (embeddedFor(url)) return embeddedFor(url);
      console.warn(`[portfolio] Could not load ${url}`, err);
      return [];
    }
  }

  const softwareClass = (s) => ({
    "premiere pro": "tag--pr", "after effects": "tag--ae", "davinci resolve": "tag--dr",
    "capcut": "tag--cc", "final cut pro": "tag--fc",
  }[s.toLowerCase()] || "");

  /* Hover-to-play: video src is only attached on first hover to save bandwidth */
  function attachHoverPreview(card, root = card) {
    const video = $("video", root);
    if (!video) return;
    const progress = $(".tpl__progress", root);
    let raf;
    const step = () => {
      if (progress && video.duration) progress.style.width = (video.currentTime / video.duration) * 100 + "%";
      raf = requestAnimationFrame(step);
    };
    const play = () => {
      if (!video.src) video.src = video.dataset.src;
      // cancel first: mouseenter + focus can both fire, which would leak a second loop
      video.play().then(() => { card.classList.add("is-playing"); cancelAnimationFrame(raf); step(); }).catch(() => {});
    };
    const stop = () => {
      card.classList.remove("is-playing");
      cancelAnimationFrame(raf);
      video.pause();
      if (progress) progress.style.width = "0";
    };
    if (finePointer) {
      card.addEventListener("mouseenter", play);
      card.addEventListener("mouseleave", stop);
    }
    card.addEventListener("focus", play);
    card.addEventListener("blur", stop);
  }

  /* ---------- Work ---------- */
  function renderWork(projects) {
    const track = $("#work-track");
    track.innerHTML = projects.map((p) => `
      <article class="project" data-cursor="PLAY" tabindex="0" data-id="${esc(p.id)}">
        <div class="project__media">
          <span class="project__tag badge">${esc(p.category)}</span>
          <img src="${esc(p.thumbnail)}" alt="${esc(p.title)}" loading="lazy" />
          <video data-src="${esc(p.preview)}" muted loop playsinline preload="none"></video>
        </div>
        <div class="project__meta"><h3>${esc(p.title)}</h3><span>${esc(p.year)} · ${esc(p.duration)}</span></div>
        <p class="project__client">${esc(p.client)} — ${esc(p.role)}</p>
      </article>`).join("");

    $$(".project", track).forEach((el, i) => {
      attachHoverPreview(el);
      const open = () => openModal(projects[i], "project");
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => e.key === "Enter" && open());
    });

    if (!hasGSAP || reduceMotion) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 761px)", () => {
      const distance = () => track.scrollWidth - innerWidth;
      gsap.to(track, {
        x: () => -distance(), ease: "none",
        scrollTrigger: { trigger: ".work__pin", start: "top 12%", end: () => "+=" + distance(), pin: true, scrub: 1, invalidateOnRefresh: true },
      });
    });
  }

  /* ---------- Templates ---------- */
  let templates = [];
  let activeFilter = "All";
  let query = "";

  function renderFilters() {
    const cats = ["All", ...new Set(templates.map((t) => t.category))];
    const count = (c) => (c === "All" ? templates.length : templates.filter((t) => t.category === c).length);
    $("#tpl-filters").innerHTML = cats.map((c) => `
      <button class="tpl-filter ${c === activeFilter ? "is-active" : ""}" role="tab" aria-selected="${c === activeFilter}" data-filter="${esc(c)}">
        ${esc(c)}<sup>${count(c)}</sup>
      </button>`).join("");
  }

  function renderTemplates() {
    const grid = $("#tpl-grid");
    const q = query.trim().toLowerCase();
    const list = templates.filter((t) =>
      (activeFilter === "All" || t.category === activeFilter) &&
      (!q || [t.title, t.description, t.category, ...(t.software || []), ...(t.tags || [])].join(" ").toLowerCase().includes(q))
    );
    $("#tpl-empty").hidden = list.length > 0;

    grid.innerHTML = list.map((t) => {
      const free = !t.price || String(t.price).toLowerCase() === "free" || t.price === 0;
      return `
      <article class="tpl" tabindex="0" data-cursor="PREVIEW" data-id="${esc(t.id)}" style="view-transition-name: tpl-${esc(slugId(t.id))}">
        <div class="tpl__media">
          <div class="tpl__badges">
            <span class="badge">${esc(t.aspect || "16:9")} · ${esc(t.resolution || "4K")}</span>
            ${t.featured ? '<span class="badge" style="background:var(--accent)">★ Featured</span>' : ""}
          </div>
          <img src="${esc(t.thumbnail)}" alt="${esc(t.title)} preview" loading="lazy" />
          <video data-src="${esc(t.preview)}" muted loop playsinline preload="none"></video>
          <span class="tpl__progress"></span>
        </div>
        <div class="tpl__body">
          <div class="tpl__row">
            <h3 class="tpl__title">${esc(t.title)}</h3>
            <span class="tpl__price ${free ? "is-free" : ""}">${free ? "FREE" : esc(t.price)}</span>
          </div>
          <p class="tpl__desc">${esc(t.description)}</p>
          <div class="tpl__tags">
            ${(t.software || []).map((s) => `<span class="tag ${softwareClass(s)}">${esc(s)}</span>`).join("")}
            <span class="tag">${esc(t.duration || "")}</span>
          </div>
        </div>
      </article>`;
    }).join("");

    $$(".tpl", grid).forEach((card) => {
      const t = templates.find((x) => x.id === card.dataset.id);
      attachHoverPreview(card);
      card.addEventListener("click", () => openModal(t, "template"));
      card.addEventListener("keydown", (e) => e.key === "Enter" && openModal(t, "template"));
    });

    // With View Transitions the browser morphs the cards itself, so GSAP only runs without it
    if (hasGSAP && !reduceMotion && !viewTransitionActive) {
      gsap.fromTo($$(".tpl", grid), { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: "power3.out", overwrite: true });
    }
    // During a View Transition the refresh waits until the morph has finished (see updateTemplates)
    if (window.ScrollTrigger && !viewTransitionActive) ScrollTrigger.refresh();
  }

  const slugId = (id) => String(id).replace(/[^a-zA-Z0-9_-]/g, "-");
  let viewTransitionActive = false;

  /* Re-render with the View Transitions API (cards morph to their new positions) */
  function updateTemplates(fn) {
    const run = () => { fn(); renderFilters(); renderTemplates(); };
    if (!document.startViewTransition || reduceMotion) return run();
    viewTransitionActive = true;
    const vt = document.startViewTransition(run);
    vt.finished.finally(() => {
      viewTransitionActive = false;
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    });
  }

  function initTemplates(data) {
    templates = data;
    renderFilters();
    renderTemplates();
    $("#tpl-filters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b || b.dataset.filter === activeFilter) return;
      updateTemplates(() => { activeFilter = b.dataset.filter; });
    });
    let timer;
    $("#tpl-search").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => updateTemplates(() => { query = e.target.value; }), 180);
    });
  }

  /* ---------- Modal ---------- */
  const modal = $("#modal");
  const modalVideo = $("#modal-video");
  let lastFocus = null;

  function openModal(item, kind) {
    if (!item) return;
    lastFocus = document.activeElement;
    $("#modal-cat").textContent = kind === "template" ? `Template · ${item.category}` : `${item.category} · ${item.year}`;
    $("#modal-title").textContent = item.title;
    $("#modal-desc").textContent = item.description || "";

    const specs = kind === "template"
      ? [["Software", (item.software || []).join(", ")], ["Aspect", item.aspect], ["Resolution", item.resolution], ["Duration", item.duration], ["Includes", item.includes]]
      : [["Client", item.client], ["Role", item.role], ["Duration", item.duration], ["Tools", (item.tools || []).join(", ")]];
    $("#modal-specs").innerHTML = specs.filter(([, v]) => v).map(([k, v]) => `<li><span>${esc(k)}</span><span>${esc(v)}</span></li>`).join("");

    const actions = [];
    if (kind === "template") {
      const free = !item.price || String(item.price).toLowerCase() === "free";
      if (item.download) actions.push(`<a class="btn" href="${esc(item.download)}" target="_blank" rel="noopener">${free ? "⬇ Download free" : `Buy · ${esc(item.price)}`}</a>`);
      actions.push(`<a class="btn btn--ghost" href="#contact" data-close>Request custom</a>`);
    } else if (item.link) {
      actions.push(`<a class="btn" href="${esc(item.link)}" target="_blank" rel="noopener">Watch full video ↗</a>`);
    }
    actions.push(`<button class="btn btn--ghost" type="button" data-share>Share ↗</button>`);
    $("#modal-actions").innerHTML = actions.join("");

    // Deep link: every project/template has its own shareable URL
    history.replaceState(null, "", `#${kind}/${encodeURIComponent(item.id)}`);
    modal.dataset.title = item.title;

    modalVideo.poster = item.thumbnail || "";
    modalVideo.src = item.full || item.preview;
    renderFormats(item);
    modal.hidden = false;
    document.body.classList.add("modal-open");
    lenis?.stop();
    modalVideo.play().catch(() => {});
    $(".modal__close").focus();
    if (hasGSAP && !reduceMotion) gsap.fromTo(".modal__panel", { y: 40, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: "expo.out" });
  }

  // Size switcher (16:9 / 9:16 / 1:1 / 4:5) for items that list several renders in `formats`
  function renderFormats(item) {
    const box = $("#modal-formats");
    const list = Array.isArray(item.formats) ? item.formats.filter((f) => f && f.src) : [];
    box.hidden = list.length < 2;
    if (box.hidden) { box.innerHTML = ""; return; }
    const current = item.full || item.preview;
    box.innerHTML = `<span class="modal__formats-label">Size</span>` + list.map((f) => `
      <button type="button" role="radio" data-src="${esc(f.src)}" aria-checked="${f.src === current}">${esc(f.label)}</button>`).join("") +
      `<a class="modal__download" href="${esc(current)}" download>⬇ Download</a>`;
    $$("button", box).forEach((btn) => btn.addEventListener("click", () => {
      $$("button", box).forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
      const t = modalVideo.currentTime;
      modalVideo.src = btn.dataset.src;
      modalVideo.addEventListener("loadedmetadata", () => { modalVideo.currentTime = Math.min(t, modalVideo.duration || t); }, { once: true });
      modalVideo.play().catch(() => {});
      $(".modal__download", box).href = btn.dataset.src;
    }));
  }

  function closeModal() {
    if (modal.hidden) return;
    modalVideo.pause();
    modalVideo.removeAttribute("src");
    modalVideo.load();
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    history.replaceState(null, "", location.pathname + location.search);
    lenis?.start();
    lastFocus?.focus?.();
  }

  async function shareCurrent(btn) {
    const data = { title: modal.dataset.title, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); btn.textContent = "Link copied ✓"; }
    } catch { /* user cancelled */ }
  }

  /* Open #template/<id> or #project/<id> links on load */
  function openFromHash(projects) {
    const m = location.hash.match(/^#(template|project)\/(.+)$/);
    if (!m) return;
    const id = decodeURIComponent(m[2]);
    const list = m[1] === "template" ? templates : projects;
    const item = list.find((x) => x.id === id);
    if (item) setTimeout(() => openModal(item, m[1]), hasGSAP && !reduceMotion ? 2600 : 0);
  }

  modal.addEventListener("click", (e) => {
    const share = e.target.closest("[data-share]");
    if (share) return shareCurrent(share);
    if (e.target.closest("[data-close]")) closeModal();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") { closeModal(); closeMenu(); return; }
    // Keep keyboard focus inside the open modal
    if (e.key === "Tab" && !modal.hidden) {
      const f = $$("a[href], button, video[controls]", modal).filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Showreel ---------- */
  function initReel() {
    const video = $("#reel-video");
    const btn = $("#reel-sound");
    btn.addEventListener("click", () => {
      video.muted = !video.muted;
      btn.textContent = video.muted ? "🔇" : "🔊";
      video.play().catch(() => {});
    });
    new IntersectionObserver(([en]) => (en.isIntersecting ? video.play().catch(() => {}) : video.pause()), { threshold: 0.25 }).observe(video);

    if (hasGSAP && !reduceMotion) {
      gsap.fromTo(".reel__wrap", { scale: 0.82, borderRadius: 40 }, {
        scale: 1, borderRadius: 14, ease: "none",
        scrollTrigger: { trigger: ".reel", start: "top bottom", end: "center center", scrub: true },
      });
    }
  }

  /* ---------- Scroll reveals ---------- */
  function initReveals() {
    // Counters
    $$("[data-count]").forEach((el) => {
      const end = +el.dataset.count;
      if (!hasGSAP || reduceMotion) { el.textContent = end; return; }
      const o = { v: 0 };
      gsap.to(o, {
        v: end, duration: 2, ease: "power2.out",
        scrollTrigger: { trigger: el, start: "top 85%", once: true },
        onUpdate: () => (el.textContent = Math.round(o.v)),
      });
    });

    if (!hasGSAP || reduceMotion) return;

    // Section titles & service cards are animated in fx.js (split-text + stacking cards)
    gsap.from(".process__steps li", { y: 40, opacity: 0, duration: 0.9, stagger: 0.12, ease: "expo.out", scrollTrigger: { trigger: ".process__steps", start: "top 80%" } });

    const steps = $(".process__steps");
    ScrollTrigger.create({
      trigger: steps, start: "top 75%", end: "bottom 40%", scrub: true,
      onUpdate: (self) => steps.style.setProperty("--progress", self.progress.toFixed(3)),
    });

    gsap.from(".contact__title", { y: 80, opacity: 0, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: ".contact", start: "top 75%" } });

    // Hero parallax out
    gsap.to(".hero__content", { yPercent: -18, opacity: 0.2, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
  }

  /* ---------- Services tilt + spotlight ---------- */
  function initTilt() {
    if (!finePointer) return;
    $$("[data-tilt], .service").forEach((card) => {
      const tilt = card.hasAttribute("data-tilt"); // service cards keep only the spotlight (GSAP scales them)
      card.addEventListener("mousemove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--mx", px * 100 + "%");
        card.style.setProperty("--my", py * 100 + "%");
        if (tilt) card.style.transform = `rotateY(${(px - 0.5) * 10}deg) rotateX(${(0.5 - py) * 10}deg)`;
      });
      if (tilt) card.addEventListener("mouseleave", () => (card.style.transform = ""));
    });
  }

  /* ---------- Testimonials ---------- */
  function initQuotes() {
    const quotes = $$(".quote");
    const dots = $("#quote-dots");
    dots.innerHTML = quotes.map((_, i) => `<button aria-label="Show testimonial ${i + 1}" class="${i === 0 ? "is-active" : ""}"></button>`).join("");
    let i = 0, timer;
    const show = (n) => {
      i = (n + quotes.length) % quotes.length;
      quotes.forEach((q, k) => q.classList.toggle("is-active", k === i));
      $$("button", dots).forEach((d, k) => d.classList.toggle("is-active", k === i));
    };
    const auto = () => { clearInterval(timer); timer = setInterval(() => show(i + 1), 6000); };
    $$("button", dots).forEach((d, k) => d.addEventListener("click", () => { show(k); auto(); }));
    auto();
  }

  /* ---------- Site config (data/site.json) ---------- */
  let site = {};
  async function applySiteConfig() {
    const loaded = await loadJSON("data/site.json");
    if (loaded && !Array.isArray(loaded)) site = loaded;

    if (site.name) document.title = `${site.name} — ${site.role || "Video Editor"}`;
    $$("[data-site]").forEach((el) => {
      const v = site[el.dataset.site];
      if (v) el.textContent = v;
    });
    if (site.availability) $(".hero .pill").textContent = site.availability;
    if (site.formspreeId) $("#contact-form").action = `https://formspree.io/f/${site.formspreeId}`;
    if (site.showreel?.video) {
      const v = $("#reel-video");
      v.poster = site.showreel.poster || v.poster;
      // Phones held upright get the 9:16 showreel instead of a small letterboxed 16:9 one
      const vertical = site.showreel.vertical && matchMedia("(max-width: 760px) and (orientation: portrait)").matches;
      $("source", v).src = vertical ? site.showreel.vertical : site.showreel.video;
      v.closest(".reel__wrap")?.classList.toggle("reel__wrap--vertical", !!vertical);
      v.load();
    }
    if (Array.isArray(site.socials) && site.socials.length) {
      $("#socials").innerHTML = site.socials
        .map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener" data-magnetic>${esc(s.label)}</a>`)
        .join("");
    }
  }

  /* ---------- Contact form ---------- */
  function initForm() {
    const form = $("#contact-form");
    const status = $("#form-status");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      // Not configured yet: fall back to the visitor's mail app
      if (form.action.includes("YOUR_FORM_ID")) {
        const body = `Name: ${data.get("name")}\nEmail: ${data.get("email")}\nProject: ${data.get("project")}\n\n${data.get("message")}`;
        location.href = `mailto:${site.email || "hello@example.com"}?subject=${encodeURIComponent("Project enquiry — " + data.get("project"))}&body=${encodeURIComponent(body)}`;
        return;
      }
      status.textContent = "Rendering… sending your message";
      try {
        const res = await fetch(form.action, { method: "POST", body: data, headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error();
        form.reset();
        status.textContent = "✓ Export complete. I'll reply within 24 hours.";
      } catch {
        status.style.color = "var(--accent)";
        status.textContent = "Render failed. Please email me directly instead.";
      }
    });
  }

  /* ---------- Boot ---------- */
  async function boot() {
    $("#year").textContent = new Date().getFullYear();
    await applySiteConfig();
    initNav();
    initCursor();
    buildTimeline();
    runTimecodes();
    initReel();
    initTilt();
    initQuotes();
    initForm();

    const [projects, tpls] = await Promise.all([loadJSON("data/projects.json"), loadJSON("data/templates.json")]);
    renderWork(projects);
    initTemplates(tpls);

    // Public API for fx.js (slider, command palette, grading, text effects…)
    window.Portfolio = { projects, templates: tpls, site, lenis, openModal, closeModal, scrollTo, toTimecode, esc, reduceMotion, finePointer, hasGSAP };
    document.dispatchEvent(new CustomEvent("portfolio:ready", { detail: window.Portfolio }));

    initReveals();
    runPreloader();
    openFromHash(projects);
    if (window.ScrollTrigger) addEventListener("load", () => ScrollTrigger.refresh());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
