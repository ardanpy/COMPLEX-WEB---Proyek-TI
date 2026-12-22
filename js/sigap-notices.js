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
window.setInterval(refreshBell, 45000);

let lastStatus;
export function residentNotice(row) {
    const key = JSON.stringify([row?.id, row?.status_raw]);
    if (key === lastStatus) return;
    lastStatus = key;
    refreshBell();
}

// Staff pages share one top-level document for audio and the emergency banner.
function join(user) {
    if (!["admin", "security"].includes(user?.role)) return;
    if (window !== window.top) {
        if (window.parent === window.top) {
            window.parent.postMessage({ type: "cx-staff-ready", id: user.id }, location.origin);
        }
        return;
    }
    const path = location.pathname + location.search + location.hash;
    location.replace("/js/sigap-shell.html#" + encodeURIComponent(path));
}
export function mountNotices(anchor, user) { join(user); }
export function watchStaffPage(profile) { join(profile); }
export function clearNotices() {}
let signature;
export function updateNotices(rows) {
    if (!rows) return;
    const next = JSON.stringify(rows.map(row => [row.id, row.status_raw]));
    if (!window.parent.cxStaffFeed && signature !== next) refreshBell();
    signature = next;
}
