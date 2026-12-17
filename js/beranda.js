import { initStaffDashboard } from "./staff-dashboard.js?v=2";
import { api } from "./api.js";
import { initHomeSigap } from "./home-sigap.js?v=5";
import { goToLogin } from "./logout.js";

const byId = id => document.getElementById(id);
const status = byId("homeStatus");
const content = byId("homeContent");
const showAllEvents = byId("showAllEvents");
const roleNames = { warga: "Warga", admin: "Admin", security: "Satpam" };
const residentMenu = ["nav-lapor", "nav-kebersihan", "nav-fasilitas",
  "nav-komunitas", "menuKebersihan", "menuFasilitas"];
const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function renderEvents(events) {
  const container = byId("events");
  container.replaceChildren();
  if (!events.length) {
    container.textContent = "Belum ada acara mendatang.";
    return;
  }
  for (const event of events) {
    const card = document.createElement("article");
    card.className = "acara-card";
    const info = document.createElement("div");
    info.className = "acara-info";
    const title = document.createElement("p");
    title.className = "acara-name";
    title.textContent = event.title;
    const detail = document.createElement("p");
    detail.className = "acara-detail";
    const date = new Date(event.starts_at);
    const schedule = event.starts_at && !Number.isNaN(date.valueOf()) ? dateFormat.format(date) + " WIB" : "";
    detail.textContent = [schedule, event.location].filter(Boolean).join(" · ");
    info.append(title, detail);
    card.append(info);
    container.append(card);
  }
}

function renderAnnouncements(items) {
  const container = byId("homeAnnouncementList");
  container.replaceChildren();
  for (const item of items) {
    const article = document.createElement("details");
    const title = document.createElement("summary");
    title.textContent = item.title;
    const detail = document.createElement("p");
    detail.textContent = item.body;
    article.append(title, detail);
    container.append(article);
  }
  byId("homeAnnouncements").hidden = items.length === 0;
}

async function loadHome() {
  try {
    const home = await api("/home");
    const { user, stats, events, announcements } = home;
    renderAnnouncements(announcements || []);
    byId("adminAccess").hidden = user.role !== "admin";
    const name = user.full_name;
    byId("profilNama").textContent = "Halo, " + name;
    byId("topbarUsername").textContent = name;
    byId("profilBadgeCluster").textContent = roleNames[user.role] || user.role;
    byId("profilBadgeBlok").textContent = user.unit?.block ? "JL. " + user.unit.block : "—";
    byId("profilBadgeNoRumah").textContent = user.unit?.house_number || "—";
    for (const id of ["profilBadgeBlok", "profilBadgeNoRumah"]) {
      byId(id).style.display = user.role === "admin" ? "none" : "";
    }
    byId("cardIuran").style.display = user.role === "warga" ? "" : "none";
    if (user.role === "warga") {
      const count = stats?.my_unpaid_dues ?? 0;
      byId("duesStatus").textContent = count ? count + " tagihan belum lunas" : "Tidak ada tagihan belum lunas";
    }
    for (const id of residentMenu) {
      const menu = byId(id);
      menu.style.display = user.role === "security" ? "none" : "";
    }
    const schedule = events || [];
    renderEvents(schedule.slice(0, 3));
    showAllEvents.hidden = schedule.length <= 3;
    showAllEvents.setAttribute("aria-expanded", "false");
    showAllEvents.textContent = "Lihat semua";
    showAllEvents.onclick = () => {
      const all = showAllEvents.getAttribute("aria-expanded") !== "true";
      showAllEvents.setAttribute("aria-expanded", String(all));
      showAllEvents.textContent = all ? "Tampilkan lebih sedikit" : "Lihat semua";
      renderEvents(all ? schedule : schedule.slice(0, 3));
    };
    content.hidden = false;
    if (user.role === "warga") {
      initHomeSigap(user.role);
    } else {
      byId("homeSigapResident").hidden = true;
      byId("homeSigapAdmin").hidden = true;
    }

    initStaffDashboard(user);
    content.classList.toggle(
        "cx-resident-home", user.role === "warga"
    );

    byId("menuCepatTitle")
        ?.closest("section")
        ?.classList.add("cx-home-quick");
    status.textContent = "";
  } catch (error) {
    if (error.status === 401) goToLogin();
    else status.textContent = error.message;
  }
}

window.addEventListener("pageshow", event => {
  if (event.persisted) {
    content.hidden = true;
    loadHome();
  }
});

loadHome();
