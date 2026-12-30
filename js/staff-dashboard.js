import { mountNotices, updateNotices, clearNotices } from "./sigap-notices.js";
import { getAlerts, watchAlerts } from "./sigap-live.js";

import { api } from "./api.js";
import { goToLogin } from "./logout.js";

let currentUser = null;
let timer = null;
let loading = false;
let records = [];
let filter = "all";
let revision = 0;

const $ = id => document.getElementById(id);

const icons = {
    alert: '<path d="M12 3 2 21h20zM12 9v5M12 17v1"/>',
    report: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h4"/>',
    cleaning: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    facility: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/>',
    guests: '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M17 13a5 5 0 0 1 4 5v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};

function element(tag, className, text) {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;

    return node;
}

function icon(name) {
    const node = element("span", "cx-staff-icon");

    node.setAttribute("aria-hidden", "true");

    node.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.7" ' +
        'stroke-linecap="round" stroke-linejoin="round">' +
        icons[name] + '</svg>';

    return node;
}

function normalize(value) {
    return String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_");
}

function statusOf(row) {
    const value = normalize(row.status_raw ?? row.status);

    return {
        baru: "dikirim",
        ditangani: "diproses"
    }[value] || value;
}

function categoryOf(row) {
    return normalize(row.category_raw ?? row.category);
}

function formatDate(value) {
    if (!value) return "Waktu tidak tersedia";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Waktu tidak tersedia";
    }

    return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
        timeZone: "Asia/Jakarta"
    }).format(date) + " WIB";
}

const labels = {
    dikirim: "Baru",
    diproses: "Ditangani",
    terkirim: "Menunggu respons",
    diterima: "Diterima",
    menuju_lokasi: "Menuju lokasi"
};

function readRows(data, keys) {
    if (Array.isArray(data)) return data;

    for (const key of keys) {
        if (Array.isArray(data?.[key])) {
            return data[key];
        }
    }

    throw new Error("Format data API tidak dikenali.");
}

function metric(title, value, description, symbol, tone, href) {
    const card = element("a", "cx-staff-metric " + tone);

    card.href = href;

    card.append(icon(symbol));

    const info = element("div", "cx-metric-info");

    info.append(
        element("h3", "", title),
        element("strong", "cx-metric-value", String(value)),
        element("p", "", description)
    );

    card.append(info);

    return card;
}

function createDashboard(user) {
    const panel = element("section", "cx-staff-dashboard");

    panel.id = "staffDashboard";

    // Markup statis. Data pengguna selalu memakai textContent.
    panel.innerHTML = `
        <section class="cx-staff-hero">
            <div>
                <span>OPERASIONAL COMPLEX</span>
                <h1 id="staffGreeting"></h1>
                <p id="staffDescription"></p>
            </div>

            <a id="staffMainAction"
               class="cx-staff-hero-action"></a>
        </section>

        <div id="staffMetrics" class="cx-staff-metrics"></div>

        <section class="cx-staff-priority">
            <div class="cx-staff-section-heading">
                <div>
                    <h2>Tindak Lanjut Prioritas</h2>
                    <p>Laporan dan permintaan bantuan yang masih aktif.</p>
                </div>

                <button type="button" id="staffRefresh">
                    Perbarui data
                </button>
            </div>

            <div id="staffFilters" class="cx-staff-filters">
                <button type="button" data-filter="all">Semua aktif</button>
                <button type="button" data-filter="new">Belum ditangani</button>
                <button type="button" data-filter="progress">Dalam proses</button>
                <button type="button" data-filter="sigap">SIGAP</button>
            </div>

            <p id="staffFeedback" role="status"></p>

            <div id="staffReports"></div>

            <p id="staffUpdated"></p>
        </section>

        <div id="staffActions" class="cx-staff-actions"></div>
    `;

    $("homeContent").prepend(panel);
    mountNotices($("staffMetrics"), user);

    $("staffGreeting").textContent =
        "Halo, " + (user.full_name || "Petugas CompleX");

    $("staffDescription").textContent =
        user.role === "admin"
            ? "Pantau laporan dan operasional lingkungan perumahan."
            : "Pantau keamanan, permintaan darurat, dan tugas Anda.";

    const action = $("staffMainAction");

    action.href = user.role === "admin"
        ? "admin.html"
        : "keamanan.html";

    action.textContent = user.role === "admin"
        ? "Kelola akun"
        : "Buka Keamanan";

    $("staffRefresh").onclick = () => {
        if (window.parent.cxStaffFeed) window.parent.cxStaffFeed.refresh();
        else refreshAlerts();
        refresh();
    };

    $("staffFilters").addEventListener("click", event => {
        const button = event.target.closest("[data-filter]");

        if (!button) return;

        filter = button.dataset.filter;

        renderList();
    });

    const actions = user.role === "admin" ? [
        ["Kelola laporan", "lapor.html"],
        ["Atur petugas", "keamanan.html"],
        ["Operasional kompleks", "admin.html#adminOperationsHeading"]
    ] : [
        ["Laporan keamanan", "keamanan.html#laporan"],
        ["Tangani SIGAP", "sigap.html"],
        ["Absensi Saya", "keamanan.html"]
    ];

    for (const [label, href] of actions) {
        const link = element("a", "", label + " →");
        link.href = href;

        $("staffActions").append(link);
    }

    renderList();
}

function renderList() {
    const list = $("staffReports");

    if (!list) return;

    list.replaceChildren();

    const visible = records.filter(row => {
        if (filter === "new") return row.isNew;
        if (filter === "progress") return !row.isNew;
        if (filter === "sigap") return row.isSigap;
        return true;
    });

    for (const button of $("staffFilters")
        .querySelectorAll("[data-filter]")) {

        const selected = button.dataset.filter === filter;

        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
    }

    if (!visible.length) {
        list.append(element(
            "p",
            "cx-staff-empty",
            "Tidak ada laporan yang ditampilkan pada filter ini."
        ));

        return;
    }

    for (const row of visible.slice(0, 12)) {
        const item = element("a", "cx-staff-report");

        item.href = row.href;

        if (row.isSigap) item.classList.add("is-emergency");

        const info = element("div", "cx-staff-report-info");

        const category = element(
            "span", "cx-staff-category", row.category
        );

        const title = element("strong", "", row.title);

        const location = element(
            "p", "", row.location || "Lokasi tidak tersedia"
        );

        info.append(category, title, location);

        const time = element(
            "span", "cx-staff-time", formatDate(row.createdAt)
        );

        const state = element(
            "span",
            "cx-staff-state " + (row.isNew ? "is-new" : "is-progress"),
            labels[row.status] || row.status
        );

        item.append(
            icon(row.isSigap ? "alert" : "report"),
            info,
            time,
            state,
            element("span", "cx-staff-arrow", "›")
        );

        list.append(item);
    }

    if (visible.length > 12) {
        list.append(element(
            "p", "cx-staff-more",
            "Menampilkan 12 dari " + visible.length +
            " laporan yang dimuat. Buka modul terkait untuk melihat lainnya."
        ));
    }
}

function reportRecord(row, role) {
    const status = statusOf(row);

    return {
        isSigap: false,
        isNew: status === "dikirim",
        status,
        category: String(row.category ?? "Laporan"),
        title: row.title || "Laporan warga",
        location: [
            row.location,
            row.block ?? row.block_name
        ].filter(Boolean).join(" · "),
        createdAt: row.created_at,
        href: role === "admin"
            ? "lapor.html"
            : "keamanan.html#laporan"
    };
}

function sigapRecord(row) {
    const status = statusOf(row);

    return {
        isSigap: true,
        isNew: status === "terkirim",
        status,
        category: "SIGAP",
        title: "Bantuan darurat — " +
            (row.contact_name || "Warga"),
        location: [
            row.block,
            row.house_number ? "No. " + row.house_number : ""
        ].filter(Boolean).join(" · "),
        createdAt: row.created_at,
        href: "sigap.html"
    };
}

let activeAlerts = [];
let alertState = "loading";
let stopWatching = null;
let pendingVersion = null;

function alertMetric() {
    const counts = {};
    for (const row of activeAlerts) {
        const status = statusOf(row);
        counts[status] = (counts[status] || 0) + 1;
    }
    const detail = ["terkirim", "diterima", "menuju_lokasi"]
        .filter(status => counts[status])
        .map(status => counts[status] + " " + labels[status].toLowerCase())
        .join(" · ");
    const card = metric("SIGAP Aktif", alertState === "ready" ? activeAlerts.length : "—",
        alertState === "error" ? "Pembaruan gagal. Periksa daftar SIGAP." :
        alertState === "loading" ? "Memuat…" : detail || "Tidak ada laporan aktif",
        "alert", "red", "sigap.html");
    card.id = "cxAlertMetric";
    return card;
}

async function refreshAlerts() {
    if (!currentUser || pendingVersion === revision || !$("staffDashboard")) return;
    const version = revision;
    pendingVersion = version;
    try {
        const feed = window.parent.cxStaffFeed;
        const rows = feed ? feed.read(currentUser.id) : await getAlerts("open");
        if (!rows) return;
        if (version !== revision) return;
        const next = rows.filter(row =>
            ["terkirim", "diterima", "menuju_lokasi"].includes(statusOf(row)));
        updateNotices(next);
        if (alertState === "ready" && JSON.stringify(next) === JSON.stringify(activeAlerts)) return;
        activeAlerts = next;
        alertState = "ready";
    } catch (error) {
        if (version !== revision) return;
        if (error.status === 401) return goToLogin();
        alertState = "error";
        updateNotices(null);
    } finally {
        if (pendingVersion === version) pendingVersion = null;
    }
    const old = $("cxAlertMetric");
    if (old) old.replaceWith(alertMetric());
    else $("staffMetrics").prepend(alertMetric());
    records = [...activeAlerts.map(sigapRecord), ...records.filter(row => !row.isSigap)];
    renderList();
}

async function refresh() {
    if (loading || !currentUser || !$("staffDashboard")) return;

    loading = true;

    const version = revision;
    const role = currentUser.role;
    const errors = [];

    $("staffRefresh").disabled = true;
    $("staffFeedback").textContent = "Memperbarui ringkasan...";

    async function request(path, keys, label) {
        try {
            return readRows(await api(path), keys);
        } catch (error) {
            if (error.status === 401) goToLogin();

            errors.push(label + ": " + error.message);

            return null;
        }
    }

    try {
        const [reports, guests, attendance] =
            await Promise.all([
                request(
                    role === "admin"
                        ? "/reports?limit=100"
                        : "/security/reports?limit=100",
                    ["items", "reports"],
                    "Laporan"
                ),

                role === "security"
                    ? request(
                        "/security/guests",
                        ["items", "guests"],
                        "Data tamu"
                    )
                    : Promise.resolve(null),

                role === "security"
                    ? request(
                        "/security/attendance",
                        ["items", "attendance"],
                        "Absensi"
                    )
                    : Promise.resolve(null)
            ]);

        if (version !== revision) return;

        const newReports = reports?.filter(
            row => statusOf(row) === "dikirim"
        );

        const activeReports = (reports || []).filter(
            row => ["dikirim", "diproses"].includes(statusOf(row))
        );

        const metrics = $("staffMetrics");
        metrics.replaceChildren(alertMetric());

        if (role === "admin") {
            metrics.append(
                metric(
                    "Laporan Baru",
                    newReports?.length ?? "—",
                    "Belum ditangani pengurus",
                    "report", "blue", "lapor.html"
                ),

                metric(
                    "Kebersihan",
                    newReports?.filter(
                        row => categoryOf(row) === "kebersihan"
                    ).length ?? "—",
                    "Laporan baru terkait kebersihan",
                    "cleaning", "green", "kebersihan.html"
                ),

                metric(
                    "Fasilitas",
                    newReports?.filter(
                        row => categoryOf(row) === "fasilitas"
                    ).length ?? "—",
                    "Laporan baru terkait fasilitas",
                    "facility", "purple", "fasilitas.html"
                )
            );
        } else {
            let duty = "—";
            let dutyDetail = "Periksa status absensi";

            if (attendance !== null) {
                const latest = [...attendance].sort(
                    (a, b) => new Date(b.check_in_at) -
                              new Date(a.check_in_at)
                )[0];

                if (!latest) {
                    duty = "Belum absen";
                    dutyDetail = "Belum ada riwayat kehadiran";
                } else if ([true, 1, "1", "t", "true"]
                    .includes(latest.on_duty)) {

                    duty = "Bertugas";
                    dutyDetail = formatDate(latest.check_in_at);

                } else if (latest.check_out_at) {
                    duty = "Selesai";
                    dutyDetail = "Absensi terakhir telah ditutup";
                }
            }

            metrics.append(
                metric(
                    "Laporan Keamanan Baru",
                    newReports?.length ?? "—",
                    "Menunggu tindak lanjut",
                    "shield", "blue", "keamanan.html#laporan"
                ),

                metric(
                    "Tamu Aktif",
                    guests?.length ?? "—",
                    "Kunjungan yang masih aktif",
                    "guests", "purple", "keamanan.html?buku=1&filter=aktif"
                ),

                metric(
                    "Status Absensi",
                    duty,
                    dutyDetail,
                    "clock", "green", "keamanan.html"
                )
            );
        }

        records = [
            ...activeAlerts.map(sigapRecord),
            ...activeReports.map(row => reportRecord(row, role))
        ];

        records.sort((a, b) =>
            Number(b.isSigap) - Number(a.isSigap) ||
            Number(b.isNew) - Number(a.isNew) ||
            new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        );

        renderList();

        const unknownStatuses = (reports || []).filter(row =>
            !["dikirim", "diproses", "selesai", "ditolak"]
                .includes(statusOf(row))
        ).length;

        if (unknownStatuses) {
            errors.push(
                unknownStatuses +
                " laporan memiliki status yang belum dikenali dashboard"
            );
        }

        $("staffFeedback").textContent = errors.length
            ? "Ringkasan belum lengkap. " + errors.join(" · ")
            : "SIGAP ditampilkan paling atas.";

        $("staffUpdated").textContent =
            "Pembaruan: " + formatDate(new Date()) +
            " · Ringkasan berdasarkan data API yang dimuat.";

    } finally {
        loading = false;

        if ($("staffRefresh")) {
            $("staffRefresh").disabled = false;
        }
    }
}

export function initStaffDashboard(user) {
    const isStaff = ["admin", "security"].includes(user.role);

    $("homeContent").classList.toggle("cx-staff-home", isStaff);

    if (!isStaff) {
        clearNotices();
        stopWatching?.();
        stopWatching = null;
        currentUser = null;
        revision++;

        $("staffDashboard")?.remove();

        if (timer !== null) {
            clearInterval(timer);
            timer = null;
        }

        return;
    }

    const changed = !currentUser ||
        currentUser.id !== user.id ||
        currentUser.role !== user.role;

    currentUser = user;

    if (changed || !$("staffDashboard")) {
        revision++;
        activeAlerts = [];
        alertState = "loading";
        records = [];
        filter = "all";

        $("staffDashboard")?.remove();

        createDashboard(user);
    }

    // The top-level staff page redirects to the shell; avoid starting a second poll.
    if (window === window.top) return;
    if (!stopWatching && window.parent.cxStaffFeed) {
        window.addEventListener("cx:sigap-sync", refreshAlerts);
        stopWatching = () => window.removeEventListener("cx:sigap-sync", refreshAlerts);
    }
    refreshAlerts();
    if (!stopWatching) stopWatching = watchAlerts(refreshAlerts, 4000);
    refresh();

    if (timer === null) {
        timer = setInterval(() => {
            if (!document.hidden) refresh();
        }, 30000);
    }
}
