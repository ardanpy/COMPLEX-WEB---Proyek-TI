(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const { api, user } = window.CX;
  const staff = user.role === "security" || user.role === "admin";
  if (staff && new URLSearchParams(location.search).has("buku")) {
    const main = document.querySelector("main");
    main.textContent = "Memuat Buku Tamu…";
    import("./gate.js").then(m => m.openBook(main, user.role)).catch(() => {
      main.textContent = "Buku Tamu gagal dimuat. Coba muat ulang halaman.";
    });
    return;
  }
  let reportRows = [];

  const labels = {
    dikirim: "Baru",
    diproses: "Ditangani",
    selesai: "Selesai",
    ditolak: "Ditolak"
  };

  const icons = {
    home: "M3 10 12 3l9 7 M5 9v12h14V9 M9 21v-8h6v8",
    shield: "M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6z",
    checked: "M12 3 4 6v6c0 5 4 8 8 10 4-2 8-5 8-10V6z M8.5 12l2.5 2.5 4.5-5",
    alert: "M10.5 4 2.8 18a2 2 0 0 0 1.8 3h14.8a2 2 0 0 0 1.8-3L13.5 4a1.7 1.7 0 0 0-3 0z M12 9v5m0 3h.01",
    users: "M3 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2 M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M16 5a3 3 0 0 1 0 6 M18 15a5 5 0 0 1 4 5",
    file: "M14 2H5v20h14V7z M14 2v5h5 M8 12h8m-8 4h6",
    bin: "M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15",
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M10 21h4",
    user: "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2",
    logout: "M9 21H4V3h5 M9 12h12m-5-5 5 5-5 5",
    mail: "M2 4h20v16H2z M3 6l9 7 9-7",
    settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M10 3h4l.5 2 2 1 2-.6 2 3.4-1.6 1.7v3l1.6 1.7-2 3.4-2-.6-2 1-.5 2h-4l-.5-2-2-1-2 .6-2-3.4L5 13.5v-3L3.5 8.8l2-3.4 2 .6 2-1z",
    search: "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M16 16l5 5",
    arrow: "M4 12h16m-6-6 6 6-6 6"
  };

  function drawIcon(host, name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    const path = document.createElementNS(ns, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", icons[name]);
    svg.append(path);
    host.replaceChildren(svg);
  }

  document.querySelectorAll("[data-icon]").forEach(host => {
    drawIcon(host, host.dataset.icon);
  });

  function node(tag, className = "", text) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== undefined) result.textContent = text;
    return result;
  }

  let toastTimer;

  function toast(message) {
    const box = $("securityToast");
    box.textContent = message;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove("show"), 3200);
  }

  function field(parent, title, value) {
    const row = node("div", "detail-row");
    row.append(node("small", "", title), node("span", "", value || "—"));
    parent.append(row);
  }

  function stamp(value) {
    return new Date(value).toLocaleString("id-ID", {
      day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }

  function codeOf(value) {
    const code = String(value || "").trim().toLowerCase();
    if (code === "baru") return "dikirim";
    if (code === "ditangani") return "diproses";
    return code;
  }

  function permitted(status) {
    if (status === "dikirim") return ["diproses", "selesai", "ditolak"];
    if (status === "diproses") return ["selesai", "ditolak"];
    return [];
  }

  function reports() {
    return reportRows.map(row => ({
      id: row.id, title: row.title, category: row.category[0].toUpperCase() + row.category.slice(1),
      date: row.incident_date || row.date, location: row.location_text || row.location,
      reporter: row.reporter_name || row.reporter, description: row.description, status: codeOf(row.status)
    }));
  }

  async function loadReports() {
    const response = await api(staff ? "/security/reports?limit=100" : "/reports?category=keamanan");
    if (!response.ok) return toast(response.data.error);
    reportRows = response.data.items || response.data.reports;
    renderReports();
  }

  let filter = "";
  let selected = null;

  function renderReports() {
    const list = $("reportList");
    const query = $("reportSearch").value.toLowerCase().trim();
    const category = $("category").value;
    list.replaceChildren();

    try {
      const visible = reports().filter(row => {
        const text = [row.title, row.location, row.reporter, row.description].join(" ");
        return (!filter || row.status === filter) &&
          (!category || row.category.toLowerCase() === category) &&
          text.toLowerCase().includes(query);
      });

      for (const report of visible) {
        const button = node("button", "report-row");
        button.type = "button";

        const icon = node("span", "report-icon");
        const iconHost = node("span");
        iconHost.dataset.icon = "checked";
        drawIcon(iconHost, "checked");
        icon.append(iconHost);

        const copy = node("span", "report-copy");
        copy.append(
          node("strong", "", report.title),
          node("small", "", `${report.date}  ·  ${report.location}`)
        );

        const badge = node("span", "status", labels[report.status] || "Belum diketahui");
        if (Object.hasOwn(labels, report.status)) badge.classList.add(report.status);

        button.append(icon, copy, badge);
        button.onclick = () => showReport(report);
        list.append(button);
      }

      $("reportCount").textContent = `${visible.length} laporan`;
      $("reportEmpty").hidden = visible.length > 0;
    } catch {
      $("reportCount").textContent = "—";
      $("reportEmpty").hidden = true;
      list.textContent = "Data laporan belum dapat dimuat.";
    }
  }

  function showReport(report) {
    selected = report;
    $("detailTitle").textContent = report.title;

    const details = $("reportDetails");
    details.replaceChildren();
    field(details, "Status", labels[report.status]);
    field(details, "Waktu dan lokasi", `${report.date} · ${report.location}`);
    field(details, "Pelapor", report.reporter);
    field(details, "Kategori", report.category);
    field(details, "Keterangan", report.description);

    const allowed = staff ? permitted(report.status) : [];
    const select = $("nextStatus");
    select.replaceChildren(new Option("Pilih status baru", ""));

    const actions = {
      diproses: "Proses laporan",
      selesai: "Tandai selesai",
      ditolak: "Tolak laporan"
    };

    allowed.forEach(value => select.add(new Option(actions[value], value)));

    $("reportNote").value = "";
    $("reportForm").hidden = !allowed.length;
    $("reportFeedback").textContent = allowed.length
      ? "" : staff ? "Laporan sudah ditutup." : "";

    $("reportDialog").showModal();
  }

  $("reportForm").onsubmit = async event => {
    event.preventDefault();
    if (!selected || !staff) return;
    const button = event.submitter;
    if (button) button.disabled = true;
    const path = user.role === "admin" ? "/reports/" + selected.id : "/security/reports/" + selected.id + "/status";
    const response = await api(path, { method: "PATCH", body: {
      status: $("nextStatus").value, note: $("reportNote").value.trim()
    } });
    if (button) button.disabled = false;
    if (!response.ok) {
      $("reportFeedback").textContent = response.data.error;
      return;
    }
    $("reportDialog").close();
    await loadReports();
    toast("Status laporan berhasil diperbarui.");
  };

  $("statusFilters").onclick = event => {
    const button = event.target.closest("button[data-status]");
    if (!button) return;
    filter = button.dataset.status;

    for (const item of $("statusFilters").querySelectorAll("button")) {
      item.classList.toggle("active", item === button);
      item.setAttribute("aria-pressed", String(item === button));
    }

    renderReports();
  };

  $("category").onchange = renderReports;
  $("reportSearch").oninput = renderReports;

  // ABSENSI DAN RIWAYAT PER PROFIL

  let openedShift = null;
  let saving = false;

  function renderAttendance(rows) {
    const current = rows.find(row => row.end == null);
    openedShift = current?.start ?? null;

    $("dutyState").textContent = current
      ? `Sedang bertugas sejak ${stamp(current.start)}.`
      : "Belum bertugas. Ambil foto untuk mencatat jam masuk.";

    $("attendanceSave").textContent = current ? "Absen Pulang" : "Absen Masuk";

    const history = $("attendanceHistory");
    history.replaceChildren();

    if (!rows.length) {
      history.append(node("p", "security-note", "Belum ada riwayat kehadiran."));
    }

    for (const row of rows) {
      const item = node("details", "detail-row");
      const minutes = Math.max(0, Math.floor(((row.end ?? Date.now()) - row.start) / 60000));
      const duration = `${Math.floor(minutes / 60)} jam ${minutes % 60} menit`;
      item.append(node("summary", "", `${stamp(row.start)} · ${duration}`));

      for (const [title, timestamp, entry] of [
        ["Masuk", row.start, row.arrival],
        ["Pulang", row.end, row.departure]
      ]) {
        if (!entry) continue;

        item.append(node("strong", "", `${title} · ${stamp(timestamp)}`));

        const photo = node("img");
        photo.src = entry.photo;
        photo.alt = "Foto absen " + title.toLowerCase();
        item.append(photo);
      }

      if (row.note) item.append(node("span", "", row.note));
      history.append(item);
    }
  }

  $("openAttendance").hidden = user.role !== "security";

  async function loadAttendance() {
    const response = await api("/security/attendance");
    if (!response.ok) throw new Error(response.data.error);
    const photo = key => key && { photo: "/files/attendance/" + encodeURIComponent(key) };
    renderAttendance(response.data.items.map(row => ({
      start: Date.parse(row.check_in_at), end: row.check_out_at ? Date.parse(row.check_out_at) : null,
      arrival: photo(row.check_in_photo_key), departure: photo(row.check_out_photo_key), note: row.note
    })));
  }

  $("openAttendance").onclick = async () => {
    $("attendanceForm").reset();
    $("attendanceFeedback").textContent = "";
    try {
      await loadAttendance();
      $("attendanceDialog").showModal();
    } catch (error) { toast(error.message); }
  };

  $("attendanceForm").onsubmit = async event => {
    event.preventDefault();
    if (saving) return;
    saving = true;
    $("attendanceSave").disabled = true;
    $("attendanceFeedback").textContent = "Menyimpan foto…";
    const action = openedShift ? "check-out" : "check-in";
    try {
      const data = new FormData();
      data.append("photo", $("attendancePhoto").files[0]);
      data.append("note", $("attendanceNote").value.trim());
      const response = await api("/security/attendance/" + action, { method: "POST", body: data });
      if (!response.ok) throw new Error(response.data.error);
      $("attendanceForm").reset();
      await loadAttendance();
      $("attendanceFeedback").textContent = action === "check-in" ? "Absen masuk tersimpan." : "Absen pulang tersimpan.";
    } catch (error) {
      $("attendanceFeedback").textContent = error.message;
    } finally {
      saving = false;
      $("attendanceSave").disabled = false;
    }
  };

  for (const button of document.querySelectorAll("[data-close]")) {
    button.onclick = () => {
      if (button.dataset.close === "attendanceDialog" && saving) return;
      $(button.dataset.close).close();
    };
  }

  $("attendanceDialog").addEventListener("cancel", event => {
    if (saving) event.preventDefault();
  });

  // JADWAL DAN KONTAK PETUGAS


  // ADMIN GUARD SCHEDULE V1
  if (user.role === "admin") {
    const open = $("openGuardSchedule");
    const dialog = $("guardScheduleDialog");
    const form = $("guardScheduleForm");
    const feedback = $("guardScheduleFeedback");
    const save = $("saveGuardSchedule");
    const cancel = $("cancelGuardSchedule");

    let scheduleSaving = false;
    let scheduleLoading = false;

    open.hidden = false;

    open.onclick = async () => {
      if (scheduleLoading || scheduleSaving) return;

      scheduleLoading = true;
      form.reset();
      save.disabled = true;
      feedback.textContent = "Memuat daftar petugas...";
      dialog.showModal();

      try {
        const response = await api("/security/guards");

        if (!response.ok) {
          throw new Error(
            response.data?.error || "Gagal memuat jadwal."
          );
        }

        const { candidates, shift } = response.data;

        if (!Array.isArray(candidates) || !shift) {
          throw new Error("Data jadwal tidak tersedia.");
        }

        for (const slot of [1, 2]) {
          const select = form.elements["user_" + slot];
          const phone = $("schedulePhone" + slot);

          select.replaceChildren(
            new Option("Pilih Satpam", ""),
            ...candidates.map(account =>
              new Option(account.full_name, account.id))
          );

          select.value = "";

          select.onchange = () => {
            phone.value = candidates.find(
              account => account.id === select.value
            )?.phone || "";
          };

          select.onchange();
        }

        $("scheduleStart").value = shift.start;
        form.elements.hours.value = shift.hours;

        if (candidates.length < 2) {
          feedback.textContent =
            "Minimal diperlukan dua akun Satpam.";
          return;
        }

        save.disabled = false;
        feedback.textContent = "";

      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        scheduleLoading = false;
      }
    };

    cancel.onclick = () => {
      if (!scheduleSaving && !scheduleLoading) {
        dialog.close();
      }
    };

    dialog.addEventListener("cancel", event => {
      if (scheduleSaving || scheduleLoading) {
        event.preventDefault();
      }
    });

    form.onsubmit = async event => {
      event.preventDefault();

      if (user.role !== "admin" ||
          scheduleSaving || scheduleLoading ||
          save.disabled) return;

      if (!form.reportValidity()) return;

      const body = Object.fromEntries(new FormData(form));

      if (body.user_1 === body.user_2) {
        feedback.textContent =
          "Petugas 1 dan Petugas 2 harus berbeda.";
        return;
      }

      scheduleSaving = true;
      save.disabled = true;
      cancel.disabled = true;
      feedback.textContent = "Menyimpan jadwal...";

      let persisted = false;

      try {
        const response = await api("/admin/guards", {
          method: "PUT",
          body
        });

        if (!response.ok) {
          throw new Error(
            response.data?.error || "Gagal menyimpan jadwal."
          );
        }

        persisted = true;
        feedback.textContent = "Jadwal petugas berhasil disimpan.";
        form.reset();

        try {
          await renderGuards();
        } catch {
          feedback.textContent =
            "Jadwal tersimpan. Muat ulang halaman untuk melihat perubahan.";
        }

      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        scheduleSaving = false;
        save.disabled = persisted;
        cancel.disabled = false;
      }
    };
  }


  // ADMIN ATTENDANCE V1
  if (user.role === "admin") {
    const panel = $("adminAttendancePanel");
    const filter = $("adminAttendanceFilter");
    const select = $("attendanceFilterUser");
    const list = $("adminAttendanceList");
    const status = $("adminAttendanceStatus");
    const prev = $("attendancePrev");
    const next = $("attendanceNext");

    const pageSize = 20;
    let page = 0;
    let hasMore = false;
    let loading = false;
    let appliedFilters = {};

    const makeElement = (tag, className, text) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    };

    function formatAttendanceDate(value) {
      if (!value) return "—";

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) return "—";

      return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
        hourCycle: "h23"
      }).format(date) + " WIB";
    }

    function formatDuration(value) {
      if (value === null || value === undefined) return "—";

      const minutes = Math.floor(Number(value));

      if (!Number.isFinite(minutes) || minutes < 0) return "—";

      return Math.floor(minutes / 60) +
        " jam " + minutes % 60 + " menit";
    }

    function addGuardOption(id, name) {
      if (!id || !name) return;

      if (Array.from(select.options).some(
        option => option.value === String(id)
      )) return;

      select.add(new Option(name, id));
    }

    function addPhotoLink(parent, key, label) {
      if (typeof key !== "string" || !key) return;

      const link = makeElement("a", "", label);

      link.href = "/files/attendance/" + encodeURIComponent(key);
      link.target = "_blank";
      link.rel = "noopener noreferrer";

      parent.append(link);
    }

    function renderAttendanceRecord(row) {
      const record = makeElement("article", "attendance-record");

      const head = makeElement("div", "attendance-record-head");

      head.append(makeElement(
        "strong", "attendance-record-name",
        row.full_name || "Petugas keamanan"
      ));

      const active = [true, 1, "1", "t", "true"].includes(row.on_duty);

      const label = row.check_out_at
        ? "Selesai"
        : active ? "Sedang bertugas" : "Belum check-out";

      head.append(makeElement(
        "span",
        "attendance-state" + (active ? " is-active" : ""),
        label
      ));

      record.append(head);

      const times = makeElement("div", "attendance-times");

      const details = [
        ["Absen masuk", formatAttendanceDate(row.check_in_at)],
        ["Absen keluar", formatAttendanceDate(row.check_out_at)],
        ["Durasi", active && row.duration_minutes == null
          ? "Berjalan" : formatDuration(row.duration_minutes)]
      ];

      for (const [title, value] of details) {
        const item = makeElement("div");

        item.append(
          makeElement("small", "", title),
          makeElement("strong", "", value)
        );

        times.append(item);
      }

      record.append(times);

      if (row.note) {
        record.append(makeElement(
          "p", "attendance-note", "Catatan: " + row.note
        ));
      }

      const photos = makeElement("div", "attendance-photos");

      addPhotoLink(
        photos, row.check_in_photo_key, "Foto absen masuk"
      );

      addPhotoLink(
        photos, row.check_out_photo_key, "Foto absen keluar"
      );

      if (photos.childElementCount) record.append(photos);

      return record;
    }

    async function loadAdminAttendance() {
      if (loading) return;

      loading = true;
      hasMore = false;
      prev.disabled = true;
      next.disabled = true;

      const controls = Array.from(filter.elements).filter(
        element => !element.disabled
      );

      controls.forEach(element => element.disabled = true);

      list.replaceChildren();
      status.textContent = "Memuat riwayat absensi...";

      try {
        const params = new URLSearchParams({
          limit: String(pageSize + 1),
          offset: String(page * pageSize)
        });

        for (const [key, value] of Object.entries(appliedFilters)) {
          if (value) params.set(key, value);
        }

        const response = await api(
          "/admin/attendance?" + params.toString()
        );

        if (!response.ok) {
          throw new Error(response.data?.error ||
            "Gagal memuat absensi.");
        }

        if (!Array.isArray(response.data?.items)) {
          throw new Error("Format respons absensi tidak valid.");
        }

        const rows = response.data.items;

        hasMore = rows.length > pageSize;

        const visibleRows = rows.slice(0, pageSize);

        for (const row of visibleRows) {
          addGuardOption(row.user_id, row.full_name);
          list.append(renderAttendanceRecord(row));
        }

        if (!visibleRows.length) {
          list.append(makeElement(
            "div", "attendance-empty",
            "Belum ada riwayat absensi pada filter ini."
          ));
        }

        status.textContent =
          visibleRows.length + " riwayat ditampilkan.";

      } catch (error) {
        status.textContent = error.message;
      } finally {
        $("attendancePage").textContent = "Halaman " + (page + 1);

        prev.disabled = page === 0;
        next.disabled = !hasMore;

        controls.forEach(element => element.disabled = false);

        loading = false;
      }
    }

    filter.addEventListener("submit", event => {
      event.preventDefault();

      if (loading) return;

      const values = Object.fromEntries(new FormData(filter));

      if (values.from && values.to && values.from > values.to) {
        status.textContent =
          "Tanggal awal tidak boleh melebihi tanggal akhir.";
        return;
      }

      appliedFilters = values;
      page = 0;

      loadAdminAttendance();
    });

    filter.addEventListener("reset", () => {
      if (loading) return;

      appliedFilters = {};
      page = 0;

      setTimeout(loadAdminAttendance, 0);
    });

    prev.addEventListener("click", () => {
      if (page > 0 && !loading) {
        page--;
        loadAdminAttendance();
      }
    });

    next.addEventListener("click", () => {
      if (hasMore && !loading) {
        page++;
        loadAdminAttendance();
      }
    });

    async function loadAttendanceCandidates() {
      try {
        const response = await api("/security/guards");

        if (response.ok &&
          Array.isArray(response.data?.candidates)) {

          for (const account of response.data.candidates) {
            addGuardOption(account.id, account.full_name);
          }
        }
      } catch {
        // Riwayat absensi tetap dapat digunakan.
      }
    }

    panel.hidden = false;

    loadAttendanceCandidates();
    loadAdminAttendance();
  }

  async function renderGuards() {
    const response = await api("/security/guards");
    if (!response.ok) return toast(response.data.error);
    const config = response.data;
    if (!config.shift || config.guards.length !== 2) return;
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(config.shift.start || "");
    const firstStart = match ? Number(match[1]) * 60 + Number(match[2]) : 420;

    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());

    const part = name => Number(parts.find(item => item.type === name).value);
    const minuteNow = part("hour") * 60 + part("minute");
    const elapsed = (minuteNow - firstStart + 1440) % 1440;
    const hours = config.shift.hours * 60;
    const index = elapsed < hours ? 0 : 1;
    const start = (firstStart + index * hours) % 1440;
    const end = index === 0 ? (start + hours) % 1440 : firstStart;

    function clock(minutes) {
      const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
      const mins = String(minutes % 60).padStart(2, "0");
      return `${hours}.${mins}`;
    }

    $("scheduleLabel").textContent = "JADWAL PETUGAS";
    $("currentGuard").textContent = config.guards[index].name || "Petugas keamanan";
    $("shiftRange").textContent = `${clock(start)}–${clock(end)} WIB`;
    $("nextGuard").textContent =
      `Berikutnya: ${config.guards[1 - index].name || "Petugas keamanan"} · ${clock(end)} WIB`;

    const list = $("guardList");
    list.replaceChildren();

    for (const guard of config.guards) {
      const row = node("article", "person-row");
      row.append(node("strong", "", guard.name || "Petugas keamanan"));
      row.append(node("small", "", guard.phone || "Nomor belum diatur"));

      let phone = String(guard.phone || "").replace(/\D/g, "");
      if (phone.startsWith("0")) phone = "62" + phone.slice(1);

      if (/^\d{8,15}$/.test(phone)) {
        const links = node("div", "person-actions");

        const call = node("a", "", "Telepon");
        call.href = "tel:+" + phone;

        const wa = node("a", "", "WhatsApp");
        wa.href = "https://wa.me/" + phone;

        links.append(call, wa);
        row.append(links);
      }

      list.append(row);
    }
  }

  async function renderGuests() {
    const list = $("guestList");
    list.replaceChildren();

    try {
      const response = await api("/security/guests");
      if (!response.ok) throw new Error(response.data.error);
      const active = response.data.items;

      $("guestCount").textContent = `${active.length} aktif`;

      for (const guest of active) {
        const row = node("article", "person-row");
        row.append(
          node("strong", "", guest.visitor_name),
          node("span", "", `${guest.host_block} / ${guest.host_house} · ${guest.purpose}`),
          node("small", "", guest.vehicle_plate || "Tanpa kendaraan"),
          node("small", "", "Berlaku sampai " + stamp(guest.valid_until))
        );
        list.append(row);
      }

      if (!active.length) {
        list.append(node("p", "security-note", "Tidak ada tamu aktif."));
      }
    } catch {
      $("guestCount").textContent = "—";
      list.append(node("p", "security-note", "Data kunjungan belum dapat dibaca."));
    }
  }

  if (!staff) $("guestList").closest("section")?.setAttribute("hidden", "");
  loadReports();
  renderGuards();
  if (staff) renderGuests();
  setInterval(() => {
    if (document.hidden) return;
    loadReports();
    renderGuards();
    if (staff) renderGuests();
  }, 60000);
})();
