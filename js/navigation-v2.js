
import { api } from "./api.js";

const icons = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    home: '<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>',
    shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/>',
    report: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>',
    alert: '<path d="M12 3 2 21h20zM12 9v5M12 17v1"/>',
    wallet: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M16 12h5M16 12h.01"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>'
};

function icon(name) {
    const el = document.createElement("span");

    el.setAttribute("aria-hidden", "true");

    el.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" ' +
        'stroke-linecap="round" stroke-linejoin="round">' +
        icons[name] + '</svg>';

    return el;
}

function start(role) {
    if (document.body.classList.contains("cx-shell")) return;

    const sidebar = document.querySelector(
        ".sidebar, #sidebar, .dashboard-sidebar"
    ) || document.getElementById("nav-logout")?.closest("aside");

    const top = document.querySelector(
        ".topbar, .dashboard-topbar, #topbar"
    ) || document.getElementById("topbarUsername")?.closest("header");

    const main = document.querySelector("main");

    if (!sidebar || !top || !main ||
        sidebar.contains(top) || sidebar.contains(main)) {

        console.warn(
            "COMPLEX V2: struktur berbeda; navigasi asli dipertahankan."
        );

        return;
    }

    const body = document.body;

    const home = "beranda.html";

    let frame = sidebar.parentElement;

    while (frame && !frame.contains(main)) {
        frame = frame.parentElement;
    }

    let content = main;

    while (content.parentElement &&
        content.parentElement !== frame) {

        content = content.parentElement;
    }

    if (!frame || content === sidebar ||
        !content.contains(top)) {

        console.warn(
            "COMPLEX V2: wrapper berbeda; navigasi asli dipertahankan."
        );

        return;
    }

    frame.classList.add("cx-shell-frame");
    content.classList.add("cx-shell-content");
    sidebar.classList.add("cx-shell-sidebar");
    top.classList.add("cx-shell-top");

    const navLink =
        document.getElementById("nav-lapor") ||
        document.getElementById("nav-keamanan");

    const nav = sidebar.querySelector(
        "nav, .sidebar-nav, .sidebar-menu, .nav-menu"
    ) || navLink?.closest("ul") || navLink?.parentElement;

    if (nav && sidebar.contains(nav)) {
        nav.classList.add("cx-nav-stack");
    }

    /* LOGO KEMBALI KE HALAMAN UTAMA */



    // COMPLEX NAVIGATION V4

    body.classList.add("cx-role-" + role);

    // Gunakan logo yang memang sudah ada pada HTML.
    const originalBrand = sidebar.querySelector(".sidebar-logo");

    if (!originalBrand) {
        console.warn("Logo asli tidak ditemukan.");
        return;
    }

    originalBrand.href = home;

    // Breadcrumb lama disembunyikan melalui CSS.
    // ID dan event handler asli tetap dipertahankan.

    const controls = document.createElement("div");
    controls.className = "cx-shell-controls";

    const toggle = document.createElement("button");

    toggle.type = "button";
    toggle.className = "cx-shell-toggle";
    toggle.replaceChildren(icon("menu"));

    if (!sidebar.id) {
        sidebar.id = "cxNavigationDrawer";
    }

    toggle.setAttribute("aria-controls", sidebar.id);



    const brand = originalBrand;

    controls.append(toggle);


    top.prepend(controls);

    const search = top.querySelector(
        'input[type="search"], input[placeholder*="cari" i]'
    );

    if (search) {
        let group = search;

        while (group.parentElement &&
            group.parentElement !== top) {

            group = group.parentElement;
        }

        if (group.parentElement === top &&
            !group.contains(
                document.getElementById("topbarUsername")
            )) {

            group.classList.add("cx-shell-search");
        }
    }


    // COMPLEX MOBILE HEADER FIX

    const username = document.getElementById(
        "topbarUsername"
    );

    let tools = username;

    while (tools && tools.parentElement !== top) {
        tools = tools.parentElement;
    }

    if (tools && tools.parentElement === top &&
        tools !== controls &&
        !tools.classList.contains("cx-shell-search")) {

        tools.classList.add("cx-shell-tools");
    }


    // COMPLEX SIMPLE HEADER


function simplifyHeader() {

    const items = [...top.querySelectorAll(
        "a, button, [role=button]"
    )];

    function destination(item) {
        try {
            return new URL(
                item.getAttribute("href") || "#",
                location.href
            ).pathname.split("/").pop();
        } catch {
            return "";
        }
    }

    function metadata(item) {
        const nodes = [
            item,
            ...item.querySelectorAll(
                "[data-icon], [aria-label], [title], svg"
            )
        ];

        return nodes.flatMap(node =>
            [...node.attributes].map(attr => attr.value)
        ).join(" ").toLowerCase();
    }

    const primaryProfile = items.find(item =>
        item.querySelector("#topbarUsername")
    ) || items.find(item =>
        destination(item) === "profil.html" &&
        /avatar|topbar-profile|user-profile/i.test(metadata(item))
    );

    for (const item of items) {

        if (item === primaryProfile) continue;

        const info = metadata(item);

        const isSettings =
            /pengaturan|settings?|gear|cog/i.test(info);

        const isMessage =
            destination(item) === "pesan.html" ||
            /\b(pesan|messages?|inbox)\b/i.test(info);

        const duplicateProfile =
            primaryProfile &&
            destination(item) === "profil.html";

        if (isSettings || isMessage || duplicateProfile) {
            item.classList.add("cx-header-removed");
            item.hidden = true;
        }
    }
}

    simplifyHeader();

    const backdrop = document.createElement("button");

    backdrop.type = "button";
    backdrop.className = "cx-shell-backdrop";

    backdrop.setAttribute(
        "aria-label", "Tutup menu navigasi"
    );

    backdrop.tabIndex = -1;
    body.append(backdrop);

    const drawerClose = document.createElement("button");

    drawerClose.type = "button";
    drawerClose.className = "cx-drawer-close";
    drawerClose.setAttribute(
        "aria-label", "Tutup menu navigasi"
    );

    drawerClose.innerHTML = `
        <svg viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="2"
             stroke-linecap="round"
             aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18"/>
        </svg>
    `;

    sidebar.prepend(drawerClose);

    /* LOGOUT TETAP DI NAVIGASI LAMA */

    const logout = document.getElementById("nav-logout");

    if (logout && sidebar.contains(logout)) {
        let group = logout;

        while (group.parentElement &&
            group.parentElement !== sidebar) {

            group = group.parentElement;
        }

        if (group !== nav && !group.contains(navLink)) {
            group.classList.add("cx-logout-group");
        }
    }

    const mobile = matchMedia("(max-width: 900px)");

    let drawer = false;
    let collapsed = false;

    function sync() {
        const open = mobile.matches ? drawer : !collapsed;

        body.classList.toggle(
            "cx-drawer-open", mobile.matches && drawer
        );

        body.classList.toggle(
            "cx-shell-collapsed", !mobile.matches && collapsed
        );

        sidebar.inert = !open;

        const brandTarget = open ? sidebar : controls;

        if (brand.parentElement !== brandTarget) {
            if (open) {
                sidebar.prepend(brand);
            } else {
                controls.append(brand);
            }
        }


        toggle.setAttribute("aria-expanded", String(open));

        toggle.setAttribute(
            "aria-label",
            open ? "Tutup menu navigasi" : "Buka menu navigasi"
        );
    }

    function close() {
        drawer = false;
        sync();
        toggle.focus();
    }

    toggle.addEventListener("click", () => {
        if (mobile.matches) {
            drawer = !drawer;
        } else {
            collapsed = !collapsed;
        }

        sync();

        if (mobile.matches && drawer) {
            drawerClose.focus();
        }
    });

    backdrop.addEventListener("click", close);
    drawerClose.addEventListener("click", close);

    document.addEventListener("keydown", event => {
        if (!mobile.matches || !drawer) return;

        if (event.key === "Escape") {
            event.preventDefault();
            close();
        }

        if (event.key === "Tab") {
            const items = [...sidebar.querySelectorAll(
                'a[href], button:not([disabled]), ' +
                'input:not([disabled]), select:not([disabled]), ' +
                '[tabindex="0"]'
            )].filter(el =>
                el.getClientRects().length &&
                getComputedStyle(el).visibility === "visible" &&
                el.tabIndex >= 0
            );

            if (!items.length) return;

            const first = items[0];
            const last = items[items.length - 1];

            if (event.shiftKey &&
                (document.activeElement === first ||
                !sidebar.contains(document.activeElement))) {

                event.preventDefault();
                last.focus();

            } else if (!event.shiftKey &&
                (document.activeElement === last ||
                !sidebar.contains(document.activeElement))) {

                event.preventDefault();
                first.focus();
            }
        }
    });

    mobile.addEventListener("change", () => {
        drawer = false;
        sync();
    });

    sidebar.addEventListener("click", event => {
        if (mobile.matches &&
            event.target.closest("a[href]")) {

            drawer = false;
            sync();
        }
    });

    /* TASKBAR MOBILE BERDASARKAN ROLE */

    const bar = document.createElement("nav");

    bar.className = "cx-shell-bottom";
    bar.setAttribute("aria-label", "Pintasan utama");

    const entries = role === "warga" ? [
        ["Beranda", home, "home"],
        ["Lapor", "lapor.html", "report"],
        ["SIGAP", "beranda.html#homeSigapResident", "alert"],
        ["Iuran", "profil.html#iuran", "wallet"],
        ["Profil", "profil.html", "user"]
    ] : role === "admin" ? [
        ["Beranda", home, "home"],
        ["Keamanan", "keamanan.html", "shield"],
        ["SIGAP", "sigap.html", "alert"],
        ["Profil", "profil.html", "user"]
    ] : [
        ["Beranda", home, "home"],
        ["Keamanan", "keamanan.html", "shield"],
        ["SIGAP", "sigap.html", "alert"],
        ["Pesan", "pesan.html", "mail"],
        ["Profil", "profil.html", "user"]
    ];

    const current = location.pathname.split("/").pop();

    for (const [label, href, symbol] of entries) {
        const a = document.createElement("a");

        a.href = href;

        a.append(
            icon(symbol),
            document.createTextNode(label)
        );

        if (label === "SIGAP") {
            a.classList.add("cx-emergency-link");
        }

        if (href === current ||
            (label === "Iuran" &&
             location.hash === "#iuran" &&
             current === "profil.html")) {

            a.setAttribute("aria-current", "page");
        }

        if (role === "warga" &&
            label === "SIGAP" &&
            current === "beranda.html") {

            a.addEventListener("click", event => {
                const button =
                    document.getElementById("homeSigapOpen");

                if (button && !button.disabled &&
                    button.getClientRects().length) {

                    event.preventDefault();
                    button.click();
                }
            });
        }

        bar.append(a);
    }


    if (role === "warga") {
        sidebar.querySelectorAll('a[href]').forEach(link => {
            const url = new URL(link.href, location.href);

            if (url.pathname.endsWith("/sigap.html")) {
                link.classList.add("cx-resident-sigap-nav");
            }
        });
    }


    // STAFF DASHBOARD V1
    if (role === "security") {
        const menu = sidebar.querySelector(".sidebar-nav");

        if (menu) {
            let link = [...menu.querySelectorAll("a[href]")]
                .find(a => new URL(a.href).pathname
                    .endsWith("/beranda.html"));

            if (!link) {
                link = document.createElement("a");
                link.href = "beranda.html";
                link.className = "sidebar-nav-item";
                link.append(
                    icon("home"),
                    document.createTextNode("Beranda")
                );

                menu.prepend(link);
            }

            link.hidden = false;
            link.style.removeProperty("display");
        }
    }

    // Bottom navigation disabled.
    // Sidebar menjadi navigasi utama.
    body.classList.add("cx-shell");

    sync();
}

async function init() {
    if (location.pathname.endsWith("/pesan.html")) {
        location.replace("beranda.html");
        return;
    }

    try {
        const { profile } = await api("/profile");

        if (!["admin", "warga", "security"].includes(
            profile?.role
        )) return;

        start(profile.role);

    } catch {
        // Autentikasi tetap ditangani modul halaman asli.
    }
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded", init, { once: true }
    );
} else {
    init();
}
