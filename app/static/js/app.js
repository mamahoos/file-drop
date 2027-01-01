const tokenKey = "fus_token";
const LIST_PAGE = 50;
let memoryToken = null;
let lastTotalCount = 0;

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
  lastLink: null,
  openFileId: null,
  fileLinks: [],
  dropTtl: "86400",
  dropExpiresAt: "",
  linkTtl: "86400",
  linkExpiresAt: "",
  libraryQuery: "",
  libraryShowAll: false,
  libraryError: "",
  pendingDelete: null,
  analytics: null,
  analyticsError: "",
  health: null,
  abuse: null,
  abuseError: "",
  audit: [],
  auditError: "",
  auditFilter: "all",
  uploading: false,
  uploadPct: 0,
  uploadName: "",
  noticeOk: false,
  settings: null,
  settingsError: "",
  filesTotal: 0,
  usersTotal: 0,
  invitesTotal: 0,
  auditTotal: 0,
};

function token() {
  return memoryToken || sessionStorage.getItem(tokenKey);
}

function setSessionToken(value) {
  memoryToken = value;
  sessionStorage.setItem(tokenKey, value);
}

function clearSession() {
  memoryToken = null;
  sessionStorage.removeItem(tokenKey);
  state.me = null;
}

async function downloadStaff(path, filename) {
  const res = await fetch(path, { headers: { Authorization: `Bearer ${token()}` } });
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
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
  const headerTotal = res.headers.get("x-total-count");
  if (headerTotal != null) lastTotalCount = Number(headerTotal);
  return data;
}

function moreButton(kind, loaded, total) {
  if (!total || loaded >= total) return "";
  return `<p class="filter-row"><button type="button" data-more="${kind}">Load more (${loaded} of ${total})</button></p>`;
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

function isDeveloper() {
  return state.me && state.me.role === "developer";
}

function tabs() {
  const items = [
    ["drop", "Drop"],
    ["library", "Library"],
  ];
  if (isStaff()) {
    items.push(["people", "People"]);
    items.push(["invites", "Invites"]);
    items.push(["ops", "Ops"]);
  }
  if (isDeveloper()) items.push(["settings", "Settings"]);
  return items
    .map(
      ([id, label]) =>
        `<button type="button" class="tab ${state.view === id ? "active" : ""}" data-view="${id}"${state.view === id ? ' aria-current="page"' : ""}>${label}</button>`
    )
    .join("");
}

function shell(inner) {
  if (!state.me) return inner;
  return `
    <a class="skip-link" href="#main">Skip to content</a>
    <header class="top">
      <div class="brand"><strong>FUS</strong><span>controlled uploads</span></div>
      <div class="who">${escapeHtml(state.me.username)} · ${escapeHtml(state.me.role)} <button type="button" data-logout>Sign out</button></div>
    </header>
    <nav class="tabs" aria-label="Primary">${tabs()}</nav>
    <main id="main" class="view ripple" tabindex="-1">${inner}</main>
    <nav class="bottom-nav" aria-label="Primary">${tabs()}</nav>
  `;
}

function loginView(error = "") {
  return `
    <section class="login card">
      <p class="kicker">session</p>
      <h1>Sign in</h1>
      <p class="lede">Accounts are invite-only. Ask an admin for a link.</p>
      <form id="login" class="stack">
        <label><span>Username</span><input class="block-caret" name="username" required autocomplete="username"></label>
        <label><span>Password</span><input class="block-caret" name="password" type="password" required autocomplete="current-password"></label>
        ${error ? `<p class="error" role="alert" tabindex="-1">${escapeHtml(error)}</p>` : ""}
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
    .map((t) => `<span class="chip">${escapeHtml(t.trim())}</span>`)
    .join("");
  return `
    <section class="login card">
      <p class="kicker">invite</p>
      <h1>${preview.valid ? "Join" : "Invite closed"}</h1>
      <p class="lede">Role <strong>${escapeHtml(preview.role)}</strong>. Quota ${fmtBytes(preview.upload_quota_bytes)} / ${preview.upload_quota_count ?? "∞"} files.</p>
      <div class="chips">${chips || '<span class="chip">inherit global types</span>'}</div>
      ${
        preview.valid
          ? `<form id="accept" class="stack" style="margin-top:1rem">
              <label><span>Username</span><input class="block-caret" name="username" required autocomplete="username"></label>
              <label><span>Password (8+)</span><input class="block-caret" name="password" type="password" required minlength="8" autocomplete="new-password"></label>
              ${error ? `<p class="error" role="alert" tabindex="-1">${escapeHtml(error)}</p>` : ""}
              <button class="gold" type="submit">Create account</button>
            </form>`
          : `<p class="error">Used, revoked, or expired.</p>`
      }
    </section>
  `;
}

function mimeOk(fileType, filename) {
  if (isStaff()) return true;
  const types = parseChips(state.me.effective_mime_types || state.me.allowed_mime_types);
  if (!types.length) return false;
  const guessed = (fileType || "").toLowerCase();
  return types.some((rule) => {
    const r = rule.toLowerCase();
    if (r.endsWith("/*")) return guessed.startsWith(r.slice(0, -1));
    return guessed === r;
  });
}

function errorDetail(data, fallback) {
  const detail = data && data.detail;
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg || item).filter(Boolean).join("; ") || fallback;
  }
  return fallback;
}

function refuseReason(file) {
  const me = state.me;
  if (!file) return "Nothing to upload. Drop a single file.";
  if (file.size === 0) return "Empty files are not stored.";
  if (me.allow_uploads === false) return "Uploads are currently disabled.";
  if (me.max_file_size_bytes != null && file.size > me.max_file_size_bytes) {
    return `This file exceeds the ${fmtBytes(me.max_file_size_bytes)} size cap.`;
  }
  if (!mimeOk(file.type, file.name)) {
    return parseChips(me.effective_mime_types).length
      ? "That type is not on your allowlist."
      : "No MIME types are allowed (fail closed).";
  }
  if (me.upload_quota_bytes != null && me.uploaded_bytes + file.size > me.upload_quota_bytes) {
    return "This file would exceed your byte quota.";
  }
  if (me.upload_quota_count != null && me.upload_count >= me.upload_quota_count) {
    return "File-count quota is already used.";
  }
  return "";
}

function paintUploadProgress(pct, name, loaded, total) {
  const bar = document.getElementById("upload-progress");
  const label = document.getElementById("upload-progress-label");
  if (bar) bar.style.width = `${pct}%`;
  if (label) {
    const bytes = loaded != null && total != null ? `${fmtBytes(loaded)} / ${fmtBytes(total)} · ` : "";
    label.textContent = `${name} · ${bytes}${pct}%`;
  }
}

function postFile(body, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/files");
    if (token()) xhr.setRequestHeader("Authorization", `Bearer ${token()}`);
    xhr.upload.onprogress = (ev) => {
      if (!ev.lengthComputable) return;
      onProgress(
        Math.max(0, Math.min(100, Math.round((100 * ev.loaded) / ev.total))),
        ev.loaded,
        ev.total
      );
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(errorDetail(data, xhr.statusText || "Upload failed")));
    };
    xhr.onerror = () => reject(new Error("Network error while sending the file."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(body);
  });
}

async function startUpload(file, preface) {
  if (state.uploading) return;
  const reason = refuseReason(file);
  if (reason) {
    state.notice = reason;
    state.noticeOk = false;
    await render();
    return;
  }
  const opts = document.getElementById("upload-opts");
  const fd = opts ? new FormData(opts) : new FormData();
  const body = new FormData();
  body.append("file", file);
  const expiresAt = isoFromLocal(fd.get("expires_at"));
  const ttl = fd.get("ttl") ?? state.dropTtl;
  if (expiresAt) {
    body.append("expires_at", expiresAt);
  } else if (ttl && ttl !== "custom") {
    body.append("expires_at", new Date(Date.now() + Number(ttl) * 1000).toISOString());
  }
  if (fd.get("max_downloads")) body.append("max_downloads", fd.get("max_downloads"));
  if (fd.get("link_password")) body.append("link_password", fd.get("link_password"));
  state.uploading = true;
  state.uploadPct = 0;
  state.uploadName = file.name;
  state.notice = preface || `Sending ${file.name}…`;
  state.noticeOk = true;
  await render();
  try {
    const result = await postFile(body, (pct, loaded, total) => {
      state.uploadPct = pct;
      paintUploadProgress(pct, file.name, loaded, total);
    });
    state.lastLink = {
      token: result.download_link.token,
      has_password: result.download_link.has_password,
      max_downloads: result.download_link.max_downloads,
      filename: result.file.filename,
      file_id: result.file.id,
    };
    state.notice = preface
      ? `${preface} Link minted. Copy the gate path on the right.`
      : "Link minted. Copy the gate path on the right.";
    state.noticeOk = true;
    state.me = await api("/api/auth/me");
  } catch (err) {
    state.notice = err.message || "Upload failed";
    state.noticeOk = false;
  } finally {
    state.uploading = false;
    state.uploadPct = 0;
  }
  await render();
}

function linkStatus(l) {
  if (!l.is_active) return "revoked";
  if (l.expires_at && new Date(l.expires_at).getTime() < Date.now()) return "expired";
  if (l.max_downloads != null && l.download_count >= l.max_downloads) return "exhausted";
  return "open";
}

function localDatetimeValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function expiryFromTtl(seconds) {
  if (!seconds || seconds === "custom") return "";
  const n = Number(seconds);
  if (!Number.isFinite(n) || n <= 0) return "";
  return localDatetimeValue(new Date(Date.now() + n * 1000));
}

function isoFromLocal(value) {
  if (!value) return "";
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) return "";
  return when.toISOString();
}

function expiryControls(kind, ttl, expiresAt) {
  const attr = kind === "drop" ? "data-drop-ttl" : "data-link-ttl";
  const shown = expiresAt || expiryFromTtl(ttl);
  const never = ttl === "";
  return `
    <label><span>Expiry</span>
      <div class="quota-row">
        <input type="hidden" name="ttl" value="${escapeHtml(ttl)}">
        <button type="button" ${attr}="3600" class="${ttl === "3600" ? "on" : ""}">1h</button>
        <button type="button" ${attr}="86400" class="${ttl === "86400" ? "on" : ""}">1d</button>
        <button type="button" ${attr}="604800" class="${ttl === "604800" ? "on" : ""}">7d</button>
        <button type="button" ${attr}="" class="${never ? "on" : ""}">never</button>
      </div>
    </label>
    <label><span>Or pick a time</span>
      <input type="datetime-local" name="expires_at" value="${escapeHtml(never ? "" : shown)}">
    </label>`;
}

function dropView() {
  const me = state.me;
  const pct =
    me.upload_quota_bytes != null
      ? Math.min(100, (100 * me.uploaded_bytes) / me.upload_quota_bytes)
      : 8;
  const types = parseChips(me.effective_mime_types || me.allowed_mime_types);
  const ttl = state.dropTtl;
  if (!state.dropExpiresAt && ttl && ttl !== "custom") state.dropExpiresAt = expiryFromTtl(ttl);
  const last = state.lastLink;
  return `
    <div class="grid two">
      <section class="card">
        <p class="kicker">quota</p>
        <h1>Drop a file</h1>
        <p>${fmtBytes(me.uploaded_bytes)} used · ${fmtBytes(me.upload_quota_bytes)} · ${me.upload_count}${me.upload_quota_count != null ? " / " + me.upload_quota_count : ""} files</p>
        <div class="meter ${quotaClass(me)}"><span style="width:${pct}%"></span></div>
        <div id="drop" class="drop ${state.uploading ? "busy" : ""} ${state.notice && !state.noticeOk ? "err" : ""}" role="button" tabindex="0" aria-label="Choose a file to upload" aria-busy="${state.uploading ? "true" : "false"}">
          <p class="drop-copy">${state.uploading ? "Sending to origin…" : "Drop or click. The object key is random; the name stays in metadata. One file at a time."}</p>
          ${
            state.uploading
              ? `<p id="upload-progress-label" class="drop-name">${escapeHtml(state.uploadName)} · ${state.uploadPct}%</p>
                 <div class="meter"><span id="upload-progress" style="width:${state.uploadPct}%"></span></div>`
              : ""
          }
          <input id="file" type="file" hidden>
        </div>
        <form id="upload-opts" class="stack" style="margin-top:0.8rem">
          ${expiryControls("drop", ttl, state.dropExpiresAt)}
          <label><span>Max downloads</span>
            <div class="quota-row">
              <input name="max_downloads" type="number" min="1" placeholder="unlimited">
              <button type="button" data-preset-max="1">1</button>
              <button type="button" data-preset-max="5">5</button>
              <button type="button" data-preset-max="20">20</button>
              <button type="button" data-preset-max="">∞</button>
            </div>
          </label>
          <label><span>Link password (optional, write-once)</span>
            <input name="link_password" type="password" autocomplete="new-password" placeholder="never shown again">
          </label>
          <p class="${state.noticeOk ? "ok" : state.notice ? "error" : "hint"}" id="upload-msg">${escapeHtml(state.notice)}</p>
        </form>
      </section>
      <section class="card">
        <p class="kicker">allowlist</p>
        <h1>Types you may send</h1>
        <div class="chips">${
          types.length
            ? types.map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join("")
            : isStaff()
              ? '<span class="chip">staff bypass</span>'
              : '<span class="chip">fail closed</span>'
        }</div>
        <p class="lede" style="margin-top:1rem">${
          me.allow_uploads === false
            ? "Uploads are off for everyone, including staff."
            : `Max size ${fmtBytes(me.max_file_size_bytes)}. Staff bypass MIME. Everyone else is fail-closed. The server still checks.`
        }</p>
        ${
          last
            ? `<div class="result">
            <p class="kicker">last link</p>
            <h2>${escapeHtml(last.filename)}</h2>
            <div class="path-row">
              <code>/d/${escapeHtml(last.token)}</code>
              <button type="button" data-copy="/d/${escapeHtml(last.token)}">Copy</button>
            </div>
            <p class="hint">${last.has_password ? "passworded · " : ""}${last.max_downloads != null ? last.max_downloads + " downloads max · " : ""}gate on this origin</p>
            <p class="row-actions">
              <a class="btn" href="/d/${escapeHtml(last.token)}">Open gate</a>
              <button type="button" data-links="${last.file_id}">Manage links</button>
            </p>
          </div>`
            : `<p class="empty">No file this session yet. Set expiry and password, then drop.</p>`
        }
      </section>
    </div>
  `;
}

function linkPanelHtml(fileId, links) {
  const file = state.files.find((f) => f.id === Number(fileId));
  const cards = (links || [])
    .map((l) => {
      const st = linkStatus(l);
      return `
        <article class="invite-card">
          <div class="invite-head">
            <div>
              <p class="kicker">${l.has_password ? "passworded" : "open gate"}</p>
              <h2>/d/${escapeHtml(l.token.slice(0, 8))}…</h2>
            </div>
            <span class="pill ${st}">${st}</span>
          </div>
          <div class="path-row">
            <code>/d/${escapeHtml(l.token)}</code>
            <button type="button" data-copy="/d/${escapeHtml(l.token)}">Copy</button>
          </div>
          <p class="hint">${l.download_count}${l.max_downloads != null ? " / " + l.max_downloads : ""} downloads · expires ${relativeTime(l.expires_at)}</p>
          ${st === "open" ? `<button class="danger" type="button" data-revlink="${l.id}">Revoke</button>` : ""}
        </article>`;
    })
    .join("");
  return `
    <div class="result" id="link-panel" data-file="${fileId}">
      <p class="kicker">links</p>
      <h1>${file ? escapeHtml(file.filename) : "File"}</h1>
      <p class="lede">Password is write-once. Revoke stops new downloads; the object stays.</p>
      <form id="new-link" class="stack" data-file="${fileId}">
        ${expiryControls("link", state.linkTtl, state.linkExpiresAt)}
        <label><span>Max downloads</span>
          <input name="max_downloads" type="number" min="1" placeholder="unlimited">
        </label>
        <label><span>Password (optional)</span>
          <input name="link_password" type="password" autocomplete="new-password" placeholder="never shown again">
        </label>
        <button class="gold" type="submit">Mint link</button>
      </form>
      <div class="invite-grid" style="margin-top:0.8rem">${cards || `<div class="empty">No links yet.</div>`}</div>
    </div>
  `;
}

function libraryView() {
  const q = state.libraryQuery.trim().toLowerCase();
  const list = state.files.filter(
    (f) =>
      !q ||
      f.filename.toLowerCase().includes(q) ||
      (f.mime_type || "").toLowerCase().includes(q) ||
      (f.uploader_username || "").toLowerCase().includes(q)
  );
  const cards = list
    .map((f) => {
      const open = state.openFileId === f.id;
      const pending = state.pendingDelete === f.id;
      return `
        <article class="file-card ${open ? "open" : ""}">
          <div class="person-head">
            <div>
              <p class="kicker">${escapeHtml(f.mime_type || "unknown")}</p>
              <h2 title="${escapeHtml(f.filename)}">${escapeHtml(f.filename)}</h2>
            </div>
            <span class="pill ${open ? "open" : ""}">${fmtBytes(f.size_bytes)}</span>
          </div>
          <p class="hint">${
            state.libraryShowAll && f.uploader_username
              ? `${escapeHtml(f.uploader_username)} · `
              : ""
          }${relativeTime(f.created_at)}</p>
          <div class="row-actions">
            <button type="button" data-links="${f.id}" class="${open ? "gold" : ""}">Links</button>
            <button type="button" class="danger" data-del="${f.id}">${pending ? "Confirm delete" : "Delete file"}</button>
          </div>
        </article>`;
    })
    .join("");
  let body;
  if (state.libraryError) {
    body = `<div class="empty error-box"><p class="error">${escapeHtml(state.libraryError)}</p><button type="button" data-view="library">Retry</button></div>`;
  } else if (!state.files.length) {
    body = `<div class="empty">
        <p>Nothing stored yet.</p>
        <p class="hint">Uploads you make on Drop land here. Links are minted per file.</p>
        <button type="button" class="gold" data-view="drop">Go to Drop</button>
      </div>`;
  } else if (!list.length) {
    body = `<div class="empty">No files match “${escapeHtml(state.libraryQuery)}”.</div>`;
  } else {
    body = `<div class="file-grid">${cards}</div>`;
  }
  return `
    <section>
      <p class="kicker">own files</p>
      <h1>Library</h1>
      <p class="lede">${
        state.libraryShowAll
          ? "Staff view: every file on this origin."
          : "Only files you uploaded. Open Links to mint or revoke gates."
      }</p>
      <p class="filter-row">
        <input id="library-q" type="search" placeholder="Filter by name or type" value="${escapeHtml(state.libraryQuery)}">
        ${
          isStaff()
            ? `<button type="button" id="all-files" class="${state.libraryShowAll ? "on" : ""}">${state.libraryShowAll ? "Everyone" : "Mine"}</button>`
            : ""
        }
      </p>
      ${body}
      ${moreButton("library", state.files.length, state.filesTotal)}
      ${state.openFileId ? linkPanelHtml(state.openFileId, state.fileLinks) : `<div id="link-panel"></div>`}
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
      const self = u.id === state.me.id;
      return `
        <article class="person ${u.is_active ? "" : "disabled-account"}">
          <form class="stack user-edit" data-id="${u.id}">
            <div class="person-head">
              <div>
                <p class="kicker">${escapeHtml(u.role)}${self ? " · you" : ""}</p>
                <h2>${escapeHtml(u.username)}</h2>
              </div>
              ${
                self
                  ? `<span class="pill open">signed in</span>`
                  : `<label class="toggle">
                <input type="checkbox" name="is_active" ${u.is_active ? "checked" : ""}>
                ${u.is_active ? "active" : "disabled"}
              </label>`
              }
            </div>
            ${
              u.is_active
                ? ""
                : `<p class="lede">Disabled: cannot sign in or upload. Files and public links stay.</p>`
            }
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
            ${self ? `<input type="hidden" name="is_active" value="on">` : ""}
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
      <p class="lede">Byte cap, file cap, MIME chips. Accounts are never deleted — uncheck active to disable. Their files and links remain.</p>
      <p class="row-actions">
        <button type="button" data-staff-export="/api/admin/users/export?format=csv" data-staff-name="people.csv">Download CSV</button>
        <button type="button" data-staff-export="/api/admin/users/export?format=json" data-staff-name="people.json">Download JSON</button>
      </p>
      <p class="filter-row">
        <input id="people-q" type="search" placeholder="Filter by name or role" value="${escapeHtml(state.peopleQuery)}">
      </p>
      <p class="flash">${escapeHtml(state.flash)}</p>
      <div class="person-grid">${cards || `<div class="empty">No people match.</div>`}</div>
      ${moreButton("people", state.users.length, state.usersTotal)}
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
          <label><span>Or pick a time</span>
            <input type="datetime-local" name="expires_at">
          </label>
          <button class="gold" type="submit">Mint invite</button>
          <p class="flash">${escapeHtml(state.flash)}</p>
        </form>
      </section>
      <section>
        <p class="kicker">issued</p>
        <h1>Invites</h1>
        <p class="row-actions">
          <button type="button" data-staff-export="/api/admin/invites/export?format=csv" data-staff-name="invites.csv">Download CSV</button>
          <button type="button" data-staff-export="/api/admin/invites/export?format=json" data-staff-name="invites.json">Download JSON</button>
        </p>
        <p class="filter-row">
          ${["open", "used", "revoked", "expired", "all"]
            .map(
              (f) =>
                `<button type="button" data-invite-filter="${f}" class="${state.inviteFilter === f ? "on" : ""}">${f}</button>`
            )
            .join("")}
        </p>
        <div class="invite-grid">${cards || `<div class="empty">Nothing in this filter. Mint one on the left.</div>`}</div>
        ${moreButton("invites", state.invites.length, state.invitesTotal)}
      </section>
    </div>
  `;
}

function fmtTtl(seconds) {
  const n = Number(seconds) || 0;
  if (n <= 0) return "expired";
  if (n < 60) return `${n}s`;
  if (n < 3600) return `${Math.ceil(n / 60)}m`;
  return `${Math.floor(n / 3600)}h ${Math.ceil((n % 3600) / 60)}m`;
}

function abuseCard() {
  if (state.abuseError) {
    return `<section class="card error-box"><p class="kicker">abuse</p><h1>Rate limit</h1><p class="error">${escapeHtml(state.abuseError)}</p></section>`;
  }
  const a = state.abuse;
  if (!a) {
    return `<section class="card"><p class="kicker">abuse</p><h1>Rate limit</h1><p class="empty">No limiter snapshot.</p></section>`;
  }
  const live = a.redis_blocks || [];
  const durable = a.db_blocks || [];
  const rows = live
    .map(
      (row) => `
        <li>
          <code>${escapeHtml(row.ip)}</code>
          <span class="hint">${fmtTtl(row.ttl_seconds)} left</span>
        </li>`
    )
    .join("");
  return `
    <section class="card">
      <p class="kicker">abuse</p>
      <h1>Rate limit</h1>
      <p class="lede">${escapeHtml(a.default_limit || "100/minute")} per IP. A 429 writes a Redis block for ${a.block_seconds || 3600}s. This list is read-only.</p>
      <p class="hint">${live.length} live block${live.length === 1 ? "" : "s"} · ${a.limiter_key_count || 0} limiter keys · ${durable.length} durable row${durable.length === 1 ? "" : "s"} · redis ${a.redis_ok ? "up" : "down"}</p>
      ${
        rows
          ? `<ul class="abuse-list">${rows}</ul>`
          : `<p class="empty">No live IP blocks.</p>`
      }
    </section>
  `;
}

function auditCard() {
  if (state.auditError) {
    return `<section class="card error-box"><p class="kicker">audit</p><h1>Event log</h1><p class="error">${escapeHtml(state.auditError)}</p></section>`;
  }
  const rows = (state.audit || []).filter((row) => {
    if (state.auditFilter === "all") return true;
    return String(row.action || "").startsWith(state.auditFilter);
  });
  const filters = ["all", "auth", "invite", "user", "file", "link", "setting"];
  const items = rows
    .map(
      (row) => `
        <li>
          <div>
            <p class="kicker">${escapeHtml(row.action || "")}</p>
            <p class="hint">${escapeHtml(row.username || "—")} · ${escapeHtml(row.ip_address || "—")} · ${escapeHtml(row.details || "")}</p>
          </div>
          <span class="hint">${relativeTime(row.created_at)}</span>
        </li>`
    )
    .join("");
  return `
    <section class="card">
      <p class="kicker">audit</p>
      <h1>Event log</h1>
      <p class="lede">Read-only. Passwords, invite tokens, and file bytes are not stored here.</p>
      <p class="row-actions">
        <button type="button" data-audit-export="csv">Download CSV</button>
        <button type="button" data-audit-export="json">Download JSON</button>
      </p>
      <p class="filter-row">
        ${filters
          .map(
            (f) =>
              `<button type="button" data-audit-filter="${f}" class="${state.auditFilter === f ? "on" : ""}">${f}</button>`
          )
          .join("")}
      </p>
      ${items ? `<ul class="abuse-list">${items}</ul>` : `<p class="empty">No events in this filter.</p>`}
      ${moreButton("audit", state.audit.length, state.auditTotal)}
    </section>
  `;
}

function funnelPct(n, minted) {
  if (!minted) return 0;
  return Math.min(100, (100 * n) / minted);
}

function healthCard() {
  const h = state.health;
  if (!h) {
    return `<section class="card"><p class="kicker">origin</p><h1>Stack</h1><p class="empty">No health snapshot.</p></section>`;
  }
  const redis = h.redis || {};
  const storage = h.storage || {};
  const storeLabel = storage.backend === "s3" ? "garage" : storage.backend || "disk";
  const overall = h.status === "ok";
  return `
    <section class="card health-card">
      <p class="kicker">origin</p>
      <h1>Stack</h1>
      <p class="health-pills">
        <span class="pill ${redis.ok ? "open" : "expired"}">redis ${redis.ok ? "up" : "down"}</span>
        <span class="pill ${storage.ok ? "open" : "expired"}">${escapeHtml(storeLabel)} ${storage.ok ? "up" : "down"}</span>
        <span class="pill ${overall ? "open" : "expired"}">${escapeHtml(h.status || "unknown")}</span>
      </p>
      <p class="hint">${redis.latency_ms ?? "—"} ms redis · ${storage.latency_ms ?? "—"} ms storage. Probe is public /healthz; no endpoints or keys.</p>
    </section>
  `;
}

function analyticsView() {
  const stack = healthCard();
  const abuse = abuseCard();
  const audit = auditCard();
  if (state.analyticsError) {
    return `${stack}${abuse}${audit}<section class="card error-box"><p class="kicker">ops</p><h1>Analytics</h1><p class="error">${escapeHtml(state.analyticsError)}</p></section>`;
  }
  const a = state.analytics;
  if (!a) {
    return `${stack}${abuse}${audit}<section class="card"><p class="kicker">ops</p><h1>Analytics</h1><p class="empty">No snapshot yet.</p></section>`;
  }
  const u = a.usage || {};
  const funnel = a.invite_funnel || {};
  const minted = funnel.minted || 0;
  const roles = u.users_by_role || {};
  const links = u.links || {};
  const top = a.top_files || [];
  const steps = [
    ["open", funnel.open || 0],
    ["used", funnel.used || 0],
    ["revoked", funnel.revoked || 0],
    ["expired", funnel.expired || 0],
  ];
  const stats = [
    ["files", u.files ?? a.total_files, "objects in catalog"],
    ["storage", fmtBytes(u.storage_bytes ?? a.total_storage_bytes), "bytes on disk / garage"],
    ["downloads", u.downloads ?? a.total_downloads, "sum of link counters"],
    ["people", `${u.users_active ?? a.active_users} / ${u.users_total ?? "—"}`, "active / total accounts"],
  ];
  const topHtml = top
    .map(
      (f) => `
        <article class="file-card">
          <div class="person-head">
            <div>
              <p class="kicker">${escapeHtml(f.mime_type || "file")} · ${escapeHtml(f.uploader || "")}</p>
              <h2>${escapeHtml(f.filename)}</h2>
            </div>
            <span class="pill open">${f.downloads} hits</span>
          </div>
          <p class="hint">${fmtBytes(f.size_bytes)} · ${f.link_count} link${f.link_count === 1 ? "" : "s"}</p>
          <button type="button" data-links="${f.id}">Open in library</button>
        </article>`
    )
    .join("");
  return `
    <section>
      <p class="kicker">ops</p>
      <h1>Analytics</h1>
      <p class="lede">Live counts from origin. No tokens, hashes, or object keys. Quota-hot means ≥80% of a byte cap.</p>
      <p class="row-actions">
        <button type="button" data-staff-export="/api/admin/analytics/export?format=csv" data-staff-name="analytics.csv">Download CSV</button>
        <button type="button" data-staff-export="/api/admin/analytics/export?format=json" data-staff-name="analytics.json">Download JSON</button>
      </p>
      ${stack}
      ${abuseCard()}
      ${auditCard()}
      <div class="stat-grid">
        ${stats
          .map(
            ([label, value, hint]) => `
          <article class="stat">
            <p class="kicker">${label}</p>
            <p class="stat-value">${escapeHtml(String(value))}</p>
            <p class="hint">${hint}</p>
          </article>`
          )
          .join("")}
      </div>
      <div class="grid two" style="margin-top:0.85rem">
        <section class="card">
          <p class="kicker">invite funnel</p>
          <h1>${minted} minted</h1>
          <p class="hint">${funnel.conversion_pct ?? 0}% used · ${u.quota_hot || 0} quota-hot · ${u.blocked_ips ?? a.blocked_ips} blocked IPs</p>
          ${steps
            .map(
              ([name, n]) => `
            <div class="funnel-row">
              <span>${name}</span>
              <div class="meter ${name === "used" ? "" : name === "open" ? "" : "warn"}"><span style="width:${funnelPct(n, minted)}%"></span></div>
              <strong>${n}</strong>
            </div>`
            )
            .join("")}
          <p class="hint" style="margin-top:0.8rem">roles · user ${roles.user || 0} · superuser ${roles.superuser || 0} · developer ${roles.developer || 0}</p>
          <p class="hint">links · open ${links.open || 0} · revoked ${links.revoked || 0} · expired ${links.expired || 0} · exhausted ${links.exhausted || 0}</p>
        </section>
        <section>
          <p class="kicker">top files</p>
          <h1>By downloads</h1>
          <div class="file-grid">${topHtml || `<div class="empty">No files yet.</div>`}</div>
        </section>
      </div>
    </section>
  `;
}

function settingsView() {
  if (state.settingsError) {
    return `<section class="card error-box"><p class="kicker">god mode</p><h1>Settings</h1><p class="error">${escapeHtml(state.settingsError)}</p></section>`;
  }
  const s = state.settings || {};
  const mime = s.mime_allowlist || "";
  return `
    <div class="grid two">
      <section class="card">
        <p class="kicker">god mode</p>
        <h1>Global MIME allowlist</h1>
        <p class="lede">Users with an empty personal list inherit this. Empty global list is fail-closed: only developers and superusers can upload. The server still checks.</p>
        <form id="settings-mime" class="stack">
          <label><span>Allowed types</span>
            ${chipField("mime_allowlist", mime, "type + Enter")}
          </label>
          <p class="hint">Source: ${escapeHtml(s.mime_allowlist_source || "default")}. Wildcards like image/* are allowed.</p>
          <button class="gold" type="submit">Save allowlist</button>
          <p class="flash">${escapeHtml(state.flash)}</p>
        </form>
      </section>
      <section class="card">
        <p class="kicker">gate</p>
        <h1>Uploads</h1>
        <p class="lede">The off switch stops <strong>everyone</strong>, including you. Max size applies to staff too. MIME still fail-closes ordinary uploaders.</p>
        <form id="settings-gate" class="stack">
          <label class="toggle">
            <input type="checkbox" name="allow_uploads" ${s.allow_uploads ? "checked" : ""}>
            ${s.allow_uploads ? "uploads on" : "uploads off"}
          </label>
          <label><span>Max file size (MB)</span>
            <div class="quota-row">
              <input name="max_mb" type="number" min="1" max="1024" step="1" value="${Math.max(1, Math.round((Number(s.max_file_size_bytes) || 104857600) / 1048576))}">
              <button type="button" data-preset-maxmb="10">10</button>
              <button type="button" data-preset-maxmb="50">50</button>
              <button type="button" data-preset-maxmb="100">100</button>
            </div>
          </label>
          <p class="hint">Source: uploads ${escapeHtml(s.allow_uploads_source || "default")} · size ${escapeHtml(s.max_file_size_bytes_source || "default")}.</p>
          <button class="gold" type="submit">Save gate</button>
        </form>
      </section>
    </div>
  `;
}

function paintAuth(html) {
  const root = document.getElementById("app");
  root.innerHTML = html;
  const alertEl = root.querySelector('[role="alert"]');
  if (alertEl instanceof HTMLElement) alertEl.focus();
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
      clearSession();
      paintAuth(loginView("Session expired"));
      return;
    }
  }

  if (path.startsWith("/library")) state.view = "library";
  if (path.startsWith("/people")) state.view = "people";
  if (path.startsWith("/invites")) state.view = "invites";
  if (path.startsWith("/ops")) state.view = "ops";
  if (path.startsWith("/settings")) state.view = "settings";

  if (state.view === "library") {
    try {
      const params = new URLSearchParams();
      params.set("skip", "0");
      params.set("limit", String(Math.max(LIST_PAGE, state.files.length) || LIST_PAGE));
      if (state.libraryShowAll) params.set("all", "1");
      state.files = await api(`/api/files?${params}`);
      state.filesTotal = lastTotalCount;
      state.libraryError = "";
      if (state.openFileId) {
        state.fileLinks = await api(`/api/files/${state.openFileId}/links`);
      }
    } catch (err) {
      state.libraryError = err.message || "Could not load library";
      state.files = [];
      state.fileLinks = [];
    }
  }
  if (state.view === "people" && isStaff()) {
    const params = new URLSearchParams();
    params.set("skip", "0");
    params.set("limit", String(Math.max(LIST_PAGE, state.users.length) || LIST_PAGE));
    state.users = await api(`/api/admin/users?${params}`);
    state.usersTotal = lastTotalCount;
  }
  if (state.view === "invites" && isStaff()) {
    const params = new URLSearchParams();
    params.set("skip", "0");
    params.set("limit", String(Math.max(LIST_PAGE, state.invites.length) || LIST_PAGE));
    state.invites = await api(`/api/admin/invites?${params}`);
    state.invitesTotal = lastTotalCount;
  }
  if (state.view === "ops" && isStaff()) {
    try {
      const res = await fetch("/healthz", { headers: { Accept: "application/json" } });
      state.health = await res.json().catch(() => null);
    } catch {
      state.health = { status: "degraded", redis: { ok: false }, storage: { ok: false } };
    }
    try {
      state.analytics = await api("/api/admin/analytics");
      state.analyticsError = "";
    } catch (err) {
      state.analytics = null;
      state.analyticsError = err.message || "Could not load analytics";
    }
    try {
      state.abuse = await api("/api/admin/abuse");
      state.abuseError = "";
    } catch (err) {
      state.abuse = null;
      state.abuseError = err.message || "Could not load rate-limit view";
    }
    try {
      const params = new URLSearchParams();
      params.set("skip", "0");
      params.set("limit", String(Math.max(LIST_PAGE, state.audit.length) || LIST_PAGE));
      state.audit = await api(`/api/admin/audit?${params}`);
      state.auditTotal = lastTotalCount;
      state.auditError = "";
    } catch (err) {
      state.audit = [];
      state.auditError = err.message || "Could not load audit log";
    }
  }
  if (state.view === "settings" && isDeveloper()) {
    try {
      state.settings = await api("/api/admin/settings");
      state.settingsError = "";
    } catch (err) {
      state.settings = null;
      state.settingsError = err.message || "Could not load settings";
    }
  }

  let inner = dropView();
  if (state.view === "library") inner = libraryView();
  if (state.view === "people") inner = peopleView();
  if (state.view === "invites") inner = invitesView();
  if (state.view === "ops") inner = isStaff() ? analyticsView() : dropView();
  if (state.view === "settings") inner = isDeveloper() ? settingsView() : dropView();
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
      setSessionToken(data.access_token);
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
      setSessionToken(login.access_token);
      state.me = null;
      history.replaceState({}, "", "/");
      await render();
    }
    if (form.id === "mint") {
      const raw = Object.fromEntries(new FormData(form));
      const json = {
        role: raw.role,
        allowed_mime_types: raw.allowed_mime_types || null,
        expires_at: isoFromLocal(raw.expires_at) || null,
        expires_hours: isoFromLocal(raw.expires_at) ? null : raw.expires_hours ? Number(raw.expires_hours) : 72,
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
          is_active: (() => {
            const el = form.querySelector('[name="is_active"]');
            if (el && el.type === "checkbox") return el.checked;
            return true;
          })(),
          upload_quota_bytes: mbToBytes(raw.quota_mb),
          upload_quota_count: raw.upload_quota_count ? Number(raw.upload_quota_count) : null,
          allowed_mime_types: raw.allowed_mime_types || null,
        },
      });
      state.flash = "Access saved.";
      await render();
    }
    if (form.id === "settings-mime") {
      const raw = Object.fromEntries(new FormData(form));
      await api("/api/admin/settings/mime_allowlist", {
        method: "PUT",
        json: { value: raw.mime_allowlist || "" },
      });
      state.flash = "Global allowlist saved.";
      state.settingsError = "";
      await render();
    }
    if (form.id === "settings-gate") {
      const raw = Object.fromEntries(new FormData(form));
      const box = form.querySelector('[name="allow_uploads"]');
      const allow = box && box.type === "checkbox" ? box.checked : false;
      const mb = Number(raw.max_mb || 100);
      await api("/api/admin/settings/allow_uploads", {
        method: "PUT",
        json: { value: allow ? "true" : "false" },
      });
      await api("/api/admin/settings/max_file_size_bytes", {
        method: "PUT",
        json: { value: String(Math.round(mb * 1048576)) },
      });
      state.flash = "Upload gate saved.";
      state.settingsError = "";
      await render();
    }
  } catch (err) {
    const msg = err.message || "Failed";
    if (form.id === "login") paintAuth(loginView(msg));
    else if (form.id === "accept") {
      const preview = await api(`/api/auth/invite/${state.inviteToken}`).catch(() => null);
      paintAuth(inviteView(preview, msg));
    } else {
      if (form.id === "settings-mime" || form.id === "settings-gate") state.settingsError = msg;
      else state.notice = msg;
      await render();
    }
  }
});

document.addEventListener("click", async (e) => {
  const t = e.target;
  if (!(t instanceof HTMLElement)) return;
  if (t.dataset.logout !== undefined) {
    clearSession();
    history.replaceState({}, "", "/");
    await render();
    return;
  }
  if (t.dataset.view) {
    state.view = t.dataset.view;
    const paths = {
      drop: "/",
      library: "/library",
      people: "/people",
      invites: "/invites",
      ops: "/ops",
      settings: "/settings",
    };
    history.pushState({}, "", paths[state.view] || "/");
    await render();
  }
  if (t.id === "drop" || t.closest?.("#drop")) {
    if (t.id === "file") return;
    if (state.uploading) return;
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
  if (t.dataset.presetMaxmb) {
    e.preventDefault();
    const input = t.closest("form")?.querySelector('[name="max_mb"]');
    if (input) input.value = t.dataset.presetMaxmb;
  }
  if (t.dataset.presetMb !== undefined) {
    e.preventDefault();
    const input = t.closest("form")?.querySelector('[name="quota_mb"]');
    if (input) input.value = t.dataset.presetMb;
  }
  if (t.dataset.presetHours) {
    e.preventDefault();
    const form = t.closest("form");
    const input = form?.querySelector('[name="expires_hours"]');
    const when = form?.querySelector('[name="expires_at"]');
    if (input) input.value = t.dataset.presetHours;
    if (when) when.value = expiryFromTtl(String(Number(t.dataset.presetHours) * 3600));
    t.closest(".quota-row")
      ?.querySelectorAll("[data-preset-hours]")
      .forEach((b) => b.classList.toggle("on", b === t));
  }
  if (t.dataset.inviteFilter) {
    state.inviteFilter = t.dataset.inviteFilter;
    await render();
  }
  if (t.dataset.auditExport) {
    try {
      await downloadStaff(
        `/api/admin/audit/export?format=${encodeURIComponent(t.dataset.auditExport)}`,
        `audit.${t.dataset.auditExport}`
      );
    } catch (err) {
      state.auditError = err.message || "Export failed";
      await render();
    }
  }
  if (t.dataset.staffExport) {
    try {
      await downloadStaff(t.dataset.staffExport, t.dataset.staffName || "export.csv");
    } catch (err) {
      state.flash = err.message || "Export failed";
      await render();
    }
  }
  if (t.dataset.auditFilter) {
    state.auditFilter = t.dataset.auditFilter;
    const main = document.querySelector("main.view");
    if (main && state.view === "ops") {
      main.innerHTML = analyticsView();
      return;
    }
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
    const id = Number(t.dataset.del);
    if (state.pendingDelete !== id) {
      state.pendingDelete = id;
      const main = document.querySelector("main.view");
      if (main) main.innerHTML = libraryView();
      return;
    }
    if (id === state.openFileId) state.openFileId = null;
    state.pendingDelete = null;
    await api(`/api/files/${id}`, { method: "DELETE" });
    await render();
  }
  if (t.id === "all-files") {
    state.libraryShowAll = !state.libraryShowAll;
    state.openFileId = null;
    state.files = [];
    await render();
  }
  if (t.dataset.more === "library") {
    const params = new URLSearchParams();
    params.set("skip", String(state.files.length));
    params.set("limit", String(LIST_PAGE));
    if (state.libraryShowAll) params.set("all", "1");
    const batch = await api(`/api/files?${params}`);
    state.files = state.files.concat(batch);
    state.filesTotal = lastTotalCount;
    await render();
    return;
  }
  if (t.dataset.more === "people") {
    const params = new URLSearchParams();
    params.set("skip", String(state.users.length));
    params.set("limit", String(LIST_PAGE));
    const batch = await api(`/api/admin/users?${params}`);
    state.users = state.users.concat(batch);
    state.usersTotal = lastTotalCount;
    await render();
    return;
  }
  if (t.dataset.more === "invites") {
    const params = new URLSearchParams();
    params.set("skip", String(state.invites.length));
    params.set("limit", String(LIST_PAGE));
    const batch = await api(`/api/admin/invites?${params}`);
    state.invites = state.invites.concat(batch);
    state.invitesTotal = lastTotalCount;
    await render();
    return;
  }
  if (t.dataset.more === "audit") {
    const params = new URLSearchParams();
    params.set("skip", String(state.audit.length));
    params.set("limit", String(LIST_PAGE));
    const batch = await api(`/api/admin/audit?${params}`);
    state.audit = state.audit.concat(batch);
    state.auditTotal = lastTotalCount;
    await render();
    return;
  }
  if (t.dataset.dropTtl !== undefined) {
    e.preventDefault();
    state.dropTtl = t.dataset.dropTtl;
    state.dropExpiresAt = expiryFromTtl(state.dropTtl);
    const form = t.closest("form");
    const hidden = form?.querySelector('[name="ttl"]');
    const when = form?.querySelector('[name="expires_at"]');
    if (hidden) hidden.value = state.dropTtl;
    if (when) when.value = state.dropExpiresAt;
    t.closest(".quota-row")
      ?.querySelectorAll("[data-drop-ttl]")
      .forEach((b) => b.classList.toggle("on", b === t));
  }
  if (t.dataset.presetMax !== undefined) {
    e.preventDefault();
    const input = t.closest("form")?.querySelector('[name="max_downloads"]');
    if (input) input.value = t.dataset.presetMax;
  }
  if (t.dataset.linkTtl !== undefined) {
    e.preventDefault();
    state.linkTtl = t.dataset.linkTtl;
    state.linkExpiresAt = expiryFromTtl(state.linkTtl);
    const form = t.closest("form");
    const hidden = form?.querySelector('[name="ttl"]');
    const when = form?.querySelector('[name="expires_at"]');
    if (hidden) hidden.value = state.linkTtl;
    if (when) when.value = state.linkExpiresAt;
    t.closest(".quota-row")
      ?.querySelectorAll("[data-link-ttl]")
      .forEach((b) => b.classList.toggle("on", b === t));
  }
  if (t.dataset.links) {
    state.openFileId = Number(t.dataset.links);
    state.view = "library";
    history.pushState({}, "", "/library");
    await render();
  }
  if (t.dataset.revlink) {
    await api(`/api/links/${t.dataset.revlink}/revoke`, { method: "POST" });
    await render();
  }
});

document.addEventListener("change", async (e) => {
  const input = e.target;
  if (!(input instanceof HTMLInputElement) || input.id !== "file" || !input.files?.[0]) return;
  await startUpload(input.files[0]);
  input.value = "";
});

document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || form.id !== "new-link") return;
  e.preventDefault();
  const raw = Object.fromEntries(new FormData(form));
  const expiresAt = isoFromLocal(raw.expires_at);
  const ttl = raw.ttl;
  await api(`/api/files/${form.dataset.file}/links`, {
    method: "POST",
    json: {
      expires_at: expiresAt
        ? expiresAt
        : ttl && ttl !== "custom"
          ? new Date(Date.now() + Number(ttl) * 1000).toISOString()
          : null,
      max_downloads: raw.max_downloads ? Number(raw.max_downloads) : null,
      link_password: raw.link_password || null,
    },
  });
  state.openFileId = Number(form.dataset.file);
  await render();
});

document.addEventListener("dragover", (e) => {
  const drop = document.getElementById("drop");
  if (!drop) return;
  if (drop.contains(e.target) || e.target === drop) {
    e.preventDefault();
    if (!state.uploading) drop.classList.add("hot");
  }
});
document.addEventListener("dragleave", (e) => {
  const drop = document.getElementById("drop");
  if (!drop) return;
  if (!drop.contains(e.relatedTarget)) drop.classList.remove("hot");
});
document.addEventListener("drop", async (e) => {
  const drop = document.getElementById("drop");
  if (!drop || !(drop.contains(e.target) || e.target === drop)) return;
  e.preventDefault();
  drop.classList.remove("hot");
  if (state.uploading) {
    state.notice = "Wait for the current send to finish.";
    state.noticeOk = false;
    await render();
    return;
  }
  const items = [...(e.dataTransfer?.items || [])];
  if (items.some((item) => item.webkitGetAsEntry?.()?.isDirectory)) {
    state.notice = "Folders are not accepted. Drop a single file.";
    state.noticeOk = false;
    await render();
    return;
  }
  const files = [...(e.dataTransfer?.files || [])];
  if (!files.length) {
    state.notice = "Nothing to upload. Drop a single file.";
    state.noticeOk = false;
    await render();
    return;
  }
  const extra = files.length > 1 ? `One file at a time. Sending ${files[0].name}, ignoring ${files.length - 1} more.` : "";
  await startUpload(files[0], extra);
});

document.addEventListener("keydown", (e) => {
  const el = e.target;
  if (el instanceof HTMLElement && el.id === "drop" && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    if (!state.uploading) document.getElementById("file")?.click();
    return;
  }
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
  if (!(el instanceof HTMLInputElement)) return;
  if (el.id === "people-q") {
    state.peopleQuery = el.value;
    const grid = document.querySelector(".person-grid");
    if (!grid) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = peopleView();
    const next = wrap.querySelector(".person-grid");
    if (next) grid.replaceWith(next);
  }
  if (el.name === "expires_at" && el.type === "datetime-local") {
    const form = el.form;
    const hidden = form?.querySelector('[name="ttl"]');
    if (hidden) hidden.value = el.value ? "custom" : "";
    form
      ?.querySelectorAll("[data-drop-ttl], [data-link-ttl]")
      .forEach((b) => b.classList.remove("on"));
    if (form && form.id === "upload-opts") {
      state.dropTtl = hidden ? hidden.value : "custom";
      state.dropExpiresAt = el.value;
    }
    if (form && form.id === "new-link") {
      state.linkTtl = hidden ? hidden.value : "custom";
      state.linkExpiresAt = el.value;
    }
  }
  if (el.id === "library-q") {
    state.libraryQuery = el.value;
    const main = document.querySelector("main.view");
    if (main) {
      const keep = el.selectionStart;
      main.innerHTML = libraryView();
      const again = document.getElementById("library-q");
      if (again) {
        again.focus();
        again.setSelectionRange(keep, keep);
      }
    }
  }
});

window.addEventListener("popstate", () => render());
render();
