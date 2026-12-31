"use strict";

/**
 * Panel de administración del atr-loader.
 * No contiene secretos: pide contraseña + código 2FA y habla con el Worker.
 * La URL y el token se guardan solo en sessionStorage del navegador.
 */

const state = {
  baseUrl: sessionStorage.getItem("atr.baseUrl") || "",
  token: sessionStorage.getItem("atr.token") || "",
  licenses: [],
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/* ------------------------------ API ------------------------------ */

function join(base, path) {
  return base.replace(/\/+$/, "") + path;
}

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(join(state.baseUrl, path), {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: "Bearer " + state.token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) logout();
    throw new Error(data.error || "Error " + res.status);
  }
  return data;
}

/* ----------------------------- Login ----------------------------- */

async function login() {
  const baseUrl = $("#baseUrl").value.trim();
  const password = $("#password").value;
  const code = $("#code").value.trim();
  $("#loginError").hidden = true;
  if (!baseUrl || !password) return showLoginError("Rellena la URL y la contraseña.");
  try {
    const res = await fetch(join(baseUrl, "/admin/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return showLoginError(data.error || "No se pudo iniciar sesión.");
    state.baseUrl = baseUrl;
    state.token = data.token;
    sessionStorage.setItem("atr.baseUrl", baseUrl);
    sessionStorage.setItem("atr.token", data.token);
    enterApp();
  } catch (e) {
    showLoginError("No se pudo contactar el Worker. Revisa la URL.");
  }
}

function showLoginError(msg) {
  const el = $("#loginError");
  el.textContent = msg;
  el.hidden = false;
}

function logout() {
  state.token = "";
  sessionStorage.removeItem("atr.token");
  $("#app").hidden = true;
  $("#login").hidden = false;
}

function enterApp() {
  $("#login").hidden = true;
  $("#app").hidden = false;
  $("#baseUrl").value = state.baseUrl;
  switchTab("dashboard");
}

/* ------------------------------ Tabs ----------------------------- */

function switchTab(name) {
  $$(".nav__item").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
  $$(".view").forEach((v) => (v.hidden = true));
  $("#tab-" + name).hidden = false;
  closeMenu();
  if (name === "dashboard") loadDashboard();
  if (name === "licenses") loadLicenses();
  if (name === "modules") loadModules();
  if (name === "events") loadEvents();
}

/* ---------------------------- Dashboard -------------------------- */

async function loadDashboard() {
  try {
    const [lic, mod, ev] = await Promise.all([
      api("/admin/licenses"),
      api("/admin/modules"),
      api("/admin/events?limit=8"),
    ]);
    const licenses = lic.licenses || [];
    const modules = mod.modules || [];
    const events = ev.events || [];
    const active = licenses.filter((l) => !l.revoked && l.allowed_ip).length;
    const modActive = modules.filter((m) => m.enabled === 1 || m.enabled === true).length;

    $("#stat-active").textContent = active;
    $("#stat-total").textContent = "de " + licenses.length + " en total";
    $("#stat-modules").textContent = modActive;
    $("#stat-modules-total").textContent = "de " + modules.length + " publicados";
    $("#stat-events").textContent = events.length;

    const tbody = $("#recentTable tbody");
    tbody.innerHTML = "";
    if (!events.length) {
      tbody.innerHTML = rowEmpty(4, "Sin eventos todavía.");
    } else {
      for (const e of events) {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${esc(e.at)}</td><td class="key">${esc(e.key || "—")}</td>
          <td>${esc(e.ip || "—")}</td><td>${eventBadge(e.result)}</td>`;
        tbody.appendChild(tr);
      }
    }
  } catch (e) {
    $("#recentTable tbody").innerHTML = rowEmpty(4, e.message);
  }
}

/* ---------------------------- Licencias -------------------------- */

async function loadLicenses() {
  const tbody = $("#licensesTable tbody");
  tbody.innerHTML = rowLoading(6);
  try {
    const { licenses } = await api("/admin/licenses");
    state.licenses = licenses || [];
    renderLicenses();
  } catch (e) {
    tbody.innerHTML = rowEmpty(6, e.message);
  }
}

function renderLicenses() {
  const tbody = $("#licensesTable tbody");
  const q = ($("#searchLicenses").value || "").toLowerCase().trim();
  const list = state.licenses.filter((l) =>
    !q ||
    (l.key || "").toLowerCase().includes(q) ||
    (l.label || "").toLowerCase().includes(q) ||
    (l.allowed_ip || "").toLowerCase().includes(q));
  tbody.innerHTML = "";
  if (!list.length) {
    tbody.innerHTML = rowEmpty(6, state.licenses.length ? "Sin resultados." : "No hay licencias todavía.");
    return;
  }
  for (const l of list) tbody.appendChild(licenseRow(l));
}

function licenseRow(l) {
  const tr = document.createElement("tr");
  const status = l.revoked
    ? '<span class="badge danger">revocada</span>'
    : l.allowed_ip
    ? '<span class="badge ok">activa</span>'
    : '<span class="badge dim">sin usar</span>';
  tr.innerHTML = `
    <td class="key">${esc(l.key)}</td>
    <td>${esc(l.label)}</td>
    <td>${esc(l.allowed_ip || "—")}</td>
    <td>${status}</td>
    <td>${esc(l.last_seen_at || "—")}</td>
    <td><div class="row-actions">
      <button class="btn btn--ghost btn--sm" data-act="toggle-revoke">${l.revoked ? "Reactivar" : "Revocar"}</button>
      <button class="btn btn--ghost btn--sm" data-act="reset-ip">Reasignar IP</button>
      <button class="btn btn--danger btn--sm" data-act="delete">Borrar</button>
    </div></td>`;
  tr.querySelector('[data-act="toggle-revoke"]').onclick = () =>
    doAction(() => api("/admin/licenses/revoke", { method: "POST", body: { key: l.key, revoked: !l.revoked } }),
      l.revoked ? "Licencia reactivada" : "Licencia revocada", loadLicenses);
  tr.querySelector('[data-act="reset-ip"]').onclick = async () => {
    if (!(await confirmModal("Reasignar IP", `Se fijará de nuevo en el próximo arranque de "${l.label}". ¿Continuar?`, "Reasignar"))) return;
    doAction(() => api("/admin/licenses/reset-ip", { method: "POST", body: { key: l.key } }), "IP reasignada", loadLicenses);
  };
  tr.querySelector('[data-act="delete"]').onclick = async () => {
    if (!(await confirmModal("Borrar licencia", `Vas a borrar "${l.label}". Esto no se puede deshacer.`, "Borrar"))) return;
    doAction(() => api("/admin/licenses/delete", { method: "POST", body: { key: l.key } }), "Licencia borrada", loadLicenses);
  };
  return tr;
}

async function createLicense() {
  const input = $("#newLabel");
  const label = input.value.trim();
  if (!label) return toast("Escribe un nombre para la clave.", true);
  try {
    const { key } = await api("/admin/licenses", { method: "POST", body: { label } });
    input.value = "";
    toast("Clave creada: " + key);
    loadLicenses();
  } catch (e) {
    toast(e.message, true);
  }
}

/* ----------------------------- Módulos --------------------------- */

async function loadModules() {
  const grid = $("#modulesGrid");
  grid.innerHTML = `<p class="muted">Cargando…</p>`;
  try {
    const { modules } = await api("/admin/modules");
    grid.innerHTML = "";
    if (!modules.length) {
      grid.innerHTML = `<p class="muted">No hay módulos publicados.</p>`;
      return;
    }
    for (const m of modules) grid.appendChild(moduleCard(m));
  } catch (e) {
    grid.innerHTML = `<p class="muted">${esc(e.message)}</p>`;
  }
}

function moduleCard(m) {
  const enabled = m.enabled === 1 || m.enabled === true;
  const div = document.createElement("div");
  div.className = "glass module";
  div.innerHTML = `
    <div class="module__top">
      <span class="module__name">${esc(m.name)}</span>
      ${enabled ? '<span class="badge ok">activo</span>' : '<span class="badge dim">apagado</span>'}
    </div>
    <div class="module__meta">Versión ${esc(m.version)}</div>
    <div class="module__meta module__key key">${esc(m.object_key)}</div>
    <button class="btn ${enabled ? "btn--ghost" : "btn--gold"} btn--block">${enabled ? "Desactivar" : "Activar"}</button>`;
  div.querySelector("button").onclick = () =>
    doAction(() => api("/admin/modules/toggle", { method: "POST", body: { name: m.name, enabled: !enabled } }),
      enabled ? "Módulo desactivado" : "Módulo activado", loadModules);
  return div;
}

/* ----------------------------- Eventos --------------------------- */

async function loadEvents() {
  const tbody = $("#eventsTable tbody");
  tbody.innerHTML = rowLoading(5);
  try {
    const { events } = await api("/admin/events?limit=100");
    tbody.innerHTML = "";
    if (!events.length) {
      tbody.innerHTML = rowEmpty(5, "Sin eventos registrados.");
      return;
    }
    for (const ev of events) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${esc(ev.at)}</td>
        <td class="key">${esc(ev.key || "—")}</td>
        <td>${esc(ev.ip || "—")}</td>
        <td>${eventBadge(ev.result)}</td>
        <td>${esc(ev.detail || "")}</td>`;
      tbody.appendChild(tr);
    }
  } catch (e) {
    tbody.innerHTML = rowEmpty(5, e.message);
  }
}

function eventBadge(result) {
  const cls = result === "ok_first_use" ? "ok"
    : result === "ip_mismatch" || result === "revoked" ? "danger"
    : result === "not_found" ? "warn" : "dim";
  return `<span class="badge ${cls}">${esc(result)}</span>`;
}

/* ------------------------- Modal de confirmación ----------------- */

function confirmModal(title, body, okLabel = "Confirmar") {
  return new Promise((resolve) => {
    $("#modalTitle").textContent = title;
    $("#modalBody").textContent = body;
    $("#modalOk").textContent = okLabel;
    const modal = $("#modal");
    modal.hidden = false;
    const close = (val) => {
      modal.hidden = true;
      $("#modalOk").onclick = null;
      $("#modalCancel").onclick = null;
      resolve(val);
    };
    $("#modalOk").onclick = () => close(true);
    $("#modalCancel").onclick = () => close(false);
  });
}

/* ------------------------------ Menú móvil ----------------------- */

function openMenu() { $("#app").classList.add("menu-open"); $("#backdrop").hidden = false; }
function closeMenu() { $("#app").classList.remove("menu-open"); $("#backdrop").hidden = true; }

/* ----------------------------- Helpers --------------------------- */

async function doAction(fn, okMsg, after) {
  try {
    await fn();
    toast(okMsg);
    if (after) after();
  } catch (e) {
    toast(e.message, true);
  }
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function rowLoading(cols) { return `<tr><td colspan="${cols}" class="muted">Cargando…</td></tr>`; }
function rowEmpty(cols, msg) { return `<tr><td colspan="${cols}" class="muted">${esc(msg)}</td></tr>`; }

let toastTimer;
function toast(msg, isError = false) {
  const el = $("#toast");
  el.textContent = msg;
  el.className = "toast " + (isError ? "err" : "ok");
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3500);
}

/* ------------------------------ Init ----------------------------- */

$("#loginBtn").onclick = login;
$("#password").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
$("#code").addEventListener("keydown", (e) => { if (e.key === "Enter") login(); });
$("#logoutBtn").onclick = logout;
$("#createLicenseBtn").onclick = createLicense;
$("#newLabel").addEventListener("keydown", (e) => { if (e.key === "Enter") createLicense(); });
$("#searchLicenses").addEventListener("input", renderLicenses);
$("#refreshEventsBtn").onclick = loadEvents;
$("#menuBtn").onclick = openMenu;
$("#backdrop").onclick = closeMenu;
$$(".nav__item").forEach((t) => (t.onclick = () => switchTab(t.dataset.tab)));

if (state.baseUrl && state.token) enterApp();
