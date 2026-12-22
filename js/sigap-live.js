// GET only. Limit the wait so a stalled request cannot block later polls.
export function retryDelay(response) {
    const value = response.headers?.get("Retry-After");
    if (!value) return 0;
    const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
    return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

let blockedUntil = 0;
export async function getAlerts(scope, viewer = null) {
    if (Date.now() < blockedUntil) {
        throw Object.assign(new Error("Menunggu batas permintaan."), {
            status: 429, retryMs: blockedUntil - Date.now()
        });
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
        const response = await fetch("/sigap?scope=" + encodeURIComponent(scope), {
            credentials: "same-origin", cache: "no-store",
            headers: { Accept: "application/json" }, signal: controller.signal
        });
        if (!response.ok) {
            const retryMs = retryDelay(response);
            if (response.status === 429) blockedUntil = Date.now() + (retryMs || 10000);
            throw Object.assign(new Error("SIGAP tidak tersedia."), {status: response.status, retryMs});
        }
        const data = await response.json();
        if (!Array.isArray(data?.alerts)) throw new Error("Respons SIGAP tidak valid.");
        if (viewer && (data.viewer_id !== viewer.id || data.viewer_role !== viewer.role)) {
            if (!data.viewer_id || !data.viewer_role) throw new Error("Versi API SIGAP belum sesuai.");
            throw Object.assign(new Error("Sesi berubah."), { status: 401 });
        }
        return data.alerts.map(row => ({
            ...row, status_raw: String(row.status_raw || row.status || "")
                .trim().toLowerCase().replace(/\s+/g, "_")
        }));
    } finally {
        clearTimeout(timeout);
    }
}

export function watchAlerts(update, ms) {
    const run = () => { if (!document.hidden) update(); };
    const timer = window.setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", run);
        window.removeEventListener("focus", run);
        window.removeEventListener("online", run);
    };
}
