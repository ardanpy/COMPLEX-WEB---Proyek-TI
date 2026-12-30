export { prepareMenu, showPage } from "./navigation-v2.js?v=cleanup1";
import { api } from "./api.js";

(function () {
  "use strict";

  let items = [];
  let count = 0;
  let revision = 0;
  let loaded = false;

  function updateNotificationBadge() {
    var button = document.getElementById("btnNotif");
    if (!button) return;


    var dot = button.querySelector(".notif-dot");
    if (!dot) {
      dot = document.createElement("span");
      dot.className = "notif-dot";
      button.insertBefore(dot, button.firstChild);
    }

    button.style.position = button.style.position || "relative";
    dot.style.position = "absolute";
    dot.style.top = "6px";
    dot.style.right = "6px";
    dot.style.width = "8px";
    dot.style.height = "8px";
    dot.style.borderRadius = "50%";
    dot.style.background = "#dc2626";
    dot.style.border = "2px solid #fff";
    dot.style.pointerEvents = "none";
    dot.style.display = count > 0 ? "block" : "none";
    button.setAttribute(
      "aria-label",
      count > 0 ? "Notifikasi, " + count + " belum dibaca" : "Notifikasi",
    );
    button.title =
      count > 0 ? count + " notifikasi belum dibaca" : "Notifikasi";
  }

  async function refresh() {
    const current = ++revision;
    try {
      const response = await api("/notifications");
      if (current !== revision) return;
      loaded = true;
      items = response.notifications;
      count = response.unread;
      updateNotificationBadge();
      window.dispatchEvent(new Event("cx:notifications-changed"));
    } catch (error) {
      if (error.status !== 401) window.dispatchEvent(new CustomEvent("cx:notifications-error", { detail: error.message }));
    }
  }

  window.ComplexNotifications = {
    hasLoaded: () => loaded,
    getAll: () => items,
    getUnreadCount: () => count,
    refresh,
    async markRead(id) {
      await api("/notifications/" + encodeURIComponent(id) + "/read", { method: "POST", csrf: true });
      await refresh();
    },
    async markAllRead() {
      await api("/notifications/read-all", { method: "POST", csrf: true });
      await refresh();
    },
  };

  function currentFileName() {
    var parts = window.location.pathname.split("/");
    return decodeURIComponent(
      parts[parts.length - 1] || "beranda.html",
    ).toLowerCase();
  }

  function enableMenuSearch() {
    const search = document.querySelector("#searchInput");
    if (!search) return;
    let options = document.getElementById(search.getAttribute("list"));
    if (!options) {
      options = document.createElement("datalist");
      options.id = "dashboardMenuOptions";
      search.setAttribute("list", options.id);
      search.after(options);
    }
    const entries = () => [
      ...Array.from(document.querySelectorAll("#sidebar .sidebar-nav-item[id]"))
        .filter(link => link.id !== "nav-logout" && !link.hidden && link.style.display !== "none")
        .map(link => ({ label: link.textContent.trim(), path: link.getAttribute("href") })),
    ];
    search.addEventListener("focus", () => {
      options.replaceChildren(...entries().map(item => new Option(item.label)));
    });
    search.addEventListener("input", () => search.setCustomValidity(""));
    search.addEventListener("keydown", event => {
      if (event.key !== "Enter") return;
      const query = search.value.trim().toLocaleLowerCase("id-ID");
      if (!query) return;
      event.preventDefault();
      const matches = entries().filter(item => item.label.toLocaleLowerCase("id-ID").includes(query));
      const match = matches.find(item => item.label.toLocaleLowerCase("id-ID") === query) ??
        (matches.length === 1 ? matches[0] : null);
      if (match) location.assign(match.path);
      else {
        search.setCustomValidity(matches.length ? "Pilih salah satu menu dari saran." : "Menu tidak ditemukan.");
        search.reportValidity();
      }
    });
  }

  updateNotificationBadge();
  enableMenuSearch();
  let refreshing;
  function refreshOnReturn() {
    if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
  }
  window.addEventListener("pageshow", refreshOnReturn);
  window.addEventListener("focus", refreshOnReturn);

  function selectRequestedNotificationCategory() {
    var current = currentFileName();
    if (current !== "notifikasi.html") return;
    var category = "";
    try {
      category =
        new URLSearchParams(window.location.search).get("kategori") || "";
    } catch (error) {
      category = "";
    }
    if (!category) return;
    var tab = Array.prototype.find.call(
      document.querySelectorAll(".notification-tab"),
      function (candidate) {
        return candidate.getAttribute("data-category") === category;
      },
    );
    if (tab) tab.click();
  }

  window.addEventListener("load", selectRequestedNotificationCategory);
  window.addEventListener("pageshow", function () {
    window.setTimeout(selectRequestedNotificationCategory, 0);
  });
})();
