(() => {
  "use strict";

  const STATUS_LABELS = {
    unverified: "Unverified (2014)",
    up_to_date: "Up to Date",
    updated: "Updated Info",
    outdated: "Outdated",
    inactive: "Inactive / Left",
  };

  const OUTCOME_META = {
    positive: {
      label: "Positive",
      shortLabel: "Positive",
      icon: "✓",
      cls: "outcome-positive",
    },
    neutral: {
      label: "Neutral (Message Sent)",
      shortLabel: "Msg Sent",
      icon: "•",
      cls: "outcome-neutral",
    },
    unable: {
      label: "Negative (Unable to Contact)",
      shortLabel: "Unable to Contact",
      icon: "⊘",
      cls: "outcome-unable",
    },
    rejected: {
      label: "Negative (Rejected)",
      shortLabel: "Rejected",
      icon: "✕",
      cls: "outcome-rejected",
    },
  };

  // ================= STATE =================
  // Straight-line miles from downtown Austin, from the best location on file.
  function distanceText(d, long) {
    const n = Number(d.miles).toLocaleString();
    return `${d.approx ? "~" : ""}${n} mi${long ? "" : " from Austin"}${d.basis === "old_office" ? " ?" : ""}`;
  }
  function distanceBasisText(d) {
    const how = {
      address: d.approx ? "from the city of their updated address" : "from their updated address",
      city: `from ${d.place || "their current city or state"} (city or state only)`,
      office: d.approx ? "from the city of their office" : "from their office address",
      old_office: "from their 2014 office; they have since left that company, so this is a guess",
    }[d.basis] || "";
    return `Straight line, ${how}`;
  }
  const PRIORITY_LABELS = {
    1: "Top: owner, manager or trader at a small/medium company",
    2: "High: marketer or adviser at a small/medium company, or a decision-maker at a mid-sized one",
    3: "Low: decision-maker at a large company",
    4: "Lowest: support role, large-company marketer, or outside the industry",
  };
  const state = {
    tab: "contacts",
    facets: null,
    overview: null,
    contacts: {
      q: "", company_id: "", office_id: "", country: "", state: "", city: "",
      letter: "", page_min: "", page_max: "",
      info_status: "", contacted: "", priority: "", max_miles: "", has_contacted: false, has_notes: false,
      has_cell: false, has_yahoo: false, has_fax: false,
      sort: "page", dir: "asc", page: 1, per_page: 50,
    },
    companies: {
      q: "", letter: "", country: "", state: "", city: "", info_status: "",
      sort: "name", dir: "asc", page: 1, per_page: 48,
    },
    offices: {
      q: "", company_id: "", country: "", state: "", city: "", info_status: "",
      sort: "contacts", dir: "desc", page: 1, per_page: 50,
    },
    bookPage: 10,
    refSubtab: "toc",
    refSearch: "",
    activeDrawer: null,
  };

  // ================= IN-APP NAVIGATION HISTORY =================
  const TAB_LABELS = {
    contacts: "Contacts",
    companies: "Companies",
    offices: "Offices",
    map: "Map",
    pages: "Book Pages",
    overview: "Overview & Index",
  };
  const navHistory = [];
  const MAX_NAV_HISTORY = 50;

  function captureViewSnapshot() {
    return {
      tab: state.tab,
      bookPage: state.bookPage,
      refSubtab: state.refSubtab,
      contacts: { ...state.contacts },
      companies: { ...state.companies },
      offices: { ...state.offices },
      drawer: state.activeDrawer ? { ...state.activeDrawer } : null,
    };
  }

  function viewLabel(snap) {
    if (!snap) return "Back";
    if (snap.drawer && snap.drawer.title) return snap.drawer.title;
    if (snap.tab === "pages") return `Book Page ${snap.bookPage}`;
    if (snap.tab === "overview") return snap.refSubtab === "index" ? "Name Index" : "Overview";
    if (snap.tab === "contacts") {
      const f = snap.contacts || {};
      if (f.q || f.company_id || f.office_id || f.city || f.state || f.info_status || f.contacted || f.has_contacted || f.priority || f.max_miles) {
        return "Contacts (filtered)";
      }
      return "Contacts";
    }
    return TAB_LABELS[snap.tab] || "Previous View";
  }

  function sameView(a, b) {
    if (!a || !b) return false;
    if (a.tab !== b.tab) return false;
    if (a.tab === "pages" && a.bookPage !== b.bookPage) return false;
    if (a.tab === "overview" && a.refSubtab !== b.refSubtab) return false;
    const ad = a.drawer;
    const bd = b.drawer;
    if (Boolean(ad) !== Boolean(bd)) return false;
    if (ad && bd && (ad.type !== bd.type || ad.id !== bd.id)) return false;
    if (!ad && a.tab === "contacts") {
      const keys = ["q", "company_id", "office_id", "country", "state", "city", "letter", "info_status", "contacted", "has_contacted", "priority", "max_miles", "has_notes", "page"];
      for (const k of keys) {
        if ((a.contacts || {})[k] !== (b.contacts || {})[k]) return false;
      }
    }
    return true;
  }

  function updateBackButtons() {
    const prev = navHistory.length ? navHistory[navHistory.length - 1] : null;
    const label = prev ? viewLabel(prev) : "Back";
    const tip = prev ? `Back to ${label} (Alt+Left)` : "No previous view yet";

    const appBtn = $("appBackBtn");
    const appLbl = $("appBackLabel");
    if (appBtn && appLbl) {
      appBtn.disabled = !prev;
      appBtn.title = tip;
      appBtn.setAttribute("aria-label", prev ? `Back to ${label}` : "Go back to previous view");
      appLbl.textContent = prev ? label : "Back";
    }

    const drBtn = $("drawerBackBtn");
    const drLbl = $("drawerBackLabel");
    if (drBtn && drLbl) {
      drBtn.classList.toggle("hidden", !prev);
      drBtn.disabled = !prev;
      drBtn.title = tip;
      drBtn.setAttribute("aria-label", prev ? `Back to ${label}` : "Go back to previous view");
      drLbl.textContent = prev ? `Back to ${label}` : "Back";
    }
  }

  function pushHistory(snap = null) {
    const entry = snap || captureViewSnapshot();
    const top = navHistory.length ? navHistory[navHistory.length - 1] : null;
    if (top && sameView(top, entry)) return;
    navHistory.push(entry);
    if (navHistory.length > MAX_NAV_HISTORY) navHistory.shift();
    updateBackButtons();
  }

  function syncCompaniesInputs() {
    const f = state.companies;
    $("coSearch").value = f.q;
    $("coCountry").value = f.country;
    $("coState").value = f.state;
    $("coCity").value = f.city;
    $("coInfoStatus").value = f.info_status;
    $("coSort").value = `${f.sort}:${f.dir}`;
    if (state.facets) {
      const sel = (ch) => {
        f.letter = ch;
        f.page = 1;
        renderAlphaStrip($("coAlphaStrip"), state.facets.company_letters, ch, sel);
        loadCompanies();
      };
      renderAlphaStrip($("coAlphaStrip"), state.facets.company_letters, f.letter, sel);
    }
  }

  function syncOfficesInputs() {
    const f = state.offices;
    $("oSearch").value = f.q;
    $("oCompany").value = f.company_id;
    $("oCountry").value = f.country;
    $("oState").value = f.state;
    $("oCity").value = f.city;
    $("oInfoStatus").value = f.info_status;
    $("oSort").value = `${f.sort}:${f.dir}`;
    renderOfficeStatePills();
  }

  async function goBack() {
    if (!navHistory.length) return;
    const target = navHistory.pop();
    updateBackButtons();

    const contactsChanged = JSON.stringify(state.contacts) !== JSON.stringify(target.contacts);
    const companiesChanged = JSON.stringify(state.companies) !== JSON.stringify(target.companies);
    const officesChanged = JSON.stringify(state.offices) !== JSON.stringify(target.offices);
    const tabChanged = state.tab !== target.tab;
    const bookPageChanged = state.bookPage !== target.bookPage;
    const refSubtabChanged = state.refSubtab !== target.refSubtab;

    Object.assign(state.contacts, target.contacts);
    Object.assign(state.companies, target.companies);
    Object.assign(state.offices, target.offices);
    state.bookPage = target.bookPage;
    state.refSubtab = target.refSubtab;

    syncContactsInputs();
    syncCompaniesInputs();
    syncOfficesInputs();
    document.querySelectorAll(".subtab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.subtab === state.refSubtab);
    });

    if (tabChanged) {
      switchTab(target.tab, { recordHistory: false });
    } else if (target.tab === "contacts" && contactsChanged) {
      loadContacts();
    } else if (target.tab === "companies" && companiesChanged) {
      loadCompanies();
    } else if (target.tab === "offices" && officesChanged) {
      loadOffices();
    } else if (target.tab === "pages" && bookPageChanged) {
      loadBookPage(target.bookPage, { recordHistory: false });
    } else if (target.tab === "overview" && refSubtabChanged) {
      loadRefList();
    }

    if (target.drawer) {
      const { type, id } = target.drawer;
      if (type === "contact") await openContactDrawer(id, { recordHistory: false });
      else if (type === "company") await openCompanyDrawer(id, { recordHistory: false });
      else if (type === "office") await openOfficeDrawer(id, { recordHistory: false });
    } else {
      closeDrawer({ recordHistory: false });
    }
    updateBackButtons();
  }

  // ================= HELPERS =================
  const $ = (id) => document.getElementById(id);

  function esc(val) {
    if (val === null || val === undefined) return "";
    return String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function todayIsoDate() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function debounce(fn, ms = 200) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  }

  const API_BASE =
    (document.querySelector('meta[name="cod-base"]')?.getAttribute("content") || "").replace(/\/$/, "");
  const withBase = (path) => (path.startsWith("/api/") ? `${API_BASE}${path}` : path);

  async function apiGet(path, params = {}) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== "" && v !== null && v !== undefined && v !== false) {
        qs.set(k, v === true ? "1" : String(v));
      }
    }
    const basePath = withBase(path);
    const url = qs.toString() ? `${basePath}?${qs.toString()}` : basePath;
    const res = await fetch(url, { credentials: "same-origin" });
    if (res.status === 401) {
      window.location.reload();
      throw new Error("Admin session expired");
    }
    if (!res.ok) throw new Error(`API error ${res.status}`);
    return res.json();
  }

  async function apiSend(method, path, payload = null) {
    const opts = { method, headers: {}, credentials: "same-origin" };
    if (payload !== null) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(payload);
    }
    const res = await fetch(withBase(path), opts);
    if (res.status === 401) {
      window.location.reload();
      throw new Error("Admin session expired");
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `API error ${res.status}`);
    return data;
  }

  let toastTimer;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2400);
  }

  async function copyText(text, label = "Copied") {
    const plain = String(text ?? "");
    const preview = plain.length > 64 || plain.includes("\n")
      ? `${label} copied to clipboard`
      : `${label}: ${plain}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(plain);
        showToast(preview);
        return;
      }
      throw new Error("Clipboard API unavailable");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = plain;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;color:#000;background:#fff;";
      const onCopy = (e) => {
        if (!e.clipboardData) return;
        e.preventDefault();
        e.clipboardData.setData("text/plain", plain);
      };
      document.addEventListener("copy", onCopy, { once: true, capture: true });
      document.body.appendChild(ta);
      try {
        ta.focus({ preventScroll: true });
        ta.select();
        document.execCommand("copy");
      } finally {
        document.removeEventListener("copy", onCopy, { capture: true });
        ta.remove();
      }
      showToast(preview);
    }
  }

  function initPlainTextCopy() {
    // Strip dark-mode HTML styling (e.g. white foreground color) whenever the user
    // copies text manually with Cmd/Ctrl+C so pasting into Gmail stays plain text.
    document.addEventListener("copy", (e) => {
      if (e.defaultPrevented || !e.clipboardData) return;
      const active = document.activeElement;
      const isTextControl =
        active &&
        (active.tagName === "TEXTAREA" ||
          (active.tagName === "INPUT" &&
            (!active.type || /^(text|search|url|tel|email)$/i.test(active.type))));
      let plain = "";
      if (
        isTextControl &&
        typeof active.selectionStart === "number" &&
        typeof active.selectionEnd === "number" &&
        active.selectionEnd > active.selectionStart
      ) {
        plain = active.value.slice(active.selectionStart, active.selectionEnd);
      } else {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) plain = sel.toString();
      }
      if (!plain) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", plain);
    });
  }

  function pageRangeLabel(start, end) {
    return start === end ? `p. ${start}` : `pp. ${start}–${end}`;
  }

  function statusBadgeHtml(status) {
    const key = STATUS_LABELS[status] ? status : "unverified";
    return `<span class="status-badge status-${key}">${esc(STATUS_LABELS[key])}</span>`;
  }

  function contactedBadgeHtml(contacted, outcome = "", contactedAt = "", compact = false) {
    if (!contacted) return "";
    const m = OUTCOME_META[outcome];
    const datePart = contactedAt && !compact ? " " + esc(contactedAt) : "";
    if (m) {
      const text = compact ? m.icon : `${m.icon} ${m.shortLabel}${datePart}`;
      return `<span class="status-badge status-contacted ${m.cls}" title="Contacted — ${esc(m.label)}${contactedAt ? " (" + esc(contactedAt) + ")" : ""}">${text}</span>`;
    }
    const text = compact ? "✓" : `✓ Contacted${datePart}`;
    return `<span class="status-badge status-contacted">${text}</span>`;
  }

  function formatSavedClock() {
    return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  }

  let activeDrawerAutosaver = null;
  function disposeActiveAutosaver(flushPending = true) {
    if (!activeDrawerAutosaver) return;
    const prev = activeDrawerAutosaver;
    activeDrawerAutosaver = null;
    if (flushPending) prev.dispose();
    else prev.cancel();
  }

  function createAutosaver({ getPayload, saveFn, onState, onSaved, debounceMs = 650 }) {
    let timer = null;
    let dirty = false;
    let inFlight = false;
    let pendingAgain = false;
    let disposed = false;

    const flush = async (showSavedToast = false) => {
      if (disposed) return;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (!dirty && !showSavedToast) return;
      if (inFlight) {
        pendingAgain = true;
        return;
      }
      dirty = false;
      inFlight = true;
      onState("saving");
      try {
        const payload = getPayload();
        const saved = await saveFn(payload);
        if (!disposed && !pendingAgain && !dirty) {
          onSaved(saved, showSavedToast);
          onState("saved", saved);
        }
      } catch (err) {
        dirty = true;
        if (!disposed) {
          onState("error", err);
          showToast(`Save failed: ${err.message}`);
        }
      } finally {
        inFlight = false;
        if (pendingAgain && !disposed) {
          pendingAgain = false;
          dirty = true;
          flush(false);
        }
      }
    };

    const schedule = (immediate = false) => {
      if (disposed) return;
      dirty = true;
      onState("dirty");
      if (timer) clearTimeout(timer);
      if (immediate) flush(false);
      else timer = setTimeout(() => flush(false), debounceMs);
    };

    const cancel = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      dirty = false;
      pendingAgain = false;
      disposed = true;
    };

    const dispose = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (dirty && !inFlight) {
        dirty = false;
        try {
          const payload = getPayload();
          saveFn(payload).then(() => refreshCurrentTab()).catch(() => {});
        } catch {}
      }
      disposed = true;
    };

    return { schedule, flush, cancel, dispose, isDirty: () => dirty };
  }

  function renderContactMiniCard(c) {
    const u = c.user_update || {};
    const isDead = c.info_status === "outdated" || c.info_status === "inactive";
    const left2014 = hasLeft2014Company(u, { name: c.company_name }, { updated_name: c.company_updated_name });
    const outdatedSet = new Set(u.outdated_fields || []);

    const latestTitle = u.updated_title || (!left2014 ? c.title : "");
    const oldTitle = u.updated_title ? (c.title && c.title !== u.updated_title ? c.title : "") : (left2014 ? c.title : "");

    const rightBits = [];
    // Prefer updated phone/cell; if left2014, fall back to potentially valid 2014 cell (NOT old 2014 office phone)
    if (u.updated_phone) {
      const mk = outdatedSet.has("phone");
      rightBits.push(`<div class="mono${mk ? " outdated-field is-marked-outdated" : " latest-mono"}">${esc(u.updated_phone)}</div>`);
    } else if (u.updated_cell) {
      const mk = outdatedSet.has("cell");
      rightBits.push(`<div class="mono${mk ? " outdated-field is-marked-outdated" : " latest-mono"}">${esc(u.updated_cell)}</div>`);
    } else if (c.cell && (!isDead || u.info_status === "updated")) {
      const mk = outdatedSet.has("cell");
      rightBits.push(`<div class="mono${mk ? " outdated-field is-marked-outdated" : ""}">Cell: ${esc(c.cell)}</div>`);
    } else if (!left2014 && c.phone) {
      const mk = outdatedSet.has("phone");
      rightBits.push(`<div class="mono${mk ? " outdated-field is-marked-outdated" : ""}">${esc(c.phone)}</div>`);
    }

    if (u.updated_email) {
      const mk = outdatedSet.has("email");
      rightBits.push(`<div class="mono${mk ? " outdated-field is-marked-outdated" : " latest-mono"}" style="font-size:11.5px">${esc(u.updated_email)}</div>`);
    } else if (c.email && (!left2014 || isPersonalEmail(c.email))) {
      const mk = outdatedSet.has("email");
      rightBits.push(`<div class="${mk ? "outdated-field is-marked-outdated" : "muted"}" style="font-size:11.5px">${esc(c.email)}</div>`);
    }

    return `
      <div class="mini-card js-d-contact${c.info_status === "inactive" ? " is-inactive-row" : ""}" data-contact-id="${c.contact_id}">
        <div style="min-width:0">
          <div class="contact-name">${esc(c.full_name)}</div>
          ${u.updated_company ? `<div class="latest-sub">${esc(u.updated_company)}</div>` : ""}
          ${latestTitle ? `<div class="contact-title">${esc(latestTitle)}</div>` : ""}
          ${oldTitle ? `<div class="outdated-field">2014: ${esc(oldTitle)}</div>` : ""}
          <div class="badge-stack" style="margin-top:4px">
            ${statusBadgeHtml(c.info_status)}
            ${contactedBadgeHtml(c.contacted, u.contacted_outcome || c.contacted_outcome, u.contacted_at, false)}
            ${u.outreach_notes ? `<span class="status-badge status-outreach-note">Outreach Note</span>` : ""}
            ${u.notes ? `<span class="status-badge status-note">Note</span>` : ""}
          </div>
        </div>
        <div style="text-align:right;font-size:12px;flex-shrink:0">
          ${rightBits.join("")}
        </div>
      </div>`;
  }

  function statusOptionsHtml(selected) {
    const cur = STATUS_LABELS[selected] ? selected : "unverified";
    return Object.entries(STATUS_LABELS)
      .map(([k, lbl]) => `<option value="${k}"${cur === k ? " selected" : ""}>${esc(lbl)}</option>`)
      .join("");
  }

  function renderPagination(container, page, totalPages, onPage) {
    if (totalPages <= 1) {
      container.innerHTML = "";
      return;
    }
    const buttons = [];
    const addBtn = (label, targetPage, disabled = false, active = false) => {
      buttons.push(
        `<button class="pg-btn${active ? " active" : ""}" data-pg="${targetPage}" ${disabled ? "disabled" : ""}>${label}</button>`
      );
    };
    addBtn("‹ Prev", page - 1, page <= 1);
    const windowPages = new Set([1, totalPages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= totalPages));
    const sorted = [...windowPages].sort((a, b) => a - b);
    let prev = 0;
    for (const p of sorted) {
      if (prev && p - prev > 1) buttons.push(`<span class="muted">…</span>`);
      addBtn(String(p), p, false, p === page);
      prev = p;
    }
    addBtn("Next ›", page + 1, page >= totalPages);
    container.innerHTML = buttons.join("");
    container.querySelectorAll("button[data-pg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = Number(btn.dataset.pg);
        if (p >= 1 && p <= totalPages && p !== page) onPage(p);
      });
    });
  }

  function refreshCurrentTab() {
    state.overview = null;
    if (state.tab === "contacts") loadContacts();
    else if (state.tab === "companies") loadCompanies();
    else if (state.tab === "offices") loadOffices();
    else if (state.tab === "pages") loadBookPage(state.bookPage);
    else if (state.tab === "overview") loadOverview();
  }

  // ================= AUTO-GROWING FIELDS =================
  // Detail-panel fields grow to show everything typed or loaded into them.
  function fitField(t) {
    t.style.height = "auto";
    t.style.height = (t.scrollHeight + 2) + "px";
  }
  function initAutoGrow() {
    document.addEventListener("input", (e) => {
      const t = e.target;
      if (!(t instanceof HTMLTextAreaElement) || !t.classList.contains("auto-grow")) return;
      if (t.classList.contains("one-line") && /[\r\n]/.test(t.value)) {
        const pos = t.selectionStart;
        t.value = t.value.replace(/[\r\n]+/g, " ");
        t.selectionStart = t.selectionEnd = pos;
      }
      fitField(t);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target instanceof HTMLTextAreaElement && e.target.classList.contains("one-line")) e.preventDefault();
    });
    const fitAll = () => document.querySelectorAll("textarea.auto-grow").forEach(fitField);
    new MutationObserver((muts) => {
      if (muts.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches?.("textarea.auto-grow") || n.querySelector?.("textarea.auto-grow"))))) {
        requestAnimationFrame(fitAll);
        setTimeout(fitAll, 350); // again once the panel has finished sliding in
      }
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", fitAll);
  }

  // ================= THEME =================
  function initTheme() {
    // Dark is the default; light only when the user chose it.
    const saved = localStorage.getItem("cod_theme");
    document.documentElement.setAttribute("data-theme", saved === "light" ? "light" : "dark");
    $("themeToggle").addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.setAttribute("data-theme", "light");
        localStorage.setItem("cod_theme", "light");
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("cod_theme", "dark");
      }
    });
  }

  // ================= TABS =================
  function switchTab(tabName, opts = {}) {
    const recordHistory = opts.recordHistory !== false;
    if (recordHistory && (tabName !== state.tab || state.activeDrawer)) {
      pushHistory();
    }
    if (state.activeDrawer && opts.keepDrawer !== true) {
      closeDrawer({ recordHistory: false });
    }
    state.tab = tabName;
    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `panel-${tabName}`);
    });
    if (window.location.hash !== `#${tabName}`) {
      history.replaceState(null, "", `#${tabName}`);
    }
    if (tabName === "contacts") loadContacts();
    else if (tabName === "companies") loadCompanies();
    else if (tabName === "offices") loadOffices();
    else if (tabName === "pages") loadBookPage(state.bookPage, { recordHistory: false });
    else if (tabName === "overview") loadOverview();
    else if (tabName === "map" && window.CrudeMap) window.CrudeMap.show();
    updateBackButtons();
  }

  // ================= FACETS INIT =================
  function populateSelect(selectEl, items, defaultLabel, formatLabel = (x) => x.value, valueFn = (x) => x.value) {
    const cur = selectEl.value;
    selectEl.innerHTML =
      `<option value="">${esc(defaultLabel)}</option>` +
      items.map((x) => `<option value="${esc(valueFn(x))}">${esc(formatLabel(x))}</option>`).join("");
    selectEl.value = cur;
  }

  function renderAlphaStrip(el, letters, activeLetter, onSelect) {
    const html = [
      `<button class="alpha-btn${activeLetter === "" ? " active" : ""}" data-letter="">All</button>`,
      ...letters.map(
        (x) =>
          `<button class="alpha-btn${activeLetter === x.letter ? " active" : ""}" data-letter="${esc(x.letter)}" title="${x.count} entries">${esc(x.letter)}</button>`
      ),
    ];
    el.innerHTML = html.join("");
    el.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => onSelect(b.dataset.letter));
    });
  }

  async function initFacets() {
    const facets = await apiGet("/api/facets");
    state.facets = facets;

    populateSelect($("cCompany"), facets.companies, `All ${facets.companies.length} companies`, (c) => `${c.name} (${c.contact_count})`, (c) => c.id);
    populateSelect($("oCompany"), facets.companies, "All companies", (c) => `${c.name} (${c.office_count})`, (c) => c.id);
    populateSelect($("pgCompanyJump"), facets.companies, "Jump to company…", (c) => `${c.name} (p. ${c.start_page})`, (c) => c.start_page);

    for (const id of ["cCountry", "coCountry", "oCountry"]) {
      populateSelect($(id), facets.countries, "All countries", (x) => `${x.value} (${x.contacts})`);
    }
    for (const id of ["cState", "coState", "oState"]) {
      populateSelect($(id), facets.states, "All states", (x) => `${x.value} — ${x.country} (${x.contacts})`);
    }
    for (const id of ["cCity", "coCity", "oCity"]) {
      populateSelect(
        $(id),
        facets.cities,
        "All cities",
        (x) => `${x.value}${x.state_province ? ", " + x.state_province : ""} (${x.contacts})`
      );
    }

    const selectContactLetter = (ch) => {
      state.contacts.letter = ch;
      state.contacts.page = 1;
      renderAlphaStrip($("cAlphaStrip"), facets.contact_letters, ch, selectContactLetter);
      loadContacts();
    };
    renderAlphaStrip($("cAlphaStrip"), facets.contact_letters, state.contacts.letter, selectContactLetter);

    const selectCompanyLetter = (ch) => {
      state.companies.letter = ch;
      state.companies.page = 1;
      renderAlphaStrip($("coAlphaStrip"), facets.company_letters, ch, selectCompanyLetter);
      loadCompanies();
    };
    renderAlphaStrip($("coAlphaStrip"), facets.company_letters, state.companies.letter, selectCompanyLetter);

    renderOfficeStatePills();
  }

  function renderOfficeStatePills() {
    if (!state.facets) return;
    const top = state.facets.states.slice(0, 12);
    const cur = state.offices.state;
    const pills = [
      `<button class="state-pill${cur === "" ? " active" : ""}" data-st="">All States</button>`,
      ...top.map(
        (s) =>
          `<button class="state-pill${cur === s.value ? " active" : ""}" data-st="${esc(s.value)}">${esc(s.value)} <span class="pill-num">${s.offices}</span></button>`
      ),
    ];
    $("oStatePills").innerHTML = pills.join("");
    $("oStatePills").querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        state.offices.state = b.dataset.st;
        $("oState").value = b.dataset.st;
        state.offices.page = 1;
        renderOfficeStatePills();
        loadOffices();
      });
    });
  }

  // ================= GLOBAL QUICK SEARCH =================
  function initGlobalSearch() {
    const input = $("globalSearch");
    const box = $("quickResults");

    const runQuick = debounce(async () => {
      const q = input.value.trim();
      if (!q) {
        box.classList.add("hidden");
        box.innerHTML = "";
        return;
      }
      const data = await apiGet("/api/search", { q, limit: 5 });
      const parts = [];
      if (data.companies.length) {
        parts.push(`<div class="qr-group-title">Companies</div>`);
        for (const co of data.companies) {
          const coDead = co.info_status === "outdated" || co.info_status === "inactive";
          parts.push(`
            <button class="qr-item" data-type="company" data-id="${co.id}">
              <div class="qr-main">
                <div class="qr-name${!co.updated_name && coDead ? " outdated-field" : ""}">${esc(co.updated_name || co.name)}${co.updated_name ? ` <span class="outdated-field">· 2014: ${esc(co.name)}</span>` : ""}</div>
                <div class="qr-sub">${co.contact_count} contacts · ${co.office_count} offices</div>
              </div>
              <div class="badge-stack">${statusBadgeHtml(co.info_status)}<span class="page-badge">${pageRangeLabel(co.start_page, co.end_page)}</span></div>
            </button>`);
        }
      }
      if (data.offices.length) {
        parts.push(`<div class="qr-group-title">Offices</div>`);
        for (const o of data.offices) {
          const loc = [o.city, o.state_province, o.country].filter(Boolean).join(", ");
          const oDead = o.info_status === "outdated" || o.info_status === "inactive";
          parts.push(`
            <button class="qr-item" data-type="office" data-id="${o.id}">
              <div class="qr-main">
                <div class="qr-name">${esc(o.company_updated_name || o.company_name)}${o.company_updated_name ? ` <span class="outdated-field">· 2014: ${esc(o.company_name)}</span>` : ""}</div>
                <div class="qr-sub${!o.updated_address && oDead ? " outdated-field" : ""}">${esc((o.updated_address || o.full_address).replace(/\n/g, ", "))}</div>
              </div>
              <span class="stat-pill subtle">${o.contact_count} · ${esc(loc)}</span>
            </button>`);
        }
      }
      if (data.contacts.length) {
        parts.push(`<div class="qr-group-title">Contacts</div>`);
        for (const c of data.contacts) {
          const u = c.user_update || {};
          const left2014 = hasLeft2014Company(u, { name: c.company_name }, { updated_name: c.company_updated_name });
          const latestCo = u.updated_company || (!left2014 ? (c.company_updated_name || c.company_name) : `Left ${c.company_name}`);
          const latestTitle = u.updated_title || (!left2014 ? c.title : "");
          const latestPhone = u.updated_phone || u.updated_cell || (left2014 ? c.cell : (c.phone || c.cell));
          const latestEmail = u.updated_email || (!left2014 || isPersonalEmail(c.email) ? c.email : "");
          parts.push(`
            <button class="qr-item" data-type="contact" data-id="${c.contact_id}">
              <div class="qr-main">
                <div class="qr-name">${esc(c.full_name)} <span class="${u.updated_company ? "latest-sub-inline" : (left2014 ? "outdated-field" : "muted")}">— ${esc(latestCo)}</span></div>
                <div class="qr-sub">${esc([latestTitle, latestPhone, latestEmail].filter(Boolean).join(" · "))}</div>
              </div>
              <div class="badge-stack">${statusBadgeHtml(c.info_status)}${contactedBadgeHtml(c.contacted, u.contacted_outcome, "", true)}${c.page_number > 0 ? `<span class="page-badge">p. ${c.page_number}</span>` : `<span class="page-badge" title="Added outside 2014 print directory">New</span>`}</div>
            </button>`);
        }
      }
      if (!parts.length) {
        parts.push(`<div class="empty-state" style="padding:20px">No matches for "${esc(q)}"</div>`);
      } else {
        parts.push(`<div class="qr-footer" id="qrApplyAll">Show all contacts matching "${esc(q)}" ›</div>`);
      }
      box.innerHTML = parts.join("");
      box.classList.remove("hidden");

      box.querySelectorAll(".qr-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          box.classList.add("hidden");
          const id = Number(btn.dataset.id);
          if (btn.dataset.type === "company") openCompanyDrawer(id);
          else if (btn.dataset.type === "office") openOfficeDrawer(id);
          else openContactDrawer(id);
        });
      });
      const applyAll = $("qrApplyAll");
      if (applyAll) {
        applyAll.addEventListener("click", () => {
          box.classList.add("hidden");
          applyGlobalToContacts(q);
        });
      }
    }, 170);

    input.addEventListener("input", runQuick);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && input.value.trim()) {
        box.classList.add("hidden");
        applyGlobalToContacts(input.value.trim());
      } else if (e.key === "Escape") {
        box.classList.add("hidden");
        input.blur();
      }
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".global-search-wrap")) {
        box.classList.add("hidden");
      }
    });

    document.addEventListener("keydown", (e) => {
      const inField = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
      if (e.key === "/" && !inField) {
        e.preventDefault();
        input.focus();
        input.select();
      } else if (e.key === "Escape") {
        closeDrawer();
      } else if (e.altKey && e.key === "ArrowLeft" && !inField) {
        e.preventDefault();
        goBack();
      }
    });
  }

  function applyGlobalToContacts(q) {
    pushHistory();
    resetContactsFilters(false);
    state.contacts.q = q;
    $("cSearch").value = q;
    switchTab("contacts", { recordHistory: false });
  }

  // ================= CONTACTS TAB =================
  function syncContactsInputs() {
    const f = state.contacts;
    $("cSearch").value = f.q;
    $("cCompany").value = f.company_id;
    $("cCountry").value = f.country;
    $("cState").value = f.state;
    $("cCity").value = f.city;
    $("cInfoStatus").value = f.info_status;
    $("cContacted").value = f.contacted;
    { const on = f.priority ? f.priority.split(",") : []; $("cPriority").querySelectorAll("input").forEach((i) => { i.checked = on.includes(i.value); }); }
    $("cMaxMiles").value = f.max_miles;
    $("cPageMin").value = f.page_min;
    $("cPageMax").value = f.page_max;
    $("cHasContacted").checked = f.has_contacted;
    $("cHasNotes").checked = f.has_notes;
    $("cHasCell").checked = f.has_cell;
    $("cHasYahoo").checked = f.has_yahoo;
    $("cHasFax").checked = f.has_fax;
    $("cSort").value = `${f.sort}:${f.dir}`;
    if (state.facets) {
      const sel = (ch) => {
        state.contacts.letter = ch;
        state.contacts.page = 1;
        syncContactsInputs();
        loadContacts();
      };
      renderAlphaStrip($("cAlphaStrip"), state.facets.contact_letters, f.letter, sel);
    }
  }

  function resetContactsFilters(reload = true) {
    Object.assign(state.contacts, {
      q: "", company_id: "", office_id: "", country: "", state: "", city: "",
      letter: "", page_min: "", page_max: "",
      info_status: "", contacted: "", priority: "", max_miles: "", has_contacted: false, has_notes: false,
      has_cell: false, has_yahoo: false, has_fax: false,
      sort: "page", dir: "asc", page: 1,
    });
    syncContactsInputs();
    if (reload) loadContacts();
  }

  function renderContactActiveFilterTags() {
    const f = state.contacts;
    const tags = [];
    const push = (label, clearFn) => tags.push({ label, clearFn });
    if (f.q) push(`Search: "${f.q}"`, () => { f.q = ""; });
    if (f.company_id && state.facets) {
      const co = state.facets.companies.find((x) => String(x.id) === String(f.company_id));
      push(`Company: ${co ? co.name : f.company_id}`, () => { f.company_id = ""; });
    }
    if (f.office_id) push(`Office #${f.office_id}`, () => { f.office_id = ""; });
    if (f.country) push(`Country: ${f.country}`, () => { f.country = ""; });
    if (f.state) push(`State: ${f.state}`, () => { f.state = ""; });
    if (f.city) push(`City: ${f.city}`, () => { f.city = ""; });
    if (f.info_status) push(`Status: ${STATUS_LABELS[f.info_status] || "Any User Edits"}`, () => { f.info_status = ""; });
    if (f.contacted === "1") push("Contacted", () => { f.contacted = ""; });
    else if (f.contacted === "0") push("Not Contacted", () => { f.contacted = ""; });
    else if (OUTCOME_META[f.contacted]) push(`Outcome: ${OUTCOME_META[f.contacted].label}`, () => { f.contacted = ""; });
    if (f.max_miles) push(`Within ${f.max_miles} mi of Austin`, () => { f.max_miles = ""; });
    if (f.priority) push(`Priority ${f.priority.split(",").map((p) => "P" + p).join(", ")}`, () => { f.priority = ""; });
    if (f.letter) push(`Last Name: ${f.letter}`, () => { f.letter = ""; });
    if (f.page_min || f.page_max) push(`Pages: ${f.page_min || 10}–${f.page_max || 153}`, () => { f.page_min = ""; f.page_max = ""; });
    if (f.has_contacted) push("Has Contacted", () => { f.has_contacted = false; });
    if (f.has_notes) push("Has Notes", () => { f.has_notes = false; });
    if (f.has_cell) push("Has Cell", () => { f.has_cell = false; });
    if (f.has_yahoo) push("Has Yahoo", () => { f.has_yahoo = false; });
    if (f.has_fax) push("Has Fax", () => { f.has_fax = false; });

    const el = $("cActiveFilters");
    el.innerHTML = tags
      .map((t, idx) => `<span class="filter-tag">${esc(t.label)} <button data-idx="${idx}" aria-label="Remove filter">×</button></span>`)
      .join("");
    el.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => {
        tags[Number(b.dataset.idx)].clearFn();
        f.page = 1;
        syncContactsInputs();
        loadContacts();
      });
    });
  }

  async function loadContacts() {
    const f = state.contacts;
    renderContactActiveFilterTags();

    const csvQs = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) {
      if (!["page", "per_page"].includes(k) && v !== "" && v !== false && v !== null) {
        csvQs.set(k, v === true ? "1" : String(v));
      }
    }
    $("cExportCsv").href = `${withBase("/api/export/contacts.csv")}${csvQs.toString() ? "?" + csvQs.toString() : ""}`;

    const data = await apiGet("/api/contacts", f);
    const start = data.total ? (data.page - 1) * data.per_page + 1 : 0;
    const end = Math.min(data.page * data.per_page, data.total);
    $("cResultSummary").textContent = data.total
      ? `Showing ${start.toLocaleString()}–${end.toLocaleString()} of ${data.total.toLocaleString()} contacts`
      : "No matching contacts";

    const tbody = $("cTableBody");
    if (!data.items.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No contacts matched your filters. Try broadening or resetting filters.</td></tr>`;
    } else {
      tbody.innerHTML = data.items
        .map((c) => {
          const u = c.user_update || {};
          const loc = [c.city, c.state_province].filter(Boolean).join(", ") || c.country || "—";
          const isDead = c.info_status === "outdated" || c.info_status === "inactive";
          const left2014 = hasLeft2014Company(u, { name: c.company_name }, { updated_name: c.company_updated_name });
          const outdatedSet = new Set(u.outdated_fields || []);

          // Contact column: latest title & region FIRST, superseded/outdated 2014 info AFTER & much dimmer
          const contactSubLines = [];
          if (u.updated_title) {
            contactSubLines.push(`<div class="latest-sub">${esc(u.updated_title)}</div>`);
            if (c.title && c.title !== u.updated_title) {
              contactSubLines.push(`<div class="outdated-field">2014: ${esc(c.title)}</div>`);
            }
          } else if (c.title) {
            contactSubLines.push(`<div class="${left2014 ? "outdated-field" : "contact-title"}">${left2014 ? "2014: " : ""}${esc(c.title)}</div>`);
          }
          if (u.updated_region) {
            contactSubLines.push(`<div class="latest-sub-muted">${esc(u.updated_region)}</div>`);
            if (c.region && c.region !== u.updated_region) {
              contactSubLines.push(`<div class="outdated-field">2014: ${esc(c.region)}</div>`);
            }
          } else if (c.region) {
            contactSubLines.push(`<div class="${left2014 ? "outdated-field" : "contact-region"}">${left2014 ? "2014: " : ""}${esc(c.region)}</div>`);
          }

          // Company column: latest company FIRST, 2014 company AFTER & much dimmer
          const displayCo = u.updated_company || (!left2014 && c.company_updated_name ? c.company_updated_name : "");
          const companyHtml = displayCo
            ? `<div class="latest-primary">${esc(displayCo)}</div>
               <button class="link-btn outdated-link js-open-company" data-company-id="${c.company_id}">2014: ${esc(c.company_name)}</button>`
            : `<button class="link-btn${left2014 ? " outdated-link" : ""} js-open-company" data-company-id="${c.company_id}">${left2014 ? "2014: " : ""}${esc(c.company_name)}</button>`;

          // Location column: latest location & distance FIRST; NEVER show outdated 2014 office or distance if they left!
          const latestLoc = u.location || (u.updated_address ? u.updated_address.split("\n")[0].trim() : "");
          const validDist = c.distance && c.distance.basis !== "old_office" ? c.distance : null;
          const distHtml = validDist
            ? `<div class="distance-line" title="${esc(distanceBasisText(validDist))}">${distanceText(validDist)}</div>`
            : "";
          let locHtml = "";
          if (latestLoc) {
            locHtml = `
              <div class="latest-primary">${esc(latestLoc)}</div>
              ${distHtml}
              ${!left2014 && c.office_id ? `<button class="link-btn outdated-link js-open-office" data-office-id="${c.office_id}">2014: ${esc(loc)}</button>` : ""}`;
          } else if (left2014) {
            locHtml = `<span class="outdated-field">—</span>`;
          } else {
            locHtml = `
              ${c.office_id
                ? `<button class="link-btn js-open-office" data-office-id="${c.office_id}" style="font-weight:500">${esc(loc)}</button>`
                : `<span class="muted">—</span>`}
              ${distHtml}`;
          }

          // Phone / Cell column: valid / possibly-valid numbers FIRST (updated phone/cell, then valid 2014 cell), stale 2014 office phone LAST & super dim
          const phones = [];
          const stalePhones = [];
          if (u.updated_phone) {
            const mk = outdatedSet.has("phone");
            (mk ? stalePhones : phones).push(`<div class="phone-line ${mk ? "outdated-field is-marked-outdated" : "latest-mono"}"><span class="phone-label">Ph</span>${esc(u.updated_phone)}</div>`);
          }
          if (u.updated_cell) {
            const mk = outdatedSet.has("cell");
            (mk ? stalePhones : phones).push(`<div class="phone-line ${mk ? "outdated-field is-marked-outdated" : "latest-mono"}"><span class="phone-label">Cell</span>${esc(u.updated_cell)}</div>`);
          }
          if (u.updated_fax && !u.updated_phone && !u.updated_cell) {
            const mk = outdatedSet.has("fax");
            (mk ? stalePhones : phones).push(`<div class="phone-line ${mk ? "outdated-field is-marked-outdated" : "latest-mono"}"><span class="phone-label">Fax</span>${esc(u.updated_fax)}</div>`);
          }
          if (c.cell && c.cell !== u.updated_cell) {
            const mk = !u.updated_cell && outdatedSet.has("cell");
            const dim = Boolean(u.updated_cell) || c.info_status === "inactive" || mk;
            (dim ? stalePhones : phones).push(`<div class="phone-line${dim ? " outdated-field" : ""}${mk ? " is-marked-outdated" : ""}"><span class="phone-label">${u.updated_cell ? "2014" : "Cell"}</span>${esc(c.cell)}</div>`);
          }
          if (c.phone && c.phone !== u.updated_phone) {
            const mk = !u.updated_phone && outdatedSet.has("phone");
            const dim = Boolean(u.updated_phone) || left2014 || mk;
            (dim ? stalePhones : phones).push(`<div class="phone-line${dim ? " outdated-field" : ""}${mk ? " is-marked-outdated" : ""}"><span class="phone-label">${u.updated_phone || left2014 ? "2014" : "Ph"}</span>${esc(c.phone)}</div>`);
          }
          if (c.fax && !c.phone && !c.cell && !u.updated_phone && !u.updated_cell && c.fax !== u.updated_fax) {
            const mk = !u.updated_fax && outdatedSet.has("fax");
            const dim = Boolean(u.updated_fax) || left2014 || mk;
            (dim ? stalePhones : phones).push(`<div class="phone-line${dim ? " outdated-field" : ""}${mk ? " is-marked-outdated" : ""}"><span class="phone-label">Fax</span>${esc(c.fax)}</div>`);
          }
          const allPhones = [...phones, ...stalePhones];

          // Email / Yahoo column: valid / updated / personal email FIRST; old company email LAST & super dim
          const emails = [];
          const staleEmails = [];
          if (u.updated_email) {
            const mk = outdatedSet.has("email");
            (mk ? staleEmails : emails).push(`<span class="email-text ${mk ? "outdated-field is-marked-outdated" : "latest-mono"}">${esc(u.updated_email)}</span>`);
          }
          if (u.updated_yahoo_id) {
            const mk = outdatedSet.has("yahoo_id");
            (mk ? staleEmails : emails).push(`<span class="yahoo-line ${mk ? "outdated-field is-marked-outdated" : "latest-mono"}">IM: ${esc(u.updated_yahoo_id)}</span>`);
          }
          if (c.email && c.email !== u.updated_email) {
            const mk = !u.updated_email && outdatedSet.has("email");
            const dim = Boolean(u.updated_email) || (left2014 && !isPersonalEmail(c.email)) || c.info_status === "inactive" || mk;
            (dim ? staleEmails : emails).push(`<span class="email-text${dim ? " outdated-field" : ""}${mk ? " is-marked-outdated" : ""}">${u.updated_email || (left2014 && !isPersonalEmail(c.email)) ? "2014: " : ""}${esc(c.email)}</span>`);
          }
          if (c.yahoo_id && c.yahoo_id !== u.updated_yahoo_id) {
            const mk = !u.updated_yahoo_id && outdatedSet.has("yahoo_id");
            const dim = Boolean(u.updated_yahoo_id) || c.info_status === "inactive" || mk;
            (dim ? staleEmails : emails).push(`<span class="yahoo-line${dim ? " outdated-field" : ""}${mk ? " is-marked-outdated" : ""}">Yahoo: ${esc(c.yahoo_id)}</span>`);
          }
          const allEmails = [...emails, ...staleEmails];

          const badges = [statusBadgeHtml(c.info_status)];
          if (u.priority) badges.push(`<span class="status-badge priority-badge priority-${u.priority}" title="Follow-up priority: ${PRIORITY_LABELS[u.priority]}">P${u.priority}</span>`);
          if (c.contacted) {
            badges.push(contactedBadgeHtml(c.contacted, u.contacted_outcome, u.contacted_at));
          }
          if (u.outreach_notes) {
            badges.push(`<span class="status-badge status-outreach-note" title="${esc(u.outreach_notes)}">Outreach Note</span>`);
          }
          if (u.notes) {
            badges.push(`<span class="status-badge status-note" title="${esc(u.notes)}">Note</span>`);
          }

          return `
            <tr data-contact-id="${c.contact_id}" class="${c.info_status === "inactive" ? "row-inactive" : ""}">
              <td class="col-page">
                ${c.page_number > 0
                  ? `<button class="page-badge js-goto-page" data-page="${c.page_number}" title="Open Book Page ${c.page_number}">${c.page_number}</button>`
                  : `<span class="page-badge" title="Added outside 2014 print directory">New</span>`}
              </td>
              <td>
                <div class="contact-name${c.info_status === "inactive" ? " is-inactive-name" : ""}">${esc(c.full_name)}</div>
                ${contactSubLines.join("")}
              </td>
              <td>${companyHtml}</td>
              <td>${locHtml}</td>
              <td><div class="phone-stack">${allPhones.join("") || `<span class="muted">—</span>`}</div></td>
              <td><div class="email-stack">${allEmails.join("") || `<span class="muted">—</span>`}</div></td>
              <td><div class="badge-stack">${badges.join("")}</div></td>
            </tr>`;
        })
        .join("");
    }

    tbody.querySelectorAll("tr[data-contact-id]").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        const pgBtn = e.target.closest(".js-goto-page");
        if (pgBtn) {
          e.stopPropagation();
          pushHistory();
          state.bookPage = Number(pgBtn.dataset.page);
          switchTab("pages", { recordHistory: false });
          return;
        }
        const coBtn = e.target.closest(".js-open-company");
        if (coBtn) {
          e.stopPropagation();
          openCompanyDrawer(Number(coBtn.dataset.companyId));
          return;
        }
        const offBtn = e.target.closest(".js-open-office");
        if (offBtn) {
          e.stopPropagation();
          openOfficeDrawer(Number(offBtn.dataset.officeId));
          return;
        }
        openContactDrawer(Number(tr.dataset.contactId));
      });
    });

    renderPagination($("cPagination"), data.page, data.total_pages, (p) => {
      state.contacts.page = p;
      loadContacts();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function bindContactsControls() {
    const f = state.contacts;
    $("cSearch").addEventListener(
      "input",
      debounce(() => {
        f.q = $("cSearch").value.trim();
        f.page = 1;
        loadContacts();
      }, 180)
    );

    // Priority: any combination of P1-P4
    $("cPriority").addEventListener("change", () => {
      f.priority = [...$("cPriority").querySelectorAll("input:checked")].map((i) => i.value).join(",");
      f.page = 1;
      syncContactsInputs();
      loadContacts();
    });
    for (const [id, key] of [
      ["cCompany", "company_id"],
      ["cCountry", "country"],
      ["cState", "state"],
      ["cCity", "city"],
      ["cInfoStatus", "info_status"],
      ["cContacted", "contacted"],
      ["cMaxMiles", "max_miles"],
    ]) {
      $(id).addEventListener("change", () => {
        f[key] = $(id).value;
        f.page = 1;
        loadContacts();
      });
    }

    $("cSort").addEventListener("change", () => {
      const [s, d] = $("cSort").value.split(":");
      f.sort = s;
      f.dir = d;
      f.page = 1;
      loadContacts();
    });

    for (const [id, key] of [
      ["cHasContacted", "has_contacted"],
      ["cHasNotes", "has_notes"],
      ["cHasCell", "has_cell"],
      ["cHasYahoo", "has_yahoo"],
      ["cHasFax", "has_fax"],
    ]) {
      $(id).addEventListener("change", () => {
        f[key] = $(id).checked;
        f.page = 1;
        loadContacts();
      });
    }

    const triggerPageRange = debounce(() => {
      f.page_min = $("cPageMin").value;
      f.page_max = $("cPageMax").value;
      f.page = 1;
      loadContacts();
    }, 250);
    $("cPageMin").addEventListener("input", triggerPageRange);
    $("cPageMax").addEventListener("input", triggerPageRange);

    $("cResetBtn").addEventListener("click", () => resetContactsFilters(true));

    document.querySelectorAll("#contactsTable th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (f.sort === key) f.dir = f.dir === "asc" ? "desc" : "asc";
        else { f.sort = key; f.dir = "asc"; }
        f.page = 1;
        const optVal = `${f.sort}:${f.dir}`;
        if ([...$("cSort").options].some((o) => o.value === optVal)) $("cSort").value = optVal;
        loadContacts();
      });
    });
  }

  // ================= COMPANIES TAB =================
  async function loadCompanies() {
    const f = state.companies;
    const data = await apiGet("/api/companies", f);
    $("coResultSummary").textContent = data.total
      ? `Showing ${data.items.length} of ${data.total.toLocaleString()} companies`
      : "No matching companies";

    const grid = $("coGrid");
    if (!data.items.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1">No companies matched your filters.</div>`;
    } else {
      grid.innerHTML = data.items
        .map((co) => {
          const u = co.user_update || {};
          const isDead = co.info_status === "outdated" || co.info_status === "inactive";
          return `
            <article class="company-card${isDead ? " is-outdated-card" : ""}" data-company-id="${co.id}">
              <div class="co-card-top">
                <div style="min-width:0">
                  ${u.updated_name
                    ? `<div class="co-card-name">${esc(u.updated_name)}</div>
                       <div class="outdated-field">2014: ${esc(co.name)}</div>`
                    : `<div class="co-card-name${isDead ? " outdated-field" : ""}">${esc(co.name)}</div>`}
                </div>
                <span class="page-badge">${pageRangeLabel(co.start_page, co.end_page)}</span>
              </div>
              <div class="co-card-stats">
                <span class="stat-pill">${co.contact_count} ${co.contact_count === 1 ? "contact" : "contacts"}</span>
                <span class="stat-pill subtle">${co.office_count} ${co.office_count === 1 ? "office" : "offices"}</span>
                ${statusBadgeHtml(co.info_status)}
                ${co.contacted_contacts ? `<span class="status-badge status-contacted">✓ ${co.contacted_contacts} contacted</span>` : ""}
                ${co.has_notes ? `<span class="status-badge status-note">Note</span>` : ""}
              </div>
              ${u.business_summary || u.updated_info ? `<div class="co-card-latest">${esc(u.business_summary || u.updated_info)}</div>` : ""}
              <div class="co-card-locs${isDead ? " outdated-field" : ""}">${esc(co.locations_summary || "No printed office address")}</div>
            </article>`;
        })
        .join("");
    }

    grid.querySelectorAll(".company-card").forEach((card) => {
      card.addEventListener("click", () => openCompanyDrawer(Number(card.dataset.companyId)));
    });

    renderPagination($("coPagination"), data.page, data.total_pages, (p) => {
      state.companies.page = p;
      loadCompanies();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function bindCompaniesControls() {
    const f = state.companies;
    $("coSearch").addEventListener(
      "input",
      debounce(() => {
        f.q = $("coSearch").value.trim();
        f.page = 1;
        loadCompanies();
      }, 180)
    );
    for (const [id, key] of [
      ["coCountry", "country"],
      ["coState", "state"],
      ["coCity", "city"],
      ["coInfoStatus", "info_status"],
    ]) {
      $(id).addEventListener("change", () => {
        f[key] = $(id).value;
        f.page = 1;
        loadCompanies();
      });
    }
    $("coSort").addEventListener("change", () => {
      const [s, d] = $("coSort").value.split(":");
      f.sort = s;
      f.dir = d;
      f.page = 1;
      loadCompanies();
    });
    $("coResetBtn").addEventListener("click", () => {
      Object.assign(f, { q: "", letter: "", country: "", state: "", city: "", info_status: "", sort: "name", dir: "asc", page: 1 });
      $("coSearch").value = "";
      $("coCountry").value = "";
      $("coState").value = "";
      $("coCity").value = "";
      $("coInfoStatus").value = "";
      $("coSort").value = "name:asc";
      if (state.facets) {
        const sel = (ch) => { f.letter = ch; f.page = 1; renderAlphaStrip($("coAlphaStrip"), state.facets.company_letters, ch, sel); loadCompanies(); };
        renderAlphaStrip($("coAlphaStrip"), state.facets.company_letters, "", sel);
      }
      loadCompanies();
    });
  }

  // ================= OFFICES TAB =================
  async function loadOffices() {
    const f = state.offices;
    const data = await apiGet("/api/offices", f);
    const start = data.total ? (data.page - 1) * data.per_page + 1 : 0;
    const end = Math.min(data.page * data.per_page, data.total);
    $("oResultSummary").textContent = data.total
      ? `Showing ${start.toLocaleString()}–${end.toLocaleString()} of ${data.total.toLocaleString()} offices`
      : "No matching offices";

    const tbody = $("oTableBody");
    if (!data.items.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">No offices matched your filters.</td></tr>`;
    } else {
      tbody.innerHTML = data.items
        .map((o) => {
          const u = o.user_update || {};
          const isDead = o.info_status === "outdated" || o.info_status === "inactive";
          const addrDim = Boolean(u.updated_address) || isDead;
          const coDead = o.company_info_status === "outdated" || o.company_info_status === "inactive";
          return `
            <tr data-office-id="${o.id}" class="${o.info_status === "inactive" ? "row-inactive" : ""}">
              <td class="col-page">
                <button class="page-badge js-goto-page" data-page="${o.first_page}">${o.first_page}</button>
              </td>
              <td>
                ${o.company_updated_name
                  ? `<div class="latest-primary">${esc(o.company_updated_name)}</div>
                     <button class="link-btn outdated-link js-open-company" data-company-id="${o.company_id}">2014: ${esc(o.company_name)}</button>`
                  : `<button class="link-btn${coDead ? " outdated-link" : ""} js-open-company" data-company-id="${o.company_id}">${esc(o.company_name)}</button>`}
              </td>
              <td>
                ${u.updated_address
                  ? `<div class="latest-primary">${esc(u.updated_address.replace(/\n/g, ", "))}</div>
                     <div class="outdated-field">2014: ${esc(o.street_address || "—")}</div>`
                  : `<div class="${isDead ? "outdated-field" : ""}">${esc(o.street_address || "—")}</div>`}
              </td>
              <td class="${addrDim ? "outdated-field" : ""}"><strong>${esc(o.city || "—")}</strong></td>
              <td class="${addrDim ? "outdated-field" : ""}">${esc(o.state_province || "—")}</td>
              <td class="mono${addrDim ? " outdated-field" : ""}">${esc(o.postal_code || "—")}</td>
              <td class="${addrDim ? "outdated-field" : ""}">${esc(o.country || "—")}</td>
              <td>
                <div class="badge-stack">
                  ${statusBadgeHtml(o.info_status)}
                  ${o.has_notes ? `<span class="status-badge status-note">Note</span>` : ""}
                </div>
              </td>
              <td class="num-col"><span class="stat-pill">${o.contact_count}</span></td>
            </tr>`;
        })
        .join("");
    }

    tbody.querySelectorAll("tr[data-office-id]").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        const pgBtn = e.target.closest(".js-goto-page");
        if (pgBtn) {
          e.stopPropagation();
          pushHistory();
          state.bookPage = Number(pgBtn.dataset.page);
          switchTab("pages", { recordHistory: false });
          return;
        }
        const coBtn = e.target.closest(".js-open-company");
        if (coBtn) {
          e.stopPropagation();
          openCompanyDrawer(Number(coBtn.dataset.companyId));
          return;
        }
        openOfficeDrawer(Number(tr.dataset.officeId));
      });
    });

    renderPagination($("oPagination"), data.page, data.total_pages, (p) => {
      state.offices.page = p;
      loadOffices();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function bindOfficesControls() {
    const f = state.offices;
    $("oSearch").addEventListener(
      "input",
      debounce(() => {
        f.q = $("oSearch").value.trim();
        f.page = 1;
        loadOffices();
      }, 180)
    );
    for (const [id, key] of [
      ["oCompany", "company_id"],
      ["oCountry", "country"],
      ["oState", "state"],
      ["oCity", "city"],
      ["oInfoStatus", "info_status"],
    ]) {
      $(id).addEventListener("change", () => {
        f[key] = $(id).value;
        f.page = 1;
        if (key === "state") renderOfficeStatePills();
        loadOffices();
      });
    }
    $("oSort").addEventListener("change", () => {
      const [s, d] = $("oSort").value.split(":");
      f.sort = s;
      f.dir = d;
      f.page = 1;
      loadOffices();
    });
    $("oResetBtn").addEventListener("click", () => {
      Object.assign(f, { q: "", company_id: "", country: "", state: "", city: "", info_status: "", sort: "contacts", dir: "desc", page: 1 });
      $("oSearch").value = "";
      $("oCompany").value = "";
      $("oCountry").value = "";
      $("oState").value = "";
      $("oCity").value = "";
      $("oInfoStatus").value = "";
      $("oSort").value = "contacts:desc";
      renderOfficeStatePills();
      loadOffices();
    });
  }

  // ================= BOOK PAGE SIMULATOR =================
  async function loadBookPage(pageNum, opts = {}) {
    const pn = Math.max(10, Math.min(153, Number(pageNum) || 10));
    if (opts.recordHistory && state.tab === "pages" && pn !== state.bookPage) {
      pushHistory();
    }
    state.bookPage = pn;
    $("pgNumInput").value = pn;
    $("pgPrevBtn").disabled = pn <= 10;
    $("pgNextBtn").disabled = pn >= 153;

    const data = await apiGet(`/api/pages/${pn}`);
    const sheet = $("bookSheet");

    let html = "";
    let lastHeaderKey = null;
    for (const e of data.entries) {
      const headerKey = `${e.company_id}|${e.raw_company_header}|${e.is_continuation}`;
      if (headerKey !== lastHeaderKey) {
        if (e.is_continuation) {
          html += `<div class="book-cont-header"><button class="link-btn js-open-company" data-company-id="${e.company_id}">${esc(e.raw_company_header)}</button></div>`;
        } else {
          html += `<div class="book-company-header"><button class="link-btn js-open-company" style="color:inherit" data-company-id="${e.company_id}">${esc(e.raw_company_header)}</button></div>`;
        }
        lastHeaderKey = headerKey;
      }

      const u = e.user_update || {};
      const isDead = e.info_status === "outdated" || e.info_status === "inactive";
      const oldStale = isDead || Boolean(u.updated_company);
      const outdatedSet = new Set(u.outdated_fields || []);

      const rightLines = [];
      if (u.updated_phone) rightLines.push(`<div class="phone-line ${outdatedSet.has("phone") ? "outdated-field is-marked-outdated" : "latest-mono"}">Phone: ${esc(u.updated_phone)}</div>`);
      if (u.updated_cell) rightLines.push(`<div class="phone-line ${outdatedSet.has("cell") ? "outdated-field is-marked-outdated" : "latest-mono"}">Cell: ${esc(u.updated_cell)}</div>`);
      if (u.updated_email) rightLines.push(`<div class="email-text ${outdatedSet.has("email") ? "outdated-field is-marked-outdated" : "latest-mono"}">${esc(u.updated_email)}</div>`);
      if (e.phone && e.phone !== u.updated_phone) rightLines.push(`<div class="phone-line${u.updated_phone || oldStale || (!u.updated_phone && outdatedSet.has("phone")) ? " outdated-field" : ""}">Phone: ${esc(e.phone)}</div>`);
      if (e.fax && e.fax !== u.updated_fax) rightLines.push(`<div class="phone-line${u.updated_fax || oldStale || (!u.updated_fax && outdatedSet.has("fax")) ? " outdated-field" : ""}">Fax: ${esc(e.fax)}</div>`);
      if (e.cell && e.cell !== u.updated_cell) rightLines.push(`<div class="phone-line${u.updated_cell || isDead || (!u.updated_cell && outdatedSet.has("cell")) ? " outdated-field" : ""}">Cell: ${esc(e.cell)}</div>`);
      if (e.email && e.email !== u.updated_email) rightLines.push(`<div class="email-text${u.updated_email || oldStale || (!u.updated_email && outdatedSet.has("email")) ? " outdated-field" : ""}">${esc(e.email)}</div>`);
      if (e.yahoo_id && e.yahoo_id !== u.updated_yahoo_id) rightLines.push(`<div class="yahoo-line${u.updated_yahoo_id || isDead ? " outdated-field" : ""}">Yahoo ID: ${esc(e.yahoo_id)}</div>`);

      const statusBits = [];
      if (e.info_status && e.info_status !== "unverified") statusBits.push(statusBadgeHtml(e.info_status));
      if (e.contacted) statusBits.push(contactedBadgeHtml(e.contacted, u.contacted_outcome, u.contacted_at));
      if (u.outreach_notes) statusBits.push(`<span class="status-badge status-outreach-note">Outreach Note</span>`);
      if (u.notes) statusBits.push(`<span class="status-badge status-note">Note</span>`);

      html += `
        <div class="book-entry-row${e.info_status === "inactive" ? " row-inactive" : ""}" data-contact-id="${e.contact_id}">
          <div class="book-addr">
            ${u.updated_address ? `<div class="latest-sub" style="margin-bottom:4px">${esc(u.updated_address)}</div>` : (u.location ? `<div class="latest-sub" style="margin-bottom:4px">${esc(u.location)}</div>` : "")}
            <div class="${u.updated_address || u.location || oldStale ? "outdated-field" : ""}">${e.address_printed ? esc(e.address_printed) : ""}</div>
          </div>
          <div>
            <div class="contact-name${e.info_status === "inactive" ? " is-inactive-name" : ""}">${esc(e.full_name)}</div>
            ${u.updated_company ? `<div class="latest-sub">Now: ${esc(u.updated_company)}</div>` : ""}
            ${u.updated_title ? `<div class="latest-sub">${esc(u.updated_title)}</div>` : ""}
            ${e.title && e.title !== u.updated_title ? `<div class="${u.updated_title || oldStale ? "outdated-field" : "contact-title"}">${u.updated_title ? "2014: " : ""}${esc(e.title)}</div>` : ""}
            ${u.updated_region ? `<div class="latest-sub-muted">${esc(u.updated_region)}</div>` : ""}
            ${e.region && e.region !== u.updated_region ? `<div class="${u.updated_region || oldStale ? "outdated-field" : "contact-region"}">${u.updated_region ? "2014: " : ""}${esc(e.region)}</div>` : ""}
            ${statusBits.length ? `<div class="badge-stack" style="margin-top:4px">${statusBits.join("")}</div>` : ""}
          </div>
          <div class="email-stack">${rightLines.join("")}</div>
        </div>`;
    }

    html += `
      <div class="book-footer">
        <span>2014 Crude Oil Directory · Truth Resources, LP (Read-Only Historical View)</span>
        <span class="mono"><strong>Page ${pn}</strong> of 153</span>
      </div>`;

    sheet.innerHTML = html;
    sheet.querySelectorAll(".js-open-company").forEach((b) => {
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openCompanyDrawer(Number(b.dataset.companyId));
      });
    });
    sheet.querySelectorAll(".book-entry-row").forEach((row) => {
      row.addEventListener("click", () => openContactDrawer(Number(row.dataset.contactId)));
    });
  }

  function bindBookControls() {
    $("pgPrevBtn").addEventListener("click", () => loadBookPage(state.bookPage - 1, { recordHistory: true }));
    $("pgNextBtn").addEventListener("click", () => loadBookPage(state.bookPage + 1, { recordHistory: true }));
    $("pgNumInput").addEventListener("change", () => loadBookPage($("pgNumInput").value, { recordHistory: true }));
    $("pgCompanyJump").addEventListener("change", () => {
      if ($("pgCompanyJump").value) {
        loadBookPage($("pgCompanyJump").value, { recordHistory: true });
        $("pgCompanyJump").value = "";
      }
    });
  }

  // ================= OVERVIEW & INDEX TAB =================
  async function loadOverview() {
    state.overview = await apiGet("/api/overview");
    renderOverviewData(state.overview);
    loadRefList();
  }

  function renderOverviewData(ov) {
    const c = ov.counts;
    const tr = ov.tracking;
    $("navCountContacts").textContent = c.contacts.toLocaleString();
    $("navCountCompanies").textContent = c.companies.toLocaleString();
    $("navCountOffices").textContent = c.offices.toLocaleString();

    const kpis = [
      { label: "Companies", val: c.companies.toLocaleString(), sub: `${tr.companies_with_edits} with user edits` },
      { label: "Offices", val: c.offices.toLocaleString(), sub: `${tr.offices_with_edits} with user edits` },
      { label: "Contacts", val: c.contacts.toLocaleString(), sub: `pp. ${c.min_page}–${c.max_page} (${c.directory_pages} pages)` },
      { label: "Contacted", val: tr.contacts_contacted.toLocaleString(), sub: `${tr.contacts_with_notes} with notes` },
      { label: "Unverified (2014)", val: tr.contacts_by_status.unverified.toLocaleString(), sub: `${tr.contacts_with_any_edits} reviewed/edited` },
    ];
    $("ovKpiGrid").innerHTML = kpis
      .map((k) => `<div class="kpi-card"><div class="kpi-label">${k.label}</div><div class="kpi-val">${k.val}</div><div class="kpi-sub">${k.sub}</div></div>`)
      .join("");

    const s = tr.contacts_by_status;
    const oc = tr.contacts_by_outcome || { positive: 0, neutral: 0, unable: 0, rejected: 0 };
    $("ovTracking").innerHTML = `
      <h2 class="section-title">Verification &amp; Outreach Tracking (Local Updates DB)</h2>
      <div class="tracking-pills">
        <button class="tracking-pill-btn" data-filter-status="unverified">
          ${statusBadgeHtml("unverified")} <span class="tracking-pill-num">${s.unverified.toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-status="up_to_date">
          ${statusBadgeHtml("up_to_date")} <span class="tracking-pill-num">${s.up_to_date.toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-status="updated">
          ${statusBadgeHtml("updated")} <span class="tracking-pill-num">${s.updated.toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-status="outdated">
          ${statusBadgeHtml("outdated")} <span class="tracking-pill-num">${s.outdated.toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-status="inactive">
          ${statusBadgeHtml("inactive")} <span class="tracking-pill-num">${s.inactive.toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-contacted="1">
          <span class="status-badge status-contacted">✓ Contacted</span> <span class="tracking-pill-num">${tr.contacts_contacted.toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-contacted="positive">
          ${contactedBadgeHtml(true, "positive")} <span class="tracking-pill-num">${(oc.positive || 0).toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-contacted="neutral">
          ${contactedBadgeHtml(true, "neutral")} <span class="tracking-pill-num">${(oc.neutral || 0).toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-contacted="unable">
          ${contactedBadgeHtml(true, "unable")} <span class="tracking-pill-num">${(oc.unable || 0).toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-contacted="rejected">
          ${contactedBadgeHtml(true, "rejected")} <span class="tracking-pill-num">${(oc.rejected || 0).toLocaleString()}</span>
        </button>
        <button class="tracking-pill-btn" data-filter-notes="1">
          <span class="status-badge status-note">Has Notes</span> <span class="tracking-pill-num">${tr.contacts_with_notes.toLocaleString()}</span>
        </button>
      </div>`;

    $("ovTracking").querySelectorAll(".tracking-pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pushHistory();
        resetContactsFilters(false);
        if (btn.dataset.filterStatus) state.contacts.info_status = btn.dataset.filterStatus;
        if (btn.dataset.filterContacted) state.contacts.contacted = btn.dataset.filterContacted;
        if (btn.dataset.filterNotes) state.contacts.has_notes = true;
        syncContactsInputs();
        switchTab("contacts", { recordHistory: false });
      });
    });

    const maxCo = ov.top_companies[0]?.contact_count || 1;
    $("ovTopCompanies").innerHTML = ov.top_companies
      .map(
        (co) => `
        <div class="bar-item" data-company-id="${co.id}">
          <span class="bar-label" title="${esc(co.name)}">${esc(co.name)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(co.contact_count / maxCo) * 100}%"></div></div>
          <span class="bar-num">${co.contact_count}</span>
        </div>`
      )
      .join("");
    $("ovTopCompanies").querySelectorAll(".bar-item").forEach((el) => {
      el.addEventListener("click", () => openCompanyDrawer(Number(el.dataset.companyId)));
    });

    const maxCity = ov.top_cities[0]?.contact_count || 1;
    $("ovTopCities").innerHTML = ov.top_cities
      .map((ct) => {
        const lbl = [ct.city, ct.state_province || ct.country].filter(Boolean).join(", ");
        return `
          <div class="bar-item" data-city="${esc(ct.city)}" data-state="${esc(ct.state_province || "")}">
            <span class="bar-label">${esc(lbl)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${(ct.contact_count / maxCity) * 100}%"></div></div>
            <span class="bar-num">${ct.contact_count}</span>
          </div>`;
      })
      .join("");
    $("ovTopCities").querySelectorAll(".bar-item").forEach((el) => {
      el.addEventListener("click", () => {
        pushHistory();
        resetContactsFilters(false);
        state.contacts.city = el.dataset.city;
        if (el.dataset.state) state.contacts.state = el.dataset.state;
        syncContactsInputs();
        switchTab("contacts", { recordHistory: false });
      });
    });

    const m = ov.metadata;
    $("ovMetadata").innerHTML = `
      <h2 class="section-title">${esc(m.title || "CRUDE OIL DIRECTORY")} (${esc(m.year || "2014")}) — Storage &amp; Source Metadata</h2>
      <div class="meta-grid">
        <div>
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Publisher</span><span class="kv-val">${esc(m.publisher)}</span></div>
            <div class="kv-row"><span class="kv-key">Website</span><span class="kv-val mono">${esc(m.website)}</span></div>
            <div class="kv-row"><span class="kv-key">Directory Email</span><span class="kv-val mono">${esc(m.contact_email)}</span></div>
            <div class="kv-row"><span class="kv-key">Historical DB</span><span class="kv-val mono">${esc(ov.database_file)} (Read-Only)</span></div>
            <div class="kv-row"><span class="kv-key">User Updates DB</span><span class="kv-val mono">${esc(ov.updates_database_file)} (Local)</span></div>
            <div class="kv-row"><span class="kv-key">Source Video</span><span class="kv-val mono">${esc(m.source_video)}</span></div>
          </div>
        </div>
        <div class="meta-notice">${esc(m.intro_notice)}\n\n${esc(m.content_warranty)}</div>
      </div>`;
  }

  async function loadRefList() {
    const q = state.refSearch;
    const container = $("ovRefContent");
    if (state.refSubtab === "toc") {
      const data = await apiGet("/api/toc", { q });
      container.innerHTML = data.items
        .map(
          (r) => `
          <div class="ref-row" data-company-id="${r.company_id}">
            <span class="ref-name">${esc(r.company_name)}</span>
            <span class="page-badge">p. ${r.start_page}</span>
          </div>`
        )
        .join("") || `<div class="empty-state">No TOC entries matched.</div>`;
      container.querySelectorAll(".ref-row").forEach((el) => {
        el.addEventListener("click", () => openCompanyDrawer(Number(el.dataset.companyId)));
      });
    } else {
      const data = await apiGet("/api/index", { q });
      container.innerHTML = data.items
        .map(
          (r) => `
          <div class="ref-row" data-contact-id="${r.matched_contact_id}">
            <div style="min-width:0">
              <div class="ref-name">${esc(r.name)}</div>
              <div class="ref-meta">${esc(r.company_name || "")}</div>
            </div>
            <span class="page-badge">p. ${r.page_number}</span>
          </div>`
        )
        .join("") || `<div class="empty-state">No Name Index entries matched.</div>`;
      container.querySelectorAll(".ref-row").forEach((el) => {
        el.addEventListener("click", () => openContactDrawer(Number(el.dataset.contactId)));
      });
    }
  }

  function bindOverviewControls() {
    document.querySelectorAll(".subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.subtab === state.refSubtab) return;
        pushHistory();
        state.refSubtab = btn.dataset.subtab;
        document.querySelectorAll(".subtab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        loadRefList();
      });
    });
    $("ovRefSearch").addEventListener(
      "input",
      debounce(() => {
        state.refSearch = $("ovRefSearch").value.trim();
        loadRefList();
      }, 180)
    );
  }

  // ================= OUTREACH TEMPLATES =================
  const OUTREACH_PHONE_KEY = "cod_outreach_phone";
  const DEFAULT_OUTREACH_PHONE = "832-606-2074";
  const OUTREACH_TAB_KEY = "cod_outreach_tab";
  const OUTREACH_OFFER_KEY = "cod_outreach_offer_mode";
  const OUTREACH_CALL_CTX_KEY = "cod_outreach_call_ctx";
  const EMAIL_FOLLOWUP_SUBJECT = "Former Genesis Energy / AI workflows";

  function extractGreetingName(fullName) {
    const raw = String(fullName || "").trim();
    if (!raw) return "";
    const nick = raw.match(/["“]([^"”]+)["”]|\(([^)]+)\)/);
    if (nick) {
      const picked = (nick[1] || nick[2] || "").trim();
      if (picked && !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(picked)) return picked;
    }
    const cleaned = raw.replace(/["“][^"”]*["”]|\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    let given = cleaned;
    if (cleaned.includes(",")) {
      const parts = cleaned.split(",").map((p) => p.trim()).filter(Boolean);
      const suffixRe = /^(jr\.?|sr\.?|ii|iii|iv|v|esq\.?|ph\.?d\.?|m\.?d\.?|p\.?e\.?|c\.?p\.?a\.?)$/i;
      const afterLast = parts.slice(1).filter((p) => !suffixRe.test(p));
      given = afterLast.length ? afterLast[afterLast.length - 1] : parts[0];
    }
    const tokens = given.split(/\s+/).filter(Boolean);
    const titleRe = /^(capt\.?|dr\.?|mr\.?|mrs\.?|ms\.?|miss|prof\.?)$/i;
    while (tokens.length > 1 && titleRe.test(tokens[0])) tokens.shift();
    if (tokens.length >= 2 && /^[A-Za-z]\.?$/.test(tokens[0]) && !/^[A-Za-z]\.?$/.test(tokens[1])) {
      return tokens[1].replace(/,$/, "");
    }
    return (tokens[0] || "").replace(/,$/, "");
  }

  function applyEmailModes(rawText, offerMode, callCtx) {
    let text = String(rawText || "");
    if (!text.trim()) return text;

    // 1. Swap email opening sentence between voicemail vs spoke briefly
    const openerSentence =
      callCtx === "spoke"
        ? "Good speaking with you briefly just now."
        : "Just left you a quick voicemail.";
    text = text.replace(
      /^((?:Howdy|Hey)\s+[^,\n]+,\s*\n\n)([^.\n]*(?:voicemail|call|speaking with you|chatting with you)[^.\n]*\.)/i,
      `$1${openerSentence}`
    );

    // 2. Swap offer sentence between free 1-hour consulting session vs 15-minute call
    if (offerMode === "call15") {
      text = text.replace(
        /(?:If [^.?\n]+,\s*)?(?:I'd|I would)[^.?\n]*(?:free\s+(?:one-)?hour|one-hour|hour with|hour walking|hour testing)[^.?\n]*\./i,
        "If you're open to it, I'd love to grab 15 minutes to compare notes."
      );
      text = text.replace(/\bsetting up a session\b/gi, "grabbing 15 minutes");
    } else {
      text = text.replace(
        /(?:If [^.?\n]+,\s*)?(?:I'd|I would|let's)[^.?\n]*(?:15[\s-]minute|15 minutes)[^.?\n]*\./i,
        "If it would be useful, I'd be happy to spend a free hour with you or your team walking through one recurring workflow using whatever tools you already run."
      );
      text = text.replace(/\bgrabbing 15 minutes\b/gi, "setting up a session");
    }
    return text;
  }

  function buildOutreachScripts(greetingName, callbackNumber, offerMode = "consulting", callCtx = "voicemail") {
    const name = (greetingName || "").trim() || "[Name]";
    const rawPhone = (callbackNumber || "").trim();
    const vmNum = rawPhone || "[number]";
    const emailNum = rawPhone || "[Mobile number]";
    const isCall15 = offerMode === "call15";
    const opener = callCtx === "spoke"
      ? "Good speaking with you briefly just now."
      : "Just left you a quick voicemail.";
    const emailOffer = isCall15
      ? "If you're open to it, I'd love to grab 15 minutes to compare notes."
      : "If it would be useful, I'd be happy to spend a free hour with you or your team walking through one recurring workflow using whatever tools you already run.";

    return {
      voicemail: isCall15
        ? `Howdy ${name}, this is Sean Hart. I used to work for Genesis Energy in Houston, managing onshore analytics. I'm in Austin now building AI workflow software and talking with Texas energy leaders about where AI actually works versus hype. Not pitching anything. I'm dropping you a quick email too, or you can call or text me at ${vmNum}. Thanks ${name}.`
        : `Howdy ${name}, this is Sean Hart. I used to work for Genesis Energy in Houston, managing onshore analytics. I'm in Austin now building AI workflow software, and I'm offering Texas energy teams a free one-hour working session to walk through their manual workflows using the tools they already have. Not pitching anything. I'm dropping you a quick email too, or you can call or text me at ${vmNum}. Thanks ${name}.`,
      live: isCall15
        ? `Howdy ${name}, this is Sean Hart. I used to work for Genesis Energy in Houston, managing onshore analytics. I'm in Austin now building AI workflow software, and I'm talking with energy leaders about where manual workflows, reporting, or approvals are still a headache and where AI actually works versus hype. Not trying to sell you anything today, just wondering if you'd be open to a 15-minute call next week or after the holidays to compare notes?`
        : `Howdy ${name}, this is Sean Hart. I used to work for Genesis Energy in Houston, managing onshore analytics. I'm in Austin now building AI workflow software, and I'm offering energy teams a free one-hour consulting session to walk through manual workflows, reporting, or approvals using whatever tools you already have. No pitch, just trying to learn where AI actually works. Would you or your team be interested in setting up a free session next week or after the holidays?`,
      emailSubject: EMAIL_FOLLOWUP_SUBJECT,
      emailBody:
        `Howdy ${name},\n\n` +
        `${opener} Back in Houston I managed market analysis and onshore analytics for Genesis Energy, and these days I'm in Austin building AI workflow software.\n\n` +
        `I'm not pitching anything, just trying to learn where AI actually works for energy businesses versus getting in the way. ${emailOffer}\n\n` +
        `Would next week or early after the holidays work?\n\n` +
        `Best,\nSean Hart\n${emailNum}`,
      socialMessage:
        `Hey ${name}, I'm reconnecting with folks from my 2013-2015 Genesis Energy days (onshore market analysis). I'm in Austin now building AI workflow software and trading notes with crude folks on what's actually useful vs. hype. Would love to connect. - Sean`,
    };
  }

  const PERSONAL_EMAIL_DOMAINS = new Set([
    "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "msn.com",
    "aol.com", "icloud.com", "me.com", "mac.com", "sbcglobal.net", "att.net",
    "comcast.net", "verizon.net", "cox.net", "earthlink.net", "protonmail.com", "proton.me",
  ]);

  function isPersonalEmail(email) {
    const m = String(email || "").trim().toLowerCase().match(/@([^@\s]+)$/);
    return Boolean(m && PERSONAL_EMAIL_DOMAINS.has(m[1]));
  }

  function normName(s) {
    return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function hasLeft2014Company(uState, co, coUpdate) {
    if (!uState) return false;
    if (uState.info_status === "outdated" || uState.info_status === "inactive") return true;
    const updCo = normName(uState.updated_company);
    if (!updCo) return false;
    const oldCo = normName(co && co.name);
    const renamedCo = normName(coUpdate && coUpdate.updated_name);
    if (updCo === oldCo) return false;
    if (renamedCo && updCo === renamedCo) return false;
    return true;
  }

  function formatLinkedinShort(url) {
    const m = String(url || "").match(/linkedin\.com\/in\/([^/?#]+)/i);
    return m ? `linkedin.com/in/${m[1]}` : "Open LinkedIn profile";
  }

  // ================= DETAIL DRAWER & UPDATE FORMS =================
  function openDrawer(eyebrow, title, bodyHtml, drawerMeta = null) {
    disposeActiveAutosaver(true);
    state.activeDrawer = drawerMeta;
    $("drawerEyebrow").textContent = eyebrow;
    $("drawerEyebrow").classList.remove("is-stale-eyebrow");
    $("drawerTitle").textContent = title;
    $("drawerBody").innerHTML = bodyHtml;
    $("drawerBody").scrollTop = 0;
    $("drawerBackdrop").classList.remove("hidden");
    $("detailDrawer").classList.remove("hidden");
    updateBackButtons();

    $("drawerBody").querySelectorAll(".copy-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        copyText(btn.dataset.copy, btn.dataset.label || "Copied");
      });
    });
  }

  function closeDrawer(opts = {}) {
    disposeActiveAutosaver(true);
    if (state.activeDrawer) {
      if (opts.recordHistory !== false) pushHistory();
      state.activeDrawer = null;
    }
    $("drawerBackdrop").classList.add("hidden");
    $("detailDrawer").classList.add("hidden");
    updateBackButtons();
  }

  function copyBtn(val, label) {
    return `<button type="button" class="copy-btn" data-copy="${esc(val)}" data-label="${esc(label)}">Copy</button>`;
  }

  async function openContactDrawer(contactId, opts = {}) {
    const prevSnap = captureViewSnapshot();
    const recordHistory = opts.recordHistory !== false;
    const isSameDrawer = state.activeDrawer && state.activeDrawer.type === "contact" && state.activeDrawer.id === contactId;
    const data = await apiGet(`/api/contacts/${contactId}`);
    if (recordHistory && !isSameDrawer) pushHistory(prevSnap);
    const c = data.contact;
    const u = { ...data.user_update, outdated_fields: [...(data.user_update.outdated_fields || [])] };
    const co = data.company;
    const coUpdate = data.company_update || {};
    const o = data.office;

    let selectedOutcome = u.contacted ? (u.contacted_outcome || "") : "";
    const outdatedSet = new Set(u.outdated_fields || []);

    const buildOutreachChannelsHtml = (uState) => {
      const left2014 = hasLeft2014Company(uState, co, coUpdate);
      const channels = [];
      const omitted = [];

      // Phone: show Updated Phone if set; only show 2014 office phone if they have NOT left their 2014 company
      if (uState.updated_phone) {
        channels.push({ key: "phone", label: "Updated Phone", val: uState.updated_phone, isUpdated: true });
      } else if (c.phone) {
        if (left2014) omitted.push("2014 office phone");
        else channels.push({ key: "phone", label: "2014 Phone", val: c.phone, isUpdated: false });
      }

      // Cell: show Updated Cell if set, otherwise 2014 Cell (cell phones could still be valid even if moved!)
      if (uState.updated_cell) {
        channels.push({ key: "cell", label: "Updated Cell", val: uState.updated_cell, isUpdated: true });
      } else if (c.cell) {
        channels.push({ key: "cell", label: "2014 Cell", val: c.cell, isUpdated: false });
      }

      // Email: show Updated Email if set; hide 2014 company email if they left that company (keep personal webmail)
      if (uState.updated_email) {
        channels.push({ key: "email", label: "Updated Email", val: uState.updated_email, isUpdated: true });
      } else if (c.email) {
        if (left2014 && !isPersonalEmail(c.email)) {
          omitted.push("old company email");
        } else {
          channels.push({
            key: "email",
            label: isPersonalEmail(c.email) ? "2014 Personal Email" : "2014 Email",
            val: c.email,
            isUpdated: false,
          });
        }
      }

      // LinkedIn: moved into Outreach area!
      const liUrl = (uState.linkedin_url || "").trim();
      if (/^https?:\/\/([a-z0-9-]+\.)?linkedin\.com\//i.test(liUrl)) {
        channels.push({
          key: "linkedin_url",
          label: "LinkedIn",
          val: liUrl,
          isUpdated: true,
          isLink: true,
          linkLabel: `${formatLinkedinShort(liUrl)} ›`,
        });
      }

      // Fax fallback only if no phone or cell at all
      if (!channels.some((x) => x.key === "phone" || x.key === "cell")) {
        if (uState.updated_fax) {
          channels.push({ key: "fax", label: "Updated Fax", val: uState.updated_fax, isUpdated: true });
        } else if (c.fax && !left2014) {
          channels.push({ key: "fax", label: "2014 Fax", val: c.fax, isUpdated: false });
        }
      }

      const rowsHtml = channels.length
        ? channels
            .map((ch) => {
              const marked = outdatedSet.has(ch.key);
              return `
                <div class="outreach-channel-row${ch.isUpdated ? " is-updated" : ""}${marked ? " is-marked-outdated" : ""}" data-channel-key="${ch.key}">
                  <span class="channel-label">${esc(ch.label)}</span>
                  <div class="channel-val-wrap">
                    ${ch.isLink
                      ? `<a class="channel-link" href="${esc(ch.val)}" target="_blank" rel="noopener noreferrer" title="${esc(ch.val)}">${esc(ch.linkLabel)}</a>`
                      : `<span class="channel-val mono">${esc(ch.val)}</span>`}
                  </div>
                  <div class="channel-actions">
                    ${copyBtn(ch.val, ch.label)}
                    <label class="outdated-check" title="Mark this ${esc(ch.label.toLowerCase())} as outdated">
                      <input type="checkbox" class="js-outdated-field" data-field-key="${ch.key}" ${marked ? "checked" : ""} />
                      <span>Outdated</span>
                    </label>
                  </div>
                </div>`;
            })
            .join("")
        : `<div class="outreach-channels-empty">No active phone, cell, email, or LinkedIn on file for outreach yet.</div>`;

      const omittedNote = omitted.length
        ? `<div class="outreach-omitted-note">${esc(omitted.join(" & "))} hidden (left ${esc(co.name)} — see 2014 record below)</div>`
        : "";

      return rowsHtml + omittedNote;
    };

    const buildCurrentSnapshotHtml = (uState) => {
      const leftNow = hasLeft2014Company(uState, co, coUpdate);
      const items = [];
      if (uState.priority) {
        items.push(`<div class="kv-row"><span class="kv-key">Follow-up Priority</span><span class="kv-val"><span class="status-badge priority-badge priority-${uState.priority}">P${uState.priority}</span> ${esc(PRIORITY_LABELS[uState.priority])}</span></div>`);
      }
      if (uState.updated_company || uState.updated_title) {
        const roleLine = [uState.updated_title, uState.updated_company].filter(Boolean).join(" · ");
        items.push(`<div class="kv-row"><span class="kv-key">Latest Role</span><span class="kv-val latest-primary">${esc(roleLine)}</span></div>`);
      }
      if (uState.location || uState.updated_address) {
        items.push(`<div class="kv-row"><span class="kv-key">Latest Location</span><span class="kv-val">${esc(uState.location || uState.updated_address.replace(/\n/g, ", "))}</span></div>`);
      }
      const validDist = data.distance && data.distance.basis !== "old_office" && (!leftNow || uState.location || uState.updated_address)
        ? data.distance
        : null;
      if (validDist) {
        items.push(`<div class="kv-row"><span class="kv-key">Distance from Austin</span><span class="kv-val">${distanceText(validDist, true)} <span class="muted">· ${esc(distanceBasisText(validDist))}</span></span></div>`);
      }
      const contactBiz = (uState.business_summary || "").trim();
      const companyBiz = !leftNow ? (coUpdate.business_summary || "").trim() : "";
      const bizText = contactBiz || companyBiz;
      const bizLabel = contactBiz
        ? "Business &amp; Area"
        : `What ${esc(coUpdate.updated_name || co.name)} Does`;
      const bizBlock = bizText
        ? `<div class="snapshot-summary-box${items.length ? " has-divider" : ""}">
             <div class="snapshot-summary-label">${bizLabel}</div>
             <p class="business-summary-text">${esc(bizText)}</p>
           </div>`
        : "";
      if (!items.length && !bizBlock) return "";
      return `<div class="detail-section snapshot-section">
        <h3>${items.length ? "Latest Snapshot" : "Business Overview"}</h3>
        ${items.length ? `<div class="kv-list">${items.join("")}</div>` : ""}
        ${bizBlock}
      </div>`;
    };

    const left2014Init = hasLeft2014Company(u, co, coUpdate);
    const histDimClass = u.info_status === "updated" || u.info_status === "outdated" || u.info_status === "inactive" ? " historical-dim" : "";

    const infoRows = [];
    infoRows.push(`<div class="kv-row${left2014Init ? " outdated-field" : ""}"><span class="kv-key">2014 Company</span><span class="kv-val"><button type="button" class="link-btn js-d-company" data-company-id="${co.id}">${esc(co.name)} (${co.contact_count})</button></span></div>`);
    if (c.title) {
      const dim = Boolean(u.updated_title) || left2014Init;
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Title</span><span class="kv-val" style="font-style:italic">${esc(c.title)}</span></div>`);
    }
    if (c.region) {
      const dim = Boolean(u.updated_region) || left2014Init;
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Region / Desk</span><span class="kv-val">${esc(c.region)}</span></div>`);
    }
    if (c.phone) {
      const dim = Boolean(u.updated_phone) || left2014Init || outdatedSet.has("phone");
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Office Phone</span><span class="kv-val mono">${esc(c.phone)} ${copyBtn(c.phone, "2014 Phone")}</span></div>`);
    }
    if (c.cell) {
      const dim = Boolean(u.updated_cell) || u.info_status === "inactive" || outdatedSet.has("cell");
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Cell</span><span class="kv-val mono">${esc(c.cell)} ${copyBtn(c.cell, "2014 Cell")}</span></div>`);
    }
    if (c.fax) {
      const dim = Boolean(u.updated_fax) || left2014Init || outdatedSet.has("fax");
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Fax</span><span class="kv-val mono">${esc(c.fax)} ${copyBtn(c.fax, "2014 Fax")}</span></div>`);
    }
    if (c.email) {
      const dim = Boolean(u.updated_email) || (left2014Init && !isPersonalEmail(c.email)) || outdatedSet.has("email");
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Email</span><span class="kv-val mono">${esc(c.email)} ${copyBtn(c.email, "2014 Email")}</span></div>`);
    }
    if (c.yahoo_id) {
      const dim = Boolean(u.updated_yahoo_id) || u.info_status === "inactive" || outdatedSet.has("yahoo_id");
      infoRows.push(`<div class="kv-row${dim ? " outdated-field" : ""}"><span class="kv-key">2014 Yahoo ID</span><span class="kv-val mono">${esc(c.yahoo_id)} ${copyBtn(c.yahoo_id, "2014 Yahoo ID")}</span></div>`);
    }
    if (c.page_number > 0) {
      infoRows.push(`<div class="kv-row"><span class="kv-key">Directory Page</span><span class="kv-val"><button type="button" class="page-badge js-d-page" data-page="${c.page_number}">Page ${c.page_number} (#${c.entry_order})</button></span></div>`);
    } else {
      infoRows.push(`<div class="kv-row"><span class="kv-key">Source</span><span class="kv-val muted">Added outside 2014 print directory</span></div>`);
    }
    infoRows.push(`<div class="kv-row"><span class="kv-key">Printed Header</span><span class="kv-val muted">${esc(c.raw_company_header)}</span></div>`);

    const officeDim = Boolean(u.updated_address || u.location) || left2014Init;
    const officeBlock = o
      ? `<div class="detail-section historical-section${officeDim ? " historical-dim" : ""}">
           <h3>2014 Office Location (Read-Only)</h3>
           <div class="kv-row" style="align-items:flex-start">
             <div style="white-space:pre-line;font-weight:600">${esc(o.full_address)}</div>
             ${copyBtn(o.full_address.replace(/\n/g, ", "), "Address")}
           </div>
           <div class="drawer-actions" style="margin-top:10px">
             <button type="button" class="btn btn-secondary btn-sm js-d-office" data-office-id="${o.id}">View All Contacts at This Office ›</button>
           </div>
         </div>`
      : `<div class="detail-section historical-section"><h3>2014 Office Location</h3><span class="muted">No office address printed for this listing.</span></div>`;

    const colleaguesBlock = data.colleagues.length
      ? `<div class="detail-section">
           <h3>2014 Colleagues at Same Office (${data.colleagues.length})</h3>
           <div class="mini-list">
             ${data.colleagues.map((col) => renderContactMiniCard(col)).join("")}
           </div>
         </div>`
      : "";

    const defaultGreeting = extractGreetingName(c.full_name);
    const savedCallbackPhone = localStorage.getItem(OUTREACH_PHONE_KEY) || DEFAULT_OUTREACH_PHONE;
    const validScriptTabs = ["voicemail", "live", "email", "social", "all"];
    const savedTab = localStorage.getItem(OUTREACH_TAB_KEY);
    let activeScriptTab = validScriptTabs.includes(savedTab) ? savedTab : "voicemail";
    const savedOfferMode = localStorage.getItem(OUTREACH_OFFER_KEY);
    let activeOfferMode = savedOfferMode === "call15" ? "call15" : "consulting";
    const savedCallCtx = localStorage.getItem(OUTREACH_CALL_CTX_KEY);
    let activeCallCtx = savedCallCtx === "spoke" ? "spoke" : "voicemail";
    const initialScripts = buildOutreachScripts(defaultGreeting, savedCallbackPhone, activeOfferMode, activeCallCtx);
    let hasCustomEmailSubject = Boolean((u.email_subject || "").trim());
    const initialEmailSubject = hasCustomEmailSubject ? u.email_subject : initialScripts.emailSubject;
    let hasCustomEmailDraft = Boolean((u.email_draft || "").trim());
    let baseCustomEmailDraft = hasCustomEmailDraft ? u.email_draft : "";
    const initialEmailText = hasCustomEmailDraft
      ? applyEmailModes(baseCustomEmailDraft, activeOfferMode, activeCallCtx)
      : initialScripts.emailBody;
    const hasAnyCustomEmail = () => hasCustomEmailDraft || hasCustomEmailSubject;
    let hasCustomSocialMsg = Boolean((u.social_message || "").trim());
    const initialSocialText = hasCustomSocialMsg ? u.social_message : initialScripts.socialMessage;

    const outcomeButtonsHtml = [
      { key: "positive", label: "✓ Positive" },
      { key: "neutral", label: "• Neutral (Msg Sent)" },
      { key: "unable", label: "⊘ Negative (Unable)" },
      { key: "rejected", label: "✕ Negative (Rejected)" },
    ]
      .map(
        (opt) =>
          `<button type="button" class="outcome-btn outcome-${opt.key}${selectedOutcome === opt.key ? " active" : ""}" data-outcome="${opt.key}" aria-pressed="${selectedOutcome === opt.key}">${opt.label}</button>`
      )
      .join("");

    const initialOutreachClass = u.contacted
      ? (selectedOutcome ? ` is-contacted outcome-${selectedOutcome}` : " is-contacted")
      : "";

    const formatOutreachPillText = (checked, outcome, dateVal) => {
      if (!checked) return "Not Yet Contacted";
      const m = OUTCOME_META[outcome];
      const base = m ? `${m.icon} ${m.label}` : "✓ Contacted";
      return dateVal ? `${base} · ${dateVal}` : base;
    };

    const computeEyebrow = (uState) => {
      const leftNow = hasLeft2014Company(uState, co, coUpdate);
      if (uState.updated_company) return { text: `Contact · ${uState.updated_company}`, stale: false };
      if (leftNow) return { text: `Contact · No longer at ${co.name} (2014)`, stale: true };
      return { text: `Contact · ${coUpdate.updated_name || co.name}`, stale: false };
    };

    const buildTopCompanyAction = (uState) => {
      const leftNow = hasLeft2014Company(uState, co, coUpdate);
      if (!leftNow) {
        return `<button type="button" class="btn btn-primary btn-sm js-d-company" data-company-id="${co.id}">${esc(coUpdate.updated_name || co.name)} (${co.contact_count})</button>`;
      }
      if (uState.updated_company) {
        return `<span class="current-company-pill">${esc(uState.updated_company)}</span>`;
      }
      return "";
    };

    const eyebrowInit = computeEyebrow(u);

    const bodyHtml = `
      <div class="drawer-actions">
        <span id="drawerCompanyActionHost">${buildTopCompanyAction(u)}</span>
        <span class="badge-stack" id="drawerTopBadges">
          ${statusBadgeHtml(u.info_status)}
          ${contactedBadgeHtml(u.contacted, selectedOutcome, u.contacted_at)}
        </span>
        ${c.page_number > 0 ? `<button type="button" class="btn btn-ghost btn-sm js-d-page" data-page="${c.page_number}" title="Open 2014 Book Page ${c.page_number}">2014 p. ${c.page_number}</button>` : ""}
      </div>

      <div id="contactSnapshotHost">${buildCurrentSnapshotHtml(u)}</div>

      <div class="detail-section outreach-section${initialOutreachClass}" id="contactOutreachSection">
        <div class="outreach-header">
          <h3 class="outreach-heading">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
            </svg>
            <span>Outreach &amp; Contacted</span>
          </h3>
          <div class="outreach-header-right">
            <span class="autosave-indicator" id="outreachSaveMeta">${u.updated_at ? "Autosave on" : "Autosave on"}</span>
            <span class="outreach-pill${initialOutreachClass}" id="outreachStatusPill">
              ${esc(formatOutreachPillText(u.contacted, selectedOutcome, u.contacted_at))}
            </span>
          </div>
        </div>

        <form class="outreach-form" id="contactOutreachForm">
          <div class="contacted-box outreach-contacted-box">
            <label>
              <input type="checkbox" id="fContacted" name="contacted" ${u.contacted ? "checked" : ""} />
              <span>Contact has been contacted</span>
            </label>
            <input type="date" id="fContactedAt" name="contacted_at" value="${esc(u.contacted_at)}" aria-label="Date contacted" title="Date contacted (optional)" />
            <button type="submit" class="btn btn-outreach btn-sm" id="saveOutreachBtn">Save Now</button>
          </div>

          <div class="outreach-outcome-wrap">
            <span class="outreach-sub-label">Contacted Outcome</span>
            <div class="outcome-group" id="outreachOutcomeGroup" role="group" aria-label="Contacted outcome">
              ${outcomeButtonsHtml}
            </div>
          </div>

          <div class="outreach-channel-list" id="outreachChannels">
            ${buildOutreachChannelsHtml(u)}
          </div>

          <div class="outreach-notes-wrap">
            <label class="outreach-notes-label" for="fOutreachNotes">
              <span>Outreach Notes</span>
              <span class="outreach-notes-hint">Autosaves as you type · Cmd/Ctrl+Enter to save immediately</span>
            </label>
            <textarea
              id="fOutreachNotes"
              name="outreach_notes"
              rows="3"
              class="auto-grow outreach-notes-input"
              placeholder="Log call outcomes, voicemail/email sent, callback times, follow-up next steps…"
            >${esc(u.outreach_notes || "")}</textarea>
          </div>
        </form>

        <div class="outreach-scripts">
          <div class="outreach-scripts-head">
            <div class="script-tabs" id="outreachScriptTabs" role="tablist" aria-label="Outreach scripts and email follow-up">
              <button type="button" class="script-tab${activeScriptTab === "voicemail" ? " active" : ""}" role="tab" aria-selected="${activeScriptTab === "voicemail"}" data-script-tab="voicemail">15s Voicemail</button>
              <button type="button" class="script-tab${activeScriptTab === "live" ? " active" : ""}" role="tab" aria-selected="${activeScriptTab === "live"}" data-script-tab="live">Live-Answer Pitch</button>
              <button type="button" class="script-tab${activeScriptTab === "email" ? " active" : ""}" role="tab" aria-selected="${activeScriptTab === "email"}" data-script-tab="email">Follow-Up Email</button>
              <button type="button" class="script-tab${activeScriptTab === "social" ? " active" : ""}" role="tab" aria-selected="${activeScriptTab === "social"}" data-script-tab="social">Social Message</button>
              <button type="button" class="script-tab${activeScriptTab === "all" ? " active" : ""}" role="tab" aria-selected="${activeScriptTab === "all"}" data-script-tab="all">All 4</button>
            </div>
          </div>

          <div class="outreach-vars">
            <label class="outreach-var-field">
              <span>Name</span>
              <input type="text" id="fScriptName" value="${esc(defaultGreeting)}" placeholder="[Name]" autocomplete="off" />
            </label>
            <label class="outreach-var-field outreach-var-phone">
              <span>Your #</span>
              <input type="text" id="fScriptPhone" value="${esc(savedCallbackPhone)}" placeholder="[number] (saved locally)" autocomplete="off" />
            </label>
          </div>

          <div class="outreach-mode-bar">
            <div class="outreach-mode-group" id="outreachOfferToggle" role="group" aria-label="Outreach offer type">
              <span class="outreach-mode-label">Offer</span>
              <button type="button" class="mode-pill-btn${activeOfferMode === "consulting" ? " active" : ""}" data-offer-mode="consulting" aria-pressed="${activeOfferMode === "consulting"}">Free 1-Hr Session</button>
              <button type="button" class="mode-pill-btn${activeOfferMode === "call15" ? " active" : ""}" data-offer-mode="call15" aria-pressed="${activeOfferMode === "call15"}">15-Min Call</button>
            </div>
            <div class="outreach-mode-group" id="outreachCallCtxToggle" role="group" aria-label="Email follow-up opener">
              <span class="outreach-mode-label">Email Opener</span>
              <button type="button" class="mode-pill-btn${activeCallCtx === "voicemail" ? " active" : ""}" data-call-ctx="voicemail" aria-pressed="${activeCallCtx === "voicemail"}">Left Voicemail</button>
              <button type="button" class="mode-pill-btn${activeCallCtx === "spoke" ? " active" : ""}" data-call-ctx="spoke" aria-pressed="${activeCallCtx === "spoke"}">Spoke Briefly</button>
            </div>
          </div>

          <div class="script-panels" id="outreachScriptPanels">
            <div class="script-card${activeScriptTab === "voicemail" ? " is-selected" : (activeScriptTab === "all" ? "" : " is-dimmed")}" data-script-panel="voicemail">
              <div class="script-card-head">
                <div>
                  <span class="script-card-title">15-Second Voicemail</span>
                  <span class="script-card-sub">Leave if no answer</span>
                </div>
                <button type="button" class="btn btn-secondary btn-xs js-copy-script" data-script-key="voicemail">Copy Script</button>
              </div>
              <div class="script-body" id="scriptTextVoicemail">${esc(initialScripts.voicemail)}</div>
            </div>

            <div class="script-card${activeScriptTab === "live" ? " is-selected" : (activeScriptTab === "all" ? "" : " is-dimmed")}" data-script-panel="live">
              <div class="script-card-head">
                <div>
                  <span class="script-card-title">Live-Answer Call Pitch</span>
                  <span class="script-card-sub">If they pick up</span>
                </div>
                <button type="button" class="btn btn-secondary btn-xs js-copy-script" data-script-key="live">Copy Script</button>
              </div>
              <div class="script-body" id="scriptTextLive">${esc(initialScripts.live)}</div>
            </div>

            <div class="script-card${activeScriptTab === "email" ? " is-selected" : (activeScriptTab === "all" ? "" : " is-dimmed")}" data-script-panel="email">
              <div class="script-card-head">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <span class="script-card-title">Immediate Email Follow-Up</span>
                  <span class="script-card-sub" id="emailFollowupSub">${activeCallCtx === "spoke" ? "Send after speaking briefly" : "Send after leaving a voicemail"}</span>
                  <span class="custom-draft-badge${hasAnyCustomEmail() ? "" : " hidden"}" id="emailDraftBadge">Tailored</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px">
                  <button type="button" class="btn btn-ghost btn-xs${hasAnyCustomEmail() ? "" : " hidden"}" id="resetEmailDraftBtn" title="Revert to generic template">Reset</button>
                  <button type="button" class="btn btn-secondary btn-xs js-copy-script" data-script-key="emailBody">Copy Email</button>
                </div>
              </div>
              <div class="script-subject-row">
                <label class="script-subject-label" for="fEmailSubject">Subject:</label>
                <input type="text" class="script-subject-input" id="fEmailSubject" value="${esc(initialEmailSubject)}" aria-label="Email subject line" autocomplete="off" />
                <button type="button" class="copy-btn js-copy-script" data-script-key="emailSubject">Copy Subject</button>
              </div>
              <textarea class="script-body script-email-body script-email-textarea auto-grow" id="fEmailDraft" rows="8" aria-label="Immediate email follow-up draft">${esc(initialEmailText)}</textarea>
            </div>

            <div class="script-card${activeScriptTab === "social" ? " is-selected" : (activeScriptTab === "all" ? "" : " is-dimmed")}" data-script-panel="social">
              <div class="script-card-head">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <span class="script-card-title">Social Message</span>
                  <span class="script-card-sub">LinkedIn connection note / DM</span>
                  <span class="custom-draft-badge${hasCustomSocialMsg ? "" : " hidden"}" id="socialMsgBadge">Tailored</span>
                  <span class="char-count-pill${initialSocialText.length > 300 ? " is-over" : ""}" id="socialCharCount" title="LinkedIn connection notes allow up to 300 characters">${initialSocialText.length} / 300</span>
                </div>
                <div style="display:flex;align-items:center;gap:6px">
                  <button type="button" class="btn btn-ghost btn-xs${hasCustomSocialMsg ? "" : " hidden"}" id="resetSocialMsgBtn" title="Revert to generic template">Reset</button>
                  <button type="button" class="btn btn-secondary btn-xs js-copy-script" data-script-key="socialMessage">Copy Message</button>
                </div>
              </div>
              <textarea class="script-body script-email-body script-email-textarea script-social-textarea auto-grow" id="fSocialMessage" rows="4" aria-label="Social message draft">${esc(initialSocialText)}</textarea>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-section editable-section">
        <h3>
          <span>Current Status, Updated Info &amp; Notes</span>
          <span class="muted" style="font-weight:500;text-transform:none">Autosaves locally</span>
        </h3>
        <form class="update-form" id="contactUpdateForm">
          <div class="form-grid">
            <div class="form-group full">
              <label for="fInfoStatus">Is Information Up to Date?</label>
              <select id="fInfoStatus" name="info_status">
                ${statusOptionsHtml(u.info_status)}
              </select>
            </div>
            <div class="form-group">
              <label for="fUpdCompany">Updated Company</label>
              <textarea id="fUpdCompany" name="updated_company" rows="1" class="auto-grow one-line" placeholder="2014: ${esc(co.name)}">${esc(u.updated_company)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdTitle">Updated Title</label>
              <textarea id="fUpdTitle" name="updated_title" rows="1" class="auto-grow one-line" placeholder="${esc(c.title || 'Current title')}">${esc(u.updated_title)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdRegion">Updated Region / Desk</label>
              <textarea id="fUpdRegion" name="updated_region" rows="1" class="auto-grow one-line" placeholder="${esc(c.region || 'Current region/desk')}">${esc(u.updated_region)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdEmail">Updated Email</label>
              <textarea id="fUpdEmail" name="updated_email" rows="1" class="auto-grow one-line" placeholder="${esc(c.email || 'Current email')}">${esc(u.updated_email)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdPhone">Updated Phone</label>
              <textarea id="fUpdPhone" name="updated_phone" rows="1" class="auto-grow one-line" placeholder="${esc(c.phone || 'Current phone')}">${esc(u.updated_phone)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdCell">Updated Cell</label>
              <textarea id="fUpdCell" name="updated_cell" rows="1" class="auto-grow one-line" placeholder="${esc(c.cell || 'Current cell')}">${esc(u.updated_cell)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdFax">Updated Fax</label>
              <textarea id="fUpdFax" name="updated_fax" rows="1" class="auto-grow one-line" placeholder="${esc(c.fax || 'Current fax')}">${esc(u.updated_fax)}</textarea>
            </div>
            <div class="form-group">
              <label for="fUpdYahoo">Updated Yahoo / IM</label>
              <textarea id="fUpdYahoo" name="updated_yahoo_id" rows="1" class="auto-grow one-line" placeholder="${esc(c.yahoo_id || 'Current handle')}">${esc(u.updated_yahoo_id)}</textarea>
            </div>
            <div class="form-group full">
              <label for="fPriority">Follow-up Priority</label>
              <select id="fPriority" name="priority">
                <option value="0">Not set</option>
                ${[1, 2, 3, 4].map((p) => `<option value="${p}" ${Number(u.priority) === p ? "selected" : ""}>${p} – ${PRIORITY_LABELS[p]}</option>`).join("")}
              </select>
            </div>
            <div class="form-group full">
              <label for="fLinkedin">LinkedIn Profile Link</label>
              <textarea id="fLinkedin" name="linkedin_url" rows="1" class="auto-grow one-line" placeholder="https://www.linkedin.com/in/…">${esc(u.linkedin_url || "")}</textarea>
            </div>
            <div class="form-group full">
              <label for="fLocation">Current City / State (if no address)</label>
              <textarea id="fLocation" name="location" rows="1" class="auto-grow one-line" placeholder="e.g. Houston, TX">${esc(u.location || "")}</textarea>
            </div>
            <div class="form-group full">
              <label for="fUpdAddress">Updated Office Address</label>
              <textarea id="fUpdAddress" name="updated_address" rows="2" class="auto-grow" placeholder="Enter newer office address if moved…">${esc(u.updated_address)}</textarea>
            </div>
            <div class="form-group full">
              <label for="fBusinessSummary">Business &amp; Area Summary</label>
              <textarea id="fBusinessSummary" name="business_summary" rows="2" class="auto-grow" placeholder="What their current business does and the specific area/division they work in…">${esc(u.business_summary || "")}</textarea>
            </div>
            <div class="form-group full">
              <label for="fNotes">Extra Notes (Research &amp; Verification)</label>
              <textarea id="fNotes" name="notes" rows="3" class="auto-grow" placeholder="Add research notes, verification source, follow-up reminders…">${esc(u.notes)}</textarea>
            </div>
          </div>
          <div class="form-actions">
            <div style="display:flex;gap:8px;align-items:center">
              <button type="submit" class="btn btn-primary btn-sm" id="saveContactUpdateBtn">Save Now</button>
              <button type="button" class="btn btn-danger-ghost btn-sm" id="resetContactUpdateBtn" ${u.has_user_edits ? "" : "disabled"}>Reset to Unverified</button>
            </div>
            <span class="form-meta" id="contactSaveMeta">${u.updated_at ? `Saved ${esc(u.updated_at)}` : "Autosave ready"}</span>
          </div>
        </form>
      </div>

      <div class="detail-section historical-section${histDimClass}">
        <h3>Historical 2014 Record (Read-Only)</h3>
        <div class="kv-list">${infoRows.join("")}</div>
      </div>
      ${officeBlock}
      ${colleaguesBlock}
    `;

    openDrawer(eyebrowInit.text, c.full_name, bodyHtml, { type: "contact", id: contactId, title: c.full_name });
    $("drawerEyebrow").classList.toggle("is-stale-eyebrow", eyebrowInit.stale);
    bindDrawerNav();

    // ---- Scripts & template controls ----
    let currentScripts = initialScripts;
    const syncEmailDraftBadge = () => {
      const badge = $("emailDraftBadge");
      const rst = $("resetEmailDraftBtn");
      const tailored = hasAnyCustomEmail();
      if (badge) badge.classList.toggle("hidden", !tailored);
      if (rst) rst.classList.toggle("hidden", !tailored);
    };

    const syncSocialMsgMeta = () => {
      const badge = $("socialMsgBadge");
      const rst = $("resetSocialMsgBtn");
      const cnt = $("socialCharCount");
      if (badge) badge.classList.toggle("hidden", !hasCustomSocialMsg);
      if (rst) rst.classList.toggle("hidden", !hasCustomSocialMsg);
      if (cnt) {
        const len = ($("fSocialMessage")?.value || "").length;
        cnt.textContent = `${len} / 300`;
        cnt.classList.toggle("is-over", len > 300);
      }
    };

    const syncOutreachScripts = () => {
      const nameVal = $("fScriptName").value;
      const phoneVal = $("fScriptPhone").value;
      if (phoneVal.trim()) localStorage.setItem(OUTREACH_PHONE_KEY, phoneVal.trim());
      else localStorage.removeItem(OUTREACH_PHONE_KEY);
      currentScripts = buildOutreachScripts(nameVal, phoneVal, activeOfferMode, activeCallCtx);
      $("scriptTextVoicemail").textContent = currentScripts.voicemail;
      $("scriptTextLive").textContent = currentScripts.live;
      if (hasCustomEmailDraft) {
        $("fEmailDraft").value = applyEmailModes(baseCustomEmailDraft, activeOfferMode, activeCallCtx);
      } else {
        $("fEmailDraft").value = currentScripts.emailBody;
      }
      fitField($("fEmailDraft"));
      const subEl = $("emailFollowupSub");
      if (subEl) {
        subEl.textContent = activeCallCtx === "spoke"
          ? "Send after speaking briefly"
          : "Send after leaving a voicemail";
      }
      if (!hasCustomSocialMsg) {
        $("fSocialMessage").value = currentScripts.socialMessage;
        fitField($("fSocialMessage"));
        syncSocialMsgMeta();
      }
    };

    $("fScriptName").addEventListener("input", syncOutreachScripts);
    $("fScriptPhone").addEventListener("input", syncOutreachScripts);

    $("outreachOfferToggle").querySelectorAll(".mode-pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeOfferMode = btn.dataset.offerMode === "call15" ? "call15" : "consulting";
        localStorage.setItem(OUTREACH_OFFER_KEY, activeOfferMode);
        $("outreachOfferToggle").querySelectorAll(".mode-pill-btn").forEach((b) => {
          const on = b.dataset.offerMode === activeOfferMode;
          b.classList.toggle("active", on);
          b.setAttribute("aria-pressed", String(on));
        });
        syncOutreachScripts();
      });
    });

    $("outreachCallCtxToggle").querySelectorAll(".mode-pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCallCtx = btn.dataset.callCtx === "spoke" ? "spoke" : "voicemail";
        localStorage.setItem(OUTREACH_CALL_CTX_KEY, activeCallCtx);
        $("outreachCallCtxToggle").querySelectorAll(".mode-pill-btn").forEach((b) => {
          const on = b.dataset.callCtx === activeCallCtx;
          b.classList.toggle("active", on);
          b.setAttribute("aria-pressed", String(on));
        });
        syncOutreachScripts();
      });
    });

    const selectScriptTab = (tabKey) => {
      activeScriptTab = tabKey;
      localStorage.setItem(OUTREACH_TAB_KEY, tabKey);
      $("outreachScriptTabs").querySelectorAll(".script-tab").forEach((btn) => {
        const isActive = btn.dataset.scriptTab === tabKey;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-selected", String(isActive));
      });
      $("outreachScriptPanels").querySelectorAll(".script-card").forEach((card) => {
        const isSelected = tabKey !== "all" && card.dataset.scriptPanel === tabKey;
        const isDimmed = tabKey !== "all" && card.dataset.scriptPanel !== tabKey;
        card.classList.toggle("is-selected", isSelected);
        card.classList.toggle("is-dimmed", isDimmed);
      });
    };

    $("outreachScriptTabs").querySelectorAll(".script-tab").forEach((btn) => {
      btn.addEventListener("click", () => selectScriptTab(btn.dataset.scriptTab));
    });
    $("outreachScriptPanels").querySelectorAll(".script-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("button")) return;
        if (card.classList.contains("is-dimmed")) {
          selectScriptTab(card.dataset.scriptPanel);
        }
      });
    });

    const scriptCopyLabels = {
      voicemail: "15-second voicemail",
      live: "Live-answer call pitch",
      emailBody: "Immediate email follow-up",
      emailSubject: "Email subject",
      socialMessage: "Social message",
    };
    $("outreachScriptPanels").querySelectorAll(".js-copy-script").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.scriptKey;
        const val =
          key === "emailBody"
            ? $("fEmailDraft").value
            : key === "emailSubject"
              ? $("fEmailSubject").value
              : key === "socialMessage"
                ? $("fSocialMessage").value
                : (currentScripts[key] || "");
        copyText(val, scriptCopyLabels[key] || "Script");
      });
    });

    // ---- Live outreach visual sync + autosave ----
    const syncOutreachVisuals = () => {
      const isChecked = $("fContacted").checked;
      const dateVal = $("fContactedAt").value;
      const pill = $("outreachStatusPill");
      const section = $("contactOutreachSection");
      const outcomeClasses = ["outcome-positive", "outcome-neutral", "outcome-unable", "outcome-rejected"];
      section.classList.remove(...outcomeClasses);
      pill.classList.remove(...outcomeClasses);
      section.classList.toggle("is-contacted", isChecked);
      pill.classList.toggle("is-contacted", isChecked);
      if (isChecked && selectedOutcome && OUTCOME_META[selectedOutcome]) {
        section.classList.add(OUTCOME_META[selectedOutcome].cls);
        pill.classList.add(OUTCOME_META[selectedOutcome].cls);
      }
      pill.textContent = formatOutreachPillText(isChecked, selectedOutcome, dateVal);
      $("outreachOutcomeGroup").querySelectorAll(".outcome-btn").forEach((b) => {
        const active = isChecked && b.dataset.outcome === selectedOutcome;
        b.classList.toggle("active", active);
        b.setAttribute("aria-pressed", String(active));
      });
    };

    const getContactPayload = () => ({
      info_status: $("fInfoStatus").value,
      contacted: $("fContacted").checked,
      contacted_at: $("fContactedAt").value,
      contacted_outcome: $("fContacted").checked ? selectedOutcome : "",
      outreach_notes: $("fOutreachNotes").value,
      email_subject: hasCustomEmailSubject ? $("fEmailSubject").value : "",
      email_draft: hasCustomEmailDraft ? baseCustomEmailDraft : "",
      social_message: hasCustomSocialMsg ? $("fSocialMessage").value : "",
      outdated_fields: [...outdatedSet],
      updated_company: $("fUpdCompany").value,
      updated_title: $("fUpdTitle").value,
      updated_region: $("fUpdRegion").value,
      updated_phone: $("fUpdPhone").value,
      updated_cell: $("fUpdCell").value,
      updated_fax: $("fUpdFax").value,
      updated_email: $("fUpdEmail").value,
      updated_yahoo_id: $("fUpdYahoo").value,
      updated_address: $("fUpdAddress").value,
      linkedin_url: $("fLinkedin").value,
      location: $("fLocation").value,
      priority: Number($("fPriority").value) || 0,
      business_summary: $("fBusinessSummary").value,
      notes: $("fNotes").value,
    });

    const bindOutreachChannelEvents = () => {
      const box = $("outreachChannels");
      if (!box) return;
      box.querySelectorAll(".copy-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          copyText(btn.dataset.copy, btn.dataset.label || "Copied");
        });
      });
      box.querySelectorAll(".js-outdated-field").forEach((cb) => {
        cb.addEventListener("change", () => {
          const key = cb.dataset.fieldKey;
          if (cb.checked) outdatedSet.add(key);
          else outdatedSet.delete(key);
          const row = cb.closest(".outreach-channel-row");
          if (row) row.classList.toggle("is-marked-outdated", cb.checked);
          autosaver.schedule(true);
        });
      });
    };

    const autosaver = createAutosaver({
      getPayload: getContactPayload,
      saveFn: async (payload) => {
        const res = await apiSend("PUT", `/api/contacts/${contactId}/updates`, payload);
        return res.user_update;
      },
      onState: (phase) => {
        const metaA = $("outreachSaveMeta");
        const metaB = $("contactSaveMeta");
        const pill = $("outreachStatusPill");
        if (phase === "dirty") {
          if (metaA) { metaA.textContent = "Unsaved…"; metaA.dataset.state = "dirty"; }
          if (metaB) { metaB.textContent = "Unsaved changes…"; metaB.dataset.state = "dirty"; }
          if (pill) pill.classList.add("is-dirty");
        } else if (phase === "saving") {
          if (metaA) { metaA.textContent = "Saving…"; metaA.dataset.state = "saving"; }
          if (metaB) { metaB.textContent = "Saving…"; metaB.dataset.state = "saving"; }
        } else if (phase === "saved") {
          const t = formatSavedClock();
          if (metaA) { metaA.textContent = `Saved ${t}`; metaA.dataset.state = "saved"; }
          if (metaB) { metaB.textContent = `Autosaved ${t}`; metaB.dataset.state = "saved"; }
          if (pill) pill.classList.remove("is-dirty");
        } else if (phase === "error") {
          if (metaA) { metaA.textContent = "Save failed"; metaA.dataset.state = "error"; }
          if (metaB) { metaB.textContent = "Save failed — click Save Now"; metaB.dataset.state = "error"; }
        }
      },
      onSaved: (saved, showSavedToast) => {
        const serverStale =
          !Object.prototype.hasOwnProperty.call(saved, "contacted_outcome") ||
          !Object.prototype.hasOwnProperty.call(saved, "outdated_fields") ||
          !Object.prototype.hasOwnProperty.call(saved, "outreach_notes") ||
          !Object.prototype.hasOwnProperty.call(saved, "email_subject") ||
          !Object.prototype.hasOwnProperty.call(saved, "email_draft") ||
          !Object.prototype.hasOwnProperty.call(saved, "social_message") ||
          !Object.prototype.hasOwnProperty.call(saved, "business_summary");
        if (serverStale) {
          const metaA = $("outreachSaveMeta");
          const metaB = $("contactSaveMeta");
          if (metaA) { metaA.textContent = "Restart server.py"; metaA.dataset.state = "error"; }
          if (metaB) { metaB.textContent = "Restart server.py to save new outreach fields"; metaB.dataset.state = "error"; }
          showToast("Backend server.py is outdated — restart server.py to save outcomes, outreach notes, and outdated checkboxes.");
          return;
        }
        Object.assign(u, saved);
        selectedOutcome = saved.contacted ? (saved.contacted_outcome || "") : "";
        outdatedSet.clear();
        for (const k of (saved.outdated_fields || [])) outdatedSet.add(k);

        const eb = computeEyebrow(saved);
        $("drawerEyebrow").textContent = eb.text;
        $("drawerEyebrow").classList.toggle("is-stale-eyebrow", eb.stale);
        $("drawerCompanyActionHost").innerHTML = buildTopCompanyAction(saved);
        $("drawerCompanyActionHost").querySelectorAll(".js-d-company").forEach((el) => {
          el.addEventListener("click", () => openCompanyDrawer(Number(el.dataset.companyId)));
        });
        $("drawerTopBadges").innerHTML = `${statusBadgeHtml(saved.info_status)}${contactedBadgeHtml(saved.contacted, selectedOutcome, saved.contacted_at)}`;
        $("contactSnapshotHost").innerHTML = buildCurrentSnapshotHtml(saved);
        $("outreachChannels").innerHTML = buildOutreachChannelsHtml(saved);
        bindOutreachChannelEvents();
        syncOutreachVisuals();
        $("resetContactUpdateBtn").disabled = !saved.has_user_edits;
        refreshCurrentTab();
        if (showSavedToast) showToast("Contact changes saved locally");
      },
    });
    activeDrawerAutosaver = autosaver;
    bindOutreachChannelEvents();

    // Outcome picker clicks
    $("outreachOutcomeGroup").querySelectorAll(".outcome-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.outcome;
        if ($("fContacted").checked && selectedOutcome === key) {
          selectedOutcome = "";
        } else {
          selectedOutcome = key;
          $("fContacted").checked = true;
          if (!$("fContactedAt").value) $("fContactedAt").value = todayIsoDate();
        }
        syncOutreachVisuals();
        autosaver.schedule(true);
      });
    });

    // Contacted checkbox & date
    $("fContacted").addEventListener("change", () => {
      if ($("fContacted").checked) {
        if (!$("fContactedAt").value) $("fContactedAt").value = todayIsoDate();
      } else {
        selectedOutcome = "";
      }
      syncOutreachVisuals();
      autosaver.schedule(true);
    });
    $("fContactedAt").addEventListener("change", () => {
      syncOutreachVisuals();
      autosaver.schedule(true);
    });

    // Discrete selects autosave immediately
    $("fInfoStatus").addEventListener("change", () => autosaver.schedule(true));
    $("fPriority").addEventListener("change", () => autosaver.schedule(true));

    $("fEmailSubject").addEventListener("input", () => {
      const val = $("fEmailSubject").value;
      hasCustomEmailSubject = Boolean(val.trim()) && val.trim() !== currentScripts.emailSubject.trim();
      syncEmailDraftBadge();
      autosaver.schedule(false);
    });
    $("fEmailSubject").addEventListener("blur", () => {
      if (autosaver.isDirty()) autosaver.flush(false);
    });
    $("fEmailDraft").addEventListener("input", () => {
      const val = $("fEmailDraft").value;
      hasCustomEmailDraft = Boolean(val.trim()) && val.trim() !== currentScripts.emailBody.trim();
      baseCustomEmailDraft = hasCustomEmailDraft ? val : "";
      syncEmailDraftBadge();
      autosaver.schedule(false);
    });
    $("fEmailDraft").addEventListener("blur", () => {
      if (autosaver.isDirty()) autosaver.flush(false);
    });
    $("resetEmailDraftBtn").addEventListener("click", () => {
      hasCustomEmailSubject = false;
      hasCustomEmailDraft = false;
      baseCustomEmailDraft = "";
      $("fEmailSubject").value = currentScripts.emailSubject;
      $("fEmailDraft").value = currentScripts.emailBody;
      fitField($("fEmailDraft"));
      syncEmailDraftBadge();
      autosaver.schedule(true);
    });

    $("fSocialMessage").addEventListener("input", () => {
      const val = $("fSocialMessage").value;
      hasCustomSocialMsg = Boolean(val.trim()) && val.trim() !== currentScripts.socialMessage.trim();
      syncSocialMsgMeta();
      autosaver.schedule(false);
    });
    $("fSocialMessage").addEventListener("blur", () => {
      if (autosaver.isDirty()) autosaver.flush(false);
    });
    $("resetSocialMsgBtn").addEventListener("click", () => {
      hasCustomSocialMsg = false;
      $("fSocialMessage").value = currentScripts.socialMessage;
      fitField($("fSocialMessage"));
      syncSocialMsgMeta();
      autosaver.schedule(true);
    });

    // All textareas autosave on debounced input + flush on blur
    const autoTextIds = [
      "fOutreachNotes", "fUpdCompany", "fUpdTitle", "fUpdRegion",
      "fUpdEmail", "fUpdPhone", "fUpdCell", "fUpdFax", "fUpdYahoo",
      "fLinkedin", "fLocation", "fUpdAddress", "fBusinessSummary", "fNotes",
    ];
    for (const id of autoTextIds) {
      const el = $(id);
      if (!el) continue;
      el.addEventListener("input", () => autosaver.schedule(false));
      el.addEventListener("blur", () => { if (autosaver.isDirty()) autosaver.flush(false); });
    }

    $("fOutreachNotes").addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        autosaver.flush(true);
      }
    });

    $("contactOutreachForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      await autosaver.flush(true);
    });

    $("contactUpdateForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      await autosaver.flush(true);
    });

    $("resetContactUpdateBtn").addEventListener("click", async () => {
      try {
        disposeActiveAutosaver(false);
        await apiSend("DELETE", `/api/contacts/${contactId}/updates`);
        showToast("Reset contact back to Unverified (2014)");
        refreshCurrentTab();
        await openContactDrawer(contactId, { recordHistory: false });
      } catch (err) {
        showToast(`Reset failed: ${err.message}`);
      }
    });
  }

  async function openCompanyDrawer(companyId, opts = {}) {
    const prevSnap = captureViewSnapshot();
    const recordHistory = opts.recordHistory !== false;
    const isSameDrawer = state.activeDrawer && state.activeDrawer.type === "company" && state.activeDrawer.id === companyId;
    const data = await apiGet(`/api/companies/${companyId}`);
    if (recordHistory && !isSameDrawer) pushHistory(prevSnap);
    const co = data.company;
    const u = { ...data.user_update };

    const byOffice = new Map();
    for (const c of data.contacts) {
      const k = c.office_id || 0;
      if (!byOffice.has(k)) byOffice.set(k, []);
      byOffice.get(k).push(c);
    }

    const officeSections = data.offices
      .map((o) => {
        const list = byOffice.get(o.id) || [];
        const ou = o.user_update || {};
        const oDead = o.info_status === "outdated" || o.info_status === "inactive";
        return `
          <div class="detail-section">
            <div class="kv-row" style="margin-bottom:8px;align-items:flex-start">
              <div>
                <h3 style="margin-bottom:4px">Office · ${esc([o.city, o.state_province, o.country].filter(Boolean).join(", "))} (${list.length})</h3>
                ${ou.updated_address
                  ? `<div class="latest-sub" style="white-space:pre-line;margin-bottom:3px">${esc(ou.updated_address)}</div>
                     <div class="outdated-field" style="white-space:pre-line">2014: ${esc(o.full_address)}</div>`
                  : `<div style="font-size:12.5px;white-space:pre-line" class="${oDead ? "outdated-field" : ""}">${esc(o.full_address)}</div>`}
              </div>
              <button type="button" class="btn btn-ghost btn-sm js-d-office" data-office-id="${o.id}">Office ›</button>
            </div>
            <div class="mini-list">
              ${list.map((c) => renderContactMiniCard(c)).join("")}
            </div>
          </div>`;
      })
      .join("");

    const noOfficeContacts = byOffice.get(0) || [];
    const noOfficeHtml = noOfficeContacts.length
      ? `<div class="detail-section">
           <h3>Contacts Without Printed Address (${noOfficeContacts.length})</h3>
           <div class="mini-list">
             ${noOfficeContacts.map((c) => renderContactMiniCard(c)).join("")}
           </div>
         </div>`
      : "";

    const buildCompanySummaryHtml = (uState) => {
      const txt = (uState.business_summary || "").trim();
      if (!txt) return "";
      return `<div class="detail-section business-summary-card">
        <h3>What This Business Does</h3>
        <p class="business-summary-text">${esc(txt)}</p>
      </div>`;
    };

    const bodyHtml = `
      <div class="drawer-actions">
        <button type="button" class="btn btn-primary btn-sm js-d-filter-co" data-company-id="${co.id}">Filter Contacts Table (${co.contact_count})</button>
        <button type="button" class="btn btn-secondary btn-sm js-d-page" data-page="${co.start_page}">Book Page ${co.start_page}</button>
        <a class="btn btn-secondary btn-sm" href="${withBase("/api/export/contacts.csv")}?company_id=${co.id}" download>Export CSV</a>
      </div>
      <div class="co-card-stats">
        <span class="stat-pill">${co.contact_count} contacts</span>
        <span class="stat-pill subtle">${co.office_count} offices</span>
        <span class="stat-pill subtle">${pageRangeLabel(co.start_page, co.end_page)}</span>
        <span id="companyTopStatus">${statusBadgeHtml(u.info_status)}</span>
      </div>

      <div id="companyBusinessSummaryHost">${buildCompanySummaryHtml(u)}</div>

      <div class="detail-section editable-section">
        <h3>
          <span>Company Status, Updated Info &amp; Notes</span>
          <span class="muted" style="font-weight:500;text-transform:none">Autosaves locally</span>
        </h3>
        <form class="update-form" id="companyUpdateForm">
          <div class="form-grid">
            <div class="form-group">
              <label for="fCoStatus">Company Info Status</label>
              <select id="fCoStatus" name="info_status">${statusOptionsHtml(u.info_status)}</select>
            </div>
            <div class="form-group">
              <label for="fCoUpdName">Updated / Current Name</label>
              <textarea id="fCoUpdName" rows="1" class="auto-grow one-line" placeholder="Renamed / acquired by…">${esc(u.updated_name)}</textarea>
            </div>
            <div class="form-group">
              <label for="fCoWebsite">Current Website</label>
              <textarea id="fCoWebsite" rows="1" class="auto-grow one-line" placeholder="https://…">${esc(u.updated_website)}</textarea>
            </div>
            <div class="form-group">
              <label for="fCoInfo">Updated Company Info</label>
              <textarea id="fCoInfo" rows="1" class="auto-grow one-line" placeholder="New HQ, merger status, desk info…">${esc(u.updated_info)}</textarea>
            </div>
            <div class="form-group full">
              <label for="fCoBusinessSummary">Business Summary (What They Do)</label>
              <textarea id="fCoBusinessSummary" rows="2" class="auto-grow" placeholder="Plain-English summary of what this business does…">${esc(u.business_summary || "")}</textarea>
            </div>
            <div class="form-group full">
              <label for="fCoNotes">Extra Notes</label>
              <textarea id="fCoNotes" rows="2" class="auto-grow" placeholder="Add company-level notes…">${esc(u.notes)}</textarea>
            </div>
          </div>
          <div class="form-actions">
            <div style="display:flex;gap:8px">
              <button type="submit" class="btn btn-primary btn-sm" id="saveCompanyUpdateBtn">Save Now</button>
              <button type="button" class="btn btn-danger-ghost btn-sm" id="resetCompanyUpdateBtn" ${u.has_user_edits ? "" : "disabled"}>Reset</button>
            </div>
            <span class="form-meta" id="companySaveMeta">${u.updated_at ? `Saved ${esc(u.updated_at)}` : "Autosave ready"}</span>
          </div>
        </form>
      </div>

      ${officeSections}
      ${noOfficeHtml}
    `;

    const coTitle = u.updated_name || co.name;
    const coEyebrow = u.updated_name ? `Company · 2014: ${co.name}` : "Company Profile (2014 Historical)";
    openDrawer(coEyebrow, coTitle, bodyHtml, { type: "company", id: companyId, title: coTitle });
    bindDrawerNav();

    const coAutosaver = createAutosaver({
      getPayload: () => ({
        info_status: $("fCoStatus").value,
        updated_name: $("fCoUpdName").value,
        updated_website: $("fCoWebsite").value,
        updated_info: $("fCoInfo").value,
        business_summary: $("fCoBusinessSummary").value,
        notes: $("fCoNotes").value,
      }),
      saveFn: async (payload) => {
        const res = await apiSend("PUT", `/api/companies/${companyId}/updates`, payload);
        return res.user_update;
      },
      onState: (phase) => {
        const meta = $("companySaveMeta");
        if (!meta) return;
        if (phase === "dirty") { meta.textContent = "Unsaved changes…"; meta.dataset.state = "dirty"; }
        else if (phase === "saving") { meta.textContent = "Saving…"; meta.dataset.state = "saving"; }
        else if (phase === "saved") { meta.textContent = `Autosaved ${formatSavedClock()}`; meta.dataset.state = "saved"; }
        else if (phase === "error") { meta.textContent = "Save failed"; meta.dataset.state = "error"; }
      },
      onSaved: (saved, showSavedToast) => {
        Object.assign(u, saved);
        $("companyTopStatus").innerHTML = statusBadgeHtml(saved.info_status);
        $("companyBusinessSummaryHost").innerHTML = buildCompanySummaryHtml(saved);
        $("drawerTitle").textContent = saved.updated_name || co.name;
        $("drawerEyebrow").textContent = saved.updated_name ? `Company · 2014: ${co.name}` : "Company Profile (2014 Historical)";
        $("resetCompanyUpdateBtn").disabled = !saved.has_user_edits;
        refreshCurrentTab();
        if (showSavedToast) showToast("Company updates saved locally");
      },
    });
    activeDrawerAutosaver = coAutosaver;

    $("fCoStatus").addEventListener("change", () => coAutosaver.schedule(true));
    for (const id of ["fCoUpdName", "fCoWebsite", "fCoInfo", "fCoBusinessSummary", "fCoNotes"]) {
      $(id).addEventListener("input", () => coAutosaver.schedule(false));
      $(id).addEventListener("blur", () => { if (coAutosaver.isDirty()) coAutosaver.flush(false); });
    }

    $("companyUpdateForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      await coAutosaver.flush(true);
    });

    $("resetCompanyUpdateBtn").addEventListener("click", async () => {
      try {
        disposeActiveAutosaver(false);
        await apiSend("DELETE", `/api/companies/${companyId}/updates`);
        showToast("Reset company to Unverified (2014)");
        refreshCurrentTab();
        await openCompanyDrawer(companyId, { recordHistory: false });
      } catch (err) {
        showToast(`Reset failed: ${err.message}`);
      }
    });
  }

  async function openOfficeDrawer(officeId, opts = {}) {
    const prevSnap = captureViewSnapshot();
    const recordHistory = opts.recordHistory !== false;
    const isSameDrawer = state.activeDrawer && state.activeDrawer.type === "office" && state.activeDrawer.id === officeId;
    const data = await apiGet(`/api/offices/${officeId}`);
    if (recordHistory && !isSameDrawer) pushHistory(prevSnap);
    const o = data.office;
    const u = { ...data.user_update };
    const coUpd = data.company_update || {};
    const loc = [o.city, o.state_province, o.country].filter(Boolean).join(", ");

    const contactsHtml = data.contacts.map((c) => renderContactMiniCard(c)).join("");

    const otherHtml = data.other_offices.length
      ? `<div class="detail-section">
           <h3>Other ${esc(coUpd.updated_name || o.company_name)} Offices (${data.other_offices.length})</h3>
           <div class="mini-list">
             ${data.other_offices
               .map(
                 (x) => `
                 <div class="mini-card js-d-office" data-office-id="${x.id}">
                   <div>
                     <div class="contact-name">${esc([x.city, x.state_province, x.country].filter(Boolean).join(", "))}</div>
                     <div class="contact-region">${esc(x.full_address.replace(/\n/g, ", "))}</div>
                   </div>
                   <span class="stat-pill subtle">${x.contact_count}</span>
                 </div>`
               )
               .join("")}
           </div>
         </div>`
      : "";

    const offHistDim = Boolean(u.updated_address) || u.info_status === "outdated" || u.info_status === "inactive";
    const bodyHtml = `
      <div class="drawer-actions">
        <button type="button" class="btn btn-primary btn-sm js-d-company" data-company-id="${o.company_id}">${esc(coUpd.updated_name || o.company_name)}</button>
        <button type="button" class="btn btn-secondary btn-sm js-d-filter-off" data-office-id="${o.id}">Filter Contacts Table (${data.contacts.length})</button>
        <button type="button" class="btn btn-secondary btn-sm js-d-page" data-page="${o.first_page}">Book Page ${o.first_page}</button>
        <span id="officeTopStatus">${statusBadgeHtml(u.info_status)}</span>
      </div>

      ${(coUpd.business_summary || "").trim()
        ? `<div class="detail-section business-summary-card">
             <h3>What ${esc(coUpd.updated_name || o.company_name)} Does</h3>
             <p class="business-summary-text">${esc(coUpd.business_summary.trim())}</p>
           </div>`
        : ""}

      <div class="detail-section editable-section">
        <h3>
          <span>Office Status, Updated Address &amp; Notes</span>
          <span class="muted" style="font-weight:500;text-transform:none">Autosaves locally</span>
        </h3>
        <form class="update-form" id="officeUpdateForm">
          <div class="form-group">
            <label for="fOffStatus">Office Info Status</label>
            <select id="fOffStatus" name="info_status">${statusOptionsHtml(u.info_status)}</select>
          </div>
          <div class="form-group">
            <label for="fOffUpdAddr">Updated Office Address</label>
            <textarea id="fOffUpdAddr" rows="2" class="auto-grow" placeholder="Enter newer office address if relocated…">${esc(u.updated_address)}</textarea>
          </div>
          <div class="form-group">
            <label for="fOffNotes">Extra Notes</label>
            <textarea id="fOffNotes" rows="2" class="auto-grow" placeholder="Add office notes (closed, moved, reception line, etc.)…">${esc(u.notes)}</textarea>
          </div>
          <div class="form-actions">
            <div style="display:flex;gap:8px">
              <button type="submit" class="btn btn-primary btn-sm" id="saveOfficeUpdateBtn">Save Now</button>
              <button type="button" class="btn btn-danger-ghost btn-sm" id="resetOfficeUpdateBtn" ${u.has_user_edits ? "" : "disabled"}>Reset</button>
            </div>
            <span class="form-meta" id="officeSaveMeta">${u.updated_at ? `Saved ${esc(u.updated_at)}` : "Autosave ready"}</span>
          </div>
        </form>
      </div>

      <div class="detail-section historical-section${offHistDim ? " historical-dim" : ""}" id="officeHistoricalAddrSection">
        <h3>Historical 2014 Address (Read-Only)</h3>
        <div class="kv-row" style="align-items:flex-start">
          <div style="white-space:pre-line;font-weight:600">${esc(o.full_address)}</div>
          ${copyBtn(o.full_address.replace(/\n/g, ", "), "Address")}
        </div>
      </div>
      <div class="detail-section">
        <h3>Contacts at This Office (${data.contacts.length})</h3>
        <div class="mini-list">${contactsHtml || `<span class="muted">No contacts assigned.</span>`}</div>
      </div>
      ${otherHtml}
    `;

    const offCoLabel = coUpd.updated_name || o.company_name;
    openDrawer(`Office · ${offCoLabel}`, loc || o.full_address, bodyHtml, {
      type: "office",
      id: officeId,
      title: loc ? `${offCoLabel} (${loc})` : offCoLabel,
    });
    bindDrawerNav();

    const offAutosaver = createAutosaver({
      getPayload: () => ({
        info_status: $("fOffStatus").value,
        updated_address: $("fOffUpdAddr").value,
        notes: $("fOffNotes").value,
      }),
      saveFn: async (payload) => {
        const res = await apiSend("PUT", `/api/offices/${officeId}/updates`, payload);
        return res.user_update;
      },
      onState: (phase) => {
        const meta = $("officeSaveMeta");
        if (!meta) return;
        if (phase === "dirty") { meta.textContent = "Unsaved changes…"; meta.dataset.state = "dirty"; }
        else if (phase === "saving") { meta.textContent = "Saving…"; meta.dataset.state = "saving"; }
        else if (phase === "saved") { meta.textContent = `Autosaved ${formatSavedClock()}`; meta.dataset.state = "saved"; }
        else if (phase === "error") { meta.textContent = "Save failed"; meta.dataset.state = "error"; }
      },
      onSaved: (saved, showSavedToast) => {
        Object.assign(u, saved);
        $("officeTopStatus").innerHTML = statusBadgeHtml(saved.info_status);
        const dim = Boolean(saved.updated_address) || saved.info_status === "outdated" || saved.info_status === "inactive";
        $("officeHistoricalAddrSection").classList.toggle("historical-dim", dim);
        $("resetOfficeUpdateBtn").disabled = !saved.has_user_edits;
        refreshCurrentTab();
        if (showSavedToast) showToast("Office updates saved locally");
      },
    });
    activeDrawerAutosaver = offAutosaver;

    $("fOffStatus").addEventListener("change", () => offAutosaver.schedule(true));
    for (const id of ["fOffUpdAddr", "fOffNotes"]) {
      $(id).addEventListener("input", () => offAutosaver.schedule(false));
      $(id).addEventListener("blur", () => { if (offAutosaver.isDirty()) offAutosaver.flush(false); });
    }

    $("officeUpdateForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      await offAutosaver.flush(true);
    });

    $("resetOfficeUpdateBtn").addEventListener("click", async () => {
      try {
        disposeActiveAutosaver(false);
        await apiSend("DELETE", `/api/offices/${officeId}/updates`);
        showToast("Reset office to Unverified (2014)");
        refreshCurrentTab();
        await openOfficeDrawer(officeId, { recordHistory: false });
      } catch (err) {
        showToast(`Reset failed: ${err.message}`);
      }
    });
  }

  function bindDrawerNav() {
    const body = $("drawerBody");
    body.querySelectorAll(".js-d-contact").forEach((el) => {
      el.addEventListener("click", () => openContactDrawer(Number(el.dataset.contactId)));
    });
    body.querySelectorAll(".js-d-company").forEach((el) => {
      el.addEventListener("click", () => openCompanyDrawer(Number(el.dataset.companyId)));
    });
    body.querySelectorAll(".js-d-office").forEach((el) => {
      el.addEventListener("click", () => openOfficeDrawer(Number(el.dataset.officeId)));
    });
    body.querySelectorAll(".js-d-page").forEach((el) => {
      el.addEventListener("click", () => {
        pushHistory();
        closeDrawer({ recordHistory: false });
        state.bookPage = Number(el.dataset.page);
        switchTab("pages", { recordHistory: false });
      });
    });
    body.querySelectorAll(".js-d-filter-co").forEach((el) => {
      el.addEventListener("click", () => {
        pushHistory();
        closeDrawer({ recordHistory: false });
        resetContactsFilters(false);
        state.contacts.company_id = el.dataset.companyId;
        syncContactsInputs();
        switchTab("contacts", { recordHistory: false });
      });
    });
    body.querySelectorAll(".js-d-filter-off").forEach((el) => {
      el.addEventListener("click", () => {
        pushHistory();
        closeDrawer({ recordHistory: false });
        resetContactsFilters(false);
        state.contacts.office_id = el.dataset.officeId;
        syncContactsInputs();
        switchTab("contacts", { recordHistory: false });
      });
    });
  }

  // ================= BOOTSTRAP =================
  async function init() {
    initTheme();
    initPlainTextCopy();
    initAutoGrow();
    initGlobalSearch();
    bindContactsControls();
    bindCompaniesControls();
    bindOfficesControls();
    bindBookControls();
    bindOverviewControls();

    $("appBackBtn").addEventListener("click", goBack);
    $("drawerBackBtn").addEventListener("click", goBack);
    $("drawerClose").addEventListener("click", () => closeDrawer());
    $("drawerBackdrop").addEventListener("click", () => closeDrawer());
    $("brandHome").addEventListener("click", () => switchTab("contacts"));

    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    await initFacets();

    const validTabs = ["contacts", "companies", "offices", "map", "pages", "overview"];
    const hashTab = window.location.hash.replace("#", "");
    switchTab(validTabs.includes(hashTab) ? hashTab : "contacts", { recordHistory: false });
    updateBackButtons();
  }

  // Shared with map.js
  window.CrudeDir = {
    esc, apiGet, apiSend, showToast, copyText, statusBadgeHtml, STATUS_LABELS,
    openOfficeDrawer, openContactDrawer, openCompanyDrawer, goBack,
  };

  init().catch((err) => {
    console.error(err);
    showToast("Failed to load directory data.");
  });
})();
