"use strict";

/**
 * Panel de administración del atr-loader.
 * No contiene secretos: pide la contraseña y habla con el Worker (que valida).
 * La URL del Worker y el token se guardan solo en sessionStorage del navegador.
 */

const state = {
  baseUrl: sessionStorage.getItem("atr.baseUrl") || "",
  token: sessionStorage.getItem("atr.token") || "",
};

const $ = (sel) => document.querySelector(sel);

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
    if (res.status === 401) {
      logout();
    }
    throw new Error(data.error || "Error " + res.status);
  }
  return data;
}

/* ----------------------------- Login ----------------------------- */

async function login() {
  const baseUrl = $("#baseUrl").value.trim();
  const password = $("#password").value;
  const code = $("#code").value.trim();
  const errEl = $("#loginError");
  errEl.hidden = true;
  if (!baseUrl || !password) {
    return showLoginError("Rellena la URL y la contraseña.");
  }
  try {
    const res = await fetch(join(baseUrl, "/admin/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return showLoginError(data.error || "No se pudo iniciar sesión.");
    }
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
  const errEl = $("#loginError");
  errEl.textContent = msg;
  errEl.hidden = false;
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
  switchTab("licenses");
}

/* ------------------------------ Tabs ----------------------------- */

function switchTab(name) {
  document.querySelectorAll(".tab").forEach((t) =>
    t.classList.toggle("active", t.dataset.tab === name),
  );
  document.querySelectorAll(".panel").forEach((p) => (p.hidden = true));
  $("#tab-" + name).hidden = false;
  if (name === "licenses") loadLicenses();
  if (name === "modules") loadModules();
  if (name === "events") loadEvents();
}

/* ---------------------------- Licencias -------------------------- */

async function loadLicenses() {
  const tbody = $("#licensesTable tbody");
  tbody.innerHTML = rowLoading(6);
  try {
    const { licenses } = await api("/admin/licenses");
    tbody.innerHTML = "";
    if (!licenses.length) {
      tbody.innerHTML = rowEmpty(6, "No hay licencias todavía.");
      return;
    }
    for (const l of licenses) tbody.appendChild(licenseRow(l));
  } catch (e) {
    tbody.innerHTML = rowEmpty(6, e.message);
  }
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
      <button class="btn small" data-act="toggle-revoke">${l.revoked ? "Reactivar" : "Revocar"}</button>
      <button class="btn small" data-act="reset-ip">Reasignar IP</button>
      <button class="btn small danger" data-act="delete">Borrar</button>
    </div></td>`;
  tr.querySelector('[data-act="toggle-revoke"]').onclick = () =>
    doAction(() => api("/admin/licenses/revoke", { method: "POST", body: { key: l.key, revoked: !l.revoked } }),
      l.revoked ? "Licencia reactivada" : "Licencia revocada", loadLicenses);
  tr.querySelector('[data-act="reset-ip"]').onclick = () => {
    if (!confirm(`¿Reasignar la IP de "${l.label}"? Se fijará de nuevo en el próximo arranque.`)) return;
    doAction(() => api("/admin/licenses/reset-ip", { method: "POST", body: { key: l.key } }), "IP reasignada", loadLicenses);
  };
  tr.querySelector('[data-act="delete"]').onclick = () => {
    if (!confirm(`¿Borrar la licencia "${l.label}"? No se puede deshacer.`)) return;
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
  const tbody = $("#modulesTable tbody");
  tbody.innerHTML = rowLoading(5);
  try {
    const { modules } = await api("/admin/modules");
    tbody.innerHTML = "";
    if (!modules.length) {
      tbody.innerHTML = rowEmpty(5, "No hay módulos publicados.");
      return;
    }
    for (const m of modules) tbody.appendChild(moduleRow(m));
  } catch (e) {
    tbody.innerHTML = rowEmpty(5, e.message);
  }
}

function moduleRow(m) {
  const tr = document.createElement("tr");
  const enabled = m.enabled === 1 || m.enabled === true;
  tr.innerHTML = `
    <td>${esc(m.name)}</td>
    <td>${esc(m.version)}</td>
    <td class="key">${esc(m.object_key)}</td>
    <td>${enabled ? '<span class="badge ok">activo</span>' : '<span class="badge dim">desactivado</span>'}</td>
    <td><button class="btn small">${enabled ? "Desactivar" : "Activar"}</button></td>`;
  tr.querySelector("button").onclick = () =>
    doAction(() => api("/admin/modules/toggle", { method: "POST", body: { name: m.name, enabled: !enabled } }),
      enabled ? "Módulo desactivado" : "Módulo activado", loadModules);
  return tr;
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

function rowLoading(cols) { return `<tr><td colspan="${cols}" style="color:var(--text-dim)">Cargando…</td></tr>`; }
function rowEmpty(cols, msg) { return `<tr><td colspan="${cols}" style="color:var(--text-dim)">${esc(msg)}</td></tr>`; }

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
$("#refreshEventsBtn").onclick = loadEvents;
document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => switchTab(t.dataset.tab)));

// Si ya hay sesión guardada, entra directo.
if (state.baseUrl && state.token) {
  enterApp();
}
