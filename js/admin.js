import { api } from "./api.js";
import { goToLogin } from "./logout.js";

const byId = id => document.getElementById(id);
const status = byId("adminStatus");
const listStatus = byId("adminListStatus");
const list = byId("adminAccounts");
const create = byId("adminCreate");
const role = create.elements.role;
const unit = byId("adminUnit");
const filter = byId("adminFilter");
const previous = byId("adminPrev");
const next = byId("adminNext");
const passwordDialog = byId("adminPassword");
const passwordValue = byId("adminPasswordValue");
const guardForm = byId("adminGuards");
const billForm = byId("adminBill");
const pageSize = 25;
const roleLabels = { admin: "Admin", warga: "Warga", security: "Satpam" };
const statusLabels = { aktif: "Aktif", nonaktif: "Nonaktif", ditangguhkan: "Ditangguhkan" };
let offset = 0;
let revision = 0;

function showError(error, target = status) {
  if (error.status === 401) goToLogin();
  else target.textContent = error.message;
}

function showPassword(result) {
  passwordValue.value = result.temp_password;
  byId("adminPasswordNote").textContent = result.note;
  passwordDialog.showModal();
  passwordValue.select();
}

passwordDialog.addEventListener("close", () => { passwordValue.value = ""; });
window.addEventListener("pagehide", () => {
  passwordValue.value = "";
  if (passwordDialog.open) passwordDialog.close();
});
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });

const houseInput = create.elements.house_number;
const blockInput = create.elements.block_id;
const houseFeedback = byId("houseAvailability");
const createButton = create.querySelector('button[type="submit"]');

let houseCheckRevision = 0;
let houseCheckTimer;
let houseReady = false;
let creatingAccount = false;

function syncCreateButton() {
  createButton.disabled =
    creatingAccount || (role.value === "warga" && !houseReady);
}

function houseMessage(message, state = "") {
  houseFeedback.textContent = message;
  houseFeedback.dataset.state = state;
  houseInput.setAttribute(
    "aria-invalid",
    state === "error" ? "true" : "false"
  );
}

function scheduleHouseCheck() {
  clearTimeout(houseCheckTimer);

  const current = ++houseCheckRevision;
  houseReady = false;

  if (role.value !== "warga") {
    houseMessage("");
    syncCreateButton();
    return;
  }

  syncCreateButton();

  const block = blockInput.value;
  const number = houseInput.value.trim().toUpperCase();

  if (!block || !number) {
    houseMessage("Pilih blok dan isi nomor rumah.");
    return;
  }

  if (!/^[A-Z0-9/-]{1,10}$/.test(number)) {
    houseMessage("Nomor rumah tidak valid.", "error");
    return;
  }

  houseMessage("Memeriksa ketersediaan rumah...", "checking");

  houseCheckTimer = setTimeout(async () => {
    try {
      const query = new URLSearchParams({
        block_id: block,
        house_number: number
      });

      const result = await api(
        "/admin/users/house-availability?" + query
      );

      if (current !== houseCheckRevision) return;

      houseReady = result.available === true;

      if (!houseReady) {
        houseMessage(
          "Nomor rumah ini sudah digunakan oleh akun warga lain.",
          "error"
        );
      } else if (result.registered) {
        houseMessage("Nomor rumah tersedia.", "success");
      } else {
        houseMessage(
          "Rumah baru tersedia dan akan didaftarkan otomatis.",
          "success"
        );
      }
    } catch (error) {
      if (current !== houseCheckRevision) return;

      houseReady = false;
      houseMessage(
        "Ketersediaan rumah gagal diperiksa. Coba kembali.",
        "error"
      );

      if (error.status === 401) goToLogin();
    } finally {
      if (current === houseCheckRevision) {
        syncCreateButton();
      }
    }
  }, 350);
}

function syncUnit() {
  unit.hidden = role.value !== "warga";
  unit.disabled = unit.hidden;
  create.elements.phone.required = true;
  scheduleHouseCheck();
}

function actionButton(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-outline";
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

function accountRow(account) {
  const row = document.createElement("li");
  const info = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = account.full_name;
  const details = document.createElement("p");
  details.textContent = [account.email, roleLabels[account.role], statusLabels[account.status],
    account.activated_at ? "OTP terverifikasi" : "Menunggu OTP",
    [account.block, account.house_number].filter(Boolean).join(" No. ")].filter(Boolean).join(" · ");
  info.append(name, details);

  const securityInfo = document.createElement("p");
  const level = Number(account.lockout_level);
  const locked = account.locked_until &&
    new Date(account.locked_until).getTime() > Date.now();

  if (account.security_suspended_at) {
    securityInfo.textContent =
      "Suspend keamanan - pemulihan melalui Admin";
  } else if (account.security_review_required_at) {
    securityInfo.textContent =
      "Security review diperlukan - Level " + level;
  } else if (locked) {
    securityInfo.textContent =
      "Terkunci - Level " + level +
      " hingga " +
      new Date(account.locked_until).toLocaleString("id-ID");
  } else if (account.lockout_level == null) {
    securityInfo.textContent =
      "Informasi keamanan belum tersedia";
  } else if (level > 0) {
    securityInfo.textContent =
      "Riwayat penguncian - Level " + level;
  } else {
    securityInfo.textContent = "Keamanan akun: Normal";
  }

  info.append(securityInfo);
  row.append(info);
  if (account.role === "admin") return row;

  const actions = document.createElement("div");
  actions.className = "admin-actions";
  const select = document.createElement("select");
  select.className = "form-input";
  select.setAttribute("aria-label", "Status " + account.email);
  select.replaceChildren(...Object.entries(statusLabels).map(([value, label]) => new Option(label, value)));
  select.value = account.status;
  const path = "/admin/users/" + encodeURIComponent(account.id);

  function securityAction(label, recovery = false) {
    const button = actionButton(label, async () => {
      if (recovery && !window.confirm(
        "Apakah identitas pengguna sudah diverifikasi?"
      )) return;

      const reason = window.prompt(
        recovery ? "Alasan pemulihan akun:" :
                   "Alasan penangguhan akun:"
      );

      if (reason === null) return;

      const cleanReason = reason.trim();

      if (cleanReason.length < 10 || cleanReason.length > 500) {
        status.textContent =
          "Alasan harus terdiri dari 10 sampai 500 karakter.";
        return;
      }

      if (!window.confirm(
        recovery ? "Lanjutkan pemulihan akun?" :
                   "Tangguhkan akun dan cabut seluruh sesi?"
      )) return;

      button.disabled = true;

      try {
        const body = { reason: cleanReason };

        if (recovery) {
          body.identity_verified = true;
        }

        const result = await api(
          path + (recovery
            ? "/security-recover"
            : "/security-suspend"),
          {
            method: "POST",
            body,
            csrf: true
          }
        );

        status.textContent = recovery
          ? "Pemulihan akun berhasil. Aktivasi OTP diperlukan."
          : "Akun berhasil ditangguhkan.";

        if (recovery) showPassword(result);

        await loadAccounts(offset);
      } catch (error) {
        showError(error);
      } finally {
        button.disabled = false;
      }
    });

    return button;
  }

  if (account.security_suspended_at) {
    actions.append(securityAction("Pulihkan akun", true));
    row.append(actions);
    return row;
  }

  if (account.security_review_required_at &&
      account.status === "aktif") {
    actions.append(securityAction("Suspend keamanan"));
    row.append(actions);
    return row;
  }

  const update = actionButton("Simpan status", async () => {
    if (select.value === account.status) return;
    if (!window.confirm("Ubah status akun " + account.email + "?")) return;
    update.disabled = reset.disabled = select.disabled = true;
    try {
      await api(path + "/status", { method: "PATCH", body: { status: select.value }, csrf: true });
      status.textContent = "Status akun " + account.email + " diperbarui.";
      await loadAccounts(offset);
    } catch (error) {
      showError(error);
    } finally {
      update.disabled = reset.disabled = select.disabled = false;
    }
  });
  const reset = actionButton("Reset password", async () => {
    if (!window.confirm("Reset password untuk " + account.email + "? Akun perlu aktivasi OTP ulang.")) return;
    update.disabled = reset.disabled = select.disabled = true;
    try {
      const result = await api(path + "/reset-password", { method: "POST", csrf: true });
      showPassword(result);
      await loadAccounts(offset);
    } catch (error) {
      showError(error);
    } finally {
      update.disabled = reset.disabled = select.disabled = false;
    }
  });
  actions.append(select, update, reset);
  if (!account.security_review_required_at &&
      !account.security_suspended_at) {

    const archiveButton = actionButton(
      "Hapus akun",
      async () => {

        const reason = window.prompt(
          "Masukkan alasan penghapusan akun:"
        );

        if (reason === null) return;

        const cleanReason = reason.trim();

        if (cleanReason.length < 10 ||
            cleanReason.length > 500) {
          status.textContent =
            "Alasan penghapusan harus 10 sampai 500 karakter.";
          return;
        }

        if (!window.confirm(
          "Hapus akun " + account.full_name +
          "? Pengguna tidak dapat login kembali."
        )) return;

        archiveButton.disabled = true;

        try {
          await api(path + "/archive", {
            method: "POST",
            body: { reason: cleanReason },
            csrf: true
          });

          status.textContent =
            "Akun berhasil dihapus.";

          scheduleHouseCheck();

          await loadAccounts();

          if (account.role === "security") {
            await loadGuardSchedule();
          }

        } catch (error) {
          showError(error);
        } finally {
          archiveButton.disabled = false;
        }
      }
    );

    archiveButton.classList.add("admin-delete-button");

    actions.append(archiveButton);
  }

  row.append(actions);
  return row;
}

async function loadAccounts(position = 0) {
  const current = ++revision;
  previous.disabled = next.disabled = true;
  listStatus.textContent = "Memuat daftar…";
  const query = new URLSearchParams({ limit: pageSize + 1, offset: position, role: filter.value });
  try {
    const { items } = await api("/admin/users?" + query);
    if (current !== revision) return;
    offset = position;
    list.replaceChildren(...items.slice(0, pageSize).map(accountRow));
    listStatus.textContent = items.length ? "" : "Belum ada akun untuk filter ini.";
    previous.disabled = offset === 0;
    next.disabled = items.length <= pageSize;
  } catch (error) {
    if (current === revision) {
      list.replaceChildren();
      showError(error, listStatus);
    }
  }
}

role.addEventListener("change", syncUnit);
houseInput.addEventListener("input", scheduleHouseCheck);
blockInput.addEventListener("change", scheduleHouseCheck);
filter.addEventListener("change", () => loadAccounts());
previous.addEventListener("click", () => loadAccounts(Math.max(0, offset - pageSize)));
next.addEventListener("click", () => loadAccounts(offset + pageSize));
create.addEventListener("submit", async event => {
  event.preventDefault();
  if (creatingAccount ||
      (role.value === "warga" && !houseReady)) return;

  creatingAccount = true;
  syncCreateButton();
  status.textContent = "";
  try {
    const body = Object.fromEntries(new FormData(create));
    const result = await api("/admin/users", { body, csrf: true });
    status.textContent = "Akun " + result.user.email + " dibuat.";
    create.reset();
    syncUnit();
    filter.value = "";
    showPassword(result);
    await loadAccounts();
    if (body.role === "security") await loadGuardSchedule();
  } catch (error) {
    showError(error);
  } finally {
    creatingAccount = false;
    scheduleHouseCheck();
  }
});

guardForm.addEventListener("submit", async event => {
  event.preventDefault();
  const feedback = guardForm.querySelector('[role="status"]');
  event.submitter.disabled = true;
  feedback.textContent = "";
  try {
    await api("/admin/guards", { method: "PUT", csrf: true, body: Object.fromEntries(new FormData(guardForm)) });
    for (const slot of [1, 2]) {
      guardForm.elements["user_" + slot].value = "";
      byId("guardPhone" + slot).value = "";
    }
    feedback.textContent = "Jadwal petugas disimpan.";
  } catch (error) {
    showError(error, feedback);
  } finally {
    event.submitter.disabled = false;
  }
});

function manageContent({ panelId, path, fields, created, updated, removeLabel, removed }) {
  const panel = byId(panelId);
  const form = panel.querySelector("form");
  const list = panel.querySelector("ul");
  const feedback = form.querySelector('[role="status"]');
  const submit = form.querySelector('[type="submit"]');
  const stop = form.querySelector("[data-stop-edit]");
  const prev = panel.querySelector("[data-prev]");
  const more = panel.querySelector("[data-next]");
  const initialLabel = submit.textContent;
  let offset = 0;
  let selected = null;
  let revision = 0;

  function stopEditing() {
    selected = null;
    form.reset();
    submit.textContent = initialLabel;
    stop.hidden = true;
  }

  async function load(position = 0) {
    const current = ++revision;
    prev.disabled = more.disabled = true;
    try {
      const query = new URLSearchParams({ limit: pageSize + 1, offset: position });
      const { items } = await api(path + "?" + query);
      if (revision !== current) return;
      offset = position;
      list.replaceChildren(...items.slice(0, pageSize).map(row));
      prev.disabled = offset === 0;
      more.disabled = items.length <= pageSize;
    } catch (error) {
      if (revision === current) showError(error, feedback);
    }
  }

  function row(item) {
    const li = document.createElement("li");
    const info = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = item.title;
    const detail = document.createElement("p");
    detail.textContent = item.starts_at ? item.starts_at.replace("T", " ") + " WIB" : item.category;
    info.append(name, detail);
    const actions = document.createElement("div");
    actions.className = "admin-actions";
    const edit = actionButton("Edit", () => {
      selected = item.id;
      for (const field of fields) form.elements[field].value = item[field] ?? "";
      submit.textContent = "Simpan perubahan";
      feedback.textContent = "";
      stop.hidden = false;
      form.elements.title.focus();
    });
    edit.setAttribute("aria-label", "Edit " + item.title);
    const remove = actionButton(removeLabel, async () => {
      if (!window.confirm(removeLabel + ' "' + item.title + '"?')) return;
      remove.disabled = edit.disabled = true;
      try {
        await api(path + "/" + item.id, { method: "DELETE", csrf: true });
        if (selected === item.id) stopEditing();
        feedback.textContent = removed;
        await load();
      } catch (error) {
        showError(error, feedback);
      } finally {
        remove.disabled = edit.disabled = false;
      }
    });
    remove.setAttribute("aria-label", removeLabel + " " + item.title);
    actions.append(edit, remove);
    li.append(info, actions);
    return li;
  }

  panel.addEventListener("toggle", () => { if (panel.open) load(); });
  prev.addEventListener("click", () => load(offset - pageSize));
  more.addEventListener("click", () => load(offset + pageSize));
  stop.addEventListener("click", stopEditing);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const id = selected;
    const body = Object.fromEntries(new FormData(form));
    const controls = Array.from(form.elements).filter(control => !control.disabled);
    controls.forEach(control => { control.disabled = true; });
    list.inert = true;
    feedback.textContent = "";
    try {
      await api(id ? path + "/" + id : path, { method: id ? "PUT" : "POST", body, csrf: true });
      stopEditing();
      feedback.textContent = id ? updated : created;
      await load();
    } catch (error) {
      showError(error, feedback);
    } finally {
      list.inert = false;
      controls.forEach(control => { control.disabled = false; });
    }
  });
}

manageContent({
  panelId: "adminAnnouncementsPanel", path: "/admin/announcements",
  fields: ["title", "body", "category"], created: "Pengumuman diterbitkan.",
  updated: "Pengumuman diperbarui.", removeLabel: "Tarik pengumuman", removed: "Pengumuman ditarik.",
});
manageContent({
  panelId: "adminEventsPanel", path: "/admin/events",
  fields: ["title", "location", "description", "starts_at", "ends_at"], created: "Acara ditambahkan.",
  updated: "Acara diperbarui.", removeLabel: "Batalkan acara", removed: "Acara dibatalkan.",
});

function syncBillScope() {
  const scope = billForm.elements.scope.value;
  const block = billForm.querySelector("[data-bill-block]");
  const unit = billForm.querySelector("[data-bill-unit]");
  block.hidden = billForm.elements.block_id.disabled = scope === "all";
  unit.hidden = billForm.elements.house_number.disabled = scope !== "unit";
}

billForm.elements.scope.addEventListener("change", syncBillScope);
billForm.addEventListener("submit", async event => {
  event.preventDefault();
  const { scope, ...body } = Object.fromEntries(new FormData(billForm));
  const bulk = scope !== "unit";
  const target = scope === "all" ? "semua rumah terdaftar" : "rumah terdaftar di blok yang dipilih";
  if (bulk && !window.confirm("Buat tagihan periode " + body.period + " untuk " + target + "?")) return;
  if (scope === "all") body.block_id = null;
  const feedback = billForm.querySelector('[role="status"]');
  const controls = Array.from(billForm.elements).filter(control => !control.disabled);
  controls.forEach(control => { control.disabled = true; });
  feedback.textContent = "";
  try {
    const result = await api("/admin/dues/bills" + (bulk ? "/bulk" : ""), { body, csrf: true });
    feedback.textContent = bulk
      ? result.created + " tagihan dibuat. " + result.skipped + " rumah sudah memiliki tagihan periode ini."
      : "Tagihan dibuat.";
    if (!bulk) billForm.reset();
  } catch (error) {
    showError(error, feedback);
  } finally {
    controls.forEach(control => { control.disabled = false; });
    syncBillScope();
  }
});

async function loadGuardSchedule() {
  try {
    const { guards, shift, candidates } = await api("/security/guards");
    for (const guard of guards) {
      const select = guardForm.elements["user_" + guard.slot];
      const phone = byId("guardPhone" + guard.slot);
      select.replaceChildren(new Option("Pilih Satpam", ""),
        ...candidates.map(account => new Option(account.full_name, account.id)));
      select.value = "";
      const syncPhone = () => {
        phone.value = candidates.find(account => account.id === select.value)?.phone || "";
      };
      select.onchange = syncPhone;
      syncPhone();
    }
    byId("guardStart").value = shift.start;
    guardForm.elements.hours.value = shift.hours;
    guardForm.querySelector("button").disabled = false;
  } catch (error) {
    showError(error, guardForm.querySelector('[role="status"]'));
  }
}

try {
  const { profile } = await api("/profile");
  byId("nav-logout").hidden = false;
  if (profile.role !== "admin") {
    status.textContent = "Halaman ini hanya dapat dibuka oleh admin.";
  } else {
    const { blocks } = await api("/blocks");
    for (const form of [create, billForm]) {
      form.elements.block_id.replaceChildren(new Option("Pilih blok", ""),
        ...blocks.map(block => new Option(block.name, block.id)));
    }
    syncUnit();
    syncBillScope();
    byId("adminContent").hidden = false;
    status.textContent = "";
    await Promise.all([loadAccounts(), loadGuardSchedule()]);
  }
} catch (error) {
  showError(error);
}
