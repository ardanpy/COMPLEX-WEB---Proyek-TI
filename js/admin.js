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

function syncUnit() {
  unit.hidden = role.value !== "warga";
  unit.disabled = unit.hidden;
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
filter.addEventListener("change", () => loadAccounts());
previous.addEventListener("click", () => loadAccounts(Math.max(0, offset - pageSize)));
next.addEventListener("click", () => loadAccounts(offset + pageSize));
create.addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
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
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
  }
});

for (const [id, path, success, method = "POST"] of [
  ["adminAnnouncement", "/admin/announcements", "Pengumuman diterbitkan."],
  ["adminEvent", "/admin/events", "Acara ditambahkan."],
  ["adminBill", "/admin/dues/bills", "Tagihan dibuat."],
  ["adminGuards", "/admin/guards", "Jadwal petugas disimpan.", "PUT"],
]) {
  const form = byId(id);
  const feedback = form.querySelector('[role="status"]');
  form.addEventListener("submit", async event => {
    event.preventDefault();
    event.submitter.disabled = true;
    feedback.textContent = "";
    try {
      await api(path, { method, csrf: true, body: Object.fromEntries(new FormData(form)) });
      feedback.textContent = success;
      if (method === "POST") form.reset();
    } catch (error) {
      showError(error, feedback);
    } finally {
      event.submitter.disabled = false;
    }
  });
}

async function loadGuardSchedule() {
  try {
    const { guards, shift } = await api("/security/guards");
    for (const guard of guards) {
      guardForm.elements["name_" + guard.slot].value = guard.name;
      guardForm.elements["phone_" + guard.slot].value = guard.phone ?? "";
    }
    guardForm.elements.start.value = shift.start;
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
    for (const form of [create, byId("adminBill")]) {
      form.elements.block_id.replaceChildren(new Option("Pilih blok", ""),
        ...blocks.map(block => new Option(block.name, block.id)));
    }
    syncUnit();
    byId("adminContent").hidden = false;
    status.textContent = "";
    await Promise.all([loadAccounts(), loadGuardSchedule()]);
  }
} catch (error) {
  showError(error);
}
