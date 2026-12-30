// Markup statis bersama. Data akun selalu diisi lewat textContent.
const sidebar = document.getElementById("sidebar");
const topbar = document.querySelector(".cx-shell-top");
const body = document.body;

sidebar.innerHTML = `
<button type="button" class="cx-drawer-close" aria-label="Tutup menu navigasi">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
</button>
<a class="sidebar-logo cx-shell-brand" href="beranda.html" aria-label="CompleX - halaman utama">
  <span class="sidebar-logo-icon" aria-hidden="true">
    <img class="sidebar-logo-image" src="assets/complex-houselogo.png" alt="" width="34" height="25" />
  </span>
  <span class="sidebar-logo-text"><span class="sidebar-logo-main">Comple</span><span class="sidebar-logo-accent">X</span></span>
</a>
<nav class="sidebar-nav cx-nav-stack">
  <a href="beranda.html" class="sidebar-nav-item" id="nav-beranda">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
    Beranda
  </a>
  <a href="keamanan.html" class="sidebar-nav-item" id="nav-keamanan">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
    Keamanan
  </a>
  <a href="keamanan.html?buku=1" id="nav-buku" class="sidebar-nav-item" hidden style="display:none">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18m3-12h6m-6 4h5"/></svg>
    <span>Buku Tamu</span>
  </a>
  <a href="sigap.html" class="sidebar-nav-item sigap-nav-item" id="nav-sigap">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
    SIGAP
  </a>
  <a href="komunitas.html" hidden style="display:none" class="sidebar-nav-item" id="nav-komunitas">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
    Komunitas
  </a>
  <a href="profil.html?iuran=1" class="sidebar-nav-item" id="nav-iuran" hidden style="display:none">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
    Iuran
  </a>
  <a href="lapor.html" class="sidebar-nav-item" id="nav-lapor">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
    Lapor
  </a>
  <a href="kebersihan.html" class="sidebar-nav-item" id="nav-kebersihan">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
    Kebersihan
  </a>
  <a href="fasilitas.html" class="sidebar-nav-item" id="nav-fasilitas">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
    </svg>
    Fasilitas
  </a>
  <a href="notifikasi.html" class="sidebar-nav-item" id="nav-notifikasi">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
    Notifikasi
  </a>
  <a href="profil.html" class="sidebar-nav-item" id="nav-profil">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
    Profil
  </a>
</nav>
<div class="sidebar-footer cx-logout-group">
  <a href="index.html" class="sidebar-nav-item sidebar-logout" id="nav-logout">
    <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
    Logout
  </a>
</div>`;

topbar.innerHTML = `
<div class="cx-shell-controls">
  <button type="button" class="cx-shell-toggle" aria-controls="sidebar" aria-label="Buka menu navigasi">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
  </button>
</div>
<div class="topbar-search cx-shell-search">
  <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
  <input type="search" class="topbar-search-input" placeholder="Cari menu, misalnya Profil" id="searchInput" aria-label="Cari fitur" />
</div>
<div class="topbar-actions cx-shell-tools">
  <a href="notifikasi.html" class="topbar-action-btn" id="btnNotif" aria-label="Notifikasi">
    <span class="notif-dot" style="display:none" aria-hidden="true"></span>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  </a>
  <a href="profil.html" class="topbar-avatar" id="btnAvatar" aria-label="Buka profil pengguna">
    <div class="avatar-circle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    </div>
    <span class="topbar-username" id="topbarUsername"></span>
  </a>
</div>`;

function setupDrawer() {
    const controls = topbar.querySelector(".cx-shell-controls");
    const brand = sidebar.querySelector(".cx-shell-brand");
    const toggle = controls.querySelector("button");
    const drawerClose = sidebar.querySelector(".cx-drawer-close");
    const backdrop = document.createElement("button");
    backdrop.type = "button";
    backdrop.className = "cx-shell-backdrop";
    backdrop.setAttribute("aria-label", "Tutup menu navigasi");
    backdrop.tabIndex = -1;
    body.append(backdrop);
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
    sync();
}

setupDrawer();

for (const link of sidebar.querySelectorAll(".sidebar-nav a")) {
    const fees = location.pathname.endsWith("/profil.html") && (new URLSearchParams(location.search).has("iuran") || location.hash === "#iuran");
    const active = link.pathname === location.pathname && (link.id === "nav-iuran") === fees &&
        (link.id === "nav-buku") === new URLSearchParams(location.search).has("buku");
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
}

export async function prepareMenu(user) {
    if (window === window.top && ["admin", "security"].includes(user.role)) {
        const { watchStaffPage } = await import("./sigap-notices.js");
        watchStaffPage(user);
        return false;
    }
    for (const role of ["admin", "security", "warga"]) {
        body.classList.toggle("cx-role-" + role, role === user.role);
    }
    for (const key of ["lapor", "kebersihan", "fasilitas"]) {
        document.getElementById("nav-" + key).hidden = user.role === "security";
    }
    document.getElementById("nav-sigap").hidden = user.role === "warga";
    const feesLink = document.getElementById("nav-iuran");
    if (["admin", "warga"].includes(user.role)) {
      feesLink.hidden = false;
      feesLink.style.removeProperty("display");
    }
    const book = document.getElementById("nav-buku");
    if (["admin","security"].includes(user.role)) {
      book.hidden = false;
      book.style.removeProperty("display");
    }
    return true;
}

export function showPage() {
    body.classList.remove("cx-loading");
    document.getElementById("cxBoot")?.remove();
}
