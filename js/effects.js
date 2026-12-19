// One bounded animation loop: snow, cursor parallax and card tilt.
// Paused when hidden, idle when disabled. No network or tracking.
export function initEffects() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const canvas = document.createElement("canvas");
  canvas.className = "snow-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  const aura = document.createElement("div");
  aura.className = "cursor-aura";
  aura.setAttribute("aria-hidden", "true");
  const progress = document.createElement("div");
  progress.className = "scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  const toggle = document.createElement("button");
  toggle.className = "effects-toggle";
  toggle.type = "button";
  toggle.innerHTML = '<span aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4M4 14l4 1-1 4m13-9-4-1 1-4"/></svg></span><span>Эффекты</span>';
  document.body.append(canvas, aura, progress, toggle);

  let preference = true;
  try { preference = localStorage.getItem("vexo:effects") !== "off"; } catch { /* Optional preference storage. */ }
  let enabled = false;
  let raf = 0;
  let width = innerWidth, height = innerHeight;
  let snow = [];
  let last = 0;
  const pointer = { x: -500, y: -500, nx: 0, ny: 0 };
  let px = 0, py = 0;
  let hovered = null;
  let hoverRect = null;
  const hero = document.querySelector(".hero-art");
  let heroVisible = true;
  let revealObserver;

  function resize() {
    width = innerWidth;
    height = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = width < 640 ? 27 : 65;
    snow = Array.from({ length: count }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      radius: .6 + Math.random() * 1.5,
      speed: 10 + Math.random() * 25,
      drift: Math.random() * Math.PI * 2,
      opacity: .13 + Math.random() * .35
    }));
    updateProgress();
  }
  function updateProgress() {
    const total = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${total > 0 ? scrollY / total : 0})`;
    if (hovered) hoverRect = hovered.getBoundingClientRect();
  }
  function resetTilt() {
    if (hovered) hovered.style.transform = "";
    hovered = null;
    hoverRect = null;
  }
  function tick(time) {
    raf = 0;
    if (!enabled || document.hidden) return;
    // Snow runs at 30 fps. Avoid unbounded work on high-refresh displays.
    const elapsed = time - last;
    if (elapsed < 1000 / 30) { raf = requestAnimationFrame(tick); return; }
    const delta = Math.min(elapsed / 1000, .05);
    last = time;
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      for (const flake of snow) {
        flake.y += flake.speed * delta;
        flake.x += (Math.sin(time / 3000 + flake.drift) * 7 + pointer.nx * 9) * delta;
        if (flake.y > height + 5) { flake.y = -5; flake.x = Math.random() * width; }
        if (flake.x < -5) flake.x = width + 5;
        if (flake.x > width + 5) flake.x = -5;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(222,210,244,${flake.opacity})`;
        ctx.fill();
      }
    }
    if (hero && heroVisible) {
      const targetX = finePointer.matches ? pointer.nx * 15 : 0;
      const targetY = finePointer.matches ? pointer.ny * 10 : 0;
      px += (targetX - px) * .09;
      py += (targetY - py) * .09;
      hero.style.setProperty("--px", `${px.toFixed(2)}px`);
      hero.style.setProperty("--py", `${(py + Math.sin(time / 1900) * 7).toFixed(2)}px`);
      hero.style.setProperty("--pr", `${(px / 18).toFixed(2)}deg`);
    }
    if (hovered && hoverRect && finePointer.matches) {
      const x = Math.max(-1, Math.min(1, (pointer.x - hoverRect.left) / hoverRect.width * 2 - 1));
      const y = Math.max(-1, Math.min(1, (pointer.y - hoverRect.top) / hoverRect.height * 2 - 1));
      hovered.style.transform = `perspective(1000px) rotateX(${-y * 2.5}deg) rotateY(${x * 3}deg) translateY(-3px)`;
    }
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (enabled && !document.hidden && !raf) { last = 0; raf = requestAnimationFrame(tick); }
  }
  function apply() {
    enabled = preference && !reduced.matches;
    document.body.classList.toggle("effects-off", !enabled);
    canvas.hidden = !enabled;
    aura.hidden = !enabled || !finePointer.matches;
    progress.hidden = !enabled;
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.setAttribute("aria-label", reduced.matches ? "Анимации отключены настройкой уменьшения движения" : enabled ? "Выключить анимации и снег" : "Включить анимации и снег");
    toggle.lastElementChild.textContent = enabled ? "Эффекты вкл." : "Эффекты выкл.";
    toggle.disabled = reduced.matches;
    if (!enabled) {
      cancelAnimationFrame(raf);
      raf = 0;
      resetTilt();
      revealObserver?.disconnect();
      document.querySelectorAll(".reveal-ready").forEach((node) => node.classList.add("is-visible"));
    } else start();
  }
  toggle.addEventListener("click", () => {
    preference = !preference;
    try { localStorage.setItem("vexo:effects", preference ? "on" : "off"); } catch { /* Optional preference storage. */ }
    apply();
  });
  reduced.addEventListener("change", apply);
  finePointer.addEventListener("change", apply);
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("scroll", updateProgress, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else start();
  });
  window.addEventListener("pointermove", (event) => {
    if (!enabled || !finePointer.matches || event.pointerType === "touch") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.nx = event.clientX / width * 2 - 1;
    pointer.ny = event.clientY / height * 2 - 1;
    aura.style.setProperty("--cursor-x", `${pointer.x}px`);
    aura.style.setProperty("--cursor-y", `${pointer.y}px`);
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => {
    pointer.nx = pointer.ny = 0;
    aura.style.setProperty("--cursor-x", "-500px");
    resetTilt();
  });
  document.querySelectorAll(".mode-card,.rank-card,.wiki-teaser").forEach((card) => {
    card.addEventListener("pointerenter", () => {
      if (!enabled || !finePointer.matches) return;
      hovered = card;
      hoverRect = card.getBoundingClientRect();
    });
    card.addEventListener("pointerleave", resetTilt);
  });
  if ("IntersectionObserver" in window) {
    if (hero) new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; }).observe(hero);
    if (preference && !reduced.matches) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: .08 });
      document.querySelectorAll(".section-heading,.mode-card,.feature,.step,.promo-banner,.community-copy,.wiki-teaser,.rank-card,.contact-card,.join-banner").forEach((node, i) => {
        node.classList.add("reveal-ready");
        node.style.setProperty("--reveal-delay", `${i % 3 * 65}ms`);
        revealObserver.observe(node);
      });
    }
  }
  resize();
  apply();
}
