// GET only. Limit the wait so a stalled request cannot block later polls.
export async function getAlerts(scope) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
        const response = await fetch("/sigap?scope=" + encodeURIComponent(scope), {
            credentials: "same-origin", cache: "no-store",
            headers: { Accept: "application/json" }, signal: controller.signal
        });
        if (!response.ok) {
            throw Object.assign(new Error("SIGAP tidak tersedia."), {status: response.status});
        }
        const data = await response.json();
        if (!Array.isArray(data?.alerts)) throw new Error("Respons SIGAP tidak valid.");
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
