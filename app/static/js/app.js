const tokenKey = "fus_token";

const state = {
  me: null,
  files: [],
  invites: [],
  users: [],
  view: "drop",
  inviteToken: null,
  notice: "",
  inviteFilter: "open",
  peopleQuery: "",
  flash: "",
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

function parseChips(raw) {
  return String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function chipField(name, value, placeholder) {
  const chips = parseChips(value);
  return `
    <div class="chip-field">
      <div class="chips" data-chip-host="${name}">
        ${chips.map((c) => chipMarkup(c)).join("")}
      </div>
      <input class="chip-input" data-chip-for="${name}" placeholder="${placeholder}" aria-label="Add MIME type">
      <input type="hidden" name="${name}" value="${escapeHtml(chips.join(","))}">
    </div>`;
}

function chipMarkup(c) {
  return `<span class="chip chip-edit">${escapeHtml(c)}<button type="button" data-chip-remove="${escapeHtml(c)}" aria-label="Remove ${escapeHtml(c)}">×</button></span>`;
}

function bytesToMb(n) {
  if (n == null) return "";
  return String(Math.round(n / 1048576));
}

function mbToBytes(mb) {
  if (mb === "" || mb == null) return null;
  const n = Number(mb);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 1048576);
}

function relativeTime(iso) {
  if (!iso) return "never";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const diff = t - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  if (mins < 90) return diff < 0 ? `${mins}m ago` : `in ${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return diff < 0 ? `${hours}h ago` : `in ${hours}h`;
  const days = Math.round(hours / 24);
  return diff < 0 ? `${days}d ago` : `in ${days}d`;
}

function quotaPct(u) {
  if (u.upload_quota_bytes == null) return 6;
  if (u.upload_quota_bytes === 0) return 100;
  return Math.min(100, (100 * u.uploaded_bytes) / u.upload_quota_bytes);
}

function peopleView() {
  const q = state.peopleQuery.trim().toLowerCase();
  const list = state.users.filter(
    (u) => !q || u.username.toLowerCase().includes(q) || u.role.includes(q)
  );
  const cards = list
    .map((u) => {
      const locked = u.role === "developer" && state.me.role !== "developer";
      const pct = quotaPct(u);
      const qclass = quotaClass(u);
      if (locked) {
        return `
          <article class="person locked">
            <div class="person-head">
              <div>
                <p class="kicker">protected</p>
                <h2>${escapeHtml(u.username)}</h2>
              </div>
              <span class="pill developer">developer</span>
            </div>
            <p class="lede">Superusers cannot edit god-mode accounts. Quotas do not apply.</p>
          </article>`;
      }
      return `
        <article class="person">
          <form class="stack user-edit" data-id="${u.id}">
            <div class="person-head">
              <div>
                <p class="kicker">${escapeHtml(u.role)}</p>
                <h2>${escapeHtml(u.username)}</h2>
              </div>
              <label class="toggle">
                <input type="checkbox" name="is_active" ${u.is_active ? "checked" : ""}>
                ${u.is_active ? "active" : "disabled"}
              </label>
            </div>
            <p>${fmtBytes(u.uploaded_bytes)} of ${fmtBytes(u.upload_quota_bytes)} · ${u.upload_count}${u.upload_quota_count != null ? " / " + u.upload_quota_count : ""} files</p>
            <div class="meter ${qclass}"><span style="width:${pct}%"></span></div>
            <label><span>Quota (MB, empty = unlimited)</span>
              <div class="quota-row">
                <input name="quota_mb" type="number" min="0" step="1" value="${bytesToMb(u.upload_quota_bytes)}" placeholder="unlimited">
                <button type="button" data-preset-mb="100">100</button>
                <button type="button" data-preset-mb="1024">1 GB</button>
                <button type="button" data-preset-mb="">∞</button>
              </div>
            </label>
            <label><span>File count cap</span>
              <input name="upload_quota_count" type="number" min="1" value="${u.upload_quota_count ?? ""}" placeholder="unlimited">
            </label>
            <label><span>MIME allowlist (Enter to add)</span>
              ${chipField("allowed_mime_types", u.allowed_mime_types || "", "image/*")}
            </label>
            <div class="row-actions">
              <button class="gold" type="submit">Save access</button>
              <button type="button" data-reset="${u.id}">Reset usage</button>
            </div>
          </form>
        </article>`;
    })
    .join("");
  return `
    <section>
      <p class="kicker">access</p>
      <h1>People</h1>
      <p class="lede">Each uploader gets a byte cap, a file cap, and MIME chips. Empty MIME inherits the global list. Saving is immediate.</p>
      <p class="filter-row">
        <input id="people-q" type="search" placeholder="Filter by name or role" value="${escapeHtml(state.peopleQuery)}">
      </p>
      <p class="flash">${escapeHtml(state.flash)}</p>
      <div class="person-grid">${cards || `<div class="empty">No people match.</div>`}</div>
    </section>
  `;
}

function invitesView() {
  const filtered = state.invites.filter((i) => {
    if (state.inviteFilter === "all") return true;
    return i.status === state.inviteFilter;
  });
  const cards = filtered
    .map((i) => {
      const chips = parseChips(i.allowed_mime_types)
        .map((c) => `<span class="chip">${escapeHtml(c)}</span>`)
        .join("");
      return `
        <article class="invite-card">
          <div class="invite-head">
            <div>
              <p class="kicker">${escapeHtml(i.role)}</p>
              <h2>${i.status === "open" ? "Live invite" : i.status}</h2>
            </div>
            <span class="pill ${i.status}">${i.status}</span>
          </div>
          <div class="path-row">
            <code>${escapeHtml(i.invite_path)}</code>
            <button type="button" data-copy="${escapeHtml(i.invite_path)}">Copy</button>
          </div>
          <p class="hint">${fmtBytes(i.upload_quota_bytes)} · ${i.upload_quota_count ?? "∞"} files · expires ${relativeTime(i.expires_at)}</p>
          <div class="chips">${chips || '<span class="chip">inherit global types</span>'}</div>
          ${i.used_by_username ? `<p class="hint">Used by ${escapeHtml(i.used_by_username)} ${relativeTime(i.used_at)}</p>` : ""}
          ${i.status === "open" ? `<button class="danger" type="button" data-revoke="${i.id}">Revoke</button>` : ""}
        </article>`;
    })
    .join("");
  return `
    <div class="grid two">
      <section class="card">
        <p class="kicker">mint</p>
        <h1>New invite</h1>
        <p class="lede">The recipient sees role, quota, and MIME chips before they pick a username.</p>
        <form id="mint" class="stack">
          <label><span>Role</span>
            <select name="role">
              <option value="user">user — upload own files</option>
              <option value="superuser">superuser — manage people</option>
            </select>
          </label>
          <label><span>Quota (MB)</span>
            <div class="quota-row">
              <input name="quota_mb" type="number" min="0" step="1" placeholder="unlimited">
              <button type="button" data-preset-mb="100">100</button>
              <button type="button" data-preset-mb="500">500</button>
              <button type="button" data-preset-mb="1024">1 GB</button>
              <button type="button" data-preset-mb="">∞</button>
            </div>
          </label>
          <label><span>File count cap</span>
            <input name="upload_quota_count" type="number" min="1" placeholder="unlimited">
          </label>
          <label><span>MIME allowlist</span>
            ${chipField("allowed_mime_types", "image/*,application/pdf,text/plain", "type + Enter")}
          </label>
          <label><span>Expires</span>
            <div class="quota-row">
              <input name="expires_hours" type="number" min="1" value="72">
              <button type="button" data-preset-hours="24">1d</button>
              <button type="button" data-preset-hours="72" class="on">3d</button>
              <button type="button" data-preset-hours="168">7d</button>
            </div>
          </label>
          <button class="gold" type="submit">Mint invite</button>
          <p class="flash">${escapeHtml(state.flash)}</p>
        </form>
      </section>
      <section>
        <p class="kicker">issued</p>
        <h1>Invites</h1>
        <p class="filter-row">
          ${["open", "used", "revoked", "expired", "all"]
            .map(
              (f) =>
                `<button type="button" data-invite-filter="${f}" class="${state.inviteFilter === f ? "on" : ""}">${f}</button>`
            )
            .join("")}
        </p>
        <div class="invite-grid">${cards || `<div class="empty">Nothing in this filter. Mint one on the left.</div>`}</div>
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
        upload_quota_bytes: mbToBytes(raw.quota_mb),
        upload_quota_count: raw.upload_quota_count ? Number(raw.upload_quota_count) : null,
      };
      await api("/api/admin/invites", { method: "POST", json });
      state.flash = "Invite minted. Copy the path on the right.";
      state.inviteFilter = "open";
      await render();
    }
    if (form.classList.contains("user-edit")) {
      const raw = Object.fromEntries(new FormData(form));
      await api(`/api/admin/users/${form.dataset.id}`, {
        method: "PATCH",
        json: {
          is_active: form.querySelector('[name="is_active"]')?.checked ?? true,
          upload_quota_bytes: mbToBytes(raw.quota_mb),
          upload_quota_count: raw.upload_quota_count ? Number(raw.upload_quota_count) : null,
          allowed_mime_types: raw.allowed_mime_types || null,
        },
      });
      state.flash = "Access saved.";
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
    const prev = t.textContent;
    t.textContent = "Copied";
    setTimeout(() => {
      t.textContent = prev;
    }, 1400);
  }
  if (t.dataset.chipRemove) {
    e.preventDefault();
    const host = t.closest(".chip-field")?.querySelector("[data-chip-host]");
    t.closest(".chip-edit")?.remove();
    if (host) {
      const hidden = host.parentElement.querySelector(`input[name="${host.dataset.chipHost}"]`);
      const chips = [...host.querySelectorAll("[data-chip-remove]")].map((b) => b.dataset.chipRemove);
      if (hidden) hidden.value = chips.join(",");
    }
  }
  if (t.dataset.presetMb !== undefined) {
    e.preventDefault();
    const input = t.closest("form")?.querySelector('[name="quota_mb"]');
    if (input) input.value = t.dataset.presetMb;
  }
  if (t.dataset.presetHours) {
    e.preventDefault();
    const input = t.closest("form")?.querySelector('[name="expires_hours"]');
    if (input) input.value = t.dataset.presetHours;
    t.closest(".quota-row")
      ?.querySelectorAll("[data-preset-hours]")
      .forEach((b) => b.classList.toggle("on", b === t));
  }
  if (t.dataset.inviteFilter) {
    state.inviteFilter = t.dataset.inviteFilter;
    await render();
  }
  if (t.dataset.reset) {
    await api(`/api/admin/users/${t.dataset.reset}`, {
      method: "PATCH",
      json: { reset_usage: true },
    });
    state.flash = "Usage reset to zero.";
    await render();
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

document.addEventListener("keydown", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || !el.dataset.chipFor) return;
  if (e.key !== "Enter") return;
  e.preventDefault();
  const value = el.value.trim().toLowerCase();
  if (!value) return;
  const field = el.closest(".chip-field");
  const host = field?.querySelector("[data-chip-host]");
  const hidden = field?.querySelector(`input[name="${el.dataset.chipFor}"]`);
  if (!host || !hidden) return;
  const existing = hidden.value ? hidden.value.split(",") : [];
  if (!existing.includes(value)) {
    host.insertAdjacentHTML("beforeend", chipMarkup(value));
    existing.push(value);
    hidden.value = existing.filter(Boolean).join(",");
  }
  el.value = "";
});

document.addEventListener("input", (e) => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.id !== "people-q") return;
  state.peopleQuery = el.value;
  const grid = document.querySelector(".person-grid");
  if (!grid) return;
  const wrap = document.createElement("div");
  wrap.innerHTML = peopleView();
  const next = wrap.querySelector(".person-grid");
  if (next) grid.replaceWith(next);
});

window.addEventListener("popstate", () => render());
render();
