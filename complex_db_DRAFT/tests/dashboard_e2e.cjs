const assert = require("node:assert/strict");
const { chromium } = require(process.env.COMPLEX_PLAYWRIGHT_MODULE || "playwright");

const origin = process.env.COMPLEX_QA_URL;
if (!origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || process.env.COMPLEX_QA_DEMO !== "1") {
  throw new Error("Set COMPLEX_QA_URL ke server loopback database demo terpisah dan COMPLEX_QA_DEMO=1.");
}
const password = "Complex#Test2026";
const run = Date.now().toString(36);
const errors = [];
const failedRequests = [];
const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta", dateStyle: "short" }).format(new Date());

async function signedIn(browser, account) {
  const context = await browser.newContext({ baseURL: origin });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (response.url().startsWith(origin) && (response.status() >= 500 || response.status() === 429)) {
      failedRequests.push(response.status() + " " + response.url());
    }
  });
  await page.goto("/index.html", { waitUntil: "domcontentloaded" });
  await page.locator("#loginEmail").fill(account + "@complex.test");
  await page.locator("#loginPassword").fill(password);
  await page.locator("#btnSignIn").click();
  await page.waitForURL("**/beranda.html");
  await page.locator("#homeContent").waitFor();
  return page;
}

async function api(page, path, { method = "GET", data, status = 200, csrf = true } = {}) {
  const headers = { Accept: "application/json" };
  if (method !== "GET") headers.Origin = origin;
  if (method !== "GET" && csrf) {
    headers["X-CSRF-Token"] = await page.evaluate(() => sessionStorage.getItem("cx_api_csrf") || localStorage.getItem("cx_api_csrf"));
  }
  const response = await page.request.fetch(path, { method, headers, data });
  assert.equal(response.status(), status, method + " " + path + " " + (await response.text()));
  return response.json();
}

async function waitForText(page, selector, text) {
  await page.locator(selector).filter({ hasText: text }).first().waitFor();
}

async function visit(page, route) {
  await page.goto(route);
  await page.waitForFunction(() => window.CX?.ready);
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.COMPLEX_CHROME_BIN });
  try {
    const budi = await signedIn(browser, "budi");
    const rateWindowStart = Date.now();
    await budi.locator("#showAllEvents").click();
    await waitForText(budi, "#events", "Agenda QA 4");
    assert.equal(await budi.locator("#events article").count(), 4);
    await budi.locator("#showAllEvents").click();
    assert.equal(await budi.locator("#events article").count(), 3);
    console.log("PASS Beranda dan jadwal acara dari Laravel");
    const admin = await signedIn(browser, "admin");
    const security = await signedIn(browser, "satpam");
    const sari = await signedIn(browser, "sari");
    const picture = { name: "foto-qa.png", mimeType: "image/png" };
    picture.buffer = Buffer.from(await budi.evaluate(() => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 128, height: 128 });
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#36a";
      ctx.fillRect(0, 0, 128, 128);
      return canvas.toDataURL().split(",")[1];
    }), "base64");
    const reportTitle = "Laporan QA " + run;
    await visit(budi, "/lapor.html");
    await budi.locator("#btnOpenLaporForm").click();
    await budi.locator("#laporTitle").fill(reportTitle);
    await budi.locator("#laporCategory").selectOption("Keamanan");
    await budi.locator("#laporDate").fill(date);
    await budi.locator("#laporLocation").fill("Gerbang timur");
    await budi.locator("#laporDescription").fill("Pemeriksaan perangkat penerangan.");
    await budi.locator("#laporForm button[type=submit]").click();
    await waitForText(budi, "#laporTableBody", reportTitle);
    await budi.reload();
    await waitForText(budi, "#laporTableBody", reportTitle);
    const report = (await api(budi, "/reports")).reports.find(row => row.title === reportTitle);
    assert.ok(report);
    await api(sari, "/reports/" + report.id, { status: 404 });
    await api(budi, "/reports/" + report.id, { method: "PATCH", data: { status: "selesai" }, status: 403 });
    await visit(security, "/keamanan.html");
    await security.locator("#reportList button").filter({ hasText: reportTitle }).first().click();
    await security.locator("#nextStatus").selectOption("diproses");
    await security.locator("#reportNote").fill("Catatan internal QA");
    await security.locator("#reportForm button[type=submit]").click();
    await waitForText(security, "#securityToast", "berhasil");
    const detail = await api(budi, "/reports/" + report.id);
    assert.equal(detail.report.status, "Diproses");
    assert.equal(detail.report.admin_note, null);
    assert.ok(detail.history.some(row => row.to === "diproses" && !row.note));
    await budi.reload();
    await budi.locator("#laporTableBody tr").filter({ hasText: reportTitle }).getByRole("button").click();
    await waitForText(budi, "#laporProgress", "diproses");
    console.log("PASS Lapor, pembatasan warga, dan tindak lanjut Satpam");

    await visit(budi, "/kebersihan.html");
    await waitForText(budi, "table", "Senin");
    await budi.locator("#btnOpenSampahForm").click();
    const cleaningTitle = "Sampah QA " + run;
    await budi.locator("#sampahTitle").fill(cleaningTitle);
    await budi.locator("#sampahLocation").selectOption("Jati 1");
    await budi.locator("#sampahDescription").fill("Tempat sampah penuh.");
    await budi.locator("#sampahForm button[type=submit]").click();
    await waitForText(budi, "#statusList", cleaningTitle);
    const schedule = (await api(admin, "/cleaning/schedule")).schedule[0];
    await api(admin, "/cleaning/schedule/" + schedule.id, {
      method: "PUT", data: { weekday: schedule.weekday, area: schedule.area, start: "08:00", end: "10:00" },
    });
    await budi.reload();
    await waitForText(budi, "table", "08.00");
    console.log("PASS Kebersihan, jadwal tersimpan, dan laporan");

    await visit(budi, "/fasilitas.html");
    const facilities = [
      { type: "ambulans", purpose: "Antar pasien", fields: { penjemputan: "Jati 1 No. 52", tujuan: "Rumah sakit", jumlahPasien: "1" } },
      { type: "mushola", purpose: "Kajian / pengajian", fields: { jamSelesai: "12:00", jumlahPeserta: "15" } },
    ];
    for (const facility of facilities) {
      await budi.locator("button[data-service=" + facility.type + "]").click();
      const form = budi.locator("#facilityRequestForm");
      for (const [field, value] of Object.entries({ tanggal: date, jamMulai: "11:00", ...facility.fields })) {
        await form.locator("[name=" + field + "]").fill(value);
      }
      await form.locator("[name=keperluan]").selectOption(facility.purpose);
      await form.locator("[name=consent]").check();
      await form.locator("[type=submit]").click();
      await budi.locator("#facilitySuccessModal").waitFor();
      await budi.keyboard.press("Escape");
    }
    const venue = { facility: "lapangan", applicant_name: "Budi Santoso", applicant_phone: "081200000001",
      address_text: "Jati 1 No. 52", use_date: date, start_time: "13:00", end_time: "14:00",
      purpose: "Acara QA " + run, participant_count: 10 };
    const first = (await api(budi, "/facility/requests", { method: "POST", data: venue, status: 201 })).request;
    const second = (await api(sari, "/facility/requests", { method: "POST", data: { ...venue, applicant_name: "Sari Wulandari" }, status: 201 })).request;
    await api(admin, "/facility/requests/" + first.id, { method: "PATCH", data: { status: "disetujui" } });
    await api(admin, "/facility/requests/" + second.id, { method: "PATCH", data: { status: "disetujui" }, status: 409 });
    await api(sari, "/facility/requests/" + second.id, { method: "PATCH", data: { status: "dibatalkan" } });
    await visit(budi, "/fasilitas.html");
    await waitForText(budi, "#facilityRequestList", first.code);
    assert.ok(!(await api(sari, "/facility/requests?scope=all")).requests.some(row => row.id === first.id));
    console.log("PASS Fasilitas, status, konflik jadwal, pembatalan, dan isolasi");

    await visit(budi, "/komunitas.html");
    const postText = "Posting warga QA " + run;
    await budi.locator("#postText").fill(postText);
    await budi.locator("#mediaInput").setInputFiles(picture);
    await budi.locator("#btnPublish").click();
    await waitForText(budi, "#communityFeed", postText);
    const post = (await api(sari, "/community/posts")).posts.find(item => item.body === postText);
    assert.equal(post.media.length, 1);
    assert.equal((await sari.request.get("/community/photos/" + post.media[0])).status(), 200);
    await visit(sari, "/komunitas.html");
    await waitForText(sari, "#communityFeed", postText);
    const card = sari.locator(".community-post-card").filter({ hasText: postText });
    await card.locator(".community-post-action").first().click();
    await card.locator(".is-liked").waitFor();
    const comment = (await api(sari, "/community/posts/" + post.id + "/comments", {
      method: "POST", data: { body: "Komentar QA " + run }, status: 201,
    })).comment;
    await budi.reload();
    await waitForText(budi, "#communityFeed", "Komentar QA " + run);
    await api(sari, "/community/posts/" + post.id, { method: "DELETE", status: 404 });
    await api(sari, "/community/comments/" + comment.id, { method: "DELETE" });
    await api(budi, "/community/posts/" + post.id, { method: "DELETE" });
    assert.equal((await sari.request.get("/community/photos/" + post.media[0])).status(), 404);
    console.log("PASS Komunitas, posting foto, suka, komentar, dan pembatasan hapus");

    await visit(budi, "/notifikasi.html");
    await budi.locator('[data-category="Komunitas"]').click();
    await waitForText(budi, "#notificationList", "Komentar baru");
    await Promise.all([
      budi.waitForResponse(response => response.url() === origin + "/notifications/read-all" && response.ok()),
      budi.locator("#btnMarkAllRead").click(),
    ]);
    const notifications = await api(budi, "/notifications");
    assert.equal(notifications.unread, 0);
    const notification = notifications.notifications[0];
    await api(sari, "/notifications/" + notification.id + "/read", { method: "POST", csrf: false, status: 403 });
    assert.ok(!(await api(sari, "/notifications")).notifications.some(row => row.id === notification.id));
    console.log("PASS Notifikasi PostgreSQL dan tanda baca lintas sesi");

    // Keempat konteks browser memakai satu IP dan berbagi jendela batas global Laravel.
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 62000 - (Date.now() - rateWindowStart))));
    const secondWindowStart = Date.now();
    await visit(budi, "/profil.html");
    await budi.waitForFunction(() => document.querySelector("#profileNama").value.length > 0);
    const profileName = "Budi Pemeriksa " + run;
    await budi.locator("#profileNama").fill(profileName);
    await budi.locator("#btnSaveProfile").click();
    await waitForText(budi, "#profileDisplayName", profileName);
    await budi.locator("#profilePhotoInput").setInputFiles(picture);
    await budi.waitForFunction(() => document.querySelector("#profilePhoto").naturalWidth > 0);
    await budi.reload();
    await waitForText(budi, "#profileDisplayName", profileName);
    assert.equal((await api(budi, "/profile")).profile.name, profileName);
    await budi.locator("#tabProfileActivity").click();
    await budi.locator(".profile-activity-list").waitFor();
    await waitForText(budi, "#duesList", "150.000");
    const bill = budi.locator("#duesList article").filter({ hasText: "150.000" });
    await bill.locator('input[type="file"]').setInputFiles(picture);
    await bill.getByRole("button", { name: "Kirim bukti bayar" }).click();
    await waitForText(budi, "#duesList", "Menunggu Verifikasi");
    await visit(admin, "/profil.html#iuran");
    const pending = admin.locator("#duesList article").filter({ hasText: "150.000" });
    const [review] = await Promise.all([
      admin.waitForResponse(response => response.url().includes("/admin/dues/proofs/") && response.request().method() === "PATCH"),
      pending.getByRole("button", { name: "Terima bukti" }).click(),
    ]);
    assert.equal(review.status(), 200, await review.text());
    await budi.reload();
    await waitForText(budi, "#duesList", "Lunas");
    assert.ok(!(await api(sari, "/dues")).bills.some(row => Number(row.amount) === 150000));
    console.log("PASS Profil, foto pribadi, riwayat, bukti iuran dan verifikasi");

    await visit(budi, "/sigap.html");
    await budi.locator("#sigapPanicBtn").click();
    await budi.locator("#btnSigapTidak").click();
    assert.ok(!(await api(budi, "/sigap")).alerts.some(row => ["terkirim", "diterima", "menuju_lokasi"].includes(row.status_raw)));
    await budi.locator("#sigapPanicBtn").click();
    await budi.locator("#btnSigapYa").click();
    await waitForText(budi, "#sigapStatusPanel", "terkirim");
    const alert = (await api(budi, "/sigap")).alerts[0];
    await api(budi, "/sigap", { method: "POST", data: {}, status: 409 });
    await visit(security, "/sigap.html");
    await security.getByRole("button", { name: "Tandai diterima" }).first().click();
    await security.getByRole("button", { name: "Satpam menuju lokasi" }).first().click();
    await security.getByRole("button", { name: "Tandai selesai" }).first().click();
    await waitForText(security, "#sigapAdminList", "Tidak ada peringatan aktif");
    assert.equal((await api(budi, "/sigap")).alerts.find(row => row.id === alert.id).status_raw, "selesai");
    assert.ok(!(await api(sari, "/sigap?scope=open")).alerts.some(row => row.id === alert.id));
    console.log("PASS SIGAP, pembatalan dialog, duplikasi, dan respons petugas");

    await visit(security, "/keamanan.html");
    await security.locator("#openAttendance").click();
    for (const label of ["Absen Masuk", "Absen Pulang"]) {
      const save = security.getByRole("button", { name: label, exact: true });
      await save.waitFor();
      await security.locator("#attendancePhoto").setInputFiles(picture);
      await save.click();
      await waitForText(security, "#attendanceFeedback", "tersimpan");
    }
    const attendance = (await api(security, "/security/attendance")).items[0];
    assert.ok(attendance.check_out_at);
    const photo = "/files/attendance/" + attendance.check_in_photo_key;
    assert.equal((await security.request.get(photo)).status(), 200);
    assert.equal((await budi.request.get(photo)).status(), 403);
    await waitForText(security, "#scheduleLabel", "JADWAL PETUGAS");
    console.log("PASS Keamanan, absensi foto dan jadwal petugas");

    const guest = await browser.newContext({ baseURL: origin });
    const guestPage = await guest.newPage();
    guestPage.on("pageerror", error => errors.push(error.message));
    await guestPage.goto("/index.html");
    await guestPage.locator("#btnGuestStart").click();
    await guestPage.waitForURL("**/tamu.html");
    await waitForText(guestPage, "#guestNewsList", "Pengumuman publik QA");
    assert.ok(!(await guestPage.locator("#guestNewsList").innerText()).includes("Pengumuman internal QA"));
    const guestName = "Tamu QA " + run;
    async function submitGuest(name) {
      await guestPage.locator("#guestName").fill(name);
      await guestPage.locator("#guestAddress").fill("Tangerang");
      await guestPage.locator("#guestBlock").selectOption({ label: "Jati 1" });
      await guestPage.locator("#guestHouse").fill("52");
      await guestPage.locator("#guestPurpose").fill("Kunjungan keluarga");
      await guestPage.locator("#guestPlate").fill("B 1234 QA");
      await guestPage.locator("#btnGuestSubmit").click();
      await guestPage.locator("#guestActive").waitFor();
    }
    await submitGuest(guestName);
    await guestPage.reload();
    await waitForText(guestPage, "#guestActiveInfo", "Jati 1 No. 52");
    const visitId = (await api(guestPage, "/guest/home")).my_reports[0].id;
    const other = await browser.newContext({ baseURL: origin });
    const stranger = await other.newPage();
    await stranger.goto("/tamu.html");
    await stranger.locator("#guestForm").waitFor();
    assert.equal((await api(stranger, "/guest/home")).my_reports.length, 0);
    await api(stranger, "/guest/report/" + visitId + "/end", { method: "POST",
      data: { status: "selesai" }, status: 404, csrf: false });
    await other.close();
    await security.reload();
    await waitForText(security, "#guestList", guestName);
    await guestPage.locator("#btnGuestEnd").click();
    await waitForText(guestPage, "#guestHistoryList", "Selesai");
    await security.reload();
    await waitForText(security, "#guestList", "Tidak ada tamu aktif");
    await submitGuest(guestName + " dibatalkan");
    await guestPage.locator("#btnGuestCancel").click();
    await waitForText(guestPage, "#guestHistoryList", "Dibatalkan");
    await guestPage.locator("#btnGuestToLogin").click();
    await guestPage.waitForURL("**/index.html");
    await guest.close();
    console.log("PASS Tamu dari browser, riwayat, selesai, batal, isolasi sesi dan daftar Satpam");

    await new Promise(resolve => setTimeout(resolve, Math.max(0, 62000 - (Date.now() - secondWindowStart))));
    await budi.locator("#btnMsg").click();
    await budi.waitForURL("**/pesan.html");
    await budi.waitForFunction(() => window.CX?.ready);
    await budi.locator("#messageContactSearch").fill("Sari");
    await budi.locator("#contactSearchForm button").click();
    await budi.locator("#messageContacts").getByRole("button", { name: /Sari Wulandari/ }).click();
    const privateMessage = "Pesan privat <b>QA</b> " + run;
    await budi.locator("#messageBody").fill(privateMessage);
    await budi.locator("#messageSend").click();
    await waitForText(budi, "#messageList", privateMessage);
    assert.equal(await budi.locator("#messageList b").count(), 0);
    const budiId = (await api(budi, "/auth/me")).id;
    const sariId = (await api(sari, "/auth/me")).id;
    assert.equal((await api(admin, "/messages/" + budiId)).messages.length, 0);
    const outsideRead = await api(admin, "/messages/" + budiId + "/read", { method: "POST", data: { through: 999999 } });
    assert.equal(outsideRead.updated, 0);
    await api(sari, "/messages/" + budiId, { method: "POST", status: 403, csrf: false, data: { body: "uji" } });
    assert.equal((await api(sari, "/messages")).conversations.find(item => item.id === budiId).unread, 1);
    await visit(sari, "/notifikasi.html");
    await sari.locator("[data-category=Sistem]").click();
    await sari.locator("#notificationList button").filter({ hasText: "Pesan baru" }).click();
    await sari.waitForURL("**/pesan.html?dengan=*");
    await waitForText(sari, "#messageList", privateMessage);
    await sari.waitForFunction(() => document.querySelector("#conversationList").textContent.includes("Budi") &&
      !document.querySelector("#conversationList").textContent.includes("belum dibaca"));
    const reply = "Balasan QA " + run;
    await sari.locator("#messageBody").fill(reply);
    await sari.locator("#messageSend").click();
    await waitForText(sari, "#messageList", reply);
    await visit(budi, "/pesan.html?dengan=" + sariId);
    await waitForText(budi, "#messageList", reply);
    await waitForText(budi, "#messageList .message-outgoing", "Dibaca");
    await security.locator("#btnMsg").click();
    await security.waitForURL("**/pesan.html");
    await security.waitForFunction(() => window.CX?.user.role === "security");
    await security.locator("#searchInput").fill("Keamanan");
    await security.locator("#searchInput").press("Enter");
    await security.waitForURL("**/keamanan.html");
    console.log("PASS Pesan, pencarian penerima, balasan, notifikasi, tanda baca dan privasi");

    await visit(sari, "/profil.html");
    await sari.locator("#btnUbahPassword").click();
    await sari.locator("#passwordLama").fill(password);
    await sari.locator("#passwordBaru").fill("Kepompong#Tiga927!");
    await sari.locator("#passwordUlang").fill("Kepompong#Tiga927!");
    await sari.locator("#btnSimpanPassword").click();
    await waitForText(sari, "#toastNotif", "Password berhasil diubah");
    console.log("PASS Ganti password dari Profil");

    await budi.goto("/admin.html");
    await waitForText(budi, "#adminStatus", "hanya dapat dibuka oleh admin");
    assert.ok(await budi.locator("#adminContent").isHidden());
    await api(budi, "/admin/users", { status: 403 });
    const shiftBefore = (await api(admin, "/security/guards")).shift;
    const assigned = [];
    for (const slot of [1, 2]) {
      const phone = "62800000000" + slot;
      const result = await api(admin, "/admin/users", { method: "POST", status: 201,
        data: { role: "security", full_name: "Satpam QA " + slot, email: `guard${slot}-${run}@complex.test`, phone } });
      assigned.push({ ...result.user, phone });
    }
    await admin.goto("/beranda.html");
    await admin.getByRole("link", { name: "Kelola akun" }).click();
    const form = admin.locator("#adminCreate");
    const accountEmail = "warga-" + run + "@complex.test";
    await form.getByLabel("Nama lengkap").fill("Warga QA Baru");
    await form.getByLabel("Email").fill(accountEmail);
    await form.getByLabel("Blok").selectOption({ label: "Jati 1" });
    await form.getByLabel("Nomor rumah").fill("QA/99");
    await form.getByRole("button", { name: "Buat akun" }).click();
    await waitForText(admin, "#adminStatus", "tidak ditemukan");
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Buat akun" }).click();
    await admin.locator("#adminPassword").waitFor();
    const temporaryPassword = await admin.locator("#adminPasswordValue").inputValue();
    assert.ok(temporaryPassword.length >= 12);
    await admin.getByRole("button", { name: "Selesai" }).click();
    await admin.waitForFunction(() => document.querySelector("#adminPasswordValue").value === "");
    let account = admin.locator("#adminAccounts li").filter({ hasText: accountEmail });
    await account.filter({ hasText: "Jati 1 No. QA/99" }).waitFor();
    await admin.reload();
    account = admin.locator("#adminAccounts li").filter({ hasText: accountEmail });
    await account.getByRole("combobox").selectOption("ditangguhkan");
    admin.once("dialog", dialog => dialog.accept());
    await account.getByRole("button", { name: "Simpan status" }).click();
    await account.filter({ hasText: "Ditangguhkan" }).waitFor();
    admin.once("dialog", dialog => dialog.accept());
    await account.getByRole("button", { name: "Reset password" }).click();
    await admin.locator("#adminPassword").waitFor();
    const replacement = await admin.locator("#adminPasswordValue").inputValue();
    assert.ok(replacement.length >= 12);
    assert.notEqual(replacement, temporaryPassword);
    await admin.getByRole("button", { name: "Selesai" }).click();
    console.log("PASS Admin membuat akun dan rumah, mengubah status, reset password, dan membatasi akses");

    const title = "Pengumuman admin " + run;
    const announcement = admin.locator("#adminAnnouncement");
    await admin.getByText("Terbitkan pengumuman", { exact: true }).first().click();
    await announcement.getByLabel("Judul").fill(title);
    await announcement.getByLabel("Isi pengumuman").fill("Informasi operasional untuk warga.");
    await announcement.getByRole("button").click();
    await waitForText(admin, "#adminAnnouncement [role=status]", "diterbitkan");

    const eventTitle = "Acara admin " + run;
    const event = admin.locator("#adminEvent");
    const upcoming = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    await admin.getByText("Tambahkan acara", { exact: true }).first().click();
    await event.getByLabel("Judul").fill(eventTitle);
    await event.getByLabel("Mulai (WIB)").fill(upcoming + "T13:00");
    await event.getByRole("button").click();
    await waitForText(admin, "#adminEvent [role=status]", "ditambahkan");

    const adminBill = admin.locator("#adminBill");
    const period = "2030-12";
    await admin.getByText("Buat tagihan iuran", { exact: true }).click();
    await adminBill.locator("[name=block_id]").selectOption({ label: "Jati 1" });
    await adminBill.getByLabel("Nomor rumah").fill("52");
    await adminBill.getByLabel("Periode").fill(period);
    await adminBill.getByLabel("Nominal").fill("170000");
    await adminBill.getByLabel("Jatuh tempo").fill(period + "-20");
    await adminBill.getByRole("button").click();
    await waitForText(admin, "#adminBill [role=status]", "Tagihan dibuat");
    assert.ok((await api(budi, "/dues")).bills.some(item => item.period === period + "-01" && Number(item.amount) === 170000));
    assert.ok(!(await api(sari, "/dues")).bills.some(item => item.period === period + "-01"));

    const guards = admin.locator("#adminGuards");
    await admin.getByText("Atur petugas dan shift", { exact: true }).click();
    for (const [index, account] of assigned.entries()) {
      await guards.getByLabel("Petugas " + (index + 1), { exact: true }).selectOption(account.id);
      assert.equal(await guards.getByLabel("Telepon petugas " + (index + 1)).inputValue(), account.phone);
    }
    await guards.getByLabel("Durasi (jam)").fill("8");
    await guards.getByRole("button").click();
    await waitForText(admin, "#adminGuards [role=status]", "disimpan");
    const scheduleAfterAdmin = await api(budi, "/security/guards");
    assert.equal(scheduleAfterAdmin.shift.start, shiftBefore.start);
    assert.equal(Number(scheduleAfterAdmin.shift.hours), 8);
    assert.deepEqual(scheduleAfterAdmin.guards.map(g => g.phone), assigned.map(a => a.phone));

    await budi.goto("/beranda.html");
    await budi.getByText(title, { exact: true }).click();
    await waitForText(budi, "#homeAnnouncementList", "Informasi operasional untuk warga.");
    assert.ok((await api(budi, "/home")).events.some(item => item.title === eventTitle));
    console.log("PASS Admin menerbitkan pengumuman, menambah acara, menerbitkan tagihan, dan mengatur shift");

    const originalNotification = (await api(budi, "/notifications")).notifications.find(item => item.title === title);
    assert.ok(originalNotification);
    const announcementId = (await api(admin, "/admin/announcements")).items.find(item => item.title === title).id;
    const updatedTitle = title + " diperbarui";
    await admin.getByRole("button", { name: "Edit " + title, exact: true }).click();
    await announcement.getByLabel("Judul").fill(updatedTitle);
    await announcement.getByLabel("Kategori").selectOption("komplek");
    await announcement.getByLabel("Isi pengumuman").fill("Isi pengumuman setelah dikoreksi.");
    await announcement.getByRole("button", { name: "Simpan perubahan" }).click();
    await waitForText(admin, "#adminAnnouncement [role=status]", "diperbarui");
    const notificationsAfterEdit = (await api(budi, "/notifications")).notifications;
    assert.equal(notificationsAfterEdit.filter(item => item.title === updatedTitle).length, 1);
    assert.equal(notificationsAfterEdit.find(item => item.id === originalNotification.id).title, updatedTitle);
    await budi.reload();
    await budi.getByText(updatedTitle, { exact: true }).click();
    await waitForText(budi, "#homeAnnouncementList", "Isi pengumuman setelah dikoreksi.");
    const guestView = await browser.newContext({ baseURL: origin });
    const guestNews = await guestView.newPage();
    await guestNews.goto("/tamu.html");
    await waitForText(guestNews, "#guestNews", updatedTitle);
    admin.once("dialog", dialog => dialog.accept());
    await admin.getByRole("button", { name: "Tarik pengumuman " + updatedTitle, exact: true }).click();
    await waitForText(admin, "#adminAnnouncement [role=status]", "ditarik");
    await guestNews.reload();
    await waitForText(guestNews, "#guestNews", "Pengumuman publik QA");
    assert.equal(await guestNews.getByText(updatedTitle, { exact: true }).count(), 0);
    await guestView.close();
    assert.ok(!(await api(budi, "/home")).announcements.some(item => item.id === announcementId));
    assert.ok(!(await api(budi, "/notifications")).notifications.some(item => item.id === originalNotification.id));
    assert.equal((await api(budi, "/notifications/" + originalNotification.id + "/read", { method: "POST" })).changed, 0);
    await api(admin, "/admin/announcements/" + announcementId, { method: "DELETE", status: 404 });
    console.log("PASS Edit dan tarik pengumuman tercermin di Beranda, Notifikasi, dan halaman Tamu");

    const later = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const shiftedTitle = eventTitle + " dijadwal ulang";
    await admin.getByRole("button", { name: "Edit " + eventTitle, exact: true }).click();
    assert.equal(await event.getByLabel("Mulai (WIB)").inputValue(), upcoming + "T13:00");
    await event.getByLabel("Judul").fill(shiftedTitle);
    await event.getByLabel("Mulai (WIB)").fill(later + "T15:30");
    await event.getByLabel("Selesai (WIB)").fill(later + "T17:00");
    await event.getByRole("button", { name: "Simpan perubahan" }).click();
    await waitForText(admin, "#adminEvent [role=status]", "diperbarui");
    const shifted = (await api(budi, "/home")).events.find(item => item.title === shiftedTitle);
    assert.ok(shifted);
    assert.equal(new Date(shifted.starts_at).toISOString(), later + "T08:30:00.000Z");
    await api(budi, "/admin/events/" + shifted.id, { method: "DELETE", status: 403 });
    admin.once("dialog", dialog => dialog.accept());
    await admin.getByRole("button", { name: "Batalkan acara " + shiftedTitle, exact: true }).click();
    await waitForText(admin, "#adminEvent [role=status]", "dibatalkan");
    assert.ok(!(await api(budi, "/home")).events.some(item => item.id === shifted.id));
    console.log("PASS Jadwal acara dapat diubah dalam WIB dan pembatalan tersinkron ke warga");

    const scope = adminBill.getByLabel("Cakupan");
    await scope.selectOption("block");
    await adminBill.locator("[name=block_id]").selectOption({ label: "Jati 1" });
    await adminBill.getByLabel("Periode").fill(period);
    await adminBill.getByLabel("Nominal").fill("190000");
    await adminBill.getByLabel("Jatuh tempo").fill(period + "-20");
    admin.once("dialog", dialog => dialog.accept());
    await adminBill.getByRole("button").click();
    await waitForText(admin, "#adminBill [role=status]", "1 tagihan dibuat. 1 rumah");
    assert.ok(!(await api(sari, "/dues")).bills.some(item => item.period === period + "-01"));
    await scope.selectOption("all");
    assert.ok(await adminBill.locator("[name=block_id]").isHidden());
    admin.once("dialog", dialog => dialog.accept());
    await adminBill.getByRole("button").click();
    await waitForText(admin, "#adminBill [role=status]", "1 tagihan dibuat. 2 rumah");
    admin.once("dialog", dialog => dialog.accept());
    await adminBill.getByRole("button").click();
    await waitForText(admin, "#adminBill [role=status]", "0 tagihan dibuat. 3 rumah");
    const budiBills = (await api(budi, "/dues")).bills.filter(item => item.period === period + "-01");
    const sariBills = (await api(sari, "/dues")).bills.filter(item => item.period === period + "-01");
    assert.deepEqual(budiBills.map(item => Number(item.amount)), [170000]);
    assert.deepEqual(sariBills.map(item => Number(item.amount)), [190000]);
    const invoice = { block_id: null, period, amount: 190000, due_date: period + "-20" };
    await api(budi, "/admin/dues/bills/bulk", { method: "POST", data: invoice, status: 403 });
    console.log("PASS Tagihan massal per blok dan semua rumah melewati tagihan ganda");

    await budi.locator("#nav-logout").click();
    await budi.waitForURL("**/index.html");
    await budi.goto("/profil.html");
    await budi.waitForURL("**/index.html");
    assert.deepEqual(errors, []);
    assert.deepEqual(failedRequests, []);
    console.log("PASS Logout, sesi tertutup, tanpa galat JavaScript/server");
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  if (errors.length) console.error("Galat browser:", errors);
  if (failedRequests.length) console.error("Galat HTTP:", failedRequests);
  process.exitCode = 1;
});
