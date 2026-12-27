/* =========================================================
   fx.js — next-level interactions
   • Cinematic featured slider (clip-path wipes, char reveals, autoplay, swipe, keys)
   • Before/after color-grading comparison with switchable looks
   • Command palette (Ctrl/⌘ + K)
   • Split-text reveals, text scramble, rotating hero word
   • Scroll-velocity marquee & skew, stacking service cards, timeline scrubber
   Waits for main.js to fire "portfolio:ready".
   ========================================================= */
(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  let started = false;
  function start(P) {
    if (started || !P) return;
    started = true;
    const animate = P.hasGSAP && !P.reduceMotion;
    const safe = (fn) => { try { fn(P, animate); } catch (err) { console.error("[fx]", fn.name, err); } };
    [initSplitTitles, initScramble, initRotator, initScrubber, initVelocity, initAbout,
     initGrading, initStackingCards, initSlider, initCommandPalette].forEach(safe);
  }
  document.addEventListener("portfolio:ready", (e) => start(e.detail));

  /* ---------------------------------------------------------------- utils */
  /** Wrap every character of an element in spans, keeping child elements (e.g. <em>). */
  function splitChars(el) {
    const chars = [];
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            const word = document.createElement("span");
            word.className = "w";
            [...part].forEach((ch) => {
              const c = document.createElement("span");
              c.className = "c";
              c.textContent = ch;
              word.appendChild(c);
              chars.push(c);
            });
            frag.appendChild(word);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) walk(child);
      });
    };
    walk(el);
    el.setAttribute("aria-label", el.textContent);
    return chars;
  }

  function splitWords(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w) => `<span class="word">${w.replace(/</g, "&lt;")}</span>`).join(" ");
    return $$(".word", el);
  }

  const escHTML = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  /** Decoder-style text scramble */
  class Scrambler {
    constructor(el) { this.el = el; this.chars = "!<>-_\\/[]{}—=+*^?#01"; this.frame = 0; this.raf = 0; }
    run(to = this.el.dataset.text || this.el.textContent) {
      this.el.dataset.text = to;
      const from = this.el.textContent;
      const len = Math.max(from.length, to.length);
      this.queue = Array.from({ length: len }, (_, i) => {
        const start = Math.floor(Math.random() * 10);
        return { from: from[i] || "", to: to[i] || "", start, end: start + 6 + Math.floor(Math.random() * 10), ch: "" };
      });
      cancelAnimationFrame(this.raf);
      this.frame = 0;
      this.update();
    }
    update() {
      let out = "", done = 0;
      this.queue.forEach((q) => {
        if (this.frame >= q.end) { done++; out += escHTML(q.to); }
        else if (this.frame >= q.start) {
          if (!q.ch || Math.random() < 0.28) q.ch = this.chars[Math.floor(Math.random() * this.chars.length)];
          out += `<span class="scramble-ch">${q.ch}</span>`;
        } else out += escHTML(q.from);
      });
      this.el.innerHTML = out;
      if (done < this.queue.length) { this.frame++; this.raf = requestAnimationFrame(() => this.update()); }
    }
  }

  /* ------------------------------------------------- split title reveals */
  function initSplitTitles(P, animate) {
    if (!animate) return;
    $$(".section-title").forEach((title) => {
      const chars = splitChars(title);
      gsap.from(chars, {
        yPercent: 110, rotateX: -90, opacity: 0,
        transformOrigin: "50% 100%", duration: 1, ease: "expo.out", stagger: 0.025,
        scrollTrigger: { trigger: title, start: "top 85%" },
      });
    });
  }

  /* ---------------------------------------------------------- scramble */
  function initScramble(P) {
    if (P.reduceMotion) return;
    $$("[data-scramble]").forEach((el) => {
      const s = new Scrambler(el);
      el.dataset.text = el.textContent;
      el.addEventListener("mouseenter", () => s.run());
    });
    // Eyebrows decode once when they scroll into view
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        new Scrambler(en.target).run();
        io.unobserve(en.target);
      });
    }, { threshold: 1 });
    $$(".eyebrow").filter((el) => !el.children.length).forEach((el) => io.observe(el));
  }

  /* ------------------------------------------------- rotating hero word */
  function initRotator(P, animate) {
    const el = $("#rotator");
    if (!el) return;
    const words = el.dataset.words.split(",").map((w) => w.trim()).filter(Boolean);
    el.setAttribute("aria-label", words[0]);
    // All words share one grid cell: the slot keeps the width of the longest
    // word (no reflow / jitter) and letters of two words never overlap.
    el.innerHTML = words.map((w, n) =>
      `<span class="rotator__word${n ? "" : " is-active"}" aria-hidden="true">${escHTML(w)}</span>`).join("");
    // Shrink the slot when the longest word is wider than the headline (phones).
    const title = el.closest(".hero__title") || el.parentElement;
    const fit = () => {
      el.style.fontSize = "";
      const avail = title.clientWidth;
      const need = el.getBoundingClientRect().width;
      if (need > avail && avail > 0) {
        el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * (avail / need) * 0.98).toFixed(2) + "px";
      }
    };
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(fit, 120); });
    if (!animate || words.length < 2) return;
    const items = $$(".rotator__word", el);
    gsap.set(items.slice(1), { yPercent: 105, autoAlpha: 0 });
    let i = 0, busy = false;
    const swap = () => {
      if (busy || document.hidden) return;
      busy = true;
      const cur = items[i];
      i = (i + 1) % items.length;
      const next = items[i];
      el.setAttribute("aria-label", words[i]);
      gsap.timeline({ onComplete: () => { busy = false; } })
        .to(cur, { yPercent: -105, autoAlpha: 0, duration: 0.5, ease: "power3.in" })
        .fromTo(next, { yPercent: 105, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.7, ease: "expo.out" }, "-=0.1");
    };
    setTimeout(() => setInterval(swap, 2600), 3200);
  }

  /* ------------------------------------------------ timeline scrubber */
  function initScrubber() {
    const fill = $(".scrubber__fill");
    const head = $(".scrubber__head");
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(1, scrollY / max) : 0;
      fill.style.transform = `scaleX(${p})`;
      head.style.left = `${p * 100}%`;
    };
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    update();
  }

  /* ------------------------- scroll velocity: marquee speed + card skew */
  function initVelocity(P, animate) {
    const track = $(".marquee__track");
    if (!track || !animate) return;
    track.innerHTML += track.innerHTML; // duplicate for a seamless loop
    track.classList.add("is-js");

    let x = 0, dir = 1, last = scrollY, vel = 0;
    // Skew the containers (their cards get re-rendered by filters)
    const skew = gsap.quickTo(["#work-track", "#tpl-grid"].map((s) => $(s)).filter(Boolean), "skewY", { duration: 0.4, ease: "power3.out" });

    gsap.ticker.add(() => {
      const raw = P.lenis ? P.lenis.velocity : scrollY - last;
      last = scrollY;
      vel += (raw - vel) * 0.15;
      if (Math.abs(raw) > 0.3) dir = raw > 0 ? 1 : -1;

      const half = track.scrollWidth / 2;
      x -= (1.1 + Math.min(Math.abs(vel), 40) * 0.35) * dir;
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      track.style.transform = `translate3d(${x}px,0,0) skewX(${gsap.utils.clamp(-12, 12, -vel * 0.4)}deg)`;

      skew(gsap.utils.clamp(-4, 4, vel * -0.12));
    });
  }

  /* --------------------------------------------------------------- about */
  function initAbout(P, animate) {
    const name = P.site.name || "Your Name";
    $("#about-initials").textContent = P.site.initials || name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    if (P.site.portrait) {
      const img = $("#about-photo");
      img.src = P.site.portrait;
      img.alt = `Portrait of ${name}`;
      img.hidden = false;
      $("#about-initials").hidden = true;
    }
    if (P.site.bio) $("#about-statement").textContent = P.site.bio;

    const meters = $("#meters");
    new IntersectionObserver(([en], io) => {
      if (en.isIntersecting) { meters.classList.add("is-on"); io.disconnect(); }
    }, { threshold: 0.4 }).observe(meters);

    if (!animate) return;
    const words = splitWords($("#about-statement"));
    gsap.fromTo(words, { opacity: 0.12 }, {
      opacity: 1, stagger: 0.1, ease: "none",
      scrollTrigger: { trigger: "#about-statement", start: "top 80%", end: "bottom 45%", scrub: true },
    });
    gsap.from(".viewfinder", {
      clipPath: "inset(50% 50% 50% 50%)", duration: 1.4, ease: "expo.inOut",
      scrollTrigger: { trigger: ".about", start: "top 70%" },
    });
  }

  /* --------------------------------------------- before/after grading */
  function initGrading(P, animate) {
    const compare = $("#compare");
    const range = $("#grade-range");
    const g = P.site.grading || {};
    const before = $("#grade-before"), after = $("#grade-after");

    if (g.before && g.after) {
      // Real before/after frames from your own grade: no simulated looks
      before.src = g.before; after.src = g.after;
      compare.classList.add("is-real");
      $("#grade-looks").hidden = true;
    } else {
      const src = g.image || P.projects[0]?.thumbnail || "";
      before.src = src; after.src = src;
    }

    const set = (v) => { compare.style.setProperty("--pos", `${v}%`); range.value = v; };
    range.addEventListener("input", () => set(range.value));

    const labels = { teal: "TEAL & ORANGE", bleach: "BLEACH BYPASS", film: "WARM FILM", noir: "NOIR", cyber: "CYBERPUNK" };
    const looks = $("#grade-looks");
    const pick = (btn) => {
      $$("button", looks).forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
      compare.dataset.look = btn.dataset.look;
      $("#grade-look-label").textContent = `GRADED · ${labels[btn.dataset.look]}`;
    };
    looks.addEventListener("click", (e) => { const b = e.target.closest("[data-look]"); if (b) pick(b); });
    looks.addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
      const btns = $$("button", looks);
      const i = btns.findIndex((b) => b.getAttribute("aria-checked") === "true");
      const next = btns[(i + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length];
      pick(next); next.focus();
    });
    pick($("[data-look='teal']", looks));

    if (!animate) return;
    // Intro sweep when the slider first scrolls into view
    const o = { v: 92 };
    set(92);
    gsap.to(o, {
      v: 50, duration: 1.8, ease: "expo.inOut", onUpdate: () => set(o.v),
      scrollTrigger: { trigger: compare, start: "top 70%", once: true },
    });
  }

  /* ----------------------------------------------- stacking service cards */
  function initStackingCards(P, animate) {
    if (!animate) return;
    const cards = $$(".service");
    cards.forEach((card, i) => {
      const next = cards[i + 1];
      if (!next) return;
      // Dim through an overlay's opacity (cheap) instead of animating a CSS filter
      gsap.to(card, {
        scale: 0.9 + i * 0.015, "--dim": 0.55, ease: "none",
        scrollTrigger: { trigger: next, start: "top bottom", end: "top 30%", scrub: true },
      });
    });
  }

  /* ---------------------------------------------------- featured slider */
  function initSlider(P, animate) {
    const section = $("#featured");
    const stage = $("#feature-stage");
    let items = P.projects.filter((p) => p.featured);
    if (items.length < 2) items = P.projects.slice(0, 4);
    if (!items.length) { section.hidden = true; return; }

    const DURATION = 7; // seconds per slide
    const pad = (n) => String(n).padStart(2, "0");
    $("#feature-total").textContent = pad(items.length);

    stage.innerHTML = items.map((p, i) => `
      <div class="slide${i === 0 ? " is-active" : ""}" aria-hidden="${i !== 0}">
        <div class="slide__media">
          <img src="${P.esc(p.thumbnail)}" alt="" ${i ? 'loading="lazy"' : ""} />
          <video muted loop playsinline preload="none" data-src="${P.esc(p.preview)}"></video>
        </div>
        <div class="slide__shade"></div>
      </div>`).join("");

    $("#feature-bars").innerHTML = items.map((p, i) => `
      <button class="feature__bar" role="tab" aria-selected="${i === 0}" aria-label="Show ${P.esc(p.title)}">
        <span class="feature__bar-label">${pad(i + 1)} ${P.esc(p.category)}</span><i><b></b></i>
      </button>`).join("");

    const slides = $$(".slide", stage);
    const bars = $$(".feature__bar");
    const media = (s) => $(".slide__media", s);
    let index = 0, busy = false, timer = null, inView = false, hovering = false;

    const playVideo = (slide) => {
      const v = $("video", slide);
      if (!v.src) v.src = v.dataset.src;
      v.currentTime = 0;
      v.play().then(() => v.classList.add("is-on")).catch(() => {});
    };
    const stopVideo = (slide) => { const v = $("video", slide); v.pause(); v.classList.remove("is-on"); };

    /* Title: characters roll out, new ones roll in */
    const setText = (item, first = false) => {
      const title = $("#feature-title");
      const cat = $("#feature-cat"), client = $("#feature-client");
      const fill = () => {
        title.textContent = item.title;
        cat.textContent = `${item.category} · ${item.year}`;
        client.textContent = `${item.client} — ${item.role}`;
        if (!animate) return;
        const chars = splitChars(title);
        gsap.from(chars, { yPercent: 115, duration: 0.9, ease: "expo.out", stagger: 0.022 });
        gsap.from([cat, client], { y: 16, opacity: 0, duration: 0.7, ease: "expo.out", stagger: 0.08, delay: 0.15 });
      };
      if (first || !animate) return fill();
      gsap.to($$(".c", title), { yPercent: -115, duration: 0.45, ease: "power3.in", stagger: 0.012 });
      gsap.to([cat, client], { y: -12, opacity: 0, duration: 0.35, ease: "power2.in", onComplete: () => { gsap.set([cat, client], { y: 0, opacity: 1 }); fill(); } });
    };

    const setCounter = (n, dir) => {
      const num = $("#feature-num");
      if (!animate) { num.textContent = pad(n + 1); return; }
      gsap.to(num, {
        yPercent: -100 * dir, duration: 0.35, ease: "power3.in",
        onComplete: () => { num.textContent = pad(n + 1); gsap.fromTo(num, { yPercent: 100 * dir }, { yPercent: 0, duration: 0.6, ease: "expo.out" }); },
      });
    };

    /* Autoplay progress on the active bar */
    const startTimer = () => {
      timer?.kill();
      bars.forEach((b, i) => {
        b.setAttribute("aria-selected", String(i === index));
        $("b", b).style.transform = `scaleX(${i < index ? 1 : 0})`;
      });
      if (!animate) return;
      timer = gsap.fromTo($("b", bars[index]), { scaleX: 0 }, { scaleX: 1, duration: DURATION, ease: "none", onComplete: () => go(index + 1, 1) });
      if (!inView || hovering || document.hidden) timer.pause();
    };
    const syncTimer = () => { if (!timer) return; (inView && !hovering && !document.hidden) ? timer.resume() : timer.pause(); };

    function go(n, dir) {
      n = (n + items.length) % items.length;
      if (busy || n === index) return;
      dir = dir ?? (n > index ? 1 : -1);
      const cur = slides[index], next = slides[n];
      busy = true;
      playVideo(next);
      setText(items[n]);
      setCounter(n, dir);
      cur.setAttribute("aria-hidden", "true");
      next.setAttribute("aria-hidden", "false");
      index = n;
      startTimer();

      if (!animate) {
        cur.classList.remove("is-active"); next.classList.add("is-active");
        stopVideo(cur); busy = false; return;
      }

      const wipe = $(".feature__wipe");
      gsap.set(next, { zIndex: 2, visibility: "visible", clipPath: dir > 0 ? "inset(0% 0% 0% 100%)" : "inset(0% 100% 0% 0%)" });
      gsap.set(cur, { zIndex: 1 });
      gsap.timeline({
        defaults: { duration: 1.35, ease: "expo.inOut" },
        onComplete: () => {
          cur.classList.remove("is-active");
          gsap.set(cur, { visibility: "hidden", zIndex: 0 });
          gsap.set(media(cur), { clearProps: "transform" });
          gsap.set($(".slide__shade", cur), { "--fade": 0 });
          next.classList.add("is-active");
          stopVideo(cur);
          busy = false;
        },
      })
        .to(next, { clipPath: "inset(0% 0% 0% 0%)" }, 0)
        .fromTo(media(next), { scale: 1.35, xPercent: dir * 22 }, { scale: 1, xPercent: 0 }, 0)
        .to(media(cur), { scale: 1.12, xPercent: -dir * 18 }, 0)
        .fromTo($(".slide__shade", cur), { "--fade": 0 }, { "--fade": 0.75 }, 0)
        .fromTo(wipe, { left: dir > 0 ? "100%" : "0%", opacity: 1 }, { left: dir > 0 ? "0%" : "100%" }, 0)
        .to(wipe, { opacity: 0, duration: 0.3 }, 1.1);
    }

    // Init
    setText(items[0], true);
    playVideo(slides[0]);
    startTimer();

    $("#feature-next").addEventListener("click", () => go(index + 1, 1));
    $("#feature-prev").addEventListener("click", () => go(index - 1, -1));
    $("#feature-open").addEventListener("click", () => P.openModal(items[index], "project"));
    bars.forEach((b, i) => b.addEventListener("click", () => go(i)));

    // Pause when hovering the text, off-screen, or in a hidden tab
    $(".feature__text").addEventListener("mouseenter", () => { hovering = true; syncTimer(); });
    $(".feature__text").addEventListener("mouseleave", () => { hovering = false; syncTimer(); });
    new IntersectionObserver(([en]) => {
      inView = en.isIntersecting;
      syncTimer();
      const v = $("video", slides[index]);
      inView ? v.play().catch(() => {}) : v.pause();
    }, { threshold: 0.35 }).observe(section);
    document.addEventListener("visibilitychange", syncTimer);

    // Drag / swipe
    let startX = null;
    stage.addEventListener("pointerdown", (e) => { startX = e.clientX; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener("pointermove", (e) => {
      if (startX === null || busy || !animate) return;
      gsap.set(media(slides[index]), { x: (e.clientX - startX) * 0.25 });
    });
    const end = (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (animate) gsap.to(media(slides[index]), { x: 0, duration: 0.8, ease: "elastic.out(1, .5)" });
      if (Math.abs(dx) > 60) go(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);

    // Keyboard
    addEventListener("keydown", (e) => {
      if (!inView || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (!$("#modal").hidden || !$("#cmdk").hidden) return;
      if (e.key === "ArrowRight") go(index + 1, 1);
      if (e.key === "ArrowLeft") go(index - 1, -1);
    });
  }

  /* --------------------------------------------- command palette (⌘K) */
  function initCommandPalette(P, animate) {
    const root = $("#cmdk");
    const input = $("#cmdk-input");
    const list = $("#cmdk-list");
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
    if (isMac) $(".nav__cmdk kbd").textContent = "⌘";

    const sections = [
      ["Featured", "#featured", "▶"], ["Showreel", "#reel", "◉"], ["About", "#about", "☺"],
      ["Selected work", "#work", "▦"], ["Color grading", "#grading", "◐"], ["Templates", "#templates", "▤"],
      ["Services", "#services", "✦"], ["Process", "#process", "↻"], ["Testimonials", ".testimonials", "❝"], ["Contact", "#contact", "✉"],
    ];
    const commands = [
      ...sections.map(([label, target, icon]) => ({ group: "Go to", label, icon, run: () => P.scrollTo(target) })),
      ...P.projects.map((p) => ({ group: "Projects", label: p.title, hint: p.category, icon: "▶", run: () => P.openModal(p, "project") })),
      ...P.templates.map((t) => ({ group: "Templates", label: t.title, hint: `${(t.software || []).join(", ")} · ${t.price || "Free"}`, icon: "▤", run: () => P.openModal(t, "template") })),
      { group: "Actions", label: "Copy email address", icon: "⧉", hint: P.site.email, run: () => navigator.clipboard?.writeText(P.site.email || "") },
      { group: "Actions", label: "Back to top", icon: "↑", run: () => P.scrollTo("#top") },
    ];

    let results = [], active = 0, lastFocus = null;

    /* Fuzzy match: every query char must appear in order; tighter matches score higher */
    const score = (text, q) => {
      text = text.toLowerCase();
      if (!q) return 1;
      const direct = text.indexOf(q);
      if (direct > -1) return 100 - direct;
      let ti = 0, gaps = 0;
      for (const ch of q) {
        const found = text.indexOf(ch, ti);
        if (found < 0) return 0;
        gaps += found - ti;
        ti = found + 1;
      }
      return Math.max(1, 50 - gaps);
    };

    const render = () => {
      const q = input.value.trim().toLowerCase();
      results = commands
        .map((c) => ({ c, s: Math.max(score(c.label, q), score(`${c.group} ${c.hint || ""}`, q) * 0.5) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => (q ? b.s - a.s : 0))
        .map((r) => r.c)
        .slice(0, 40);
      active = Math.min(active, Math.max(0, results.length - 1));

      let group = "";
      list.innerHTML = results.length ? results.map((c, i) => {
        const head = c.group !== group ? `<li class="cmdk__group" role="presentation">${P.esc((group = c.group))}</li>` : "";
        return `${head}<li class="cmdk__item${i === active ? " is-active" : ""}" role="option" id="cmdk-${i}" aria-selected="${i === active}" data-i="${i}">
          <span class="cmdk__icon">${c.icon}</span><span class="cmdk__label">${P.esc(c.label)}</span>
          ${c.hint ? `<span class="cmdk__hint">${P.esc(c.hint)}</span>` : ""}</li>`;
      }).join("") : `<li class="cmdk__empty">No results for “${P.esc(input.value)}”</li>`;
      input.setAttribute("aria-activedescendant", results.length ? `cmdk-${active}` : "");
      $(".cmdk__item.is-active", list)?.scrollIntoView({ block: "nearest" });
    };

    const open = () => {
      if (!root.hidden) return;
      lastFocus = document.activeElement;
      root.hidden = false;
      input.value = "";
      active = 0;
      render();
      input.focus();
      P.lenis?.stop();
      document.body.classList.add("modal-open");
      if (animate) gsap.fromTo(".cmdk__panel", { y: -20, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.35, ease: "expo.out" });
    };
    const close = () => {
      if (root.hidden) return;
      root.hidden = true;
      P.lenis?.start();
      if ($("#modal").hidden) document.body.classList.remove("modal-open");
      lastFocus?.focus?.();
    };
    const exec = (i) => {
      const c = results[i];
      if (!c) return;
      close();
      setTimeout(c.run, 60);
    };

    $("#cmdk-open").addEventListener("click", open);
    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-cmdk-close]")) return close();
      const item = e.target.closest(".cmdk__item");
      if (item) exec(+item.dataset.i);
    });
    list.addEventListener("mousemove", (e) => {
      const item = e.target.closest(".cmdk__item");
      if (!item || +item.dataset.i === active) return;
      active = +item.dataset.i;
      $$(".cmdk__item", list).forEach((el) => {
        const on = +el.dataset.i === active;
        el.classList.toggle("is-active", on);
        el.setAttribute("aria-selected", String(on));
      });
    });
    input.addEventListener("input", () => { active = 0; render(); });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); active = (active + 1) % Math.max(1, results.length); render(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); active = (active - 1 + results.length) % Math.max(1, results.length); render(); }
      else if (e.key === "Enter") { e.preventDefault(); exec(active); }
      else if (e.key === "Tab") e.preventDefault(); // keep focus in the palette
    });

    addEventListener("keydown", (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); root.hidden ? open() : close(); }
      else if (e.key === "/" && !typing && root.hidden && $("#modal").hidden) { e.preventDefault(); open(); }
      else if (e.key === "Escape") close();
    });
  }

  // main.js may already be ready (data embedded in data/data.js loads instantly), so don't miss the event.
  // Called last so every class/const above is initialised first.
  start(window.Portfolio);
})();
