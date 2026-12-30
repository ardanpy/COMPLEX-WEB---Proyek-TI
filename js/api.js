const csrfKey = "cx_api_csrf";
const backupKey = "cx_csrf_tab_" + (location.port || "default");
const cookieOptions = "; Path=/; SameSite=Strict" + (location.protocol === "https:" ? "; Secure" : "");
let pinned = "";

function backup() {
  return document.cookie.split(/;\s*/).find(v => v.startsWith(backupKey + "="))?.slice(backupKey.length + 1) || "";
}
function readToken() {
  const tab = sessionStorage.getItem(csrfKey);
  const saved = localStorage.getItem(csrfKey);
  const fallback = backup();
  if (tab && (fallback || saved) && tab !== (fallback || saved)) return "";
  const token = tab || saved || fallback;
  if (!tab && !saved && token) sessionStorage.setItem(csrfKey,token);
  return token || "";
}
pinned = readToken();

export function saveCsrf(token, remember) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) throw new Error("Respons sesi tidak lengkap.");
  clearCsrf();
  (remember ? localStorage : sessionStorage).setItem(csrfKey, token);
  // Session-only fallback for a newly opened tab. Never read or modify sid.
  document.cookie = backupKey + "=" + token + cookieOptions;
  pinned = token;
}

export function clearCsrf() {
  pinned = "";
  sessionStorage.removeItem(csrfKey);
  localStorage.removeItem(csrfKey);
  document.cookie = backupKey + "=; Max-Age=0" + cookieOptions;
}

export async function api(path, { body, csrf, method = body === undefined ? "GET" : "POST" } = {}) {
  const headers = { Accept: "application/json" };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (csrf) {
    const token = readToken();
    if (!token || token !== pinned || new URL(path, location.href).origin !== location.origin) {
      throw Object.assign(new Error("Sesi berubah atau token tidak tersedia. Masuk kembali di tab ini."), {status:403});
    }
    headers["X-CSRF-Token"] = token;
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error("Server COMPLEX tidak dapat dihubungi.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const message = response.status >= 500
      ? "Server sedang bermasalah. Silakan coba lagi."
      : data?.error || Object.values(data?.errors || {}).flat()[0] || data?.message || "API COMPLEX tidak memberikan respons yang valid.";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}
