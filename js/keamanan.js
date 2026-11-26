(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const SECURITY_REPORTS = "cx_security_reports_v1";
  const RESIDENT_REPORTS = "cx_lapor_reports_v1";
  const GUARDS = "cx_security_guards_v1";
  const GUEST_DEMO = "cx_security_guest_preview_v1";

  const labels = {
    dikirim: "Baru",
    diproses: "Ditangani",
    selesai: "Selesai",
    ditolak: "Ditolak"
  };

  const residentLabels = {
    diproses: "Diproses",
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

  function read(storage, key, fallback) {
    const raw = storage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  }

  function readList(storage, key, fallback = []) {
    const list = read(storage, key, fallback);
    if (!Array.isArray(list)) throw new Error("Format data tidak sesuai.");
    return list;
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

  function profile() {
    const active = read(sessionStorage, "cx_active_profile", {}) || {};
    const saved = read(localStorage, "cx_profile", {}) || {};
    const account = Object.keys(active).length ? active : saved;
    const name = account.nama || account.namaLengkap ||
      sessionStorage.getItem("cx_nama") || localStorage.getItem("cx_nama") || "Satpam";
    return { name, key: account.uid || account.id || account.email || name };
  }

  // LAPORAN KEAMANAN DAN LAPORAN WARGA

  const seedReports = [
    ["Orang tidak dikenal di Blok B", "Hari ini, 08.30", "Baru", "Blok B"],
    ["Gerbang utama rusak", "Kemarin, 19.15", "Ditangani", "Gerbang utama"],
    ["Kendaraan parkir sembarangan", "12 Okt, 14.00", "Selesai", "Area parkir"],
    ["Lampu jalan mati di Blok C", "10 Okt, 20.40", "Selesai", "Blok C"],
    ["Patroli malam tambahan", "08 Okt, 21.00", "Selesai", "Lingkungan COMPLEX"]
  ].map(([title, dateLabel, status, location], index) => ({
    id: `wireframe-${index + 1}`,
    title, dateLabel, status, location,
    category: "Keamanan",
    description: "Laporan contoh dari halaman Keamanan."
  }));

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

  function reportsFrom(key) {
    return readList(localStorage, key, key === SECURITY_REPORTS ? seedReports : []);
  }

  function reports() {
    return [SECURITY_REPORTS, RESIDENT_REPORTS].flatMap(source =>
      reportsFrom(source).map(row => ({
        id: row.id,
        source,
        title: row.title || "Laporan warga",
        category: row.category || "Keamanan",
        date: row.dateLabel || row.date || "Tanggal belum tersedia",
        location: row.location || row.location_text || "Lokasi belum diisi",
        reporter: row.reporter_name || row.createdBy || "Belum dicantumkan",
        description: row.description || "Belum ada keterangan.",
        status: codeOf(row.status)
      }))
    );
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
      list.textContent = "Data laporan tidak dapat dibaca dari browser ini.";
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

    const allowed = permitted(report.status);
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
      ? "" : "Laporan ini tidak dapat dibuka kembali oleh satpam.";

    $("reportDialog").showModal();
  }

  $("reportForm").onsubmit = event => {
    event.preventDefault();
    if (!selected) return;

    try {
      const rows = reportsFrom(selected.source);
      const index = rows.findIndex(row => row.id === selected.id);
      const next = $("nextStatus").value;
      const current = index < 0 ? "" : codeOf(rows[index].status);

      if (current !== selected.status || !permitted(current).includes(next)) {
        $("reportDialog").close();
        renderReports();
        toast("Status sudah berubah. Buka kembali laporan.");
        return;
      }

      rows[index] = {
        ...rows[index],
        status: selected.source === RESIDENT_REPORTS ? residentLabels[next] : labels[next],
        followUpNote: $("reportNote").value.trim()
      };

      localStorage.setItem(selected.source, JSON.stringify(rows));
      $("reportDialog").close();
      renderReports();
      toast("Status laporan berhasil diperbarui.");
    } catch {
      $("reportFeedback").textContent = "Perubahan belum tersimpan di browser.";
    }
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

  // PENCARIAN MENU PADA TOPBAR

  const menuLinks = [...document.querySelectorAll(".sidebar-nav a[href]")];
  const menuOptions = $("securityMenuOptions");

  for (const link of menuLinks) {
    const name = link.textContent.trim();
    menuOptions.append(new Option(name, name));
  }

  $("topSearch").addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();

    const query = $("topSearch").value.trim().toLocaleLowerCase("id-ID");
    if (!query) return;

    const name = link => link.textContent.trim().toLocaleLowerCase("id-ID");
    const exact = menuLinks.find(link => name(link) === query);
    const matches = menuLinks.filter(link => name(link).includes(query));
    const destination = exact || (matches.length === 1 ? matches[0] : null);

    if (destination) {
      window.location.assign(destination.href);
    } else {
      toast("Pilih nama menu dari daftar, lalu tekan Enter.");
    }
  });

  // ABSENSI DAN RIWAYAT PER PROFIL

  const attendanceKey = () => "cx_officer_attendance_demo:" + profile().key;
  let openedShift = null;
  let ownerKey = null;
  let saving = false;

  async function shrinkPhoto(file) {
    if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new Error("Pilih foto JPG, PNG, atau WebP.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Ukuran foto maksimal 5 MB.");
    }

    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();

      const scale = Math.min(1, 320 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.72);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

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
        if (entry.note) item.append(node("span", "", entry.note));

        const photo = node("img");
        photo.src = entry.photo;
        photo.alt = "Foto absen " + title.toLowerCase();
        item.append(photo);
      }

      history.append(item);
    }
  }

  $("openAttendance").onclick = () => {
    try {
      ownerKey = attendanceKey();
      const rows = readList(sessionStorage, ownerKey);
      $("attendanceForm").reset();
      $("attendanceFeedback").textContent = "";
      renderAttendance(rows);
      $("attendanceDialog").showModal();
    } catch {
      toast("Riwayat absensi tidak dapat dibaca.");
    }
  };

  $("attendanceForm").onsubmit = async event => {
    event.preventDefault();
    if (saving) return;

    saving = true;
    $("attendanceSave").disabled = true;
    $("attendanceFeedback").textContent = "Menyimpan foto…";

    try {
      const photo = await shrinkPhoto($("attendancePhoto").files[0]);
      if (ownerKey !== attendanceKey()) {
        throw new Error("Profil berubah. Buka kembali absensi.");
      }

      const rows = readList(sessionStorage, ownerKey);
      const active = rows.find(row => row.end == null);

      if ((active?.start ?? null) !== openedShift) {
        renderAttendance(rows);
        throw new Error("Status kehadiran berubah. Periksa kembali sebelum menyimpan.");
      }

      const now = Date.now();
      const entry = { photo, note: $("attendanceNote").value.trim() };

      if (active) {
        active.end = now;
        active.departure = entry;
      } else {
        rows.unshift({ start: now, end: null, arrival: entry });
      }

      sessionStorage.setItem(ownerKey, JSON.stringify(rows));
      $("attendanceForm").reset();
      renderAttendance(rows);
      $("attendanceFeedback").textContent = active
        ? "Absen pulang berhasil disimpan."
        : "Absen masuk berhasil disimpan.";
    } catch (error) {
      $("attendanceFeedback").textContent = error.name === "QuotaExceededError"
        ? "Penyimpanan tab penuh. Absensi belum tersimpan."
        : error.message || "Foto belum dapat disimpan.";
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

  function renderGuards() {
    const defaults = {
      shiftStart: "07:00",
      configured: false,
      guards: [{ name: "Petugas Keamanan 1" }, { name: "Petugas Keamanan 2" }]
    };

    let config = defaults;
    try {
      const existing = read(localStorage, GUARDS, defaults);
      if (existing?.guards?.length === 2) config = existing;
    } catch {
      // Gunakan jadwal contoh jika data lama tidak dapat dibaca.
    }

    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(config.shiftStart || "");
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
    const index = elapsed < 720 ? 0 : 1;
    const start = (firstStart + index * 720) % 1440;
    const end = (start + 720) % 1440;

    function clock(minutes) {
      const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
      const mins = String(minutes % 60).padStart(2, "0");
      return `${hours}.${mins}`;
    }

    $("scheduleLabel").textContent = config.configured ? "JADWAL PETUGAS" : "JADWAL CONTOH";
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

  // TAMU AKTIF — DATA CONTOH

  function demoGuests() {
    const saved = read(sessionStorage, GUEST_DEMO, null);
    if (Array.isArray(saved)) return saved;

    const now = Date.now();
    const rows = [
      {
        visitor_name: "Andi Pratama",
        vehicle_plate: "B 1234 XX",
        host_block: "Jati 1",
        host_house: "12",
        purpose: "Kunjungan keluarga",
        visit_start: now - 1800000,
        valid_until: now + 7200000
      },
      {
        visitor_name: "Maya Putri",
        vehicle_plate: null,
        host_block: "Jati 2",
        host_house: "08",
        purpose: "Mengantar barang",
        visit_start: now - 900000,
        valid_until: now + 3600000
      }
    ];

    sessionStorage.setItem(GUEST_DEMO, JSON.stringify(rows));
    return rows;
  }

  function renderGuests() {
    const list = $("guestList");
    list.replaceChildren();

    try {
      const now = Date.now();
      const active = demoGuests().filter(guest =>
        new Date(guest.visit_start).getTime() <= now &&
        new Date(guest.valid_until).getTime() > now
      );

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

  function updateIdentity() {
    try {
      $("topbarUsername").textContent =
        String(profile().name).trim().split(/\s+/)[0] || "Satpam";
    } catch {
      $("topbarUsername").textContent = "Satpam";
    }
  }

  window.addEventListener("storage", event => {
    if ([null, SECURITY_REPORTS, RESIDENT_REPORTS].includes(event.key)) renderReports();
    if (event.key === GUARDS || event.key === null) renderGuards();
  });

  window.addEventListener("pageshow", () => {
    updateIdentity();
    renderReports();
    renderGuards();
    renderGuests();
  });

  updateIdentity();
  renderReports();
  renderGuards();
  renderGuests();

  setInterval(() => {
    renderGuards();
    renderGuests();
  }, 60000);
})();