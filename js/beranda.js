import { api, clearCsrf } from "./api.js";

const byId = id => document.getElementById(id);
const status = byId("homeStatus");
const content = byId("homeContent");
const roleNames = { warga: "Warga", admin: "Admin", security: "Satpam" };
const residentMenu = ["nav-lapor", "nav-kebersihan", "nav-fasilitas",
  "nav-komunitas", "nav-sigap", "menuSigap", "menuKebersihan", "menuFasilitas"];
const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function goToLogin() {
  clearCsrf();
  location.replace("index.html");
}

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

async function loadHome() {
  try {
    const home = await api("/home");
    const { user, stats, events } = home;
    const name = user.full_name;
    byId("profilNama").textContent = "Halo, " + name;
    byId("topbarUsername").textContent = name;
    byId("profilBadgeCluster").textContent = roleNames[user.role] || user.role;
    byId("profilBadgeBlok").textContent = user.unit?.block || "—";
    byId("profilBadgeNoRumah").textContent = user.unit?.house_number || "—";
    byId("cardIuran").style.display = user.role === "warga" ? "" : "none";
    if (user.role === "warga") {
      const count = stats?.my_unpaid_dues ?? 0;
      byId("duesStatus").textContent = count ? count + " tagihan belum lunas" : "Tidak ada tagihan belum lunas";
    }
    for (const id of residentMenu) {
      const menu = byId(id);
      menu.style.display = user.role === "security" ? "none" : "";
    }
    renderEvents(events || []);
    content.hidden = false;
    status.textContent = "";
  } catch (error) {
    if (error.status === 401) goToLogin();
    else status.textContent = error.message;
  }
}

const logout = byId("nav-logout");
logout.addEventListener("click", async event => {
  event.preventDefault();
  if (logout.getAttribute("aria-disabled") === "true") return;
  logout.setAttribute("aria-disabled", "true");
  try {
    await api("/auth/logout", { body: {}, csrf: true });
    goToLogin();
  } catch (error) {
    if (error.status === 401) goToLogin();
    else if (error.status === 403) {
      status.textContent = "Buka tab tempat kamu login untuk keluar, atau login ulang di tab ini.";
    } else status.textContent = error.message;
  } finally {
    logout.removeAttribute("aria-disabled");
  }
});

window.addEventListener("pageshow", event => {
  if (event.persisted) {
    content.hidden = true;
    loadHome();
  }
});

loadHome();
