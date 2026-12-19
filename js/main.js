import config from "./config.js";
import { initEffects } from "./effects.js";

const $ = (selector) => document.querySelector(selector);
let toastTimer;
function toast(message) {
  const node = $(".toast");
  clearTimeout(toastTimer);
  node.textContent = message;
  node.classList.add("visible");
  toastTimer = setTimeout(() => node.classList.remove("visible"), 3200);
}

const originalButtons = new WeakMap();
const buttonTimers = new WeakMap();
async function copyText(value, button, message) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(value);
    toast(message);
    if (!originalButtons.has(button)) originalButtons.set(button, { html: button.innerHTML, width: button.style.minWidth, height: button.style.minHeight });
    const bounds = button.getBoundingClientRect();
    button.style.minWidth = `${bounds.width}px`;
    button.style.minHeight = `${bounds.height}px`;
    clearTimeout(buttonTimers.get(button));
    button.classList.add("copied");
    if (button.hasAttribute("aria-label")) {
      const glyph = button.querySelector(".icon");
      if (glyph) glyph.outerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
    } else {
      button.textContent = "✓ Скопировано";
    }
    buttonTimers.set(button, setTimeout(() => {
      const original = originalButtons.get(button);
      button.innerHTML = original.html;
      button.style.minWidth = original.width;
      button.style.minHeight = original.height;
      button.classList.remove("copied");
    }, 2000));
  } catch {
    const dialog = $("#copy-dialog");
    const input = $("#copy-value");
    input.value = value;
    if (!dialog.open) dialog.showModal();
    input.focus();
    input.select();
  }
}

function initCopy() {
  document.querySelectorAll("[data-copy-ip]").forEach((button) => {
    button.addEventListener("click", () => copyText(config.serverAddress, button, "✓ IP скопирован. Увидимся в игре!"));
  });
  document.querySelectorAll("[data-copy-promo]").forEach((button) => {
    button.addEventListener("click", () => copyText(config.promo.code, button, `✓ Промокод ${config.promo.code} скопирован`));
  });
  const dialog = $("#copy-dialog");
  dialog.addEventListener("click", (event) => {
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

function initNav() {
  const toggle = $(".menu-toggle");
  const links = $("#nav-links");
  function close(focus = false) {
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Открыть меню");
    links.classList.remove("open");
    if (focus) toggle.focus();
  }
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
    links.classList.toggle("open", open);
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav")) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && links.classList.contains("open")) close(true);
  });
  links.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => close()));
  matchMedia("(max-width: 640px)").addEventListener("change", () => close());
}

async function initStatus() {
  if (!$("[data-status-text]")) return;
  let loading = false;
  let lastCheck = 0;
  const render = (text, state) => {
    document.querySelectorAll("[data-status-text]").forEach((node) => {
      node.textContent = text;
      node.closest("[data-status-state]").dataset.statusState = state;
    });
  };
  const refresh = async () => {
    if (loading || document.hidden || Date.now() - lastCheck < 60000) return;
    loading = true;
    lastCheck = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(config.statusUrl, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) throw new Error("Status API unavailable");
      const data = await response.json();
      if (typeof data.online !== "boolean") throw new Error("Invalid status");
      const age = Number(data.debug?.cachetime);
      if (Number.isFinite(age) && age > 0 && Date.now() / 1000 - age > 900) {
        render("Мониторинг ещё не обновился", "unknown");
      } else if (data.online) {
        const players = data.players?.online;
        const max = data.players?.max;
        const hasCount = Number.isSafeInteger(players) && players >= 0;
        const count = hasCount ? `${players}${Number.isSafeInteger(max) && max > 0 ? ` / ${max}` : ""} игроков онлайн` : "Сервер доступен";
        render(count, "online");
      } else render("Сервер сейчас не отвечает", "offline");
    } catch {
      render("Статус временно недоступен", "unknown");
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
  };
  refresh();
  setInterval(refresh, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
}

function initWiki() {
  const input = $("#wiki-search");
  if (!input) return;
  const articles = [...document.querySelectorAll("[data-wiki-article]")];
  const links = [...document.querySelectorAll("[data-wiki-link]")];
  const normalize = (value) => value.toLocaleLowerCase("ru").replace(/ё/g, "е").trim();
  const texts = new Map(articles.map((a) => [a.id, normalize(a.textContent)]));
  const filter = () => {
    const words = normalize(input.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const article of articles) {
      const visible = words.every((word) => texts.get(article.id).includes(word));
      article.hidden = !visible;
      links.find((link) => link.dataset.wikiLink === article.id).hidden = !visible;
      if (visible) count++;
    }
    $("#wiki-empty").hidden = count !== 0;
    $("#wiki-result-count").hidden = words.length === 0;
    $("#wiki-result-count").textContent = `Найдено разделов: ${count}`;
  };
  input.addEventListener("input", filter);
  $("[data-clear-search]").addEventListener("click", () => {
    input.value = "";
    filter();
    input.focus();
  });
  function highlight() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    links.forEach((link) => {
      const active = link.dataset.wikiLink === (id || "first-join");
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    const target = articles.find((a) => a.id === id);
    if (target?.hidden) {
      input.value = "";
      filter();
      target.scrollIntoView();
    }
  }
  window.addEventListener("hashchange", highlight);
  highlight();
}

function initSupport() {
  const form = $("#support-form");
  if (!form) return;
  form.querySelector("fieldset").disabled = false;
  const topic = new URLSearchParams(location.search).get("topic");
  const select = $("#topic");
  if ([...select.options].some((option) => option.value === topic)) select.value = topic;
  const draft = $("#support-draft");
  const result = $("#support-result");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const message = String(data.get("message")).trim();
    if (message.length < 15) {
      $("#message").setCustomValidity("Опиши проблему подробнее: минимум 15 символов без пробелов по краям.");
      $("#message").reportValidity();
      return;
    }
    draft.value = [
      "Обращение в поддержку VEXOCRAFT",
      `Ник: ${String(data.get("nickname")).trim()}`,
      `Тема: ${select.selectedOptions[0].textContent}`,
      `Режим: ${data.get("mode")}`,
      "", message
    ].join("\n");
    result.hidden = false;
    result.scrollIntoView({ behavior: document.body.classList.contains("effects-off") ? "instant" : "smooth", block: "nearest" });
    draft.focus({ preventScroll: true });
  });
  form.addEventListener("input", () => {
    $("#message").setCustomValidity("");
    result.hidden = true;
    draft.value = "";
  });
  form.addEventListener("change", () => {
    result.hidden = true;
    draft.value = "";
  });
  $("[data-copy-draft]").addEventListener("click", (event) => copyText(draft.value, event.currentTarget, "✓ Текст скопирован. Отправь его администрации."));
}

initNav();
initCopy();
initStatus();
initWiki();
initSupport();
initEffects();
