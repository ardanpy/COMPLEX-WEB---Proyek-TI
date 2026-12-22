import { api } from "./api.js";
import { getAlerts, retryDelay } from "./sigap-live.js";
import { createAlarm } from "./sigap-audio.js";

const el = id => document.getElementById(id);
const page = el("page"), accept = el("accept");
const pages = new Set("beranda keamanan sigap profil notifikasi komunitas kebersihan fasilitas lapor pesan admin tamu".split(" ").map(p => "/" + p + ".html"));
let user, waiting = [], problem = "", busy = false, stopped = false;
let timer, pending = false, again = false, revision = 0, signature;
const alarm = createAlarm(render);
let failures = 0, retryAt = 0, snapshot = null;
function publish(rows) {
    snapshot = rows;
    try {
        page.contentWindow.dispatchEvent(new page.contentWindow.Event("cx:sigap-sync"));
    } catch {}
}
window.cxStaffFeed = {
    read(id) {
        return !stopped && id && id === user?.id && snapshot ? structuredClone(snapshot) : null;
    },
    refresh
};

function render() {
    if (stopped) return;
    const first = waiting[0];
    el("notice").hidden = !first && !problem;
    el("summary").textContent = first
        ? waiting.length + " SIGAP menunggu respons · " + (first.contact_name || "Warga")
        : "";
    el("info").textContent = problem || (first && !alarm.ready()
        ? "Klik di halaman ini untuk mengizinkan suara peringatan." : "");
    el("detail").hidden = !first;
    accept.hidden = !first;
    accept.disabled = busy;
    accept.textContent = busy ? "Menerima…" : "Terima";
    if (first) accept.setAttribute("aria-label", "Terima laporan " + (first.contact_name || "warga"));
}
function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    snapshot = null;
    alarm.close();
}
function leave(path = "/index.html") {
    stop();
    location.replace(path);
}
function gestures(doc) {
    for (const event of ["pointerdown", "click", "keydown", "touchend"]) {
        doc.addEventListener(event, alarm.unlock, { capture: true, passive: true });
    }
}
function syncPath() {
    if (stopped) return;
    try {
        const loc = page.contentWindow.location;
        if (loc.href === "about:blank") return;
        if (!pages.has(loc.pathname)) {
            if (loc.pathname === "/index.html" || loc.pathname === "/daftar.html") return leave(loc.href);
            return;
        }
        history.replaceState(null, "", loc.pathname + loc.search + loc.hash);
        document.title = page.contentDocument.title || "COMPLEX";
    } catch { leave(); }
}
page.addEventListener("load", () => {
    syncPath();
    if (stopped || !page.contentDocument) return;
    gestures(page.contentDocument);
    page.contentWindow.addEventListener("hashchange", syncPath);
});
window.addEventListener("message", e => {
    if (e.origin !== location.origin || e.source !== page.contentWindow ||
        e.data?.type !== "cx-staff-ready" || !user) return;
    if (e.data.id && user.id !== e.data.id) return leave();
    syncPath();
});
window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
gestures(document);

async function identity() {
    const r = await fetch("/auth/me", {cache:"no-store", credentials:"same-origin",
        headers:{Accept:"application/json"}, signal:AbortSignal.timeout(6500)});
    if (!r.ok) throw Object.assign(new Error(), {status:r.status, retryMs:retryDelay(r)});
    return r.json();
}
async function refresh() {
    if (stopped) return;
    if (retryAt > Date.now()) {
        clearTimeout(timer);
        timer = setTimeout(refresh, retryAt - Date.now());
        return;
    }
    if (pending) { again = true; return; }
    clearTimeout(timer);
    pending = true;
    const version = revision;
    try {
        if (!user) {
            const current = await identity();
            if (stopped) return;
            if (!current.id || !["security","admin"].includes(current.role)) return leave();
            user = current;
            alarm.unlock();
            page.src = target.href;
        }
        const rows = await getAlerts("open", user);
        if (stopped || version !== revision) return;
        failures = 0;
        retryAt = 0;
        publish(rows);
        waiting = rows.filter(row => row.status_raw === "terkirim");
        problem = "";
        alarm.update(waiting);
        const key = JSON.stringify(rows.map(row => [row.id, row.status_raw]));
        const changed = signature !== undefined && signature !== key;
        signature = key;
        if (changed) {
            try { page.contentWindow.ComplexNotifications?.refresh?.(); } catch {}
        }
    } catch (err) {
        if (stopped || version !== revision) return;
        if ([401,403].includes(err.status)) return leave();
        failures++;
        const limited = err.status === 429;
        const delay = Math.max(err.retryMs || 0,
            limited ? 10000 : Math.min(20000, 1500 * 2 ** Math.min(4, failures - 1)));
        retryAt = Date.now() + delay;
        console.warn("SIGAP", err.status || err.name, err.message, "retry ms", delay);
        // A failed read is not evidence that the queue was cleared.
        const stale = snapshot ? " Data terakhir ditampilkan." : "";
        problem = limited
            ? "Batas permintaan tercapai. Mencoba lagi dalam " + Math.ceil(delay / 1000) + " detik." + stale
            : "Pembaruan SIGAP tertunda. Mencoba kembali." + stale;
    } finally {
        pending = false;
        if (!stopped) {
            render();
            const delay = Math.max(0, retryAt - Date.now());
            timer = setTimeout(refresh, delay || (again ? 0 : 4000));
            again = false;
        }
    }
}

accept.onclick = async () => {
    const row = waiting[0];
    if (busy || !row || stopped) return;
    busy = true;
    render();
    try {
        await api("/sigap/" + encodeURIComponent(row.id), {
            method: "PATCH", body: {status:"diterima"}, csrf:true
        });
        revision++;
        if (snapshot) publish(snapshot.map(item =>
            item.id === row.id && item.status_raw === "terkirim"
                ? {...item, status_raw: "diterima", status: "Diterima"} : item));
        waiting = waiting.filter(other => other.id !== row.id);
        alarm.update(waiting);
        problem = "";
        refresh();
    } catch (err) {
        if (err.status === 401) return leave();
        if (err.status === 429) {
            problem = "Batas permintaan tercapai. Laporan belum diterima. Coba lagi setelah pembaruan.";
            retryAt = Date.now() + 10000;
            refresh();
            return;
        }
        problem = err.status === 404 ? "Status sudah berubah. Memperbarui daftar…" :
            "Laporan belum diterima. Periksa daftar SIGAP.";
    } finally {
        busy = false;
        render();
    }
};
let target;
try { target = new URL(decodeURIComponent(location.hash.slice(1)), location.origin); } catch {}
if (window !== window.top || !target || target.origin !== location.origin || !pages.has(target.pathname)) {
    leave();
} else {
    window.addEventListener("online", refresh);
    refresh();
}
