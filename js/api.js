const csrfKey = "cx_api_csrf";

export function saveCsrf(token, remember) {
  clearCsrf();
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(csrfKey, token);
}

export function clearCsrf() {
  sessionStorage.removeItem(csrfKey);
  localStorage.removeItem(csrfKey);
}

export async function api(path, { body, csrf } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (csrf) {
    headers["X-CSRF-Token"] = sessionStorage.getItem(csrfKey)
      || localStorage.getItem(csrfKey) || "";
  }

  let response;
  try {
    response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Server COMPLEX tidak dapat dihubungi.");
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const message = response.status >= 500
      ? "Server sedang bermasalah. Silakan coba lagi."
      : data?.error || data?.message || "API COMPLEX tidak memberikan respons yang valid.";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}
