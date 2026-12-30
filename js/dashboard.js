import { prepareMenu, showPage } from "./navigation.js?v=cleanup1";
import { api } from "./api.js";
import { goToLogin } from "./logout.js";

function showHeaderPhoto(profile) {
  document.querySelectorAll(".topbar-avatar .avatar-circle, #btnAvatar .avatar-circle").forEach(circle => {
    circle.querySelector(".cx-header-photo")?.remove();
    if (!profile.photo) return;
    const img = document.createElement("img");
    img.alt = "";
    img.className = "cx-header-photo";
    img.hidden = true;
    img.onload = () => { img.hidden = false; };
    img.onerror = () => img.remove();
    circle.append(img);
    img.src = "/profile/photo?version=" + encodeURIComponent(profile.photo);
  });
}

const pages = {
  "lapor.html": () => import("./lapor.js"),
  "kebersihan.html": () => import("./kebersihan.js"),
  "fasilitas.html": () => import("./fasilitas.js"),
  "komunitas.html": () => import("./komunitas.js"),
  "profil.html": () => {
    if (location.hash === "#iuran" || new URLSearchParams(location.search).has("iuran")) {
      return import("./iuran.js?v=1");
    }
    window.addEventListener("hashchange", () => {
      if (location.hash === "#iuran") location.replace("profil.html?iuran=1");
    });
    return import("./profil.js?v=fees1");
  },
  "sigap.html": () => import("./sigap.js?v=filter-1"),
  "keamanan.html": () => import("./keamanan.js"),
};
const securityPages = new Set(["beranda.html", "keamanan.html", "profil.html", "sigap.html", "notifikasi.html"]);
const page = location.pathname.split("/").pop();

async function request(path, { method = "GET", body } = {}) {
  try {
    const data = await api(path.replace(/^\/api\//, "/"), { method, body, csrf: method !== "GET" });
    return { ok: true, data };
  } catch (error) {
    if (error.status === 401) goToLogin();
    return { ok: false, status: error.status, data: { error: error.message } };
  }
}

async function start() {
  try {
    const { profile } = await api("/profile");
    if (profile.role === "security" && !securityPages.has(page)) {
      location.replace("keamanan.html");
      return;
    }
    if (!await prepareMenu(profile)) return;
    window.CX = { api: request, user: profile, isAdmin: profile.role === "admin" };
    showHeaderPhoto(profile);
    window.addEventListener("cx:photo", () => showHeaderPhoto(window.CX.user));
    const username = document.getElementById("topbarUsername");
    if (username) username.textContent = profile.name;
    for (const [id, label] of Object.entries({ profilNama: "Halo, " + profile.name,
      profilBadgeBlok: profile.block || "—", profilBadgeNoRumah: profile.house_number || "—" })) {
      const element = document.getElementById(id);
      if (element) element.textContent = label;
    }
    await pages[page]?.();
    const main = document.querySelector("main");
    if (main) main.inert = false;
    window.CX.ready = true;
    showPage();
    if (["admin", "security"].includes(profile.role) && page !== "beranda.html") {
      import("./sigap-notices.js").then(module => module.watchStaffPage(profile, main))
        .catch(() => console.warn("Pemantauan SIGAP tidak tersedia."));
    }
  } catch (error) {
    if (error.status === 401) goToLogin();
    else {
      const feedback = document.createElement("p");
      feedback.setAttribute("role", "alert");
      feedback.textContent = error.message;
      document.querySelector(".cx-shell-content").prepend(feedback);
      showPage();
    }
  }
}

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});

start();
