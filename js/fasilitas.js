/* COMPLEX — Peminjaman fasilitas */
(function () {
  "use strict";

  var requests = [];
  var serviceConfig = {
    ambulans: {
      title: "Peminjaman Ambulans",
      description: "Lengkapi data kebutuhan ambulans.",
    },
    lapangan: {
      title: "Peminjaman Lapangan",
      description: "Lengkapi jadwal dan tujuan penggunaan lapangan.",
    },
    mushola: {
      title: "Peminjaman Mushola",
      description: "Lengkapi jadwal dan tujuan penggunaan mushola.",
    },
  };

  var modal = document.getElementById("facilityRequestModal");
  var successModal = document.getElementById("facilitySuccessModal");
  var form = document.getElementById("facilityRequestForm");
  var fields = document.getElementById("facilityFormFields");
  var serviceInput = document.getElementById("facilityServiceType");
  var requestList = document.getElementById("facilityRequestList");
  var toast = document.getElementById("facilityToast");
  var lastTrigger = null;
  var toastTimer = null;

  function isAdmin() {
    return !!(window.CX && window.CX.isAdmin);
  }

  /* Data pemohon diisi dari sesi server supaya warga tidak mengetik ulang. */
  function prefillApplicant(scope) {
    var user = window.CX && window.CX.user;
    if (!user) return;
    var values = {
      nama: user.name || "",
      telepon: user.phone ? user.phone.replace(/^62/, "0") : "",
      alamat:
        user.block && user.house_number
          ? user.block + " No. " + user.house_number
          : "",
    };
    Object.keys(values).forEach(function (name) {
      var field = scope.querySelector('[name="' + name + '"]');
      if (field && !field.value) field.value = values[name];
    });
  }

  function localDateString() {
    var date = new Date();
    return (
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0")
    );
  }

  function escapeText(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function inputField(label, name, type, options) {
    options = options || {};
    var full = options.full ? " full" : "";
    var required = options.required === false ? "" : " required";
    var placeholder = options.placeholder
      ? ' placeholder="' + escapeText(options.placeholder) + '"'
      : "";
    var min = options.min ? ' min="' + escapeText(options.min) + '"' : "";
    var max = options.max ? ' max="' + escapeText(options.max) + '"' : "";
    var id = "facility-field-" + name;

    if (type === "textarea") {
      return (
        '<div class="facility-form-field' +
        full +
        '">' +
        '<label for="' +
        id +
        '">' +
        label +
        "</label>" +
        '<textarea id="' +
        id +
        '" name="' +
        name +
        '"' +
        required +
        placeholder +
        "></textarea>" +
        "</div>"
      );
    }

    if (type === "select") {
      var optionsHtml = (options.choices || [])
        .map(function (choice) {
          return (
            '<option value="' +
            escapeText(choice.value) +
            '">' +
            escapeText(choice.label) +
            "</option>"
          );
        })
        .join("");
      return (
        '<div class="facility-form-field' +
        full +
        '">' +
        '<label for="' +
        id +
        '">' +
        label +
        "</label>" +
        '<select id="' +
        id +
        '" name="' +
        name +
        '"' +
        required +
        ">" +
        '<option value="">Pilih ' +
        label.toLowerCase() +
        "</option>" +
        optionsHtml +
        "</select></div>"
      );
    }

    return (
      '<div class="facility-form-field' +
      full +
      '">' +
      '<label for="' +
      id +
      '">' +
      label +
      "</label>" +
      '<input id="' +
      id +
      '" name="' +
      name +
      '" type="' +
      type +
      '"' +
      required +
      placeholder +
      min +
      max +
      " />" +
      "</div>"
    );
  }

  function commonFields(type) {
    var dateLabel =
      type === "ambulans" ? "Tanggal kebutuhan" : "Tanggal penggunaan";
    var timeLabel = type === "ambulans" ? "Waktu penjemputan" : "Jam mulai";
    var html =
      '<div class="facility-form-grid">' +
      '<p class="facility-form-section-title">Data pemohon</p>' +
      inputField("Nama lengkap", "nama", "text", {
        placeholder: "Nama sesuai data warga",
      }) +
      inputField("Nomor HP aktif", "telepon", "tel", {
        placeholder: "Contoh: 08xxxxxxxxxx",
      }) +
      inputField("Blok dan nomor rumah", "alamat", "text", {
        full: true,
        placeholder: "Contoh: Jati 2 No. 15",
      }) +
      '<p class="facility-form-section-title">Jadwal</p>' +
      inputField(dateLabel, "tanggal", "date", { min: localDateString() }) +
      inputField(timeLabel, "jamMulai", "time");

    if (type !== "ambulans") {
      html += inputField("Jam selesai", "jamSelesai", "time");
    }
    return html + "</div>";
  }

  function serviceFields(type) {
    var detail = "";
    if (type === "ambulans") {
      detail =
        '<div class="facility-form-grid">' +
        '<p class="facility-form-section-title">Rincian kebutuhan ambulans</p>' +
        inputField("Lokasi penjemputan", "penjemputan", "text", {
          full: true,
          placeholder: "Alamat rumah atau titik penjemputan",
        }) +
        inputField("Tujuan", "tujuan", "text", {
          full: true,
          placeholder: "Rumah sakit atau alamat tujuan",
        }) +
        inputField("Jenis kebutuhan", "keperluan", "select", {
          choices: [
            { value: "Antar pasien", label: "Antar pasien" },
            { value: "Jemput pasien", label: "Jemput pasien" },
            { value: "Kontrol / pemeriksaan", label: "Kontrol / pemeriksaan" },
            { value: "Lainnya", label: "Lainnya" },
          ],
        }) +
        inputField("Jumlah pasien", "jumlahPasien", "number", {
          min: "1",
          max: "5",
          placeholder: "1",
        }) +
        inputField("Catatan tambahan", "catatan", "textarea", {
          full: true,
          required: false,
          placeholder: "Informasi yang perlu diketahui petugas.",
        }) +
        "</div>";
    } else if (type === "lapangan") {
      detail =
        '<div class="facility-form-grid">' +
        '<p class="facility-form-section-title">Rincian penggunaan lapangan</p>' +
        inputField("Jenis kegiatan", "keperluan", "select", {
          choices: [
            { value: "Olahraga warga", label: "Olahraga warga" },
            { value: "Latihan rutin", label: "Latihan rutin" },
            { value: "Kegiatan komunitas", label: "Kegiatan komunitas" },
            { value: "Acara warga", label: "Acara warga" },
            { value: "Lainnya", label: "Lainnya" },
          ],
        }) +
        inputField("Jumlah peserta", "jumlahPeserta", "number", {
          min: "1",
          max: "300",
          placeholder: "Perkiraan peserta",
        }) +
        inputField("Catatan tambahan", "catatan", "textarea", {
          full: true,
          required: false,
          placeholder: "Perlengkapan atau kebutuhan lain.",
        }) +
        "</div>";
    } else {
      detail =
        '<div class="facility-form-grid">' +
        '<p class="facility-form-section-title">Rincian penggunaan mushola</p>' +
        inputField("Jenis kegiatan", "keperluan", "select", {
          choices: [
            { value: "Kajian / pengajian", label: "Kajian / pengajian" },
            {
              value: "Kegiatan keagamaan warga",
              label: "Kegiatan keagamaan warga",
            },
            { value: "Kegiatan sosial warga", label: "Kegiatan sosial warga" },
            { value: "Lainnya", label: "Lainnya" },
          ],
        }) +
        inputField("Jumlah peserta", "jumlahPeserta", "number", {
          min: "1",
          max: "200",
          placeholder: "Perkiraan peserta",
        }) +
        inputField("Catatan tambahan", "catatan", "textarea", {
          full: true,
          required: false,
          placeholder: "Perlengkapan atau penataan yang diperlukan.",
        }) +
        "</div>";
    }

    return commonFields(type) + detail;
  }

  function openModal(type, trigger) {
    if (!serviceConfig[type]) return;
    lastTrigger = trigger || document.activeElement;
    serviceInput.value = type;
    document.getElementById("facilityModalTitle").textContent =
      serviceConfig[type].title;
    document.getElementById("facilityModalDescription").textContent =
      serviceConfig[type].description;
    fields.innerHTML = serviceFields(type);
    form.reset();
    serviceInput.value = type;
    modal.hidden = false;
    document.body.classList.add("facility-modal-open");
    prefillApplicant(fields);
    var first = fields.querySelector("input, select, textarea");
    if (first) first.focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove("facility-modal-open");
    if (lastTrigger && typeof lastTrigger.focus === "function")
      lastTrigger.focus();
  }

  function closeSuccess() {
    successModal.hidden = true;
    document.body.classList.remove("facility-modal-open");
  }

  function formatDate(value) {
    if (!value) return "Tanggal belum dipilih";
    var parts = value.split("-");
    if (parts.length !== 3) return value;
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(
      new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])),
    );
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2800);
  }

  /* Tombol keputusan: pengurus menyetujui atau menolak, pemohon membatalkan. */
  function decisionButton(item, status, text) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "facility-request-status";
    button.textContent = text;
    button.addEventListener("click", function () {
      var note = "";
      if (status === "ditolak") {
        note = window.prompt("Alasan penolakan untuk " + item.code + ":") || "";
        if (!note.trim()) return;
      }
      button.disabled = true;
      window.CX.api("/api/facility/requests/" + encodeURIComponent(item.id), {
        method: "PATCH",
        body: { status: status, note: note.trim() },
      }).then(function (response) {
        button.disabled = false;
        if (!response.ok) {
          showToast(
            (response.data && response.data.error) ||
              "Pengajuan gagal diperbarui.",
          );
          return;
        }
        requests = requests.map(function (row) {
          return row.id === item.id ? response.data.request : row;
        });
        renderRequests();
        showToast("Pengajuan " + item.code + ": " + response.data.request.status + ".");
        if (window.ComplexNotifications) window.ComplexNotifications.refresh();
      });
    });
    return button;
  }

  function renderRequests() {
    if (!Array.isArray(requests) || !requests.length) {
      requestList.innerHTML =
        '<div class="facility-empty-state">' +
        '<span class="facility-empty-state-icon" aria-hidden="true">▤</span>' +
        "<strong>Belum ada pengajuan</strong>" +
        "<span>Pengajuan ambulans, lapangan, dan mushola akan tercatat di sini setelah formulir dikirim.</span>" +
        "</div>";
      return;
    }

    requestList.textContent = "";
    requests.slice(0, 20).forEach(function (item) {
      var row = document.createElement("article");
      row.className = "facility-request-item";

      var main = document.createElement("div");
      main.className = "facility-request-main";

      var title = document.createElement("strong");
      title.textContent = item.title || "Pengajuan fasilitas";

      var detail = document.createElement("span");
      detail.textContent =
        formatDate(item.date) +
        " · " +
        (item.startTime || "Waktu belum dipilih") +
        (item.endTime ? " sampai " + item.endTime : "") +
        " · " +
        (item.applicant || "Warga") +
        (item.code ? " · " + item.code : "");

      main.appendChild(title);
      main.appendChild(detail);

      var status = document.createElement("span");
      status.className = "facility-request-status";
      status.textContent = item.status || "Menunggu konfirmasi";

      row.appendChild(main);
      row.appendChild(status);
      if (item.status_raw === "menunggu_konfirmasi") {
        if (isAdmin()) {
          row.appendChild(decisionButton(item, "disetujui", "Setujui"));
          row.appendChild(decisionButton(item, "ditolak", "Tolak"));
        } else if (item.mine) {
          row.appendChild(decisionButton(item, "dibatalkan", "Batalkan"));
        }
      }
      requestList.appendChild(row);
    });
  }


  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!form.reportValidity()) return;

    var type = serviceInput.value;
    var config = serviceConfig[type];
    if (!config) return;

    var formData = new FormData(form);
    var values = {};
    formData.forEach(function (value, key) {
      if (key !== "consent" && key !== "serviceType")
        values[key] = String(value).trim();
    });

    if (
      values.jamSelesai &&
      values.jamMulai &&
      values.jamSelesai <= values.jamMulai
    ) {
      showToast("Jam selesai harus lebih akhir daripada jam mulai.");
      var endField = form.querySelector('[name="jamSelesai"]');
      if (endField) endField.focus();
      return;
    }

    var payload = {
      facility: type,
      applicant_name: values.nama,
      applicant_phone: values.telepon,
      address_text: values.alamat,
      use_date: values.tanggal,
      start_time: values.jamMulai,
      purpose: values.keperluan,
      notes: values.catatan || "",
    };
    if (type === "ambulans") {
      payload.pickup_location = values.penjemputan;
      payload.destination = values.tujuan;
      payload.patient_count = values.jumlahPasien;
    } else {
      payload.end_time = values.jamSelesai;
      payload.participant_count = values.jumlahPeserta;
    }

    var submit = form.querySelector("button[type=submit]");
    if (submit) submit.disabled = true;

    window.CX.api("/api/facility/requests", {
      method: "POST",
      body: payload,
    }).then(function (response) {
      if (submit) submit.disabled = false;
      if (!response.ok) {
        showToast(
          (response.data && response.data.error) ||
            "Pengajuan gagal dikirim.",
        );
        return;
      }
      var request = response.data.request;
      requests.unshift(request);
      if (window.ComplexNotifications) window.ComplexNotifications.refresh();

      closeModal();
      renderRequests();
      document.getElementById("facilitySuccessText").textContent =
        config.title +
        " untuk " +
        formatDate(request.date) +
        " pukul " +
        request.startTime +
        " tercatat dengan nomor " +
        request.code +
        ". Pengurus akan mengonfirmasi.";
      successModal.hidden = false;
      document.body.classList.add("facility-modal-open");
    });
  });

  document.addEventListener("click", function (event) {
    var opener = event.target.closest("[data-open-request]");
    if (opener) {
      openModal(opener.getAttribute("data-service"), opener);
      return;
    }
    if (event.target.closest("[data-close-request]")) closeModal();
    if (event.target.closest("[data-close-success]")) closeSuccess();
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      if (!modal.hidden) closeModal();
      if (!successModal.hidden) closeSuccess();
    }
  });

  var search = document.getElementById("searchInput");
  if (search) {
    search.addEventListener("input", function () {
      var query = search.value.trim().toLowerCase();
      document.querySelectorAll("[data-service-card]").forEach(function (card) {
        card.hidden =
          query && card.textContent.toLowerCase().indexOf(query) === -1;
      });
      var mapSection = document.querySelector(".facility-map-section");
      var historySection = document.querySelector(".facility-requests-section");
      if (mapSection)
        mapSection.hidden =
          !!query &&
          "peta google maps cluster jati taman royal 3".indexOf(query) === -1;
      if (historySection)
        historySection.hidden =
          !!query && "pengajuan saya riwayat layanan".indexOf(query) === -1;
    });
  }

  function loadRequests() {
    var scope = isAdmin() ? "all" : "mine";
    window.CX.api("/api/facility/requests?scope=" + scope).then(
      function (response) {
        if (!response.ok) {
          showToast(
            (response.data && response.data.error) ||
              "Daftar pengajuan gagal dimuat.",
          );
          return;
        }
        requests = response.data.requests;
        renderRequests();
      },
    );
  }

  renderRequests();
  loadRequests();
})();
