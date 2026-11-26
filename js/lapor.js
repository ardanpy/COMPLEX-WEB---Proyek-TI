/* =========================================================

   COMPLEX - Interaksi halaman Lapor

   Data laporan diambil dan dikirim ke server (/api/reports).

   ========================================================= */

(function () {

  "use strict";

  var CATEGORY_VALUE = {
    Kebersihan: "kebersihan",
    Fasilitas: "fasilitas",
    Keamanan: "keamanan",
    Lainnya: "lainnya"
  };

  var STATUS_VALUE = {
    Dikirim: "dikirim",
    Diproses: "diproses",
    Selesai: "selesai",
    Ditolak: "ditolak"
  };

  var elements = {};

  var reports = [];

  var activeTab = "list";

  var toastTimer = null;

  var lastFocusedElement = null;

  var detailReport = null;

  function byId(id) { return document.getElementById(id); }

  function isAdmin() { return !!(window.CX && window.CX.isAdmin); }

  function localDateString(date) {

    var d = date || new Date();

    var year = d.getFullYear();

    var month = String(d.getMonth() + 1).padStart(2, "0");

    var day = String(d.getDate()).padStart(2, "0");

    return year + "-" + month + "-" + day;

  }

  function formatDate(value) {

    if (!value) return "-";

    var parts = String(value).split("-");

    if (parts.length !== 3) return value;

    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));

    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(date);

  }

  function statusClass(status) {

    var value = String(status || "").toLowerCase();

    if (value === "dikirim") return "lapor-status-dikirim";

    if (value === "diproses") return "lapor-status-diproses";

    if (value === "selesai") return "lapor-status-selesai";

    if (value === "ditolak") return "lapor-status-ditolak";

    return "lapor-status-default";

  }

  function createStatusBadge(status) {

    var badge = document.createElement("span");

    badge.className = "lapor-status-badge " + statusClass(status);

    badge.textContent = status || "Belum diatur";

    return badge;

  }

  function makeCell(text, className) {

    var cell = document.createElement("td");

    if (className) cell.className = className;

    cell.textContent = text == null ? "-" : String(text);

    return cell;

  }

  function getVisibleReports() {

    var query = (elements.search.value || "").trim().toLocaleLowerCase("id-ID");

    var status = elements.statusFilter.value;

    var list = reports.slice();

    if (activeTab === "history") {

      list = list.filter(function (report) { return report.mine; });

    }

    if (status !== "all") {

      list = list.filter(function (report) { return report.status === status; });

    }

    if (query) {

      list = list.filter(function (report) {

        var searchable = [report.title, report.category, report.location, report.status, report.description].join(" ").toLocaleLowerCase("id-ID");

        return searchable.indexOf(query) !== -1;

      });

    }

    return list;

  }

  function render() {

    var visible = getVisibleReports();

    var fragment = document.createDocumentFragment();

    visible.forEach(function (report, index) {

      var row = document.createElement("tr");

      row.appendChild(makeCell(index + 1));

      row.appendChild(makeCell(report.title, "lapor-title-cell"));

      row.appendChild(makeCell(report.category));

      row.appendChild(makeCell(formatDate(report.date)));

      var statusCell = document.createElement("td");

      statusCell.appendChild(createStatusBadge(report.status));

      row.appendChild(statusCell);

      var actionCell = document.createElement("td");

      actionCell.className = "lapor-col-action";

      var detailButton = document.createElement("button");

      detailButton.type = "button";

      detailButton.className = "lapor-detail-button";

      detailButton.textContent = "Detail";

      detailButton.setAttribute("data-report-id", report.id);

      detailButton.setAttribute("aria-label", "Lihat detail: " + report.title);

      actionCell.appendChild(detailButton);

      row.appendChild(actionCell);

      fragment.appendChild(row);

    });

    elements.tableBody.replaceChildren(fragment);

    elements.tableWrap.hidden = visible.length === 0;

    elements.emptyState.hidden = visible.length !== 0;

    elements.resultsCount.textContent = visible.length + " laporan";

    if (activeTab === "history" && !reports.some(function (report) { return report.mine; })) {

      elements.emptyTitle.textContent = "Belum ada riwayat laporan";

      elements.emptyDescription.textContent = "Laporan yang kamu buat akan muncul di sini setelah dikirim.";

    } else {

      elements.emptyTitle.textContent = "Laporan tidak ditemukan";

      elements.emptyDescription.textContent = "Coba ubah kata kunci atau filter status yang dipilih.";

    }

    elements.tabPanel.setAttribute("aria-labelledby", activeTab === "history" ? "tabRiwayatLaporan" : "tabDaftarLaporan");

    elements.tabs.forEach(function (tab) {

      var selected = tab.getAttribute("data-tab") === activeTab;

      tab.classList.toggle("is-active", selected);

      tab.setAttribute("aria-selected", selected ? "true" : "false");

      tab.tabIndex = selected ? 0 : -1;

    });

  }

  function showToast(message) {

    elements.toast.textContent = message;

    elements.toast.classList.add("is-visible");

    if (toastTimer) window.clearTimeout(toastTimer);

    toastTimer = window.setTimeout(function () { elements.toast.classList.remove("is-visible"); }, 3200);

  }

  function openModal(modal, focusTarget) {

    lastFocusedElement = document.activeElement;

    modal.hidden = false;

    document.body.classList.add("lapor-modal-open");

    if (focusTarget) window.setTimeout(function () { focusTarget.focus(); }, 0);

  }

  function closeModal(modal) {

    if (!modal) return;

    modal.hidden = true;

    if (document.querySelectorAll(".lapor-modal:not([hidden])").length === 0) {

      document.body.classList.remove("lapor-modal-open");

    }

    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") lastFocusedElement.focus();

  }

  function openCreateForm() {

    elements.form.reset();

    elements.date.value = localDateString();

    openModal(elements.formModal, elements.titleInput);

  }

  /* Blok dari server, dipakai sebagai pilihan manual bila izin lokasi ditolak. */
  function loadBlocks() {

    window.CX.api("/api/blocks").then(function (response) {

      if (!response.ok || !elements.blok) return;

      response.data.blocks.forEach(function (block) {

        var option = document.createElement("option");

        option.value = String(block.id);

        option.textContent = block.name;

        elements.blok.appendChild(option);

      });

    });

  }

  /* Koordinat otomatis lewat Geolocation API; blok manual tetap tersedia bila ditolak. */
  function useMyLocation() {

    var hint = byId("laporLokasiHint");

    if (!navigator.geolocation) {

      hint.textContent = "Peramban ini tidak mendukung lokasi otomatis. Pilih blok secara manual.";

      return;

    }

    hint.textContent = "Mengambil lokasi...";

    navigator.geolocation.getCurrentPosition(

      function (position) {

        var lat = position.coords.latitude.toFixed(6);

        var lon = position.coords.longitude.toFixed(6);

        var current = elements.location.value.trim();

        elements.location.value = (current ? current + " " : "") + "(" + lat + ", " + lon + ")";

        hint.textContent = "Koordinat ditambahkan ke kolom lokasi.";

      },

      function () {

        hint.textContent = "Izin lokasi ditolak. Pilih blok secara manual pada daftar di samping.";

      },

      { enableHighAccuracy: true, timeout: 10000 }

    );

  }

  /* Panel pengurus di dalam modal detail: hanya dibuat untuk admin. */
  function adminPanel() {

    var existing = byId("laporAdminPanel");

    if (existing) return existing;

    var panel = document.createElement("div");

    panel.id = "laporAdminPanel";

    panel.className = "lapor-form";

    var label = document.createElement("label");

    label.textContent = "Ubah status laporan";

    label.setAttribute("for", "laporAdminStatus");

    var select = document.createElement("select");

    select.id = "laporAdminStatus";

    ["Dikirim", "Diproses", "Selesai", "Ditolak"].forEach(function (name) {

      var option = document.createElement("option");

      option.value = name;

      option.textContent = name;

      select.appendChild(option);

    });

    var note = document.createElement("textarea");

    note.id = "laporAdminNote";

    note.rows = 2;

    note.maxLength = 1000;

    note.placeholder = "Catatan pengurus (opsional)";

    var save = document.createElement("button");

    save.type = "button";

    save.className = "lapor-button lapor-button-primary";

    save.id = "btnLaporAdminSave";

    save.textContent = "Simpan status";

    save.addEventListener("click", saveStatus);

    panel.appendChild(label);

    panel.appendChild(select);

    panel.appendChild(note);

    panel.appendChild(save);

    elements.detailDescription.parentNode.appendChild(panel);

    return panel;

  }

  function saveStatus() {

    if (!detailReport) return;

    var button = byId("btnLaporAdminSave");

    button.disabled = true;

    window.CX.api("/api/reports/" + encodeURIComponent(detailReport.id), {

      method: "PATCH",

      body: { status: STATUS_VALUE[byId("laporAdminStatus").value], note: byId("laporAdminNote").value.trim() }

    }).then(function (response) {

      button.disabled = false;

      if (!response.ok) {

        showToast((response.data && response.data.error) || "Status gagal diubah.");

        return;

      }

      detailReport = response.data.report;

      reports = reports.map(function (item) { return item.id === detailReport.id ? detailReport : item; });

      elements.detailStatus.className = "lapor-status-badge " + statusClass(detailReport.status);

      elements.detailStatus.textContent = detailReport.status;

      render();

      showToast("Status laporan diperbarui.");
      loadProgress(detailReport.id);

      if (window.ComplexNotifications) window.ComplexNotifications.refresh();

    });

  }

  async function loadProgress(id) {
    var panel = byId("laporProgress");
    panel.textContent = "Memuat riwayat status…";
    var response = await window.CX.api("/reports/" + encodeURIComponent(id));
    if (detailReport?.id !== id) return;
    if (!response.ok) {
      panel.textContent = response.data.error;
      return;
    }
    var history = response.data.history || [];
    panel.replaceChildren();
    if (!history.length) return;
    var title = document.createElement("strong");
    title.textContent = "Riwayat status";
    var list = document.createElement("ul");
    for (var entry of history) {
      var item = document.createElement("li");
      var time = new Date(entry.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
      item.textContent = time + " · " + entry.to + (entry.note ? " · " + entry.note : "");
      list.appendChild(item);
    }
    panel.append(title, list);
  }

  function openDetail(report) {

    if (!report) return;

    detailReport = report;

    elements.detailTitle.textContent = report.title || "Detail laporan";

    elements.detailDate.textContent = formatDate(report.date);

    elements.detailStatus.className = "lapor-status-badge " + statusClass(report.status);

    elements.detailStatus.textContent = report.status || "Belum diatur";

    elements.detailCategory.textContent = report.category || "-";

    elements.detailLocation.textContent = report.location || "-";

    elements.detailReporter.textContent = report.reporter || "-";

    elements.detailDescription.textContent = report.description || "Tidak ada keterangan tambahan.";

    if (isAdmin()) {

      adminPanel().hidden = false;

      byId("laporAdminStatus").value = report.status;

      byId("laporAdminNote").value = report.admin_note || "";

    }

    openModal(elements.detailModal, elements.detailCloseButton);
    loadProgress(report.id);

  }

  function handleSubmit(event) {

    event.preventDefault();

    if (!elements.form.reportValidity()) return;

    var payload = {

      title: elements.titleInput.value.trim(),

      category: CATEGORY_VALUE[elements.category.value],

      date: elements.date.value,

      location: elements.location.value.trim(),

      description: elements.description.value.trim(),

      block_id: elements.blok && elements.blok.value ? Number(elements.blok.value) : null

    };

    if (!payload.title || !payload.category || !payload.location || !payload.description) return;

    var button = elements.form.querySelector("button[type=submit]");

    if (button) button.disabled = true;

    window.CX.api("/api/reports", { method: "POST", body: payload }).then(function (response) {

      if (button) button.disabled = false;

      if (!response.ok) {

        showToast((response.data && response.data.error) || "Laporan gagal dikirim.");

        return;

      }

      reports.unshift(response.data.report);

      closeModal(elements.formModal);

      activeTab = "list";

      elements.search.value = "";

      elements.statusFilter.value = "all";

      render();

      showToast("Laporan berhasil dikirim dan tercatat di server.");

      if (window.ComplexNotifications) window.ComplexNotifications.refresh();

    });

  }

  /* SRS: laporan warga harus tampil di dashboard pengurus dalam 10 detik.
     Halaman menyegarkan daftarnya setiap 10 detik selama tab terlihat. */
  function autoRefresh() {

    window.setInterval(function () {

      if (!document.hidden) load(true);

    }, 10000);

  }

  function load(silent) {

    window.CX.api("/api/reports").then(function (response) {

      if (!response.ok) {

        if (!silent) showToast((response.data && response.data.error) || "Daftar laporan gagal dimuat.");

        return;

      }

      reports = response.data.reports;

      render();

    });

  }

  function bindEvents() {

    elements.openForm.addEventListener("click", openCreateForm);

    elements.form.addEventListener("submit", handleSubmit);

    elements.search.addEventListener("input", render);

    elements.statusFilter.addEventListener("change", render);

    elements.resetFilter.addEventListener("click", function () {

      elements.search.value = "";

      elements.statusFilter.value = "all";

      render();

    });

    elements.tabs.forEach(function (tab) {

      tab.addEventListener("click", function () {

        activeTab = tab.getAttribute("data-tab") || "list";

        render();

      });

      tab.addEventListener("keydown", function (event) {

        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

        event.preventDefault();

        var nextTab = event.key === "ArrowRight" ? elements.tabs[1] : elements.tabs[0];

        nextTab.focus();

        nextTab.click();

      });

    });

    elements.tableBody.addEventListener("click", function (event) {

      var button = event.target.closest("[data-report-id]");

      if (!button) return;

      var report = reports.find(function (item) { return item.id === button.getAttribute("data-report-id"); });

      openDetail(report);

    });

    document.addEventListener("click", function (event) {

      var closeTarget = event.target.closest("[data-close-lapor-modal]");

      if (!closeTarget) return;

      var modal = closeTarget.closest(".lapor-modal");

      closeModal(modal);

    });

    document.addEventListener("keydown", function (event) {

      if (event.key !== "Escape") return;

      var openModals = document.querySelectorAll(".lapor-modal:not([hidden])");

      if (openModals.length) closeModal(openModals[openModals.length - 1]);

    });

  }

  function init() {

    elements.openForm = byId("btnOpenLaporForm");

    elements.formModal = byId("laporFormModal");

    elements.detailModal = byId("laporDetailModal");

    elements.form = byId("laporForm");

    elements.titleInput = byId("laporTitle");

    elements.category = byId("laporCategory");

    elements.date = byId("laporDate");

    elements.location = byId("laporLocation");

    elements.description = byId("laporDescription");

    elements.blok = byId("laporBlok");

    elements.locationButton = byId("btnLaporLokasi");

    elements.search = byId("laporSearch");

    elements.statusFilter = byId("laporStatusFilter");

    elements.tableWrap = byId("laporTableWrap");

    elements.tableBody = byId("laporTableBody");

    elements.emptyState = byId("laporEmptyState");

    elements.emptyTitle = byId("laporEmptyTitle");

    elements.emptyDescription = byId("laporEmptyDescription");

    elements.resultsCount = byId("laporResultsCount");

    elements.resetFilter = byId("btnResetLaporFilter");

    elements.tabs = Array.prototype.slice.call(document.querySelectorAll(".lapor-tab"));

    elements.tabPanel = byId("laporTabPanel");

    elements.toast = byId("laporToast");

    elements.detailTitle = byId("laporDetailTitle");

    elements.detailDate = byId("laporDetailDate");

    elements.detailStatus = byId("laporDetailStatus");

    elements.detailCategory = byId("laporDetailCategory");

    elements.detailLocation = byId("laporDetailLocation");

    elements.detailReporter = byId("laporDetailReporter");

    elements.detailDescription = byId("laporDetailDescription");

    elements.detailCloseButton = elements.detailModal ? elements.detailModal.querySelector(".lapor-modal-close") : null;

    if (!elements.openForm || !elements.form || !elements.tableBody || !elements.detailModal || !elements.formModal || !elements.search || !elements.statusFilter || !elements.tableWrap || !elements.emptyState || !elements.resultsCount || !elements.tabs.length || !elements.tabPanel || !elements.toast) return;

    bindEvents();

    if (elements.locationButton) elements.locationButton.addEventListener("click", useMyLocation);

    render();

    loadBlocks();

    load();

    autoRefresh();

  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });

  else init();

})();
