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

export async function api(path, { body, csrf, method = body === undefined ? "GET" : "POST" } = {}) {
  const headers = { Accept: "application/json" };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (csrf) {
    headers["X-CSRF-Token"] = sessionStorage.getItem(csrfKey)
      || localStorage.getItem(csrfKey) || "";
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
