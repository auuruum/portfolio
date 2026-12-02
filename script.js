(() => {
  "use strict";

  function initializeHome({ signal, onCleanup }) {
    const root = document.documentElement;
    const body = document.body;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const $ = (selector) => document.querySelector(selector);
    const $$ = (selector) => [...document.querySelectorAll(selector)];
    const on = (target, type, handler, options = {}) => target?.addEventListener(type, handler, { signal, ...options });
    const timers = [];
    const frames = new Set();
    const observers = [];
    onCleanup(() => {
      timers.forEach((id) => { clearInterval(id); clearTimeout(id); });
      frames.forEach((id) => cancelAnimationFrame(id));
      observers.forEach((observer) => observer.disconnect());
      root.classList.remove("has-cursor");
      window.CosmicScene?.pulse?.(false);
    });
    const raf = (fn) => {
      const id = requestAnimationFrame((now) => { frames.delete(id); fn(now); });
      frames.add(id);
      return id;
    };
    const observe = (elements, callback, options) => {
      const observer = new IntersectionObserver((entries) => entries.forEach((entry) => callback(entry, observer)), options);
      elements.forEach((element) => observer.observe(element));
      observers.push(observer);
      return observer;
    };

    /* ---------- intro: 00 → 79, then the curtain lifts ---------- */
    const intro = $("#intro");
    $$(".wm-l").forEach((letter, index) => letter.style.setProperty("--i", index));
    let isReady = false;
    function ready() {
      if (isReady) return;
      isReady = true;
      intro?.classList.add("done");
      // Wait a beat so the wordmark transition starts from its hidden state.
      timers.push(setTimeout(() => body.classList.add("is-ready"), 60));
    }
    if (!intro || root.classList.contains("intro-seen") || reduced) {
      ready();
    } else {
      const number = $("#intro-number");
      const bar = $("#intro-bar");
      const word = $("#intro-word");
      const words = ["Melting", "Casting", "Polishing"];
      const started = performance.now();
      const duration = 1700;
      const tick = (now) => {
        const progress = Math.min((now - started) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        number.textContent = String(Math.round(eased * 79)).padStart(2, "0");
        bar.style.transform = `scaleX(${eased})`;
        word.textContent = words[Math.min(words.length - 1, Math.floor(progress * words.length))];
        if (progress < 1) raf(tick);
      };
      raf(tick);
      // Timer-driven, so the intro can never get stuck (e.g. rAF paused in a background tab).
      timers.push(setTimeout(ready, duration + 280));
    }

    /* ---------- custom cursor ---------- */
    const cursor = $("#cursor");
    if (cursor && finePointer && !reduced) {
      root.classList.add("has-cursor");
      const dot = cursor.querySelector(".cursor-dot");
      const ring = cursor.querySelector(".cursor-ring");
      const label = $("#cursor-label");
      const pos = { x: -100, y: -100, rx: -100, ry: -100 };
      let moving = false;
      const follow = () => {
        pos.rx += (pos.x - pos.rx) * 0.2;
        pos.ry += (pos.y - pos.ry) * 0.2;
        ring.style.setProperty("--x", `${pos.rx}px`);
        ring.style.setProperty("--y", `${pos.ry}px`);
        if (Math.abs(pos.x - pos.rx) + Math.abs(pos.y - pos.ry) > 0.2) raf(follow);
        else moving = false;
      };
      on(window, "pointermove", (event) => {
        pos.x = event.clientX;
        pos.y = event.clientY;
        dot.style.setProperty("--x", `${pos.x}px`);
        dot.style.setProperty("--y", `${pos.y}px`);
        if (!moving) { moving = true; raf(follow); }
      }, { passive: true });
      on(document, "pointerover", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const labelled = target?.closest("[data-cursor]");
        const interactive = target?.closest("a, button, [role='button']");
        cursor.classList.toggle("is-label", Boolean(labelled));
        cursor.classList.toggle("is-hover", Boolean(interactive) && !labelled);
        if (labelled) label.textContent = labelled.dataset.cursor;
      });
      on(document, "pointerdown", () => cursor.classList.add("is-down"));
      on(document, "pointerup", () => cursor.classList.remove("is-down"));
      on(document.documentElement, "pointerleave", () => {
        dot.style.setProperty("--x", "-100px");
        ring.style.setProperty("--x", "-100px");
        pos.x = pos.rx = -100;
      });
    }

    /* ---------- header: shade, hide on scroll down, active section ---------- */
    const header = $("#site-header");
    let lastY = scrollY;
    const onHeaderScroll = () => {
      const y = scrollY;
      header.classList.toggle("scrolled", y > 60);
      header.classList.toggle("hidden", y > 500 && y > lastY + 4);
      if (y < lastY - 4 || y <= 500) header.classList.remove("hidden");
      lastY = y;
    };
    on(window, "scroll", onHeaderScroll, { passive: true });
    onHeaderScroll();
    const navLinks = $$(".nav a[href^='#']");
    const sections = navLinks.map((link) => document.getElementById(link.hash.slice(1))).filter(Boolean);
    const visible = new Map();
    observe(sections, (entry) => {
      visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
      let best = null;
      let ratio = 0;
      for (const [id, value] of visible) if (value > ratio) { best = id; ratio = value; }
      navLinks.forEach((link) => link.classList.toggle("active", link.hash === `#${best}`));
    }, { threshold: [0, 0.15, 0.3, 0.5], rootMargin: "-20% 0px -40% 0px" });

    /* ---------- role word + Vilnius clock ---------- */
    const roleWord = $("#role-word");
    const roles = ["builder", "modder", "hardware tinkerer", "toolsmith", "Rustacean"];
    let roleIndex = 0;
    if (roleWord && !reduced) {
      timers.push(setInterval(() => {
        roleIndex = (roleIndex + 1) % roles.length;
        roleWord.textContent = roles[roleIndex];
        roleWord.animate(
          [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
          { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" },
        );
      }, 2400));
    }
    const clockFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vilnius", hour: "2-digit", minute: "2-digit" });
    const clocks = ["#local-time", "#footer-time", "#wx-clock"].map($).filter(Boolean);
    const updateClock = () => { const time = clockFormat.format(new Date()); clocks.forEach((el) => { el.textContent = time; }); };
    updateClock();
    timers.push(setInterval(updateClock, 15000));

    /* ---------- scroll reveals ---------- */
    const revealTargets = $$([
      ".section-head", ".chapter-head", ".manifesto .label", ".stat", ".index-list li",
      ".platform", ".bcard", ".node", ".broadcast", ".lcd", ".wlink", ".legend",
      ".contact-lede", ".mega-cta", ".contact-rows", ".socials", ".footer-row",
    ].join(","));
    if (!reduced) {
      revealTargets.forEach((element) => { element.style.opacity = "0"; });
      observe(revealTargets, (entry, observer) => {
        if (!entry.isIntersecting) return;
        const element = entry.target;
        observer.unobserve(element);
        const siblings = [...element.parentElement.children].filter((child) => revealTargets.includes(child));
        const delay = Math.max(0, siblings.indexOf(element)) * 90;
        element.style.opacity = "";
        // `translate` composes with the cards' own hover/tilt transforms instead of overriding them.
        element.animate(
          [{ opacity: 0, translate: "0 32px" }, { opacity: 1, translate: "0 0" }],
          { duration: 1000, delay, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" },
        );
      }, { rootMargin: "0px 0px -8% 0px" });
    }
    observe($$(".bcard-bot, .contact"), (entry, observer) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("in");
      observer.unobserve(entry.target);
    }, { threshold: 0.3 });

    /* ---------- manifesto: words light up as you read ---------- */
    const manifesto = $("[data-words]");
    if (manifesto) {
      const highlight = new Set(["problem", "ship", "needed", "live"]);
      const text = manifesto.textContent.trim().replace(/\s+/g, " ");
      manifesto.textContent = "";
      const words = text.split(" ").map((word, index, all) => {
        const span = document.createElement("span");
        span.className = "w";
        span.textContent = word;
        if (highlight.has(word.toLowerCase().replace(/[^a-z]/g, ""))) span.classList.add("hl");
        manifesto.append(span, index < all.length - 1 ? " " : "");
        return span;
      });
      const paint = () => {
        const rect = manifesto.getBoundingClientRect();
        const progress = Math.min(1, Math.max(0, (innerHeight * 0.85 - rect.top) / (rect.height + innerHeight * 0.35)));
        const lit = Math.round(progress * words.length);
        words.forEach((word, index) => word.classList.toggle("on", index < lit));
      };
      on(window, "scroll", () => raf(paint), { passive: true });
      paint();
    }

    /* ---------- counters + live download stats ---------- */
    const countUp = (element, target, suffix = "") => {
      if (reduced) { element.textContent = `${target}${suffix}`; return; }
      const started = performance.now();
      const decimals = String(target).includes(".") ? String(target).split(".")[1].length : 0;
      const step = (now) => {
        const progress = Math.min((now - started) / 1400, 1);
        const value = target * (1 - Math.pow(1 - progress, 4));
        element.textContent = `${value.toFixed(decimals)}${suffix}`;
        if (progress < 1) raf(step);
      };
      raf(step);
    };
    const parseCount = (value) => {
      const match = String(value).trim().match(/^([\d.,]+)\s*([a-zA-Z+]*)$/);
      return match ? { number: parseFloat(match[1].replace(/,/g, "")), suffix: match[2] } : null;
    };
    const counted = new WeakSet();
    const counterObserver = observe($$("[data-count]"), (entry) => {
      const element = entry.target;
      if (!entry.isIntersecting || counted.has(element)) return;
      const parsed = parseCount(element.dataset.count || element.textContent);
      if (!parsed) return; // stats not loaded yet — retried when they arrive
      counted.add(element);
      counterObserver.unobserve(element);
      countUp(element, parsed.number, parsed.suffix);
    }, { threshold: 0.6 });
    for (const [selector, url] of [
      ["#total-downloads", "https://aurumoracle.duckdns.org/api/downloads"],
      ["#modrinth-downloads", "https://aurumoracle.duckdns.org/api/modrinth/"],
      ["#curseforge-downloads", "https://aurumoracle.duckdns.org/api/curseforge/"],
    ]) {
      const target = $(selector);
      if (!target) continue;
      fetch(url, { signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!data?.downloads) return;
          target.dataset.count = data.downloads;
          target.textContent = data.downloads;
          // Re-observe so the number counts up when it scrolls into view.
          counterObserver.unobserve(target);
          counterObserver.observe(target);
        })
        .catch(() => { /* The dash stays when the stats API is unreachable. */ });
    }

    /* ---------- index: floating preview that follows the pointer ---------- */
    const preview = $("#index-preview");
    const previewInner = preview?.querySelector(".ip-inner");
    if (preview && finePointer) {
      const p = { x: 0, y: 0, tx: 0, ty: 0, rot: 0 };
      let active = false;
      const move = () => {
        const dx = p.tx - p.x;
        p.x += dx * 0.16;
        p.y += (p.ty - p.y) * 0.16;
        p.rot += (Math.max(-12, Math.min(12, dx * 0.12)) - p.rot) * 0.2;
        preview.style.setProperty("--px", `${p.x}px`);
        preview.style.setProperty("--py", `${p.y}px`);
        preview.style.setProperty("--rot", `${p.rot}deg`);
        if (active || Math.abs(dx) > 0.5) raf(move);
      };
      for (const link of $$(".index-list a[data-preview]")) {
        on(link, "pointerenter", (event) => {
          const source = link.dataset.preview;
          previewInner.className = "ip-inner";
          previewInner.style.backgroundImage = "";
          if (source.includes("/")) previewInner.style.backgroundImage = `url("${source}")`;
          else previewInner.classList.add(source);
          if (!active) { p.x = p.tx = event.clientX; p.y = p.ty = event.clientY; }
          active = true;
          preview.classList.add("on");
          raf(move);
        });
        on(link, "pointermove", (event) => { p.tx = event.clientX; p.ty = event.clientY; });
        on(link, "pointerleave", () => { active = false; preview.classList.remove("on"); });
      }
    }

    /* ---------- tilt cards + magnetic buttons ---------- */
    if (finePointer && !reduced) {
      for (const card of $$(".tilt")) {
        on(card, "pointermove", (event) => {
          const rect = card.getBoundingClientRect();
          const x = (event.clientX - rect.left) / rect.width;
          const y = (event.clientY - rect.top) / rect.height;
          card.classList.add("tilting");
          card.style.setProperty("--ry", `${(x - 0.5) * 8}deg`);
          card.style.setProperty("--rx", `${(0.5 - y) * 8}deg`);
          card.style.setProperty("--mx", `${x * 100}%`);
          card.style.setProperty("--my", `${y * 100}%`);
        });
        on(card, "pointerleave", () => {
          card.classList.remove("tilting");
          card.style.setProperty("--rx", "0deg");
          card.style.setProperty("--ry", "0deg");
        });
      }
      for (const button of $$(".magnetic")) {
        on(button, "pointermove", (event) => {
          const rect = button.getBoundingClientRect();
          const x = event.clientX - rect.left - rect.width / 2;
          const y = event.clientY - rect.top - rect.height / 2;
          button.style.translate = `${x * 0.25}px ${y * 0.35}px`;
        });
        on(button, "pointerleave", () => {
          button.animate([{ translate: button.style.translate || "0 0" }, { translate: "0 0" }], { duration: 500, easing: "cubic-bezier(.16,1,.3,1)" });
          button.style.translate = "";
        });
      }
    }
    for (const cta of $$(".btn-gold, .mega-cta, .nav-cta")) {
      on(cta, "pointerenter", () => window.CosmicScene?.pulse?.(true));
      on(cta, "pointerleave", () => window.CosmicScene?.pulse?.(false));
    }

    /* ---------- reel: vertical scroll drives a horizontal gallery ---------- */
    const reel = $("#reel");
    const track = $("#reel-track");
    const reelBar = $("#reel-bar");
    const reelCurrent = $("#reel-current");
    const shots = track ? [...track.children] : [];
    const pinned = matchMedia("(min-width: 861px)");
    const paintReel = () => {
      if (!reel || !track) return;
      if (!pinned.matches || reduced) { track.style.transform = ""; return; }
      const rect = reel.getBoundingClientRect();
      const distance = reel.offsetHeight - innerHeight;
      const progress = Math.min(1, Math.max(0, -rect.top / Math.max(distance, 1)));
      const overflow = Math.max(0, track.scrollWidth - innerWidth);
      track.style.transform = `translate3d(${-progress * overflow}px, 0, 0)`;
      reelBar.style.transform = `scaleX(${progress})`;
      const centre = innerWidth / 2;
      let closest = 0;
      let best = Infinity;
      shots.forEach((shot, index) => {
        const box = shot.getBoundingClientRect();
        const gap = Math.abs(box.left + box.width / 2 - centre);
        if (gap < best) { best = gap; closest = index; }
      });
      reelCurrent.textContent = String(closest + 1).padStart(2, "0");
    };
    if (track && !pinned.matches) {
      on(track, "scroll", () => {
        const index = Math.round(track.scrollLeft / Math.max(1, track.scrollWidth - track.clientWidth) * (shots.length - 1));
        reelCurrent.textContent = String(index + 1).padStart(2, "0");
      }, { passive: true });
    }
    let reelQueued = false;
    const queueReel = () => { if (!reelQueued) { reelQueued = true; raf(() => { reelQueued = false; paintReel(); }); } };
    on(window, "scroll", queueReel, { passive: true });
    on(window, "resize", queueReel, { passive: true });
    on(pinned, "change", queueReel);
    paintReel();

    /* ---------- periodic table legend ---------- */
    const table = $("#periodic");
    const legend = $$(".legend button");
    let pinnedGroup = null;
    const showGroup = (group) => {
      table.classList.toggle("filtering", Boolean(group));
      $$("#periodic .el:not(.el-self)").forEach((el) => el.classList.toggle("match", el.dataset.group === group));
    };
    for (const button of legend) {
      button.setAttribute("aria-pressed", "false");
      on(button, "click", () => {
        pinnedGroup = pinnedGroup === button.dataset.group ? null : button.dataset.group;
        legend.forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.group === pinnedGroup)));
        showGroup(pinnedGroup);
      });
      on(button, "pointerenter", () => showGroup(button.dataset.group));
      on(button, "pointerleave", () => showGroup(pinnedGroup));
    }

    /* ---------- weather LCD (Open-Meteo, Vilnius) ---------- */
    const wx = { temp: $("#wx-temp"), hum: $("#wx-hum"), wind: $("#wx-wind"), press: $("#wx-press"), status: $("#wx-status") };
    const loadWeather = () => {
      if (!wx.temp) return;
      const url = "https://api.open-meteo.com/v1/forecast?latitude=54.687&longitude=25.279"
        + "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure&wind_speed_unit=ms";
      fetch(url, { signal })
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then(({ current }) => {
          wx.temp.textContent = current.temperature_2m.toFixed(1);
          wx.hum.textContent = Math.round(current.relative_humidity_2m);
          wx.wind.textContent = current.wind_speed_10m.toFixed(1);
          wx.press.textContent = Math.round(current.surface_pressure);
          wx.status.textContent = "LIVE ●";
        })
        .catch(() => { if (!signal.aborted) wx.status.textContent = "OFFLINE"; });
    };
    loadWeather();
    timers.push(setInterval(loadWeather, 10 * 60 * 1000));

    /* ---------- copy contact details ---------- */
    const copyStatus = $("#copy-status");
    let copyReset;
    for (const [selector, value, copied, fallback] of [
      ["#copy-email", "aurimasdovgialo@gmail.com", "Email copied", "Select the email above to copy it"],
      ["#copy-discord", "auuruum", "Discord username copied", "Discord: auuruum — select and copy this username"],
    ]) {
      const button = $(selector);
      on(button, "click", async () => {
        clearTimeout(copyReset);
        try {
          await navigator.clipboard.writeText(value);
          copyStatus.textContent = copied;
          const hint = button.querySelector("i");
          if (hint) { hint.textContent = "Copied ✓"; timers.push(setTimeout(() => { hint.textContent = "Copy"; }, 2400)); }
          copyReset = setTimeout(() => { copyStatus.textContent = ""; }, 2400);
          timers.push(copyReset);
        } catch {
          copyStatus.textContent = fallback;
        }
      });
    }

    /* ---------- screenshot lightbox ---------- */
    const lightbox = $("#lightbox");
    const lightboxImage = $("#lightbox-image");
    const lightboxCaption = $("#lightbox-caption");
    const lightboxCounter = $("#lightbox-counter");
    const lightboxItems = $$("[data-lightbox='bebraland']");
    let lightboxIndex = 0;
    function showLightbox(index) {
      if (!lightbox || !lightboxItems.length) return;
      lightboxIndex = (index + lightboxItems.length) % lightboxItems.length;
      const item = lightboxItems[lightboxIndex];
      const image = item.querySelector("img");
      lightboxImage.src = image.getAttribute("src");
      lightboxImage.alt = image.alt;
      lightboxCaption.textContent = item.querySelector(".shot-cap")?.textContent || image.alt;
      lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxItems.length}`;
      if (!lightbox.open) {
        if (typeof lightbox.showModal === "function") lightbox.showModal();
        else lightbox.setAttribute("open", "");
      }
      $("#lightbox-close")?.focus();
    }
    lightboxItems.forEach((item, index) => on(item, "click", (event) => { event.preventDefault(); showLightbox(index); }));
    on($("#lightbox-close"), "click", () => lightbox.close());
    on($("#lightbox-prev"), "click", () => showLightbox(lightboxIndex - 1));
    on($("#lightbox-next"), "click", () => showLightbox(lightboxIndex + 1));
    on(lightbox, "click", (event) => { if (event.target === lightbox) lightbox.close(); });
    on(document, "keydown", (event) => {
      if (!lightbox?.open) return;
      if (event.key === "ArrowLeft") showLightbox(lightboxIndex - 1);
      if (event.key === "ArrowRight") showLightbox(lightboxIndex + 1);
    });
  }

  if (window.PortfolioTransitions) window.PortfolioTransitions.register("home", initializeHome);
  else initializeHome({ signal: new AbortController().signal, onCleanup() {} });
})();
