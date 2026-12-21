import { residentNotice } from "./sigap-notices.js";
import { getAlerts, watchAlerts } from "./sigap-live.js";
import { api } from "./api.js";
import { goToLogin } from "./logout.js";

const $ = id => document.getElementById(id);

const activeStatuses = [
    "terkirim",
    "diterima",
    "menuju_lokasi"
];

const statusLabels = {
    terkirim: "Menunggu konfirmasi petugas",
    diterima: "Permintaan telah diterima",
    menuju_lokasi: "Petugas menuju lokasi",
    selesai: "Penanganan selesai",
    dibatalkan: "Permintaan dibatalkan"
};

let role = null;
let sending = false;
let loading = false;
let active = false;
let uncertain = false;
let revision = 0;
let timer = null;


function syncButton() {
    const button = $("homeSigapOpen");

    $("homeSigapResident").classList.toggle(
        "cx-sigap-active", active
    );

    button.textContent = "SIGAP";

    button.disabled =
        sending || active || uncertain;

    const description = active
        ? "Permintaan bantuan masih aktif"
        : uncertain
            ? "Memeriksa status pengiriman"
            : sending
                ? "Mengirim permintaan bantuan"
                : "Minta bantuan darurat";

    button.setAttribute("aria-label", description);
    if (active) button.setAttribute("aria-label", "SIGAP: " + $("homeSigapState").textContent);
    button.title = active ? $("homeSigapState").textContent : description;
}

function renderMine(alerts) {
    const current = alerts.find(
        item => activeStatuses.includes(item.status_raw)
    );

    active = Boolean(current);

    const latest = current || alerts[0];
    residentNotice(latest);

    const text = latest
        ? statusLabels[latest.status_raw] || "Status tersedia"
        : "Tidak ada permintaan darurat aktif.";

    showStatus(text, active || Boolean(latest));
    syncButton();
}

function showStatus(text, visible) {
    const state = $("homeSigapState");
    state.setAttribute("role", "status");
    if (state.textContent !== text) state.textContent = text;
    const button = $("homeSigapOpen");
    if (visible && (state.offsetWidth < 5 || state.offsetHeight < 5 || getComputedStyle(state).visibility === "hidden" || getComputedStyle(state).opacity === "0") && button) {
        // Some compact layouts hide the original description.
        let note = $("cxResidentSigapNotice");
        if (!note) {
            note = document.createElement("p");
            note.id = "cxResidentSigapNotice";
            note.setAttribute("role", "status");
            $("homeSigapResident").after(note);
        }
        if (note.textContent !== text) note.textContent = text;
    } else {
        $("cxResidentSigapNotice")?.remove();
    }
}

function renderAdmin(alerts) {
    const panel = $("homeSigapAdmin");
    const list = $("homeSigapAdminList");

    list.replaceChildren();
    panel.classList.toggle("has-alerts", alerts.length > 0);

    $("homeSigapAdminStatus").textContent = alerts.length
        ? alerts.length + " peringatan aktif dimuat"
        : "Tidak ada peringatan darurat aktif.";

    for (const alert of alerts.slice(0, 3)) {
        const card = document.createElement("article");
        card.className = "home-sigap-record";

        const name = document.createElement("strong");
        name.textContent = alert.contact_name || "Warga";

        const location = document.createElement("span");
        location.textContent = [
            alert.block,
            alert.house_number
                ? "No. " + alert.house_number
                : ""
        ].filter(Boolean).join(" · ") || "Alamat tidak tersedia";

        const state = document.createElement("p");
        state.textContent =
            statusLabels[alert.status_raw] || "Periksa detail";

        card.append(name, location, state);
        list.append(card);
    }
}

async function refreshSigap() {
    if (loading || sending ||
        !["warga", "admin"].includes(role)) return;

    loading = true;

    const currentRole = role;
    const currentRevision = revision;

    try {
        const alerts = await getAlerts(currentRole === "admin" ? "open" : "mine");

        if (currentRevision !== revision ||
            currentRole !== role) return;

        if (currentRole === "admin") {
            renderAdmin(alerts);
        } else {
            renderMine(alerts);

            if (uncertain) {
                uncertain = false;

                $("homeSigapFeedback").textContent = active
                    ? "Permintaan aktif ditemukan pada sistem."
                    : "Belum ditemukan permintaan aktif. Anda dapat mencoba lagi.";

                syncButton();
            }
        }

    } catch (error) {
        if (currentRevision !== revision ||
            currentRole !== role) return;

        if (error.status === 401) {
            goToLogin();
            return;
        }

        if (currentRole === "admin") {
            $("homeSigapAdminStatus").textContent =
                "Gagal memperbarui peringatan. Data mungkin tidak terbaru.";
        } else {
            showStatus("Status belum dapat diperbarui. Hubungi petugas jika diperlukan.", true);
        }
    } finally {
        loading = false;
    }
}

async function sendSigap() {
    if (role !== "warga" || sending ||
        active || uncertain) return;

    sending = true;
    revision++;

    $("homeSigapConfirm").disabled = true;
    $("homeSigapCancel").disabled = true;
    $("homeSigapDialogStatus").textContent =
        "Mengirim permintaan bantuan...";

    syncButton();

    try {
        const result = await api("/sigap", {
            method: "POST",
            body: {},
            csrf: true
        });

        if (!result.ok || !result.alert) {
            throw new Error("Pengiriman belum terkonfirmasi.");
        }

        renderMine([result.alert]);

        $("homeSigapFeedback").textContent =
            "Permintaan bantuan telah tercatat pada sistem.";

    } catch (error) {
        if (error.status === 401) {
            goToLogin();
        }

        uncertain = true;

        $("homeSigapFeedback").textContent =
            "Pengiriman belum terkonfirmasi. Memeriksa status. " +
            error.message;

    } finally {
        sending = false;

        $("homeSigapConfirm").disabled = false;
        $("homeSigapCancel").disabled = false;

        $("homeSigapDialog").close();

        syncButton();
        refreshSigap();
    }
}

export function initHomeSigap(userRole) {
    if (role !== userRole) {
        role = userRole;
        revision++;
        active = false;
        uncertain = false;

        $("homeSigapFeedback").textContent = "";
        $("homeSigapAdminList").replaceChildren();
    }

    $("homeSigapResident").hidden = role !== "warga";
    $("homeSigapAdmin").hidden = role !== "admin";

    const dialog = $("homeSigapDialog");

    $("homeSigapOpen").onclick = () => {
        if (role !== "warga" ||
            sending || active || uncertain) return;

        $("homeSigapDialogStatus").textContent = "";
        dialog.showModal();
    };

    $("homeSigapCancel").onclick = () => {
        if (!sending) dialog.close();
    };

    $("homeSigapConfirm").onclick = sendSigap;

    dialog.oncancel = event => {
        if (sending) event.preventDefault();
    };

    syncButton();
    refreshSigap();

    if (timer === null) {
        timer = watchAlerts(refreshSigap, 5000);
    }
}
