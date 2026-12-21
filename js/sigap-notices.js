import { getAlerts, watchAlerts } from "./sigap-live.js";
import { api } from "./api.js";

const style = document.createElement("link");
style.rel = "stylesheet";
style.href = new URL("../css/sigap-notices.css", import.meta.url).href;
document.head.append(style);

function badge(value) {
    const count = Number(value);
    if (!Number.isSafeInteger(count) || count < 0) return;
    const bell = document.getElementById("btnNotif") ||
        document.querySelector('header a[href$="notifikasi.html"]');
    if (!bell) return;
    let dot = bell.querySelector(".notif-dot");
    if (!dot) {
        dot = document.createElement("span");
        dot.className = "notif-dot";
        bell.append(dot);
    }
    if (getComputedStyle(bell).position === "static") bell.style.position = "relative";
    dot.classList.add("cx-unread");
    dot.setAttribute("aria-hidden", "true");
    dot.textContent = count > 99 ? "99+" : String(count);
    dot.style.display = count ? "block" : "none";
    bell.title = count ? count + " notifikasi belum dibaca" : "Notifikasi";
    bell.setAttribute("aria-label", bell.title);
}

let busy = false;
let queued = false;
async function refreshBell() {
    if (document.hidden) return;
    if (busy) {
        queued = true;
        return;
    }
    busy = true;
    try {
        const feed = window.ComplexNotifications;
        if (feed?.refresh && feed.getUnreadCount) {
            await feed.refresh();
            badge(feed.getUnreadCount());
        } else {
            badge((await api("/notifications")).unread);
        }
    } catch {
        // Keep the last known count until the next successful refresh.
    } finally {
        busy = false;
        if (queued) {
            queued = false;
            refreshBell();
        }
    }
}
window.addEventListener("cx:notifications-changed", () =>
    badge(window.ComplexNotifications?.getUnreadCount?.()));
document.addEventListener("visibilitychange", refreshBell);
window.setInterval(refreshBell, 15000);

let lastStatus;
export function residentNotice(row) {
    const key = JSON.stringify([row?.id, row?.status_raw]);
    if (key === lastStatus) return;
    lastStatus = key;
    refreshBell();
}

const repeatMs = 15000;
let dispose;
export function clearNotices() {
    dispose?.();
    dispose = undefined;
}

export function mountNotices(anchor, user) {
    clearNotices();
    const key = "cx:sigap:sound:" + (user.id || user.role);
    const bar = document.createElement("div");
    bar.className = "cx-alert-bar";
    const banner = document.createElement("a");
    banner.href = "sigap.html";
    banner.hidden = true;
    banner.setAttribute("aria-live", "polite");
    const toggle = document.createElement("button");
    const test = document.createElement("button");
    toggle.type = test.type = "button";
    const note = document.createElement("span");
    note.setAttribute("role", "status");
    note.className = "cx-alarm-note";
    bar.append(banner, test, toggle, note);
    anchor.before(bar);

    let audio, voice, speechTimer, endTimer, retireTimer;
    let tones = [];
    let enabled = false, preview = false, closed = false;
    let previous = new Set(), lastSound = -Infinity, lastGood = -Infinity;
    let signature, connected = false;
    const synth = window.speechSynthesis;
    const Context = window.AudioContext || window.webkitAudioContext;
    function labels() {
        toggle.textContent = enabled ? "Matikan suara SIGAP" : "Aktifkan suara SIGAP";
        toggle.setAttribute("aria-pressed", String(enabled));
        test.textContent = preview ? "Hentikan tes" : "Tes alarm";
        test.disabled = !preview && enabled && previous.size > 0;
    }
    function stop() {
        clearTimeout(speechTimer);
        clearTimeout(endTimer);
        for (const tone of tones) {
            try { tone.stop(); } catch {}
        }
        tones = [];
        if (voice) {
            voice.onend = voice.onerror = null;
            voice = null;
            synth.cancel();
        }
        preview = false;
        note.textContent = "";
        labels();
    }
    function announce(demo) {
        if (document.hidden || closed) return stop();
        const fallback = () => {
            voice = null;
            preview = false;
            labels();
            note.textContent = "Suara bahasa Indonesia tidak tersedia. Alarm nada tetap berfungsi.";
        };
        try {
            const voices = synth.getVoices();
            const local = voices.filter(v => /^id([-_]|$)/i.test(v.lang));
            if (voices.length && !local.length) return fallback();
            const message = demo
                ? "Ini tes alarm SIGAP. Tidak ada laporan yang dikirim."
                : "Perhatian, terdapat laporan darurat dari warga. Segera periksa SIGAP.";
            voice = new SpeechSynthesisUtterance(message);
            voice.lang = "id-ID";
            const preferred = local.find(v => /gadis|indah|female|perempuan/i.test(v.name)) || local[0];
            if (preferred) voice.voice = preferred;
            voice.onend = () => { voice = null; stop(); };
            voice.onerror = fallback;
            synth.speak(voice);
        } catch { fallback(); }
    }
    function play(demo) {
        stop();
        if (closed || document.hidden || audio?.state !== "running") return;
        preview = demo;
        if (!demo) lastSound = performance.now();
        note.textContent = demo ? "Tes lokal • Tanpa mengirim laporan" : "Alarm SIGAP aktif";
        labels();
        const start = audio.currentTime + 0.02;
        for (let i = 0; i < 6; i++) {
            const t = start + i * 0.5;
            const tone = audio.createOscillator();
            const gain = audio.createGain();
            tone.frequency.value = i % 2 ? 660 : 880;
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.12, t + 0.03);
            gain.gain.setValueAtTime(0.12, t + 0.41);
            gain.gain.linearRampToValueAtTime(0, t + 0.48);
            tone.connect(gain);
            gain.connect(audio.destination);
            tone.start(t);
            tone.stop(t + 0.49);
            tones.push(tone);
        }
        speechTimer = setTimeout(() => announce(demo), 3100);
        endTimer = setTimeout(stop, 12500);
    }
    function check(fresh = false) {
        if (!enabled || !connected || !previous.size || document.hidden) return;
        if (fresh || performance.now() - lastSound >= repeatMs - 100) play(false);
    }
    async function activate(demo, automatic = false) {
        if (demo && preview) return stop();
        if (!demo && enabled) {
            enabled = false;
            try { sessionStorage.removeItem(key); } catch {}
            return stop();
        }
        test.disabled = toggle.disabled = true;
        try {
            audio ??= new Context();
            if (automatic) {
                await Promise.race([audio.resume(), new Promise(resolve => setTimeout(resolve, 700))]);
            } else await audio.resume();
            if (closed) return;
            if (audio.state !== "running") throw new Error();
            if (demo) {
                if (!enabled || !previous.size) play(true);
            } else {
                enabled = true;
                try { sessionStorage.setItem(key, "1"); } catch {}
                stop();
                if (performance.now() - lastGood < 5000) check(true);
            }
        } catch {
            note.textContent = "Klik Aktifkan suara SIGAP atau periksa izin audio di browser.";
        } finally {
            toggle.disabled = false;
            labels();
        }
    }
    toggle.onclick = () => activate(false);
    test.onclick = () => activate(true);
    labels();
    try { if (sessionStorage.getItem(key) === "1") activate(false, true); } catch {}
    const pause = () => {
        if (document.hidden) {
            clearTimeout(retireTimer);
            lastSound = -Infinity;
            connected = false;
            stop();
        }
    };
    document.addEventListener("visibilitychange", pause);
    dispose = () => {
        closed = true;
        clearTimeout(retireTimer);
        document.removeEventListener("visibilitychange", pause);
        stop();
        audio?.close().catch(() => {});
        bar.remove();
        update = null;
    };
    update = rows => {
        clearTimeout(retireTimer);
        if (!rows) {
            connected = false;
            stop();
            banner.hidden = false;
            banner.textContent = "Pembaruan terputus. Periksa daftar SIGAP";
            return;
        }
        lastGood = performance.now();
        connected = true;
        const waiting = rows.filter(row => row.status_raw === "terkirim");
        const fresh = waiting.some(row => !previous.has(row.id));
        if (!waiting.length && previous.size && !preview) stop();
        previous = new Set(waiting.map(row => row.id));
        const text = waiting.length ? waiting.length + " SIGAP menunggu respons · " +
            (waiting[0].contact_name || "Warga") + " · Lihat laporan →" : "";
        banner.hidden = !text;
        if (banner.textContent !== text) banner.textContent = text;
        const next = JSON.stringify(rows.map(row => [row.id, row.status_raw]));
        if (next !== signature) refreshBell();
        signature = next;
        labels();
        if (enabled && audio?.state !== "running" && !document.hidden) {
            enabled = false;
            stop();
            note.textContent = "Aktifkan kembali suara SIGAP.";
        }
        check(fresh);
        retireTimer = setTimeout(() => updateNotices(null), 14000);
    };
}

let update;
export function updateNotices(rows) {
    try { update?.(rows); } catch { console.warn("Periksa alarm SIGAP."); }
}

export function watchStaffPage(profile, main) {
    if (!main || !["admin", "security"].includes(profile.role)) return;
    try {
        if (sessionStorage.getItem("cx:sigap:sound:" + (profile.id || profile.role)) !== "1") return;
    } catch { return; }
    const anchor = document.createElement("div");
    main.prepend(anchor);
    mountNotices(anchor, profile);
    anchor.remove();
    let pending = false;
    async function refresh() {
        if (pending || document.hidden) return;
        pending = true;
        try { updateNotices(await getAlerts("open")); }
        catch { updateNotices(null); }
        finally { pending = false; }
    }
    const off = watchAlerts(refresh, 3000);
    refresh();
    window.addEventListener("pagehide", () => { off(); clearNotices(); }, {once:true});
}
