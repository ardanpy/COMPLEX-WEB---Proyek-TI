import { api } from "./api.js";

(function () {
  "use strict";

  var ROUTES = {
    "nav-beranda": "beranda.html",
    "nav-keamanan": "keamanan.html",
    "nav-sigap": "sigap.html",
    "nav-komunitas": "komunitas.html",
    "nav-lapor": "lapor.html",
    "nav-kebersihan": "kebersihan.html",
    "nav-fasilitas": "fasilitas.html",
    "nav-notifikasi": "notifikasi.html",
    "nav-profil": "profil.html",
    btnAvatar: "profil.html",
    btnMsg: "pesan.html",
    btnSettings: "profil.html",
    cardProfil: "profil.html",
    menuSigap: "sigap.html",
    menuKeamanan: "keamanan.html",
    menuKebersihan: "kebersihan.html",
    menuFasilitas: "fasilitas.html",
  };

  let items = [];
  let count = 0;
  let revision = 0;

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
      items = response.notifications;
      count = response.unread;
      updateNotificationBadge();
      window.dispatchEvent(new Event("cx:notifications-changed"));
    } catch (error) {
      if (error.status !== 401) window.dispatchEvent(new CustomEvent("cx:notifications-error", { detail: error.message }));
    }
  }

  window.ComplexNotifications = {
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

  function syncLinksAndActiveState() {
    var current = currentFileName();

    Object.keys(ROUTES).forEach(function (id) {
      var element = document.getElementById(id);
      if (!element || id === "btnNotif") return;

      var destination = ROUTES[id];
      if (element.tagName === "A") {
        element.setAttribute("href", destination);
        element.removeAttribute("onclick");
      }

      if (id.indexOf("nav-") === 0) {
        var isCurrentPage = destination.toLowerCase() === current;
        element.classList.toggle("active", isCurrentPage);
        if (isCurrentPage) {
          element.setAttribute("aria-current", "page");
        } else {
          element.removeAttribute("aria-current");
        }
      }
    });

    updateNotificationBadge();
  }

  // Tangkap klik ikon lonceng sebelum onclick placeholder lama dijalankan.
  document.addEventListener(
    "click",
    function (event) {
      var origin = event.target;
      var notificationButton =
        origin && origin.closest ? origin.closest("#btnNotif") : null;

      if (notificationButton) {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        event.stopImmediatePropagation();
        window.location.assign("notifikasi.html");
        return;
      }

      var link = origin && origin.closest ? origin.closest("a[id], button[id]") : null;
      if (!link || !Object.prototype.hasOwnProperty.call(ROUTES, link.id))
        return;
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;

      event.preventDefault();
      event.stopImmediatePropagation();
      window.location.assign(ROUTES[link.id]);
    },
    true,
  );

  function enableMenuSearch() {
    const search = document.querySelector("#searchInput, #sigapMenuSearch, #topSearch");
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
      { label: "Pesan", path: "pesan.html" },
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

  syncLinksAndActiveState();
  enableMenuSearch();
  window.addEventListener("pageshow", refresh);
  window.addEventListener("focus", refresh);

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
