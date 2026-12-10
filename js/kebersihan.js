/* =========================================================
   COMPLEX - Interaksi halaman Kebersihan
   Jadwal dan laporan sampah diambil dari server:
   /api/cleaning/schedule dan /api/reports (kategori kebersihan).
   Tujuan laporan dicatat sebagai Pengurus RT atau Penanggung
   Jawab Kebersihan.
   ========================================================= */
(function () {
  "use strict";
  var DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  var DEFAULT_RECIPIENT = "Penanggung Jawab Kebersihan";
  var RECIPIENT_VALUE = {
    "Penanggung Jawab Kebersihan": "penanggung_jawab_kebersihan",
    "Pengurus RT": "pengurus_rt",
  };
  var modal = document.getElementById("sampahFormModal");
  var form = document.getElementById("sampahForm");
  var openButton = document.getElementById("btnOpenSampahForm");
  var titleInput = document.getElementById("sampahTitle");
  var locationInput = document.getElementById("sampahLocation");
  var recipientInput = document.getElementById("sampahRecipient");
  var descriptionInput = document.getElementById("sampahDescription");
  var statusList = document.getElementById("statusList");
  var scheduleBody = document.querySelector(".jadwal-table tbody");
  var toast = document.getElementById("kebersihanToast");
  var reports = [];
  var blocks = [];
  var toastTimer = null;
  var lastFocusedElement = null;
  function isAdmin() {
    return !!(window.CX && window.CX.isAdmin);
  }
  function formatDate(value) {
    if (!value) return "-";
    var parts = String(value).split("-");
    if (parts.length !== 3) return value;
    var date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2]),
    );
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  }
  function statusClass(status) {
    var value = String(status || "").toLowerCase();
    if (value === "dikirim") return "status-dikirim";
    if (value === "diproses") return "status-diproses";
    if (value === "selesai") return "status-selesai";
    if (value === "ditolak") return "status-ditolak";
    return "status-dikirim";
  }
  function createElement(tagName, className, text) {
    var element = document.createElement(tagName);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }
  /* Baris jadwal menjadi kolom isian untuk pengurus, dan tetap teks biasa untuk warga. */
  function editableRow(item) {
    var row = document.createElement("tr");

    var dayCell = document.createElement("td");
    var day = document.createElement("select");
    day.className = "form-input";
    day.setAttribute("aria-label", "Hari untuk " + item.area);
    DAYS.forEach(function (name, index) {
      var option = document.createElement("option");
      option.value = String(index + 1);
      option.textContent = name;
      if (index + 1 === item.weekday) option.selected = true;
      day.appendChild(option);
    });
    dayCell.appendChild(day);

    var areaCell = document.createElement("td");
    var area = document.createElement("input");
    area.className = "form-input";
    area.type = "text";
    area.maxLength = 80;
    area.value = item.area;
    area.setAttribute("aria-label", "Area jadwal");
    areaCell.appendChild(area);

    var timeCell = document.createElement("td");
    var start = document.createElement("input");
    start.className = "form-input";
    start.type = "time";
    start.value = item.start;
    start.setAttribute("aria-label", "Jam mulai");
    var end = document.createElement("input");
    end.className = "form-input";
    end.type = "time";
    end.value = item.end;
    end.setAttribute("aria-label", "Jam selesai");
    var save = document.createElement("button");
    save.type = "button";
    save.className = "btn btn-outline-sm";
    save.textContent = "Simpan";
    save.addEventListener("click", function () {
      save.disabled = true;
      window.CX.api("/api/cleaning/schedule/" + item.id, {
        method: "PUT",
        body: {
          weekday: Number(day.value),
          area: area.value.trim(),
          start: start.value,
          end: end.value,
          note: item.note || "",
        },
      }).then(function (response) {
        save.disabled = false;
        if (!response.ok) {
          showToast(
            (response.data && response.data.error) || "Jadwal gagal disimpan.",
          );
          return;
        }
        showToast("Jadwal kebersihan diperbarui.");
        loadSchedule();
      });
    });
    timeCell.appendChild(start);
    timeCell.appendChild(end);
    timeCell.appendChild(save);

    row.appendChild(dayCell);
    row.appendChild(areaCell);
    row.appendChild(timeCell);
    return row;
  }

  function renderSchedule(items) {
    if (!scheduleBody) return;
    var fragment = document.createDocumentFragment();
    items.forEach(function (item) {
      if (isAdmin()) {
        fragment.appendChild(editableRow(item));
        return;
      }
      var row = document.createElement("tr");
      row.appendChild(createElement("td", "", item.day));
      row.appendChild(createElement("td", "", item.area));
      row.appendChild(
        createElement(
          "td",
          "",
          item.start.replace(":", ".") + " - " + item.end.replace(":", "."),
        ),
      );
      fragment.appendChild(row);
    });
    if (!items.length) {
      var row = document.createElement("tr");
      var cell = createElement("td", "", "Jadwal belum diatur pengurus.");
      cell.colSpan = 3;
      row.appendChild(cell);
      fragment.appendChild(row);
    }
    scheduleBody.replaceChildren(fragment);
  }
  /* Pengurus dapat mengubah status laporan langsung dari daftar. */
  function statusControl(report, item) {
    var select = document.createElement("select");
    select.className = "form-input";
    select.setAttribute("aria-label", "Ubah status: " + report.title);
    ["Dikirim", "Diproses", "Selesai", "Ditolak"].forEach(function (name) {
      var option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      if (name === report.status) option.selected = true;
      select.appendChild(option);
    });
    select.addEventListener("change", function () {
      select.disabled = true;
      window.CX.api("/api/reports/" + encodeURIComponent(report.id), {
        method: "PATCH",
        body: { status: select.value.toLowerCase() },
      }).then(function (response) {
        select.disabled = false;
        if (!response.ok) {
          showToast(
            (response.data && response.data.error) || "Status gagal diubah.",
          );
          return;
        }
        reports = reports.map(function (row) {
          return row.id === report.id ? response.data.report : row;
        });
        render();
        showToast("Status laporan diperbarui.");
        if (window.ComplexNotifications) window.ComplexNotifications.refresh();
      });
    });
    item.appendChild(select);
  }
  function render() {
    var fragment = document.createDocumentFragment();
    reports.forEach(function (report) {
      var item = createElement("article", "status-item");
      var title = createElement("h3", "", report.title || "Laporan sampah");
      var date = createElement("p", "", "Dilaporkan " + formatDate(report.date));
      var routing = createElement(
        "p",
        "status-routing",
        "Lokasi: " +
          (report.location || "-") +
          " · Tujuan: " +
          (report.recipient || DEFAULT_RECIPIENT) +
          " · Pelapor: " +
          (report.reporter || "-"),
      );
      var badge = createElement(
        "span",
        "status-badge " + statusClass(report.status),
        report.status || "Dikirim",
      );
      item.appendChild(title);
      item.appendChild(date);
      item.appendChild(routing);
      item.appendChild(badge);
      if (isAdmin()) statusControl(report, item);
      fragment.appendChild(item);
    });
    if (reports.length === 0) {
      fragment.appendChild(
        createElement(
          "p",
          "status-empty",
          "Belum ada laporan sampah. Gunakan tombol Laporkan Sampah untuk membuat laporan baru.",
        ),
      );
    }
    statusList.replaceChildren(fragment);
  }
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 4200);
  }
  function openModal() {
    lastFocusedElement = document.activeElement;
    form.reset();
    recipientInput.value = DEFAULT_RECIPIENT;
    modal.hidden = false;
    document.body.classList.add("kebersihan-modal-open");
    window.setTimeout(function () {
      titleInput.focus();
    }, 0);
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("kebersihan-modal-open");
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus();
    }
  }
  function blockIdOf(area) {
    var found = blocks.find(function (block) {
      return block.name === area;
    });
    return found ? found.id : null;
  }
  function handleSubmit(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    var payload = {
      category: "kebersihan",
      title: titleInput.value.trim(),
      location: locationInput.value,
      recipient: RECIPIENT_VALUE[recipientInput.value],
      description: descriptionInput.value.trim(),
      block_id: blockIdOf(locationInput.value),
    };
    if (!payload.title || !payload.location || !payload.recipient || !payload.description)
      return;
    var button = form.querySelector("button[type=submit]");
    if (button) button.disabled = true;
    window.CX.api("/api/reports", { method: "POST", body: payload }).then(
      function (response) {
        if (button) button.disabled = false;
        if (!response.ok) {
          showToast(
            (response.data && response.data.error) ||
              "Laporan gagal dikirim.",
          );
          return;
        }
        reports.unshift(response.data.report);
        render();
        closeModal();
        showToast(
          "Laporan tercatat untuk " +
            recipientInput.value +
            " dan notifikasi sudah dikirim ke pengurus.",
        );
        if (window.ComplexNotifications) window.ComplexNotifications.refresh();
      },
    );
  }
  function loadSchedule() {
    window.CX.api("/api/cleaning/schedule").then(function (response) {
      if (response.ok) renderSchedule(response.data.schedule);
    });
  }

  function load() {
    loadSchedule();
    window.CX.api("/api/blocks").then(function (response) {
      if (response.ok) blocks = response.data.blocks;
    });
    window.CX.api("/api/reports?category=kebersihan").then(function (response) {
      if (!response.ok) {
        showToast(
          (response.data && response.data.error) ||
            "Daftar laporan gagal dimuat.",
        );
        return;
      }
      reports = response.data.reports;
      render();
    });
  }
  function bindEvents() {
    openButton.addEventListener("click", openModal);
    form.addEventListener("submit", handleSubmit);
    modal.addEventListener("click", function (event) {
      if (event.target.closest("[data-close-sampah-modal]")) {
        closeModal();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !modal.hidden) {
        closeModal();
      }
    });
  }
  render();
  bindEvents();
  load();
})();
