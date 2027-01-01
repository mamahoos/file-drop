const tokenKey = "fus_token";

const state = {
  me: null,
  files: [],
  invites: [],
  users: [],
  view: "drop",
  inviteToken: null,
  notice: "",
};

function token() {
  return sessionStorage.getItem(tokenKey);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token()) headers.Authorization = `Bearer ${token()}`;
  if (options.json) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(options.json);
  }
  const res = await fetch(path, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || res.statusText);
  return data;
}

function fmtBytes(n) {
  if (n == null) return "unlimited";
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

function quotaClass(me) {
  if (!me || me.upload_quota_bytes == null) return "";
  const p = me.uploaded_bytes / me.upload_quota_bytes;
  if (p >= 1) return "full";
  if (p >= 0.8) return "warn";
  return "";
}

function isStaff() {
  return state.me && (state.me.role === "superuser" || state.me.role === "developer");
}

function tabs() {
  const items = [
    ["drop", "Drop"],
    ["library", "Library"],
  ];
  if (isStaff()) {
    items.push(["people", "People"]);
    items.push(["invites", "Invites"]);
  }
  return items
    .map(
      ([id, label]) =>
        `<button class="tab ${state.view === id ? "active" : ""}" data-view="${id}">${label}</button>`
    )
    .join("");
}

function shell(inner) {
  if (!state.me) return inner;
  return `
    <header class="top">
      <div class="brand"><strong>FUS</strong><span>controlled uploads</span></div>
      <div class="who">${state.me.username} · ${state.me.role}</div>
    </header>
    <nav class="tabs">${tabs()}</nav>
    <main class="view ripple">${inner}</main>
    <nav class="bottom-nav">${tabs()}</nav>
  `;
}

function loginView(error = "") {
  return `
    <section class="login card">
      <p class="kicker">session</p>
      <h1>Sign in</h1>
      <p class="lede">Accounts are invite-only. Ask an admin for a link.</p>
      <form id="login" class="stack">
        <label><span>Username</span><input name="username" required autocomplete="username"></label>
        <label><span>Password</span><input name="password" type="password" required autocomplete="current-password"></label>
        ${error ? `<p class="error">${error}</p>` : ""}
        <button class="gold" type="submit">Enter</button>
      </form>
    </section>
  `;
}

function inviteView(preview, error = "") {
  if (!preview) {
    return `<section class="login card"><h1>Invite</h1><p class="error">This invite is missing.</p></section>`;
  }
  const chips = (preview.allowed_mime_types || "")
    .split(",")
    .filter(Boolean)
    .map((t) => `<span class="chip">${t.trim()}</span>`)
    .join("");
  return `
    <section class="login card">
      <p class="kicker">invite</p>
      <h1>${preview.valid ? "Join" : "Invite closed"}</h1>
      <p class="lede">Role <strong>${preview.role}</strong>. Quota ${fmtBytes(preview.upload_quota_bytes)} / ${preview.upload_quota_count ?? "∞"} files.</p>
      <div class="chips">${chips || '<span class="chip">inherit global types</span>'}</div>
      ${
        preview.valid
          ? `<form id="accept" class="stack" style="margin-top:1rem">
              <label><span>Username</span><input name="username" required></label>
              <label><span>Password (8+)</span><input name="password" type="password" required minlength="8"></label>
              ${error ? `<p class="error">${error}</p>` : ""}
              <button class="gold" type="submit">Create account</button>
            </form>`
          : `<p class="error">Used, revoked, or expired.</p>`
      }
    </section>
  `;
}

function dropView() {
  const me = state.me;
  const pct =
    me.upload_quota_bytes != null
      ? Math.min(100, (100 * me.uploaded_bytes) / me.upload_quota_bytes)
      : 8;
  const types = (me.allowed_mime_types || "").split(",").filter(Boolean);
  return `
    <div class="grid two">
      <section class="card">
        <p class="kicker">quota</p>
        <h1>Drop a file</h1>
        <p>${fmtBytes(me.uploaded_bytes)} used · ${fmtBytes(me.upload_quota_bytes)} · ${me.upload_count}${me.upload_quota_count != null ? " / " + me.upload_quota_count : ""} files</p>
        <div class="meter ${quotaClass(me)}"><span style="width:${pct}%"></span></div>
        <div id="drop" class="drop" tabindex="0">
          Drop here or click. Original name stays in metadata; object key is random.
          <input id="file" type="file" hidden>
        </div>
        <form id="upload-opts" class="stack" style="margin-top:0.8rem">
          <label><span>Link expiry</span>
            <select name="ttl">
              <option value="3600">1 hour</option>
              <option value="86400" selected>1 day</option>
              <option value="604800">7 days</option>
              <option value="">Never</option>
            </select>
          </label>
          <label><span>Max downloads (empty = unlimited)</span>
            <input name="max_downloads" type="number" min="1" placeholder="unlimited">
          </label>
          <label><span>Link password (optional)</span>
            <input name="link_password" type="password" autocomplete="off">
          </label>
          <p class="hint" id="upload-msg">${state.notice}</p>
        </form>
      </section>
      <section class="card">
        <p class="kicker">allowlist</p>
        <h1>Types you may send</h1>
        <div class="chips">${
          types.length
            ? types.map((t) => `<span class="chip">${t.trim()}</span>`).join("")
            : '<span class="chip">global default</span>'
        }</div>
        <p class="lede" style="margin-top:1rem">Staff bypass the allowlist. Everyone else is fail-closed against the combined list.</p>
      </section>
    </div>
  `;
}

function libraryView() {
  const rows = state.files
    .map(
      (f) => `
      <tr>
        <td>${escapeHtml(f.filename)}<br><span class="hint">${fmtBytes(f.size_bytes)} · ${f.mime_type || "unknown"}</span></td>
        <td class="row-actions">
          <button data-links="${f.id}">Links</button>
          <button class="danger" data-del="${f.id}">Delete</button>
        </td>
      </tr>`
    )
    .join("");
  return `
    <section class="card">
      <p class="kicker">own files</p>
      <h1>Library</h1>
      <p class="lede">You only see files you uploaded${isStaff() ? " (staff can load everyone)" : ""}.</p>
      ${isStaff() ? '<p><button id="all-files">Show all</button></p>' : ""}
      <table>
        <thead><tr><th>File</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td>Empty. Drop something first.</td></tr>'}</tbody>
      </table>
      <div id="link-panel"></div>
    </section>
  `;
}

function peopleView() {
  const rows = state.users
    .map(
      (u) => `
      <tr>
        <td>${escapeHtml(u.username)}<br><span class="hint">${u.role} · ${u.is_active ? "active" : "disabled"}</span></td>
        <td>${fmtBytes(u.uploaded_bytes)} / ${fmtBytes(u.upload_quota_bytes)}</td>
        <td>
          <form class="stack user-edit" data-id="${u.id}">
            <input name="upload_quota_bytes" type="number" placeholder="bytes quota" value="${u.upload_quota_bytes ?? ""}">
            <input name="upload_quota_count" type="number" placeholder="file count" value="${u.upload_quota_count ?? ""}">
            <input name="allowed_mime_types" placeholder="image/*,application/pdf" value="${escapeHtml(u.allowed_mime_types || "")}">
            <button type="submit">Save access</button>
          </form>
        </td>
      </tr>`
    )
    .join("");
  return `
    <section class="card">
      <p class="kicker">access</p>
      <h1>People</h1>
      <p class="lede">Quotas and MIME chips are the control plane. Saving here is immediate.</p>
      <table>
        <thead><tr><th>User</th><th>Usage</th><th>Limits</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
  `;
}

function invitesView() {
  const rows = state.invites
    .map((i) => {
      const status = i.is_revoked ? "revoked" : i.used_at ? "used" : "open";
      return `<tr>
        <td><code>${i.invite_path}</code><br><span class="hint">${i.role} · ${status}</span></td>
        <td>${fmtBytes(i.upload_quota_bytes)} · ${i.upload_quota_count ?? "∞"}</td>
        <td class="row-actions">
          <button data-copy="${i.invite_path}">Copy</button>
          ${status === "open" ? `<button class="danger" data-revoke="${i.id}">Revoke</button>` : ""}
        </td>
      </tr>`;
    })
    .join("");
  return `
    <div class="grid two">
      <section class="card">
        <p class="kicker">mint</p>
        <h1>New invite</h1>
        <form id="mint" class="stack">
          <label><span>Role</span>
            <select name="role">
              <option value="user">user</option>
              <option value="superuser">superuser</option>
            </select>
          </label>
          <label><span>Quota bytes</span><input name="upload_quota_bytes" type="number" placeholder="e.g. 104857600"></label>
          <label><span>Quota files</span><input name="upload_quota_count" type="number" placeholder="e.g. 20"></label>
          <label><span>MIME allowlist</span><input name="allowed_mime_types" placeholder="image/*,application/pdf"></label>
          <label><span>Expires (hours)</span><input name="expires_hours" type="number" value="72" min="1"></label>
          <button class="gold" type="submit">Mint invite</button>
        </form>
      </section>
      <section class="card">
        <p class="kicker">issued</p>
        <h1>Invites</h1>
        <table>
          <thead><tr><th>Link</th><th>Caps</th><th></th></tr></thead>
          <tbody>${rows || "<tr><td>None yet.</td></tr>"}</tbody>
        </table>
      </section>
    </div>
  `;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);
}

async function render() {
  const root = document.getElementById("app");
  const path = location.pathname;
  const inviteMatch = path.match(/^\/invite\/([^/]+)$/);

  if (inviteMatch && !state.me) {
    state.inviteToken = inviteMatch[1];
    try {
      const preview = await api(`/api/auth/invite/${state.inviteToken}`);
      root.innerHTML = inviteView(preview);
    } catch {
      root.innerHTML = inviteView(null);
    }
    return;
  }

  if (!token()) {
    root.innerHTML = loginView();
    return;
  }

  if (!state.me) {
    try {
      state.me = await api("/api/auth/me");
    } catch {
      sessionStorage.removeItem(tokenKey);
      root.innerHTML = loginView("Session expired");
      return;
    }
  }

  if (path.startsWith("/library")) state.view = "library";
  if (path.startsWith("/people")) state.view = "people";
  if (path.startsWith("/invites")) state.view = "invites";

  if (state.view === "library") state.files = await api("/api/files");
  if (state.view === "people" && isStaff()) state.users = await api("/api/admin/users");
  if (state.view === "invites" && isStaff()) state.invites = await api("/api/admin/invites");

  let inner = dropView();
  if (state.view === "library") inner = libraryView();
  if (state.view === "people") inner = peopleView();
  if (state.view === "invites") inner = invitesView();
  root.innerHTML = shell(inner);
}

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement)) return;
  e.preventDefault();
  try {
    if (form.id === "login") {
      const body = Object.fromEntries(new FormData(form));
      const data = await api("/api/auth/login", { method: "POST", json: body });
      sessionStorage.setItem(tokenKey, data.access_token);
      state.me = null;
      history.replaceState({}, "", "/");
      await render();
    }
    if (form.id === "accept") {
      const body = Object.fromEntries(new FormData(form));
      await api("/api/auth/invite/accept", {
        method: "POST",
        json: { ...body, token: state.inviteToken },
      });
      const login = await api("/api/auth/login", {
        method: "POST",
        json: { username: body.username, password: body.password },
      });
      sessionStorage.setItem(tokenKey, login.access_token);
      state.me = null;
      history.replaceState({}, "", "/");
      await render();
    }
    if (form.id === "mint") {
      const raw = Object.fromEntries(new FormData(form));
      const json = {
        role: raw.role,
        allowed_mime_types: raw.allowed_mime_types || null,
        expires_hours: raw.expires_hours ? Number(raw.expires_hours) : 72,
        upload_quota_bytes: raw.upload_quota_bytes ? Number(raw.upload_quota_bytes) : null,
        upload_quota_count: raw.upload_quota_count ? Number(raw.upload_quota_count) : null,
      };
      await api("/api/admin/invites", { method: "POST", json });
      await render();
    }
    if (form.classList.contains("user-edit")) {
      const raw = Object.fromEntries(new FormData(form));
      await api(`/api/admin/users/${form.dataset.id}`, {
        method: "PATCH",
        json: {
          upload_quota_bytes: raw.upload_quota_bytes ? Number(raw.upload_quota_bytes) : null,
          upload_quota_count: raw.upload_quota_count ? Number(raw.upload_quota_count) : null,
          allowed_mime_types: raw.allowed_mime_types || null,
        },
      });
      await render();
    }
  } catch (err) {
    const msg = err.message || "Failed";
    if (form.id === "login") document.getElementById("app").innerHTML = loginView(msg);
    else if (form.id === "accept") {
      const preview = await api(`/api/auth/invite/${state.inviteToken}`).catch(() => null);
      document.getElementById("app").innerHTML = inviteView(preview, msg);
    } else {
      state.notice = msg;
      await render();
    }
  }
});

document.addEventListener("click", async (e) => {
  const t = e.target;
  if (!(t instanceof HTMLElement)) return;
  if (t.dataset.view) {
    state.view = t.dataset.view;
    const paths = { drop: "/", library: "/library", people: "/people", invites: "/invites" };
    history.pushState({}, "", paths[state.view] || "/");
    await render();
  }
  if (t.id === "drop" || t.closest?.("#drop")) {
    if (t.id === "file") return;
    document.getElementById("file")?.click();
  }
  if (t.dataset.copy) {
    const url = `${location.origin}${t.dataset.copy}`;
    await navigator.clipboard.writeText(url);
    t.textContent = "Copied";
  }
  if (t.dataset.revoke) {
    await api(`/api/admin/invites/${t.dataset.revoke}/revoke`, { method: "POST" });
    await render();
  }
  if (t.dataset.del) {
    await api(`/api/files/${t.dataset.del}`, { method: "DELETE" });
    await render();
  }
  if (t.id === "all-files") {
    state.files = await api("/api/files?all=1");
    document.getElementById("app").innerHTML = shell(libraryView());
  }
  if (t.dataset.links) {
    const links = await api(`/api/files/${t.dataset.links}/links`);
    const panel = document.getElementById("link-panel");
    if (panel) {
      panel.innerHTML = `
        <form id="new-link" class="stack" data-file="${t.dataset.links}" style="margin-top:1rem">
          <p class="kicker">new link</p>
          <label><span>Expires ISO</span><input name="expires_at" type="datetime-local"></label>
          <label><span>Max downloads</span><input name="max_downloads" type="number" min="1"></label>
          <label><span>Password</span><input name="link_password" type="password"></label>
          <button type="submit">Create link</button>
        </form>
        <table>${links
          .map(
            (l) => `<tr>
            <td><a href="/d/${l.token}">/d/${l.token}</a> ${l.has_password ? "· password" : ""} · ${l.download_count}${l.max_downloads != null ? "/" + l.max_downloads : ""}</td>
            <td>${l.is_active ? `<button class="danger" data-revlink="${l.id}">Revoke</button>` : "revoked"}</td>
          </tr>`
          )
          .join("")}</table>
      `;
    }
  }
  if (t.dataset.revlink) {
    await api(`/api/links/${t.dataset.revlink}/revoke`, { method: "POST" });
    await render();
  }
});

document.addEventListener("change", async (e) => {
  const input = e.target;
  if (!(input instanceof HTMLInputElement) || input.id !== "file" || !input.files?.[0]) return;
  const opts = document.getElementById("upload-opts");
  const fd = new FormData(opts);
  const body = new FormData();
  body.append("file", input.files[0]);
  const ttl = fd.get("ttl");
  if (ttl) {
    const when = new Date(Date.now() + Number(ttl) * 1000).toISOString();
    body.append("expires_at", when);
  }
  if (fd.get("max_downloads")) body.append("max_downloads", fd.get("max_downloads"));
  if (fd.get("link_password")) body.append("link_password", fd.get("link_password"));
  try {
    const result = await api("/api/files", { method: "POST", body });
    state.notice = `Ready: ${result.download_link.download_url}`;
    state.me = await api("/api/auth/me");
  } catch (err) {
    state.notice = err.message;
  }
  await render();
});

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || form.id !== "new-link") return;
  e.preventDefault();
  const raw = Object.fromEntries(new FormData(form));
  await api(`/api/files/${form.dataset.file}/links`, {
    method: "POST",
    json: {
      expires_at: raw.expires_at ? new Date(raw.expires_at).toISOString() : null,
      max_downloads: raw.max_downloads ? Number(raw.max_downloads) : null,
      link_password: raw.link_password || null,
    },
  });
  await render();
});

document.addEventListener("dragover", (e) => {
  const drop = document.getElementById("drop");
  if (drop && drop.contains(e.target)) {
    e.preventDefault();
    drop.classList.add("hot");
  }
});
document.addEventListener("drop", async (e) => {
  const drop = document.getElementById("drop");
  if (!drop || !drop.contains(e.target)) return;
  e.preventDefault();
  drop.classList.remove("hot");
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const input = document.getElementById("file");
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
});

window.addEventListener("popstate", () => render());
render();
