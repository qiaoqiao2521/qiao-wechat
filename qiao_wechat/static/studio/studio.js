(() => {
  "use strict";

  const FEATURED_SPECS = [
    { id: "xh_kami_pine", fallbackName: "松绿纸感", fallbackAccent: "#3F7A5C", isDark: false },
    { id: "xh_daimo", fallbackName: "黛墨", fallbackAccent: "#B5512F", isDark: false },
    { id: "xh_bytedance", fallbackName: "字节极简", fallbackAccent: "#1677FF", isDark: false },
    { id: "xh_magazine_serif", fallbackName: "杂志衬线", fallbackAccent: "#D11A2A", isDark: false },
    { id: "xh_sspai", fallbackName: "少数派", fallbackAccent: "#D71A1B", isDark: false },
    { id: "xh_night_read", fallbackName: "夜读", fallbackAccent: "#E08B6A", isDark: true },
  ];

  const KNOWN_DARK_THEMES = new Set([
    "xh_night_read",
    "xh_dark_ocean",
    "xh_cosmic_gold",
    "xh_cyber_neon",
    "xh_industrial",
    "xh_terminal_matrix",
    "xh_vaporwave",
    "xh_blueprint",
  ]);

  const THEME_PAPER_BG = {
    xh_night_read: "#1C1815",
    xh_dark_ocean: "#0F172A",
    xh_cosmic_gold: "#0B0118",
    xh_cyber_neon: "#0D0F18",
    xh_industrial: "#1F1F1F",
    xh_terminal_matrix: "#0A0A0A",
    xh_vaporwave: "#1A0D2E",
    xh_blueprint: "#0B3D66",
    xh_typewriter: "#F5E8C7",
    xh_kami_pine: "#FAF8F4",
    xh_kami_clay: "#FAF7F2",
    xh_kami_ink: "#FAF9F5",
    xh_kami_plum: "#FAF7F7",
    xh_kami_indigo: "#F7F8FA",
    xh_daimo: "#FCFBF8",
  };

  const STORAGE_KEYS = {
    theme: "qiao_studio_theme",
    view: "qiao_studio_view",
    shell: "qiao_studio_shell",
    phone: "qiao_studio_phone",
    focus: "qiao_studio_focus",
    split: "qiao_studio_split",
  };

  const state = {
    themes: [],
    themeMap: new Map(),
    activeTheme: "xh_kami_pine",

    drafts: [],
    draftWordCache: new Map(),
    clips: [],
    tasteLedgerRaw: "",

    draft: {
      id: null,
      revision: null,
      title: "",
      body: "",
      clip_ids: [],
      time: null,
    },
    isDirty: false,
    isSaving: false,

    view: "split",
    shellTheme: "light",
    phoneMode: false,
    focusMode: false,
    activeDrawerTab: "drafts",
    filterLinkedClips: false,

    galleryCategory: "__all__",
    galleryTone: "all",
    galleryQuery: "",

    lastRender: {
      html: "",
      clipboard_html: "",
      word_count: 0,
      read_minutes: 1,
      theme: "xh_kami_pine",
    },
    renderSeq: 0,
    renderTimer: null,
    renderAbort: null,
    lastIframeKey: "",
    lastResultRawText: "",
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    shell: $("studio-shell"),
    btnToggleDrawer: $("btn-toggle-drawer"),
    btnPhoneMode: $("btn-phone-mode"),
    btnFocusMode: $("btn-focus-mode"),
    btnShellTheme: $("btn-shell-theme"),
    shellThemeLabel: $("shell-theme-label"),

    featuredThemes: $("featured-themes"),
    btnOpenGallery: $("btn-open-gallery"),
    themeCountBadge: $("theme-count-badge"),
    wordStats: $("word-stats"),
    syncBadge: $("sync-badge"),

    drawer: $("studio-drawer"),
    draftsCount: $("drafts-count"),
    clipsCount: $("clips-count"),
    draftSearch: $("draft-search"),
    btnNewDraft: $("btn-new-draft"),
    btnRefreshDrafts: $("btn-refresh-drafts"),
    draftsList: $("drafts-list"),

    clipSearch: $("clip-search"),
    btnFilterLinkedClips: $("btn-filter-linked-clips"),
    btnRefreshClips: $("btn-refresh-clips"),
    clipsList: $("clips-list"),

    btnRefreshLedger: $("btn-refresh-ledger"),
    ledgerContent: $("ledger-content"),

    editorPane: $("editor-pane"),
    draftTitle: $("draft-title"),
    draftBody: $("draft-body"),
    editorCursorInfo: $("editor-cursor-info"),
    btnQuickClips: $("btn-quick-clips"),
    splitHandle: $("split-handle"),

    previewPane: $("preview-pane"),
    previewThemeDot: $("preview-theme-dot"),
    previewThemeName: $("preview-theme-name"),
    previewThemeId: $("preview-theme-id"),
    previewThemeTone: $("preview-theme-tone"),
    renderPulse: $("render-pulse"),
    btnCopyRich: $("btn-copy-rich"),
    btnRerender: $("btn-rerender"),
    previewScroll: $("preview-scroll"),
    previewStageWrap: $("preview-stage-wrap"),
    paperFrame: $("paper-frame"),
    previewIframe: $("preview-iframe"),

    metaDraftId: $("meta-draft-id"),
    metaRevision: $("meta-revision"),
    metaClips: $("meta-clips"),
    metaStatus: $("meta-status"),
    btnSave: $("btn-save"),
    btnDryRun: $("btn-dry-run"),
    btnPullBackup: $("btn-pull-backup"),
    btnPushWechat: $("btn-push-wechat"),

    galleryModal: $("gallery-modal"),
    gallerySubtitle: $("gallery-subtitle"),
    gallerySearch: $("gallery-search"),
    galleryCategories: $("gallery-categories"),
    galleryGrid: $("gallery-grid"),

    pushConfirmModal: $("push-confirm-modal"),
    pushConfirmSummary: $("push-confirm-summary"),
    pushDirtyWarn: $("push-dirty-warn"),
    btnConfirmPush: $("btn-confirm-push"),

    backupModal: $("backup-modal"),
    backupMediaId: $("backup-media-id"),
    btnConfirmBackup: $("btn-confirm-backup"),

    resultModal: $("result-modal"),
    resultBadge: $("result-badge"),
    resultModalTitle: $("result-modal-title"),
    resultSummary: $("result-summary"),
    resultLog: $("result-log"),
    btnCopyResultLog: $("btn-copy-result-log"),

    conflictModal: $("conflict-modal"),
    conflictModalDesc: $("conflict-modal-desc"),
    btnConflictCopy: $("btn-conflict-copy"),
    btnConflictReload: $("btn-conflict-reload"),

    toastStack: $("toast-stack"),
  };

  /* --------------------------------------------------------------------------
     Utilities
     -------------------------------------------------------------------------- */

  function readStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Ignore storage restrictions
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function countWords(text) {
    const src = String(text || "");
    if (!src) return 0;
    const cjk = (src.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || []).length;
    const latin = (src.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
    return cjk + latin;
  }

  function estimateReadMinutes(words) {
    if (!words || words <= 0) return 0;
    return Math.max(1, Math.ceil(words / 400));
  }

  function formatTimestamp(ts) {
    if (!ts) return "";
    let d;
    if (typeof ts === "number") {
      d = new Date(ts > 1e11 ? ts : ts * 1000);
    } else {
      d = new Date(ts);
    }
    if (Number.isNaN(d.getTime())) return String(ts);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatClockNow() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function showToast(message, kind = "info", duration = 3200) {
    const node = document.createElement("div");
    node.className = "toast";
    node.dataset.kind = kind;
    node.textContent = message;
    els.toastStack.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = "0";
      node.style.transform = "translateY(6px)";
      node.style.transition = "opacity 0.16s ease, transform 0.16s ease";
      window.setTimeout(() => node.remove(), 180);
    }, duration);
  }

  function setStatus(text) {
    els.metaStatus.textContent = text;
  }

  function setSyncState(mode, label) {
    els.syncBadge.dataset.state = mode;
    els.syncBadge.textContent = label;
  }

  async function apiJson(url, options = {}) {
    const fetchOpts = {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    };
    const res = await fetch(url, fetchOpts);
    const raw = await res.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { raw };
    }
    if (!res.ok) {
      const err = new Error(
        (data && (data.detail || data.message || data.error)) || `请求失败 (${res.status})`
      );
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function copyPlainText(text) {
    const str = String(text ?? "");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(str);
        return true;
      } catch {
        // Fall through to execCommand fallback
      }
    }
    const ta = document.createElement("textarea");
    ta.value = str;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  function htmlToPlainText(html) {
    const box = document.createElement("div");
    box.innerHTML = html || "";
    return (box.innerText || box.textContent || "").trim();
  }

  async function copyRichHtml(html) {
    const cleanHtml = String(html || "").trim();
    if (!cleanHtml) return false;
    const plain = htmlToPlainText(cleanHtml);

    if (navigator.clipboard && typeof window.ClipboardItem !== "undefined" && navigator.clipboard.write) {
      try {
        const item = new window.ClipboardItem({
          "text/html": new Blob([cleanHtml], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        });
        await navigator.clipboard.write([item]);
        return true;
      } catch {
        // Fallback below
      }
    }

    const host = document.createElement("div");
    host.setAttribute("contenteditable", "true");
    host.style.position = "fixed";
    host.style.left = "-9999px";
    host.style.top = "0";
    host.style.opacity = "0";
    host.innerHTML = cleanHtml;
    document.body.appendChild(host);
    host.focus();

    const range = document.createRange();
    range.selectNodeContents(host);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    sel.removeAllRanges();
    host.remove();
    return ok;
  }

  function formatForAiPrompt(rawText) {
    const cleaned = String(rawText || "").trim();
    const quoted = cleaned
      .split(/\r?\n/)
      .map((line) => `> ${line}`)
      .join("\n");
    return `【帮我改这段】\n${quoted}\n\n我的想法：`;
  }

  /* --------------------------------------------------------------------------
     Theme Normalization & Visual Helpers
     -------------------------------------------------------------------------- */

  function inferAccent(theme) {
    if (theme.accent && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(theme.accent).trim())) {
      return String(theme.accent).trim();
    }
    const spec = FEATURED_SPECS.find((item) => item.id === theme.id);
    if (spec) return spec.fallbackAccent;
    const descMatch = String(theme.description || "").match(/#[0-9a-fA-F]{6}/);
    if (descMatch) return descMatch[0];
    return "#2C5E47";
  }

  const CATEGORY_ORDER = [
    "人文书卷",
    "杂志社论",
    "科技极客",
    "清爽简约",
    "暗色夜读",
    "英雄长文",
    "创意风格",
  ];

  function normalizeTheme(raw) {
    const id = String(raw.id || raw.theme || raw.name || "").trim();
    const spec = FEATURED_SPECS.find((item) => item.id === id);
    const isDark =
      typeof raw.is_dark === "boolean"
        ? raw.is_dark
        : KNOWN_DARK_THEMES.has(id);
    const name = String(raw.name || raw.display_name || (spec ? spec.fallbackName : id));
    const fullName = String(raw.full_name || raw.display_name || name);
    const category = String(raw.category || (Array.isArray(raw.tags) && raw.tags[0]) || "通用版式");
    const description = String(raw.description || "");
    const accent = inferAccent({ id, accent: raw.accent, description });
    const featured = Boolean(raw.featured || spec);
    const bg = raw.bg || raw.background || null;
    const tags = Array.isArray(raw.tags) ? raw.tags.map(String) : [];
    return { id, name, full_name: fullName, category, description, accent, is_dark: isDark, featured, bg, tags };
  }

  function getThemeById(id) {
    if (state.themeMap.has(id)) return state.themeMap.get(id);
    const spec = FEATURED_SPECS.find((item) => item.id === id);
    return {
      id,
      name: spec ? spec.fallbackName : id,
      full_name: spec ? spec.fallbackName : id,
      category: "通用版式",
      description: "",
      accent: spec ? spec.fallbackAccent : "#2C5E47",
      is_dark: spec ? spec.isDark : KNOWN_DARK_THEMES.has(id),
      featured: Boolean(spec),
      bg: null,
      tags: [],
    };
  }

  function getPaperBackground(theme) {
    if (theme.bg && /^#[0-9a-f]{3,8}$/i.test(theme.bg)) return theme.bg;
    if (THEME_PAPER_BG[theme.id]) return THEME_PAPER_BG[theme.id];
    if (theme.is_dark) return "#171614";
    return "#FFFFFF";
  }

  /* --------------------------------------------------------------------------
     Shell State Toggles (View / Phone / Focus / Dark Shell / Split)
     -------------------------------------------------------------------------- */

  function applyView(view, persist = true) {
    const allowed = ["split", "read", "edit"];
    const next = allowed.includes(view) ? view : "split";
    state.view = next;
    els.shell.dataset.view = next;
    document.querySelectorAll(".seg-btn[data-view]").forEach((btn) => {
      const isActive = btn.dataset.view === next;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });
    if (next === "read" && !state.focusMode) {
      applyFocusMode(true, false);
    } else if (next === "split" && readStorage(STORAGE_KEYS.focus, "false") !== "true" && state.focusMode) {
      applyFocusMode(false, false);
    }
    if (persist) writeStorage(STORAGE_KEYS.view, next);
    if (next !== "edit") {
      window.setTimeout(requestIframeHeightSync, 60);
    }
  }

  function applyPhoneMode(enabled, persist = true) {
    state.phoneMode = Boolean(enabled);
    els.shell.dataset.phone = String(state.phoneMode);
    els.btnPhoneMode.setAttribute("aria-pressed", String(state.phoneMode));
    if (state.phoneMode && state.view === "edit") {
      applyView("split");
    }
    if (persist) writeStorage(STORAGE_KEYS.phone, String(state.phoneMode));
    // Re-wrap iframe with adjusted mobile padding
    renderIframeFromCache(true);
  }

  function applyFocusMode(enabled, persist = true) {
    state.focusMode = Boolean(enabled);
    els.shell.dataset.focus = String(state.focusMode);
    els.btnFocusMode.setAttribute("aria-pressed", String(state.focusMode));
    els.btnToggleDrawer.setAttribute("aria-pressed", String(!state.focusMode));
    if (persist) writeStorage(STORAGE_KEYS.focus, String(state.focusMode));
    window.setTimeout(requestIframeHeightSync, 220);
  }

  function applyShellTheme(mode, persist = true) {
    const next = mode === "dark" ? "dark" : "light";
    state.shellTheme = next;
    els.shell.dataset.shellTheme = next;
    document.body.classList.toggle("shell-dark", next === "dark");
    els.btnShellTheme.setAttribute("aria-pressed", String(next === "dark"));
    els.shellThemeLabel.textContent = next === "dark" ? "暖纸浅色" : "深夜护眼";
    if (persist) writeStorage(STORAGE_KEYS.shell, next);
  }

  function applySplitRatio(pct) {
    const clamped = Math.max(28, Math.min(72, Number(pct) || 50));
    els.editorPane.style.flexBasis = `${clamped}%`;
  }

  function switchDrawerTab(tabName) {
    state.activeDrawerTab = tabName;
    document.querySelectorAll(".drawer-tab[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".drawer-panel[data-panel]").forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.panel === tabName);
    });
    if (state.focusMode) {
      applyFocusMode(false, false);
    }
  }

  /* --------------------------------------------------------------------------
     Themes Ribbon & 99-Theme Visual Gallery
     -------------------------------------------------------------------------- */

  function renderFeaturedRibbon() {
    const container = els.featuredThemes;
    container.innerHTML = "";

    const pinnedList = [];
    for (const spec of FEATURED_SPECS) {
      if (state.themeMap.has(spec.id)) {
        pinnedList.push(state.themeMap.get(spec.id));
      } else {
        pinnedList.push({
          id: spec.id,
          name: spec.fallbackName,
          accent: spec.fallbackAccent,
          is_dark: spec.isDark,
          featured: true,
        });
      }
    }

    const activeInPinned = pinnedList.some((t) => t.id === state.activeTheme);
    const items = [...pinnedList];
    if (!activeInPinned && state.themeMap.has(state.activeTheme)) {
      items.push({ ...state.themeMap.get(state.activeTheme), _customActive: true });
    }

    for (const theme of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-pill";
      btn.dataset.themeId = theme.id;
      if (theme.id === state.activeTheme) btn.classList.add("active");
      if (theme._customActive) btn.classList.add("is-custom-active");
      btn.title = theme.description ? `${theme.name} (${theme.id}) — ${theme.description}` : `${theme.name} (${theme.id})`;

      const dot = document.createElement("span");
      dot.className = "theme-pill-dot";
      dot.style.background = theme.accent;

      const label = document.createElement("span");
      label.textContent = theme._customActive ? `当前 · ${theme.name}` : theme.name;

      btn.appendChild(dot);
      btn.appendChild(label);
      if (theme.is_dark) {
        const moon = document.createElement("span");
        moon.className = "theme-pill-dark-mark";
        moon.textContent = "☽";
        btn.appendChild(moon);
      }

      btn.addEventListener("click", () => selectTheme(theme.id));
      container.appendChild(btn);
    }

    els.themeCountBadge.textContent = String(state.themes.length || 99);
    updatePreviewThemeIndicator();
  }

  function updatePreviewThemeIndicator() {
    const theme = getThemeById(state.activeTheme);
    els.previewThemeDot.style.background = theme.accent;
    els.previewThemeName.textContent = theme.name;
    els.previewThemeId.textContent = theme.id;
    els.previewThemeTone.textContent = theme.is_dark ? "暗底" : "浅底";
  }

  function selectTheme(themeId, options = {}) {
    if (!themeId) return;
    state.activeTheme = themeId;
    writeStorage(STORAGE_KEYS.theme, themeId);
    renderFeaturedRibbon();
    if (!els.galleryModal.hidden) {
      renderGalleryGrid();
    }
    if (options.triggerRender !== false) {
      triggerRenderNow();
    }
  }

  function renderGalleryCategories() {
    const counts = new Map();
    let featuredCount = 0;
    for (const t of state.themes) {
      counts.set(t.category, (counts.get(t.category) || 0) + 1);
      if (t.featured) featuredCount += 1;
    }

    const catRank = (cat) => {
      const idx = CATEGORY_ORDER.indexOf(cat);
      return idx === -1 ? 999 : idx;
    };

    const categories = [
      { key: "__all__", label: "全部", count: state.themes.length },
      { key: "__featured__", label: "精选常用", count: featuredCount },
      ...Array.from(counts.entries())
        .sort((a, b) => catRank(a[0]) - catRank(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
        .map(([cat, count]) => ({ key: cat, label: cat, count })),
    ];

    els.galleryCategories.innerHTML = "";
    for (const cat of categories) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-pill";
      if (state.galleryCategory === cat.key) btn.classList.add("active");
      btn.dataset.category = cat.key;
      btn.innerHTML = `<span>${escapeHtml(cat.label)}</span><span class="cat-count">${cat.count}</span>`;
      btn.addEventListener("click", () => {
        state.galleryCategory = cat.key;
        renderGalleryCategories();
        renderGalleryGrid();
      });
      els.galleryCategories.appendChild(btn);
    }
  }

  function renderGalleryGrid() {
    const q = state.galleryQuery.trim().toLowerCase();
    const filtered = state.themes.filter((t) => {
      if (state.galleryCategory === "__featured__" && !t.featured) return false;
      if (
        state.galleryCategory !== "__all__" &&
        state.galleryCategory !== "__featured__" &&
        t.category !== state.galleryCategory
      ) {
        return false;
      }
      if (state.galleryTone === "dark" && !t.is_dark) return false;
      if (state.galleryTone === "light" && t.is_dark) return false;
      if (q) {
        const hay = `${t.id} ${t.name} ${t.full_name || ""} ${t.category} ${t.description} ${(t.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    els.gallerySubtitle.textContent = `共 ${state.themes.length} 套真实 CSS 模板 · 当前匹配 ${filtered.length} 套 · 点击即刻实时重渲右侧正文`;
    els.galleryGrid.innerHTML = "";

    if (!filtered.length) {
      els.galleryGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">没有找到匹配「${escapeHtml(state.galleryQuery)}」的模板，换个关键词试试。</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (const theme of filtered) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "theme-card";
      card.dataset.themeId = theme.id;
      if (theme.id === state.activeTheme) card.classList.add("active");

      const paperBg = getPaperBackground(theme);
      const specimenFg = theme.is_dark ? "#EFE8DB" : "#24211D";
      const badges = [];
      if (theme.id === state.activeTheme) {
        badges.push(`<span class="mini-badge mini-badge-active">使用中</span>`);
      } else if (theme.featured) {
        badges.push(`<span class="mini-badge mini-badge-featured">精选</span>`);
      }
      if (theme.is_dark) {
        badges.push(`<span class="mini-badge mini-badge-dark">暗底</span>`);
      }

      card.innerHTML = `
        <div class="theme-card-specimen" data-dark-specimen="${theme.is_dark ? "true" : "false"}" style="background:${escapeHtml(paperBg)};color:${specimenFg}">
          <div class="specimen-top">
            <span class="specimen-bar" style="background:${escapeHtml(theme.accent)}"></span>
            <span class="specimen-badges">${badges.join("")}</span>
          </div>
          <div class="specimen-title">${escapeHtml(theme.name)}</div>
          <div class="specimen-lines">
            <span style="background:${specimenFg}"></span>
            <span style="background:${specimenFg}"></span>
          </div>
        </div>
        <div class="theme-card-body">
          <div class="theme-card-meta">
            <span class="theme-card-swatch-wrap">
              <span class="theme-card-swatch" style="background:${escapeHtml(theme.accent)}"></span>
              <span class="theme-card-id">${escapeHtml(theme.id)}</span>
            </span>
            <span class="theme-card-cat">${escapeHtml(theme.category)}</span>
          </div>
          <p class="theme-card-desc" title="${escapeHtml(theme.description)}">${escapeHtml(theme.description || "真实 qiao-wechat CSS 排版模板")}</p>
        </div>
      `;

      card.addEventListener("click", () => {
        selectTheme(theme.id);
        closeModal("gallery-modal");
        showToast(`已切换模板：${theme.name} (${theme.id})`, "success", 2200);
      });
      frag.appendChild(card);
    }

    els.galleryGrid.appendChild(frag);
  }

  /* --------------------------------------------------------------------------
     Isolated Iframe Rendering + Hover/Click "复制给 AI 改"
     -------------------------------------------------------------------------- */

  function buildIframeSrcdoc(renderedHtml, theme) {
    const paperBg = getPaperBackground(theme);
    const isDark = Boolean(theme.is_dark);
    const bodyPad = state.phoneMode ? "28px 16px 40px" : "36px 36px 56px";
    const hlBg = isDark ? "rgba(224, 139, 106, 0.14)" : "rgba(44, 94, 71, 0.08)";
    const hlBorder = isDark ? "rgba(224, 139, 106, 0.45)" : "rgba(44, 94, 71, 0.34)";
    const btnBg = isDark ? "#E08B6A" : "#2C5E47";
    const btnFg = isDark ? "#1C1815" : "#FDFBF7";
    const emptyFg = isDark ? "#A99F91" : "#8C8375";

    const safeBodyHtml =
      renderedHtml && renderedHtml.trim()
        ? renderedHtml
        : `<div style="padding:48px 12px;text-align:center;color:${emptyFg};font-family:serif;font-size:15px;line-height:1.9;">左侧写下文字，右侧即刻呈现真实公众号排版效果。</div>`;

    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style data-qiao-studio="1">
  html, body {
    margin: 0;
    padding: 0;
    background: ${paperBg};
    overflow-x: hidden;
    -webkit-font-smoothing: antialiased;
  }
  body {
    position: relative;
    padding: ${bodyPad};
    box-sizing: border-box;
    min-height: 440px;
  }
  #qiao-preview-root {
    position: relative;
    max-width: 100%;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }
  #qiao-preview-root img {
    max-width: 100% !important;
    height: auto !important;
  }
  #qiao-preview-root pre {
    overflow-x: auto;
  }
  #qiao-preview-root table {
    max-width: 100%;
  }
  #qiao-ai-hl {
    position: absolute;
    pointer-events: none;
    z-index: 9000;
    border-radius: 6px;
    background: ${hlBg};
    outline: 1px dashed ${hlBorder};
    outline-offset: 2px;
    opacity: 0;
    transition: opacity 0.12s ease;
  }
  #qiao-ai-hl.visible {
    opacity: 1;
  }
  #qiao-ai-btn {
    position: absolute;
    z-index: 9010;
    border: 0;
    border-radius: 999px;
    padding: 4px 10px;
    font-family: "PingFang SC", "Noto Sans CJK SC", -apple-system, sans-serif;
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.2;
    background: ${btnBg};
    color: ${btnFg};
    box-shadow: 0 3px 12px rgba(0, 0, 0, 0.22);
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.12s ease, transform 0.12s ease;
    white-space: nowrap;
  }
  #qiao-ai-btn::after {
    content: "";
    position: absolute;
    left: -6px;
    right: -6px;
    top: -4px;
    bottom: -10px;
  }
  #qiao-ai-btn.visible {
    opacity: 1;
    pointer-events: auto;
  }
  #qiao-ai-btn:hover {
    transform: translateY(-1px);
  }
</style>
</head>
<body>
  <main id="qiao-preview-root">${safeBodyHtml}</main>
  <div id="qiao-ai-hl" aria-hidden="true"></div>
  <button type="button" id="qiao-ai-btn" title="复制该段落并附带「帮我改这段」提示词">复制给 AI 改</button>
  <script>
  (function () {
    var root = document.getElementById("qiao-preview-root");
    var hl = document.getElementById("qiao-ai-hl");
    var btn = document.getElementById("qiao-ai-btn");
    var activeBlock = null;
    var pinned = false;
    var hideTimer = null;
    var BLOCK_SELECTOR = "p, blockquote, h1, h2, h3, h4, li, pre";

    function postHeight() {
      if (!root) return;
      var style = window.getComputedStyle(document.body);
      var padTop = parseFloat(style.paddingTop) || 0;
      var padBot = parseFloat(style.paddingBottom) || 0;
      var contentH = Math.ceil(root.getBoundingClientRect().height + padTop + padBot + 16);
      window.parent.postMessage({ type: "qiao-iframe-height", height: Math.max(contentH, 480) }, "*");
    }

    function resolveBlock(target) {
      if (!target || !root || !root.contains(target)) return null;
      var block = target.closest(BLOCK_SELECTOR);
      if (!block || !root.contains(block)) return null;
      var outerQuote = block.closest("blockquote");
      if (outerQuote && root.contains(outerQuote)) {
        block = outerQuote;
      }
      var txt = (block.innerText || block.textContent || "").trim();
      if (!txt) return null;
      return block;
    }

    function positionOverlay(block) {
      if (!block) return;
      var rect = block.getBoundingClientRect();
      var bodyRect = document.body.getBoundingClientRect();
      var top = rect.top - bodyRect.top;
      var left = rect.left - bodyRect.left;
      var hlTop = Math.max(0, top - 3);
      var hlHeight = rect.height + 6;

      hl.style.top = hlTop + "px";
      hl.style.left = Math.max(0, left - 4) + "px";
      hl.style.width = (rect.width + 8) + "px";
      hl.style.height = hlHeight + "px";
      hl.classList.add("visible");

      var btnWidth = btn.offsetWidth || 92;
      var btnHeight = btn.offsetHeight || 22;
      var maxLeft = Math.max(8, document.body.clientWidth - btnWidth - 8);
      var desiredLeft = Math.min(maxLeft, Math.max(8, left + rect.width - btnWidth + 4));
      var aboveTop = hlTop - btnHeight - 2;
      var desiredTop = aboveTop >= 2 ? aboveTop : hlTop + hlHeight + 3;
      btn.style.top = desiredTop + "px";
      btn.style.left = desiredLeft + "px";
      btn.classList.add("visible");
    }

    function hideOverlay(force) {
      if (pinned && !force) return;
      activeBlock = null;
      pinned = false;
      hl.classList.remove("visible");
      btn.classList.remove("visible");
    }

    function copyInsideIframe(str) {
      var ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (err) {
        ok = false;
      }
      ta.remove();
      return ok;
    }

    function sendCopyForBlock(block) {
      if (!block) return;
      var txt = (block.innerText || block.textContent || "").trim();
      if (!txt) return;
      var quoted = txt.split(/\\r?\\n/).map(function (line) { return "> " + line; }).join("\\n");
      var promptText = "【帮我改这段】\\n" + quoted + "\\n\\n我的想法：";
      var copied = copyInsideIframe(promptText);
      window.parent.postMessage({ type: "qiao-copy-ai", text: txt, copied: copied }, "*");
      btn.textContent = "已复制 ✓";
      window.setTimeout(function () {
        btn.textContent = "复制给 AI 改";
      }, 1300);
    }

    document.addEventListener("mouseover", function (e) {
      if (e.target === btn) {
        if (hideTimer) window.clearTimeout(hideTimer);
        return;
      }
      var block = resolveBlock(e.target);
      if (block) {
        if (hideTimer) window.clearTimeout(hideTimer);
        activeBlock = block;
        positionOverlay(block);
      }
    });

    document.addEventListener("mouseleave", function () {
      if (hideTimer) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(function () { hideOverlay(false); }, 220);
    });

    btn.addEventListener("mouseenter", function () {
      if (hideTimer) window.clearTimeout(hideTimer);
    });

    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      sendCopyForBlock(activeBlock);
    });

    document.addEventListener("click", function (e) {
      if (e.target === btn) return;
      var sel = window.getSelection();
      if (sel && sel.toString().trim().length > 0) return;
      var block = resolveBlock(e.target);
      if (block) {
        activeBlock = block;
        pinned = true;
        positionOverlay(block);
      } else {
        hideOverlay(true);
      }
    });

    document.addEventListener("dblclick", function (e) {
      var block = resolveBlock(e.target);
      if (block) {
        activeBlock = block;
        positionOverlay(block);
        sendCopyForBlock(block);
      }
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        window.parent.postMessage({ type: "qiao-shortcut-save" }, "*");
      } else if (e.key === "Escape") {
        hideOverlay(true);
        window.parent.postMessage({ type: "qiao-shortcut-esc" }, "*");
      }
    });

    window.addEventListener("message", function (e) {
      if (e.data && e.data.type === "qiao-sync-height") {
        postHeight();
      }
    });

    if (typeof ResizeObserver !== "undefined" && root) {
      var ro = new ResizeObserver(postHeight);
      ro.observe(root);
    }
    window.addEventListener("load", postHeight);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(postHeight);
    }
    postHeight();
    window.setTimeout(postHeight, 120);
  })();
  <\/script>
</body>
</html>`;
  }

  function requestIframeHeightSync() {
    try {
      if (els.previewIframe && els.previewIframe.contentWindow) {
        els.previewIframe.contentWindow.postMessage({ type: "qiao-sync-height" }, "*");
      }
    } catch {
      // Ignore if iframe not ready
    }
  }

  function renderIframeFromCache(force = false) {
    const theme = getThemeById(state.activeTheme);
    const paperBg = getPaperBackground(theme);
    const key = `${theme.id}::${state.phoneMode}::${state.lastRender.html.length}::${state.lastRender.html.slice(0, 120)}`;
    if (!force && key === state.lastIframeKey) return;
    state.lastIframeKey = key;

    els.paperFrame.style.backgroundColor = paperBg;
    els.paperFrame.dataset.darkPaper = String(Boolean(theme.is_dark));
    els.previewStageWrap.dataset.darkPhone = String(Boolean(theme.is_dark));

    const scrollHost = state.phoneMode ? els.paperFrame : els.previewScroll;
    const savedScrollTop = scrollHost ? scrollHost.scrollTop : 0;

    els.previewIframe.srcdoc = buildIframeSrcdoc(state.lastRender.html, theme);
    if (scrollHost) {
      window.setTimeout(() => {
        scrollHost.scrollTop = savedScrollTop;
      }, 60);
    }
  }

  async function triggerRenderNow() {
    if (state.renderTimer) {
      window.clearTimeout(state.renderTimer);
      state.renderTimer = null;
    }
    if (state.renderAbort) {
      state.renderAbort.abort();
    }
    const controller = new AbortController();
    state.renderAbort = controller;
    const seq = ++state.renderSeq;

    const title = els.draftTitle.value;
    const markdown = els.draftBody.value;
    const theme = state.activeTheme;

    els.renderPulse.textContent = "排版中…";
    const t0 = performance.now();

    try {
      const data = await apiJson("/api/render", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ title, markdown, theme }),
      });

      if (seq !== state.renderSeq) return;

      const html = String(data.html || "");
      const clipboardHtml = String(data.clipboard_html || data.clipboardHtml || html);
      const wc = typeof data.word_count === "number" ? data.word_count : countWords(markdown);
      const mins = typeof data.read_minutes === "number" ? data.read_minutes : estimateReadMinutes(wc);

      state.lastRender = {
        html,
        clipboard_html: clipboardHtml,
        clipboard_warning: data.clipboard_warning || null,
        word_count: wc,
        read_minutes: mins,
        theme: data.theme || theme,
      };

      if (state.draft.id) {
        state.draftWordCache.set(state.draft.id, wc);
      }

      els.wordStats.textContent = `${wc.toLocaleString("zh-CN")} 字 · 约 ${mins} 分钟`;
      const elapsed = Math.round(performance.now() - t0);
      els.renderPulse.textContent = `${elapsed}ms`;
      renderIframeFromCache(true);
    } catch (err) {
      if (err.name === "AbortError") return;
      els.renderPulse.textContent = "渲染失败";
      showToast(`排版渲染失败：${err.message}`, "error");
    }
  }

  function scheduleRender(delay = 260) {
    if (state.renderTimer) window.clearTimeout(state.renderTimer);
    state.renderTimer = window.setTimeout(triggerRenderNow, delay);
  }

  /* --------------------------------------------------------------------------
     Drafts Management
     -------------------------------------------------------------------------- */

  function normalizeDraftListItem(item) {
    return {
      id: item.id || item.draft_id,
      revision: item.revision ?? item.rev ?? 1,
      title: item.title || "（无标题活稿）",
      time: item.time || item.updated_at || item.created_at || null,
      clip_ids: Array.isArray(item.clip_ids) ? item.clip_ids : [],
      word_count:
        typeof item.word_count === "number"
          ? item.word_count
          : typeof item.body === "string"
          ? countWords(item.body)
          : null,
    };
  }

  function renderDraftsList() {
    const query = els.draftSearch.value.trim().toLowerCase();
    const list = state.drafts.filter((d) => {
      if (!query) return true;
      return `${d.title} ${d.id}`.toLowerCase().includes(query);
    });

    els.draftsCount.textContent = String(state.drafts.length);
    els.draftsList.innerHTML = "";

    if (!list.length) {
      els.draftsList.innerHTML = `<div class="empty-state">${query ? "未找到匹配的活稿。" : "TraceMesh 暂无活稿，点击上方「+ 新建」开始写第一篇。"}</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (const item of list) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "draft-card";
      card.dataset.draftId = item.id;
      if (item.id === state.draft.id) card.classList.add("active");

      const cachedWc = state.draftWordCache.get(item.id);
      const wc = typeof cachedWc === "number" ? cachedWc : item.word_count;
      const metaParts = [`<span class="rev-badge">v${escapeHtml(item.revision)}</span>`];
      if (typeof wc === "number" && wc >= 0) {
        metaParts.push(`<span>${wc.toLocaleString("zh-CN")} 字</span>`);
      }
      if (item.clip_ids && item.clip_ids.length) {
        metaParts.push(`<span>${item.clip_ids.length} 素材</span>`);
      }
      const ts = formatTimestamp(item.time);
      if (ts) {
        metaParts.push(`<span>${escapeHtml(ts)}</span>`);
      }

      card.innerHTML = `
        <div class="draft-card-title">${escapeHtml(item.title)}</div>
        <div class="draft-card-meta">${metaParts.join("")}</div>
      `;

      card.addEventListener("click", () => {
        if (item.id === state.draft.id) return;
        if (state.isDirty && !window.confirm("当前活稿有未保存修改，切换草稿将放弃未保存更改。确定切换？")) {
          return;
        }
        loadDraft(item.id);
      });
      frag.appendChild(card);
    }

    els.draftsList.appendChild(frag);
  }

  function updateDraftChrome() {
    const id = state.draft.id;
    els.metaDraftId.textContent = id ? id : "未保存新活稿";
    els.metaDraftId.dataset.draftId = id || "";
    els.metaRevision.textContent = state.draft.revision ? `v${state.draft.revision}` : "草稿 v0";
    els.metaClips.textContent = `关联 ${state.draft.clip_ids.length} 条素材`;

    if (state.isSaving) {
      setSyncState("saving", "保存中…");
    } else if (state.isDirty) {
      setSyncState("dirty", id ? `未保存 · v${state.draft.revision}` : "未保存新稿");
    } else if (id) {
      setSyncState("clean", `已同步 v${state.draft.revision}`);
    } else {
      setSyncState("clean", "空白活稿");
    }

    const wc = countWords(els.draftBody.value);
    els.wordStats.textContent = `${wc.toLocaleString("zh-CN")} 字 · 约 ${estimateReadMinutes(wc)} 分钟`;
  }

  function syncUrlDraftParam(draftId) {
    try {
      const url = new URL(window.location.href);
      if (draftId) {
        url.searchParams.set("draft", draftId);
      } else {
        url.searchParams.delete("draft");
      }
      window.history.replaceState({}, "", url.toString());
    } catch {
      // Ignore history API errors
    }
  }

  async function fetchDraftsList() {
    try {
      const data = await apiJson("/api/drafts");
      const rawList = Array.isArray(data) ? data : data.drafts || [];
      state.drafts = rawList.map(normalizeDraftListItem);
      renderDraftsList();
      return state.drafts;
    } catch (err) {
      els.draftsList.innerHTML = `<div class="empty-state">读取活稿失败：${escapeHtml(err.message)}</div>`;
      return [];
    }
  }

  async function loadDraft(draftId) {
    setStatus(`正在打开活稿 ${draftId}…`);
    try {
      const data = await apiJson(`/api/drafts/${encodeURIComponent(draftId)}`);
      const d = data.draft ? data.draft : data;
      const body = String(d.body ?? d.markdown ?? "");
      const title = String(d.title ?? "");
      const clipIds = Array.isArray(d.clip_ids)
        ? d.clip_ids
        : Array.isArray(data.clips)
        ? data.clips.map((c) => c.id).filter(Boolean)
        : [];

      state.draft = {
        id: d.id || draftId,
        revision: d.revision ?? 1,
        title,
        body,
        clip_ids: clipIds,
        time: d.time || d.updated_at || null,
      };
      state.isDirty = false;
      state.draftWordCache.set(state.draft.id, countWords(body));

      els.draftTitle.value = title;
      els.draftBody.value = body;
      updateCursorInfo();
      updateDraftChrome();
      syncUrlDraftParam(state.draft.id);
      renderDraftsList();
      renderClipsList();
      setStatus(`已载入《${title || state.draft.id}》 (v${state.draft.revision})`);
      await triggerRenderNow();
    } catch (err) {
      setStatus(`载入活稿失败：${err.message}`);
      showToast(`无法打开草稿 ${draftId}：${err.message}`, "error", 4200);
    }
  }

  function startNewDraft() {
    if (state.isDirty && !window.confirm("当前活稿有未保存修改，新建空白活稿将放弃未保存更改。确定继续？")) {
      return;
    }
    state.draft = {
      id: null,
      revision: null,
      title: "",
      body: "",
      clip_ids: [],
      time: null,
    };
    state.isDirty = false;
    els.draftTitle.value = "";
    els.draftBody.value = "";
    syncUrlDraftParam(null);
    updateDraftChrome();
    renderDraftsList();
    renderClipsList();
    els.draftTitle.focus();
    setStatus("已新建空白活稿，按 Ctrl+S 保存入库");
    triggerRenderNow();
  }

  async function saveDraft(options = {}) {
    if (state.isSaving) return false;
    const title = els.draftTitle.value.trim();
    const body = els.draftBody.value;
    if (!title && !body.trim()) {
      showToast("标题和正文均为空，暂不保存", "info");
      return false;
    }

    state.isSaving = true;
    els.btnSave.disabled = true;
    updateDraftChrome();
    setStatus("正在保存活稿到 TraceMesh…");

    try {
      const data = await apiJson("/api/drafts/save", {
        method: "POST",
        body: JSON.stringify({
          id: state.draft.id,
          revision: state.draft.revision,
          title: title || "未命名活稿",
          body,
          clip_ids: state.draft.clip_ids,
        }),
      });

      const saved = data.draft ? data.draft : data;
      state.draft.id = saved.id || state.draft.id;
      state.draft.revision = saved.revision ?? (state.draft.revision ? state.draft.revision + 1 : 1);
      state.draft.title = saved.title ?? title;
      state.draft.time = saved.time || Date.now();
      if (Array.isArray(saved.clip_ids)) {
        state.draft.clip_ids = saved.clip_ids;
      }
      state.isDirty = false;
      state.isSaving = false;
      els.btnSave.disabled = false;

      if (state.draft.id) {
        state.draftWordCache.set(state.draft.id, countWords(body));
        syncUrlDraftParam(state.draft.id);
      }

      updateDraftChrome();
      setStatus(`已保存 v${state.draft.revision} · ${formatClockNow()}`);
      if (!options.silent) {
        showToast(`活稿已保存（v${state.draft.revision}）`, "success", 2200);
      }
      await fetchDraftsList();
      return true;
    } catch (err) {
      state.isSaving = false;
      els.btnSave.disabled = false;
      if (err.status === 409 || (err.data && err.data.error === "revision_conflict")) {
        setSyncState("conflict", "版本冲突 (409)");
        setStatus("保存被拦截：检测到版本冲突");
        els.conflictModalDesc.textContent =
          (err.data && err.data.message) ||
          "在你编辑期间，另一处会话或工具已经更新了这篇 TraceMesh 活稿。为避免覆盖刚刚写入的修订，保存已被安全拦截。";
        openModal("conflict-modal");
      } else {
        setSyncState("error", "保存失败");
        setStatus(`保存失败：${err.message}`);
        showToast(`保存失败：${err.message}`, "error", 4000);
      }
      return false;
    }
  }

  /* --------------------------------------------------------------------------
     Clips Drawer
     -------------------------------------------------------------------------- */

  async function fetchClips() {
    try {
      const data = await apiJson("/api/clips");
      const raw = Array.isArray(data) ? data : data.clips || [];
      state.clips = raw;
      renderClipsList();
    } catch (err) {
      els.clipsList.innerHTML = `<div class="empty-state">读取素材夹失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function renderClipsList() {
    const query = els.clipSearch.value.trim().toLowerCase();
    const linkedSet = new Set(state.draft.clip_ids || []);

    const list = state.clips.filter((c) => {
      if (state.filterLinkedClips && !linkedSet.has(c.id)) return false;
      if (!query) return true;
      const hay = `${c.title || ""} ${c.body || ""} ${c.source || ""} ${c.role || ""}`.toLowerCase();
      return hay.includes(query);
    });

    els.clipsCount.textContent = String(state.clips.length);
    els.clipsList.innerHTML = "";

    if (!list.length) {
      els.clipsList.innerHTML = `<div class="empty-state">${
        state.filterLinkedClips ? "当前活稿尚未关联素材。" : "暂无可展示素材。"
      }</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (const clip of list) {
      const isLinked = linkedSet.has(clip.id);
      const card = document.createElement("article");
      card.className = "clip-card" + (isLinked ? " is-linked" : "");

      const source = clip.source || "tracemesh";
      const role = clip.role || clip.kind || "clip";
      const title = clip.title || "未命名会话片段";
      const body = String(clip.body || "").trim();

      card.innerHTML = `
        <div class="clip-card-head">
          <div class="clip-tags">
            <span class="clip-tag">${escapeHtml(source)}</span>
            <span class="clip-tag">${escapeHtml(role)}</span>
            ${isLinked ? `<span class="clip-tag clip-tag-linked">已关联</span>` : ""}
          </div>
          <span class="clip-tag">${escapeHtml(formatTimestamp(clip.time))}</span>
        </div>
        <div class="clip-session-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
        <div class="clip-body">${escapeHtml(body)}</div>
        <div class="clip-actions">
          <button type="button" class="clip-btn-insert">插入正文</button>
          <button type="button" class="clip-btn-copy">复制</button>
        </div>
      `;

      card.querySelector(".clip-btn-insert").addEventListener("click", () => insertClipIntoEditor(clip));
      card.querySelector(".clip-btn-copy").addEventListener("click", async () => {
        const ok = await copyPlainText(body);
        showToast(ok ? "已复制素材原文" : "复制失败", ok ? "success" : "error", 2000);
      });

      frag.appendChild(card);
    }

    els.clipsList.appendChild(frag);
  }

  function insertClipIntoEditor(clip) {
    const body = String(clip.body || "").trim();
    if (!body) return;
    if (state.view === "read") {
      applyView("split");
    }
    const quoted = body
      .split(/\r?\n/)
      .map((line) => `> ${line}`)
      .join("\n");
    const snippet = `\n\n${quoted}\n\n`;
    insertAtTextareaCursor(els.draftBody, snippet);

    if (clip.id && !state.draft.clip_ids.includes(clip.id)) {
      state.draft.clip_ids = [...state.draft.clip_ids, clip.id];
      renderClipsList();
    }

    markDirty();
    scheduleRender(120);
    showToast("已将素材插入正文并关联到当前活稿", "success", 2400);
  }

  /* --------------------------------------------------------------------------
     Taste Ledger (Read-only Markdown Renderer)
     -------------------------------------------------------------------------- */

  function renderInlineMd(text) {
    let out = escapeHtml(text);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return out;
  }

  function markdownToSafeHtml(raw) {
    let text = String(raw || "").replace(/\r\n/g, "\n");
    // Strip YAML frontmatter
    text = text.replace(/^---\n[\s\S]*?\n---\n?/, "");
    const lines = text.split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        out.push("<hr />");
        i += 1;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        out.push(`<h${level}>${renderInlineMd(hMatch[2])}</h${level}>`);
        i += 1;
        continue;
      }

      if (trimmed.startsWith(">")) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i += 1;
        }
        out.push(`<blockquote>${quoteLines.map((l) => `<p>${renderInlineMd(l)}</p>`).join("")}</blockquote>`);
        continue;
      }

      // Markdown table
      if (
        trimmed.startsWith("|") &&
        i + 1 < lines.length &&
        /^\|?\s*[:\-]+/.test(lines[i + 1].trim())
      ) {
        const parseRow = (r) =>
          r
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((cell) => cell.trim());

        const headers = parseRow(lines[i]);
        i += 2; // skip header + separator
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          rows.push(parseRow(lines[i]));
          i += 1;
        }
        const thead = `<thead><tr>${headers.map((h) => `<th>${renderInlineMd(h)}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${rows
          .map((row) => `<tr>${row.map((c) => `<td>${renderInlineMd(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody>`;
        out.push(`<div class="ledger-table-wrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
          i += 1;
        }
        out.push(`<ol>${items.map((item) => `<li>${renderInlineMd(item)}</li>`).join("")}</ol>`);
        continue;
      }

      // Unordered list
      if (/^[-*]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
          i += 1;
        }
        out.push(`<ul>${items.map((item) => `<li>${renderInlineMd(item)}</li>`).join("")}</ul>`);
        continue;
      }

      // Paragraph
      const para = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,3}\s|>|[-*]\s|\d+\.\s|\||---+$)/.test(lines[i].trim())
      ) {
        para.push(lines[i].trim());
        i += 1;
      }
      out.push(`<p>${renderInlineMd(para.join(" "))}</p>`);
    }

    return `<div class="ledger-md">${out.join("\n")}</div>`;
  }

  async function fetchTasteLedger() {
    try {
      const res = await fetch("/api/taste-ledger");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get("content-type") || "";
      let mdText = "";
      if (contentType.includes("application/json")) {
        const data = await res.json();
        mdText = data.content || data.markdown || data.body || data.text || "";
      } else {
        mdText = await res.text();
      }
      state.tasteLedgerRaw = mdText;
      if (!mdText.trim()) {
        els.ledgerContent.innerHTML = `<div class="empty-state">审美账本文件为空。</div>`;
        return;
      }
      els.ledgerContent.innerHTML = markdownToSafeHtml(mdText);
    } catch (err) {
      els.ledgerContent.innerHTML = `<div class="empty-state">读取审美账本失败：${escapeHtml(err.message)}</div>`;
    }
  }

  /* --------------------------------------------------------------------------
     Editor Helpers & Events
     -------------------------------------------------------------------------- */

  function markDirty() {
    state.isDirty = true;
    state.draft.title = els.draftTitle.value;
    state.draft.body = els.draftBody.value;
    updateDraftChrome();
  }

  function updateCursorInfo() {
    const ta = els.draftBody;
    const pos = ta.selectionStart || 0;
    const before = ta.value.slice(0, pos);
    const lines = before.split("\n");
    const row = lines.length;
    const col = lines[lines.length - 1].length + 1;
    els.editorCursorInfo.textContent = `行 ${row} · 列 ${col}`;
  }

  function insertAtTextareaCursor(ta, text, wrapSuffix = "") {
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const selected = ta.value.slice(start, end);
    const replacement = wrapSuffix ? `${text}${selected || "重点内容"}${wrapSuffix}` : `${text}${selected}`;
    ta.focus();
    ta.setRangeText(replacement, start, end, "end");
    updateCursorInfo();
  }

  function handleMdHelper(kind) {
    const ta = els.draftBody;
    switch (kind) {
      case "h2":
        insertAtTextareaCursor(ta, "\n## ");
        break;
      case "h3":
        insertAtTextareaCursor(ta, "\n### ");
        break;
      case "quote":
        insertAtTextareaCursor(ta, "\n> ");
        break;
      case "bold":
        insertAtTextareaCursor(ta, "**", "**");
        break;
      case "hr":
        insertAtTextareaCursor(ta, "\n\n---\n\n");
        break;
      case "callout":
        insertAtTextareaCursor(ta, "\n> [!TIP] 提示\n> ");
        break;
      default:
        return;
    }
    markDirty();
    scheduleRender(160);
  }

  /* --------------------------------------------------------------------------
     WeChat Actions: Dry-Run, Two-Step Push, Pull Backup
     -------------------------------------------------------------------------- */

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    if (id === "gallery-modal") {
      renderGalleryCategories();
      renderGalleryGrid();
      window.setTimeout(() => els.gallerySearch.focus(), 40);
    }
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = true;
  }

  function closeAllModals() {
    ["gallery-modal", "push-confirm-modal", "backup-modal", "result-modal", "conflict-modal"].forEach(closeModal);
  }

  function showResultModal({ title, ok, summaryHtml, rawLog }) {
    els.resultModalTitle.textContent = title;
    els.resultBadge.textContent = ok ? "成功" : "异常";
    els.resultBadge.dataset.ok = String(Boolean(ok));
    els.resultSummary.innerHTML = summaryHtml || "";
    const textLog = typeof rawLog === "string" ? rawLog : JSON.stringify(rawLog, null, 2);
    state.lastResultRawText = textLog;
    els.resultLog.textContent = textLog;
    openModal("result-modal");
  }

  function formatCommandLog(data) {
    const parts = [];
    if (data.command) {
      parts.push(`$ ${Array.isArray(data.command) ? data.command.join(" ") : data.command}`);
    }
    if (data.stdout) parts.push(String(data.stdout).trim());
    if (data.stderr) parts.push(`[stderr]\n${String(data.stderr).trim()}`);
    if (!parts.length) return JSON.stringify(data, null, 2);
    return parts.join("\n\n");
  }

  async function ensureSavedDraftForWechat() {
    if (!state.draft.id || state.isDirty) {
      const ok = await saveDraft({ silent: true });
      if (!ok || !state.draft.id) {
        return false;
      }
    }
    return true;
  }

  async function runDryRun() {
    const ready = await ensureSavedDraftForWechat();
    if (!ready) {
      showToast("请先保存当前活稿，再执行试排检查", "info");
      return;
    }

    const theme = getThemeById(state.activeTheme);
    els.btnDryRun.disabled = true;
    setStatus("正在执行试排检查 (--dry-run)…");

    try {
      const data = await apiJson("/api/wechat/dry-run", {
        method: "POST",
        body: JSON.stringify({
          draft_id: state.draft.id,
          theme: state.activeTheme,
        }),
      });
      const ok = data.ok !== false && (data.returncode === undefined || data.returncode === 0);
      setStatus(ok ? "试排检查通过" : "试排检查返回异常");
      showResultModal({
        title: "微信试排检查 (--dry-run)",
        ok,
        summaryHtml: `活稿 <code>${escapeHtml(state.draft.id)}</code> · 模板 <strong>${escapeHtml(theme.name)}</strong> (<code>${escapeHtml(theme.id)}</code>) · 仅本地预演，未向微信推送。`,
        rawLog: formatCommandLog(data),
      });
    } catch (err) {
      setStatus(`试排检查失败：${err.message}`);
      showResultModal({
        title: "微信试排检查失败 (--dry-run)",
        ok: false,
        summaryHtml: escapeHtml(err.message),
        rawLog: err.data ? formatCommandLog(err.data) : err.message,
      });
    } finally {
      els.btnDryRun.disabled = false;
    }
  }

  function openPushConfirmation() {
    const title = els.draftTitle.value.trim() || "（未填写标题）";
    const theme = getThemeById(state.activeTheme);
    const wc = countWords(els.draftBody.value);

    els.pushConfirmSummary.innerHTML = `
      <div class="summary-row"><span class="summary-key">文章标题</span><span class="summary-val">${escapeHtml(title)}</span></div>
      <div class="summary-row"><span class="summary-key">排版模板</span><span class="summary-val">${escapeHtml(theme.name)} · <code>${escapeHtml(theme.id)}</code></span></div>
      <div class="summary-row"><span class="summary-key">活稿标识</span><span class="summary-val"><code>${escapeHtml(state.draft.id || "将在推送前自动创建")}</code>${state.draft.revision ? ` (v${state.draft.revision})` : ""}</span></div>
      <div class="summary-row"><span class="summary-key">正文字数</span><span class="summary-val">${wc.toLocaleString("zh-CN")} 字 · 约 ${estimateReadMinutes(wc)} 分钟阅读</span></div>
    `;
    els.pushDirtyWarn.hidden = !(state.isDirty || !state.draft.id);
    openModal("push-confirm-modal");
  }

  async function executeWechatPush() {
    els.btnConfirmPush.disabled = true;
    els.btnConfirmPush.textContent = "推送中…";

    try {
      const ready = await ensureSavedDraftForWechat();
      if (!ready) {
        showToast("保存活稿未完成，已取消推送", "error");
        return;
      }

      const theme = getThemeById(state.activeTheme);
      setStatus("正在推入微信公众号草稿箱…");

      const data = await apiJson("/api/wechat/push", {
        method: "POST",
        body: JSON.stringify({
          draft_id: state.draft.id,
          theme: state.activeTheme,
          confirm: true,
        }),
      });

      closeModal("push-confirm-modal");
      const ok = data.ok !== false && (data.returncode === undefined || data.returncode === 0);
      setStatus(ok ? "已推入微信草稿箱（待后台人工验收）" : "推入微信草稿箱异常");
      showToast(ok ? "已安全推入微信草稿箱（未自动发布）" : "推入微信草稿箱返回异常", ok ? "success" : "error", 4000);

      showResultModal({
        title: "推入微信公众号草稿箱回执",
        ok,
        summaryHtml: `活稿 <code>${escapeHtml(state.draft.id)}</code> 已按 <strong>${escapeHtml(theme.name)}</strong> 提交到微信草稿箱，请登录公众号后台人工预览并发布。`,
        rawLog: formatCommandLog(data),
      });
    } catch (err) {
      closeModal("push-confirm-modal");
      setStatus(`推入微信草稿箱失败：${err.message}`);
      showResultModal({
        title: "推入微信草稿箱失败",
        ok: false,
        summaryHtml: escapeHtml(err.message),
        rawLog: err.data ? formatCommandLog(err.data) : err.message,
      });
    } finally {
      els.btnConfirmPush.disabled = false;
      els.btnConfirmPush.textContent = "确认推入微信草稿箱";
    }
  }

  async function executePullBackup() {
    const mediaId = els.backupMediaId.value.trim() || null;
    els.btnConfirmBackup.disabled = true;
    els.btnConfirmBackup.textContent = "拉回中…";
    setStatus("正在从微信草稿箱拉回备份…");

    try {
      const data = await apiJson("/api/wechat/pull-backup", {
        method: "POST",
        body: JSON.stringify({ media_id: mediaId }),
      });
      closeModal("backup-modal");
      const ok = data.ok !== false && (data.returncode === undefined || data.returncode === 0);
      setStatus(ok ? "已完成微信草稿备份拉回" : "拉回备份异常");
      showResultModal({
        title: "微信草稿发前备份回执",
        ok,
        summaryHtml: mediaId
          ? `指定 <code>${escapeHtml(mediaId)}</code> 拉回备份完成。`
          : `已执行 <code>--latest</code> 拉回最新微信草稿备份。`,
        rawLog: formatCommandLog(data),
      });
    } catch (err) {
      closeModal("backup-modal");
      setStatus(`拉回备份失败：${err.message}`);
      showResultModal({
        title: "拉回微信草稿备份失败",
        ok: false,
        summaryHtml: escapeHtml(err.message),
        rawLog: err.data ? formatCommandLog(err.data) : err.message,
      });
    } finally {
      els.btnConfirmBackup.disabled = false;
      els.btnConfirmBackup.textContent = "开始拉回备份";
    }
  }

  /* --------------------------------------------------------------------------
     Split Dragging
     -------------------------------------------------------------------------- */

  function initSplitResizer() {
    let dragging = false;
    const stage = $("studio-stage");

    els.splitHandle.addEventListener("mousedown", (e) => {
      if (state.view !== "split") return;
      e.preventDefault();
      dragging = true;
      els.splitHandle.classList.add("dragging");
      els.previewIframe.style.pointerEvents = "none";
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    });

    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const rect = stage.getBoundingClientRect();
      if (!rect.width) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(28, Math.min(72, pct));
      applySplitRatio(clamped);
    });

    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      els.splitHandle.classList.remove("dragging");
      els.previewIframe.style.pointerEvents = "";
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      const basis = parseFloat(els.editorPane.style.flexBasis);
      if (!Number.isNaN(basis)) writeStorage(STORAGE_KEYS.split, basis.toFixed(1));
      requestIframeHeightSync();
    });

    els.splitHandle.addEventListener("dblclick", () => {
      applySplitRatio(50);
      writeStorage(STORAGE_KEYS.split, "50");
      requestIframeHeightSync();
    });
  }

  /* --------------------------------------------------------------------------
     Event Wiring
     -------------------------------------------------------------------------- */

  function bindEvents() {
    // View switcher
    document.querySelectorAll(".seg-btn[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => applyView(btn.dataset.view));
    });

    // Shell toggles
    els.btnToggleDrawer.addEventListener("click", () => applyFocusMode(!state.focusMode));
    els.btnFocusMode.addEventListener("click", () => applyFocusMode(!state.focusMode));
    els.btnPhoneMode.addEventListener("click", () => applyPhoneMode(!state.phoneMode));
    els.btnShellTheme.addEventListener("click", () =>
      applyShellTheme(state.shellTheme === "dark" ? "light" : "dark")
    );

    // Drawer tabs
    document.querySelectorAll(".drawer-tab[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchDrawerTab(btn.dataset.tab));
    });

    // Drafts & Clips & Ledger controls
    els.draftSearch.addEventListener("input", renderDraftsList);
    els.btnNewDraft.addEventListener("click", startNewDraft);
    els.btnRefreshDrafts.addEventListener("click", fetchDraftsList);

    els.clipSearch.addEventListener("input", renderClipsList);
    els.btnFilterLinkedClips.addEventListener("click", () => {
      state.filterLinkedClips = !state.filterLinkedClips;
      els.btnFilterLinkedClips.setAttribute("aria-pressed", String(state.filterLinkedClips));
      renderClipsList();
    });
    els.btnRefreshClips.addEventListener("click", fetchClips);
    els.btnRefreshLedger.addEventListener("click", fetchTasteLedger);

    // Editor inputs & helpers
    els.draftTitle.addEventListener("input", () => {
      markDirty();
      scheduleRender(260);
    });
    els.draftBody.addEventListener("input", () => {
      markDirty();
      updateCursorInfo();
      scheduleRender(260);
    });
    els.draftBody.addEventListener("keyup", updateCursorInfo);
    els.draftBody.addEventListener("click", updateCursorInfo);
    els.draftBody.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        insertAtTextareaCursor(els.draftBody, "  ");
        markDirty();
        scheduleRender(260);
      }
    });

    document.querySelectorAll(".md-btn[data-md]").forEach((btn) => {
      btn.addEventListener("click", () => handleMdHelper(btn.dataset.md));
    });
    els.btnQuickClips.addEventListener("click", () => switchDrawerTab("clips"));

    // Preview toolbar
    els.btnCopyRich.addEventListener("click", async () => {
      const html = state.lastRender.clipboard_html || state.lastRender.html;
      if (!html) {
        showToast("暂无可复制的排版内容", "info");
        return;
      }
      const ok = await copyRichHtml(html);
      if (ok && state.lastRender.clipboard_warning) {
        showToast(`已复制排版富文本（提示：${state.lastRender.clipboard_warning}）`, "info", 3800);
      } else {
        showToast(
          ok ? "已复制微信富文本，可直接 Ctrl+V 到公众号后台" : "复制富文本失败，请检查浏览器剪贴板权限",
          ok ? "success" : "error",
          3000
        );
      }
    });
    els.btnRerender.addEventListener("click", triggerRenderNow);

    // Gallery modal
    els.btnOpenGallery.addEventListener("click", () => openModal("gallery-modal"));
    els.gallerySearch.addEventListener("input", (e) => {
      state.galleryQuery = e.target.value;
      renderGalleryGrid();
    });
    document.querySelectorAll(".tone-pill[data-tone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.galleryTone = btn.dataset.tone;
        document.querySelectorAll(".tone-pill[data-tone]").forEach((b) =>
          b.classList.toggle("active", b.dataset.tone === state.galleryTone)
        );
        renderGalleryGrid();
      });
    });

    // Bottom action bar
    els.metaDraftId.addEventListener("click", async () => {
      if (!state.draft.id) return;
      const ok = await copyPlainText(state.draft.id);
      if (ok) showToast(`已复制活稿 ID：${state.draft.id}`, "success", 2000);
    });
    els.btnSave.addEventListener("click", () => saveDraft());
    els.btnDryRun.addEventListener("click", runDryRun);
    els.btnPullBackup.addEventListener("click", () => {
      els.backupMediaId.value = "";
      openModal("backup-modal");
    });
    els.btnPushWechat.addEventListener("click", openPushConfirmation);

    // Modal confirm buttons
    els.btnConfirmPush.addEventListener("click", executeWechatPush);
    els.btnConfirmBackup.addEventListener("click", executePullBackup);
    els.btnCopyResultLog.addEventListener("click", async () => {
      const ok = await copyPlainText(state.lastResultRawText);
      showToast(ok ? "已复制回执日志" : "复制失败", ok ? "success" : "error", 2000);
    });
    els.btnConflictCopy.addEventListener("click", async () => {
      const dump = `# ${els.draftTitle.value}\n\n${els.draftBody.value}`;
      const ok = await copyPlainText(dump);
      showToast(ok ? "已复制当前本地稿件到剪贴板" : "复制失败", ok ? "success" : "error", 2600);
    });
    els.btnConflictReload.addEventListener("click", async () => {
      closeModal("conflict-modal");
      if (state.draft.id) {
        await loadDraft(state.draft.id);
        showToast("已重新加载 TraceMesh 最新版本", "info", 2400);
      }
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });

    // Global keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveDraft();
      } else if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        applyFocusMode(!state.focusMode);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openModal("gallery-modal");
      } else if (e.key === "Escape") {
        closeAllModals();
      }
    });

    // Messages from isolated preview iframe
    window.addEventListener("message", async (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "qiao-iframe-height" && typeof msg.height === "number") {
        const minH = state.phoneMode ? 520 : 560;
        els.previewIframe.style.height = `${Math.max(minH, Math.ceil(msg.height))}px`;
      } else if (msg.type === "qiao-copy-ai" && typeof msg.text === "string") {
        const promptText = formatForAiPrompt(msg.text);
        let ok = Boolean(msg.copied);
        if (!ok) {
          ok = await copyPlainText(promptText);
        }
        const charCount = msg.text.trim().length;
        showToast(
          ok
            ? `已复制段落给 AI（${charCount} 字），可直接粘贴对话`
            : "复制失败，请检查剪贴板权限",
          ok ? "success" : "error",
          2800
        );
      } else if (msg.type === "qiao-shortcut-save") {
        saveDraft();
      } else if (msg.type === "qiao-shortcut-esc") {
        closeAllModals();
      }
    });

    // Warn before leaving with unsaved edits
    window.addEventListener("beforeunload", (e) => {
      if (state.isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });

    initSplitResizer();
  }

  /* --------------------------------------------------------------------------
     Bootstrap
     -------------------------------------------------------------------------- */

  async function fetchThemes() {
    try {
      const data = await apiJson("/api/themes");
      const raw = Array.isArray(data) ? data : data.themes || [];
      state.themes = raw.map(normalizeTheme).filter((t) => t.id);
      state.themeMap = new Map(state.themes.map((t) => [t.id, t]));
    } catch (err) {
      // Graceful fallback so featured bar still renders
      state.themes = FEATURED_SPECS.map((s) =>
        normalizeTheme({
          id: s.id,
          name: s.fallbackName,
          accent: s.fallbackAccent,
          is_dark: s.isDark,
          featured: true,
          category: "精选",
        })
      );
      state.themeMap = new Map(state.themes.map((t) => [t.id, t]));
      showToast(`读取模板列表失败：${err.message}`, "error", 3800);
    }
  }

  async function bootstrap() {
    // Restore shell preferences
    applyShellTheme(readStorage(STORAGE_KEYS.shell, "light"), false);
    applyFocusMode(readStorage(STORAGE_KEYS.focus, "false") === "true", false);
    applyPhoneMode(readStorage(STORAGE_KEYS.phone, "false") === "true", false);
    applyView(readStorage(STORAGE_KEYS.view, "split"), false);
    applySplitRatio(readStorage(STORAGE_KEYS.split, "50"));

    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const requestedDraft = params.get("draft");
    const requestedTheme = params.get("theme");

    // Pre-apply theme preference immediately so early ?draft= render uses the right theme
    const savedTheme = readStorage(STORAGE_KEYS.theme, "xh_kami_pine");
    state.activeTheme = requestedTheme || savedTheme || "xh_kami_pine";
    renderFeaturedRibbon();

    const tasks = [fetchThemes(), fetchDraftsList(), fetchClips(), fetchTasteLedger()];
    if (requestedDraft) {
      tasks.push(loadDraft(requestedDraft));
    }
    await Promise.allSettled(tasks);

    // Validate selected theme once full 99-theme catalog has loaded
    if (requestedTheme && state.themeMap.has(requestedTheme)) {
      state.activeTheme = requestedTheme;
    } else if (savedTheme && state.themeMap.has(savedTheme)) {
      state.activeTheme = savedTheme;
    } else if (state.themeMap.has("xh_kami_pine")) {
      state.activeTheme = "xh_kami_pine";
    } else if (state.themes.length) {
      state.activeTheme = state.themes[0].id;
    }

    renderFeaturedRibbon();

    if (requestedDraft) {
      if (state.lastRender.theme !== state.activeTheme) {
        await triggerRenderNow();
      } else {
        renderIframeFromCache(true);
      }
    } else if (state.drafts.length > 0) {
      await loadDraft(state.drafts[0].id);
    } else {
      updateDraftChrome();
      await triggerRenderNow();
    }
  }

  bootstrap();
})();
