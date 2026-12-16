/* =========================================================
   COMPLEX - SIGAP
   Tombol darurat mengirim peringatan ke server (/api/sigap).
   Pengurus melihat peringatan yang masih berjalan dan dapat
   memperbarui statusnya.
   ========================================================= */
(function () {
  "use strict";

  var ADMIN_ACTIONS = [
    { status: "diterima", label: "Tandai diterima" },
    { status: "menuju_lokasi", label: "Satpam menuju lokasi" },
    { status: "selesai", label: "Tandai selesai" },
  ];

  function byId(id) {
    return document.getElementById(id);
  }

  function canRespond() {
    return ["admin", "security"].includes(window.CX.user.role);
  }

  function notify(message, type) {
    if (typeof showToast === "function") showToast(message, type || "info");
  }

  function activateSigapStep(stepNumber) {
    for (var i = 1; i <= 4; i++) {
      var step = byId("step" + i);
      if (!step) continue;
      var circle = step.querySelector(".step-circle");
      if (circle) circle.classList.toggle("step-circle-active", i <= stepNumber);
      step.classList.toggle("sigap-step-active", i === stepNumber);
    }
  }

  function createElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function panel() {
    var existing = byId("sigapStatusPanel");
    if (existing) return existing;
    var card = byId("sigapFlowCard");
    var created = createElement("div", "sigap-tip");
    created.id = "sigapStatusPanel";
    if (card) card.appendChild(created);
    return created;
  }

  function renderMine(alert) {
    var button = byId("sigapPanicBtn");
    var box = panel();
    box.textContent = "";
    if (!alert) {
      activateSigapStep(1);
      if (button) button.disabled = window.CX.user.role === "security";
      box.appendChild(
        createElement("span", "", "Belum ada peringatan dari akun Anda."),
      );
      return;
    }
    activateSigapStep(Math.min(4, alert.step || 2));
    box.appendChild(
      createElement("span", "", "Peringatan Anda berstatus " + alert.status.toLowerCase() + "."),
    );
    if (alert.status_raw === "terkirim") {
      var cancel = createElement("button", "btn btn-outline", "Batalkan peringatan");
      cancel.type = "button";
      cancel.addEventListener("click", function () {
        cancel.disabled = true;
        window.CX.api("/api/sigap/" + encodeURIComponent(alert.id), {
          method: "PATCH",
          body: { status: "dibatalkan" },
        }).then(function (response) {
          cancel.disabled = false;
          if (!response.ok) {
            notify((response.data && response.data.error) || "Gagal membatalkan.", "error");
            return;
          }
          notify("Peringatan dibatalkan.", "success");
          renderMine(response.data.alert);
          if (window.ComplexNotifications) window.ComplexNotifications.refresh();
        });
      });
      box.appendChild(cancel);
    }
    if (button) button.disabled = alert.status_raw !== "selesai" && alert.status_raw !== "dibatalkan";
  }

  /* Daftar peringatan berjalan untuk pengurus. */

  /* SIGAP FILTER V1 */

  var staffAlerts = [];
  var openAlerts = [];
  var historyAlerts = [];
  var selectedStatus = "all";
  var searchText = "";
  var staffLoading = false;
  var staffUpdating = false;
  var staffError = "";
  var staffLoaded = false;

  var statusFilters = [
    ["all", "Semua"],
    ["terkirim", "Baru"],
    ["diterima", "Diterima"],
    ["menuju_lokasi", "Menuju lokasi"],
    ["selesai", "Selesai"],
    ["dibatalkan", "Dibatalkan"]
  ];

  var statusLabels = {
    terkirim: "Baru",
    diterima: "Diterima",
    menuju_lokasi: "Menuju lokasi",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan"
  };

  var activeStatuses = [
    "terkirim", "diterima", "menuju_lokasi"
  ];

  function isActive(alert) {
    return activeStatuses.includes(alert.status_raw);
  }

  function formatSigapTime(value) {
    if (!value) return "";

    var date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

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

  function getLocation(alert) {
    return [
      alert.block,
      alert.house_number
        ? "No. " + alert.house_number
        : ""
    ].filter(Boolean).join(" · ");
  }

  function ensureStaffPanel() {
    var existing = byId("sigapAdminList");

    if (existing) return existing;

    var card = byId("sigapMainCard");

    if (!card) return null;

    document.body.classList.add("cx-sigap-receiver");

    var panel = createElement(
      "section", "cx-sigap-filter-panel"
    );

    panel.id = "sigapAdminList";

    // Markup statis; data laporan menggunakan textContent.
    panel.innerHTML = `
      <div class="cx-sigap-list-heading">
        <div>
          <h2>Laporan Darurat SIGAP</h2>
          <p>Pantau permintaan bantuan dan tindak lanjut petugas.</p>
        </div>

        <span id="sigapReportCount"
              class="cx-sigap-count">
          Memuat...
        </span>
      </div>

      <div class="cx-sigap-toolbar">
        <div class="cx-sigap-search">
          <svg viewBox="0 0 24 24"
               fill="none"
               stroke="currentColor"
               stroke-width="1.8"
               aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5"/>
            <path d="m16 16 5 5"/>
          </svg>

          <input type="search"
                 id="sigapSearch"
                 placeholder="Cari nama atau alamat pelapor..."
                 aria-label="Cari laporan SIGAP"
                 autocomplete="off">
        </div>

        <button type="button"
                id="sigapRefresh"
                class="cx-sigap-refresh">
          Perbarui
        </button>
      </div>

      <div id="sigapStatusFilters"
           class="cx-sigap-filters"
           role="group"
           aria-label="Filter status SIGAP">
      </div>

      <p id="sigapListFeedback" role="status"></p>

      <div id="sigapFilteredReports"></div>

      <p class="cx-sigap-limit">
        Menampilkan maksimal 50 laporan aktif dan
        50 riwayat terbaru sesuai hak akses.
      </p>
    `;

    card.appendChild(panel);

    statusFilters.forEach(function (entry) {
      var button = createElement(
        "button", "cx-sigap-filter", entry[1]
      );

      button.type = "button";
      button.dataset.status = entry[0];

      button.addEventListener("click", function () {
        selectedStatus = entry[0];
        renderFilteredAlerts();
      });

      byId("sigapStatusFilters").appendChild(button);
    });

    byId("sigapSearch").addEventListener(
      "input", function (event) {
        searchText = event.target.value
          .trim().toLowerCase();

        renderFilteredAlerts();
      }
    );

    byId("sigapRefresh").addEventListener(
      "click", loadStaff
    );

    return panel;
  }

  async function updateAlert(alert, action) {
    if (staffUpdating || staffLoading) return;

    staffUpdating = true;
    renderFilteredAlerts();

    try {
      var response = await window.CX.api(
        "/api/sigap/" + encodeURIComponent(alert.id),
        {
          method: "PATCH",
          body: { status: action.status }
        }
      );

      if (!response.ok) {
        notify(
          response.data?.error || "Status gagal diperbarui.",
          "error"
        );
        return;
      }

      notify("Status SIGAP diperbarui.", "success");

      if (window.ComplexNotifications) {
        window.ComplexNotifications.refresh();
      }

    } catch {
      notify("Koneksi gagal. Periksa status laporan.", "error");

    } finally {
      staffUpdating = false;
      await loadStaff();
    }
  }

  function renderFilteredAlerts() {
    if (!ensureStaffPanel()) return;

    var list = byId("sigapFilteredReports");

    var filtered = staffAlerts.filter(function (alert) {
      var statusMatch =
        selectedStatus === "all" ||
        alert.status_raw === selectedStatus;

      var searchable = [
        alert.contact_name,
        alert.block,
        alert.house_number,
        alert.contact_phone,
        alert.message,
        statusLabels[alert.status_raw]
      ].filter(Boolean).join(" ").toLowerCase();

      return statusMatch && searchable.includes(searchText);
    });

    // Peringatan aktif selalu diprioritaskan.
    filtered.sort(function (a, b) {
      return Number(isActive(b)) - Number(isActive(a)) ||
        Number(b.status_raw === "terkirim") -
        Number(a.status_raw === "terkirim") ||
        new Date(b.created_at || 0) -
        new Date(a.created_at || 0);
    });

    byId("sigapReportCount").textContent =
      staffLoaded
        ? filtered.length + " laporan"
        : "Belum dimuat";

    byId("sigapStatusFilters")
      .querySelectorAll("button")
      .forEach(function (button) {
        var selected =
          button.dataset.status === selectedStatus;

        button.classList.toggle(
          "is-selected", selected
        );

        button.setAttribute(
          "aria-pressed", String(selected)
        );
      });

    byId("sigapListFeedback").textContent =
      staffError ||
      (staffLoading ? "Memperbarui laporan..." : "");

    list.replaceChildren();

    if (!filtered.length) {
      list.appendChild(createElement(
        "p",
        "cx-sigap-empty",
        staffError
          ? "Data mungkin belum lengkap. Coba perbarui."
          : !staffLoaded
            ? "Memuat laporan SIGAP..."
            : "Tidak ada laporan yang sesuai dengan filter."
      ));

      return;
    }

    filtered.forEach(function (alert) {

      var item = createElement(
        "article", "cx-sigap-list-item"
      );

      if (isActive(alert)) {
        item.classList.add("is-active");
      }

      var symbol = createElement(
        "div", "cx-sigap-report-icon"
      );

      symbol.setAttribute("aria-hidden", "true");

      symbol.innerHTML = `
        <svg viewBox="0 0 24 24"
             fill="none"
             stroke="currentColor"
             stroke-width="1.7"
             stroke-linecap="round"
             stroke-linejoin="round">
          <path d="M12 3 2 21h20L12 3z"/>
          <path d="M12 9v5M12 17h.01"/>
        </svg>
      `;

      var info = createElement(
        "div", "cx-sigap-report-info"
      );

      info.appendChild(createElement(
        "strong", "",
        alert.contact_name || "Pelapor"
      ));

      var location = getLocation(alert);
      var date = formatSigapTime(alert.created_at);

      info.appendChild(createElement(
        "p", "cx-sigap-meta",
        [date, location].filter(Boolean).join(" · ") ||
          "Informasi lokasi tidak tersedia."
      ));

      if (alert.message) {
        info.appendChild(createElement(
          "p", "cx-sigap-message", alert.message
        ));
      }

      if (alert.contact_phone && isActive(alert)) {
        info.appendChild(createElement(
          "p", "cx-sigap-meta",
          "Kontak: " + alert.contact_phone
        ));
      }

      var right = createElement(
        "div", "cx-sigap-report-actions"
      );

      var badge = createElement(
        "span", "cx-sigap-status",
        statusLabels[alert.status_raw] ||
          alert.status || "Tidak diketahui"
      );

      badge.dataset.state = alert.status_raw || "";

      right.appendChild(badge);

      var nextStatus = {
        terkirim: "diterima",
        diterima: "menuju_lokasi",
        menuju_lokasi: "selesai"
      }[alert.status_raw];

      // Gunakan aturan perubahan status yang sudah ada.
      ADMIN_ACTIONS.forEach(function (action) {
        if (action.status !== nextStatus) return;

        var button = createElement(
          "button", "cx-sigap-action", action.label
        );

        button.type = "button";

        button.disabled =
          staffUpdating || staffLoading ||
          Boolean(staffError);

        button.addEventListener("click", function () {
          updateAlert(alert, action);
        });

        right.appendChild(button);
      });

      item.append(symbol, info, right);
      list.appendChild(item);
    });
  }

  function renderAdmin(alerts) {
    staffAlerts = alerts;
    renderFilteredAlerts();
  }

  async function loadStaff() {
    if (!canRespond() || staffLoading || staffUpdating) return;

    if (!ensureStaffPanel()) return;

    staffLoading = true;
    byId("sigapRefresh").disabled = true;

    try {
      var responses = await Promise.all([
        window.CX.api("/api/sigap?scope=open"),
        window.CX.api("/api/sigap?scope=history")
      ]);

      var open = responses[0];
      var history = responses[1];

      var errors = [];

      if (open.ok && Array.isArray(open.data?.alerts)) {
        openAlerts = open.data.alerts;
      } else {
        errors.push("Laporan aktif gagal diperbarui");
      }

      if (history.ok && Array.isArray(history.data?.alerts)) {
        historyAlerts = history.data.alerts;
      } else {
        errors.push("Riwayat gagal diperbarui");
      }

      staffError = errors.length
        ? errors.join(". ") + ". Periksa koneksi."
        : "";

      if (!errors.length) staffLoaded = true;

    } catch {
      staffError = "Koneksi gagal. Data mungkin tidak terbaru.";

    } finally {
      staffLoading = false;
      byId("sigapRefresh").disabled = false;

      // Gabungkan tanpa menggandakan ID laporan.
      var merged = new Map();

      historyAlerts.forEach(function (alert) {
        merged.set(alert.id, alert);
      });

      openAlerts.forEach(function (alert) {
        merged.set(alert.id, alert);
      });

      renderAdmin(Array.from(merged.values()));
    }
  }

  function load() {

    // Warga tetap hanya melihat permintaannya sendiri.
    if (window.CX.user.role === "warga") {
      window.CX.api("/api/sigap?scope=mine")
        .then(function (response) {

          if (!response.ok) return;

          var alerts = response.data.alerts || [];

          var open = alerts.filter(function (alert) {
            return alert.mine && isActive(alert);
          });

          renderMine(
            open[0] || alerts[0] || null
          );
        });
    }

    // Admin dan Satpam memantau laporan.
    if (canRespond()) {
      loadStaff();
    }
  }

  window.onSigapPressed = function () {
    if (window.CX.user.role !== "warga") return;
    byId("sigapConfirmModal").style.display = "flex";
    document.body.style.overflow = "hidden";
  };

  window.closeSigapModal = function () {
    byId("sigapConfirmModal").style.display = "none";
    document.body.style.overflow = "";
  };

  window.confirmSigap = function () {
    if (window.CX.user.role !== "warga") return;

    window.closeSigapModal();
    var send = byId("btnSigapYa");
    if (send) send.disabled = true;
    window.CX.api("/api/sigap", { method: "POST", body: {} }).then(function (response) {
      if (send) send.disabled = false;
      if (!response.ok) {
        notify((response.data && response.data.error) || "Peringatan gagal dikirim.", "error");
        load();
        return;
      }
      notify("Peringatan tercatat dan diteruskan ke petugas.", "success");
      renderMine(response.data.alert);
      if (window.ComplexNotifications) window.ComplexNotifications.refresh();
    });
  };

  function init() {
    const receiver = ["admin", "security"].includes(
        window.CX.user.role
    );

    document.body.classList.toggle(
        "cx-sigap-receiver", receiver
    );

    if (receiver) {
        const panic = byId("sigapPanicBtn");

        if (panic) {
            panic.hidden = true;
            panic.disabled = true;
        }

        const card = byId("sigapMainCard");

        if (card) {
            const title = document.createElement("h2");
            title.className = "cx-receiver-heading";
            title.textContent = "Laporan Darurat SIGAP";
            card.prepend(title);
        }
    }

    byId("sigapPanicBtn").onclick = window.onSigapPressed;
    if (window.CX.user.role === "security") byId("sigapPanicBtn").disabled = true;
    byId("btnSigapTidak").onclick = window.closeSigapModal;
    byId("btnSigapYa").onclick = window.confirmSigap;
    document.addEventListener("keydown", event => { if (event.key === "Escape") window.closeSigapModal(); });
    var notice = document.querySelector(".sigap-notice span");
    if (notice) {
      notice.textContent = "Tekan hanya untuk situasi darurat. Peringatan tercatat atas nama akun Anda.";
    }
    var modal = byId("sigapConfirmModal");
    if (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) window.closeSigapModal();
      });
    }
    load();

    // Peringatan darurat harus terlihat cepat oleh pengurus.
    window.setInterval(function () {
      if (!document.hidden) load();
    }, 10000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
