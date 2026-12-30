import { watchGate, readGate } from "./gate-sync.js?v=1";
import { api } from "./api.js";

const byId = id => document.getElementById(id);
const form = byId("guestForm");
const activeBox = byId("guestActive");
const feedback = byId("guestSessionStatus");
const retry = byId("guestRetry");
const block = byId("guestBlock");
const date = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
});
const labels = { menunggu_verifikasi: "Menunggu verifikasi", ditolak: "Ditolak", aktif: "Aktif", selesai: "Selesai", dibatalkan: "Dibatalkan", kedaluwarsa: "Kedaluwarsa" };
let active = null;

const one = byId("one");
const two = byId("two");
let busy = false;
let revision = 0;
const sync = watchGate(refreshVisit,
  () => Boolean(active) && !busy && retry.hidden,
  () => active?.status === "aktif" ? 4000 : 3000);

function step(second, focus = true) {
  one.hidden = one.disabled = second;
  two.hidden = two.disabled = !second;
  byId(second ? "first" : "second").removeAttribute("aria-current");
  byId(second ? "second" : "first").setAttribute("aria-current", "step");
  if (focus) (second ? block : byId("guestName")).focus();
}

function notice(text, error = false) {
  feedback.textContent = text;
  feedback.toggleAttribute("data-error", error);
  if (text) feedback.focus();
}

function validStep(panel) {
  for (const field of panel.querySelectorAll("input, select")) {
    field.setCustomValidity(field.required && !field.value.trim() ? "Lengkapi bagian ini." : "");
    if (!field.reportValidity()) return false;
  }
  return true;
}

function forward() {
  if (busy || !validStep(one)) return;
  notice("");
  step(true);
}

form.addEventListener("input", event => event.target.setCustomValidity?.(""));
form.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.isComposing && two.hidden && event.target.tagName === "INPUT") {
    event.preventDefault();
    forward();
  }
});
byId("next").addEventListener("click", forward);
byId("prev").addEventListener("click", () => {
  if (!busy) {
    notice("");
    step(false);
  }
});

function render(home) {
  const selected = block.value;
  block.replaceChildren(new Option("Pilih blok", ""));
  for (const item of home.blocks) block.add(new Option(item.name, item.id));
  block.value = selected;
  if (block.selectedIndex < 0) block.selectedIndex = 0;

  active = home.my_reports.find(report => report.is_active || (report.status === "menunggu_verifikasi" && report.seconds_left > 0));
  activeBox.hidden = !active;
  form.hidden = Boolean(active);
  byId("btnGuestCancel").hidden = active?.status !== "menunggu_verifikasi";
  if (active) {
    form.reset();
    step(false, false);
    byId("guestActiveInfo").textContent = active.status === "menunggu_verifikasi" ? "Menunggu verifikasi. Tunjukkan identitas Anda kepada Satpam di gerbang." : "Disetujui. Kunjungan ke " + active.host_block + " No. " +
      active.host_house + " tercatat hingga " + date.format(new Date(active.valid_until)) + " WIB.";
  }

  const history = byId("guestHistoryList");
  history.replaceChildren();
  for (const report of home.my_reports) {
    const item = document.createElement("li");
    const label = ["menunggu_verifikasi","aktif"].includes(report.status) && !report.seconds_left ? "Kedaluwarsa" : labels[report.status];
    item.textContent = report.host_block + " No. " + report.host_house + " · " +
      date.format(new Date(report.visit_start)) + " WIB · " + label;
    history.append(item);
  }
  byId("guestHistory").hidden = !home.my_reports.length;

  const news = byId("guestNewsList");
  news.replaceChildren();
  for (const announcement of home.announcements) {
    const item = document.createElement("article");
    const heading = document.createElement("h4");
    heading.textContent = announcement.title;
    const body = document.createElement("p");
    body.textContent = announcement.excerpt;
    item.append(heading, body);
    news.append(item);
  }
  byId("guestNews").hidden = !home.announcements.length;
}

async function load(renew = false) {
  try {
    render(await api("/guest/home"));
  } catch (error) {
    if (error.status !== 401 || !renew) throw error;
    await api("/guest/start", { body: {} });
    render(await api("/guest/home"));
  }
}

function requestRefresh(text) {
  activeBox.hidden = form.hidden = true;
  retry.hidden = false;
  notice(text, true);
}

async function initialize() {
  if (busy) return;
  busy = true;
  retry.hidden = true;
  try {
    await load(true);
    notice("");
  } catch (error) {
    requestRefresh(error.message);
  } finally {
    busy = false;
  }
}

async function write(button, action, success) {
  if (busy) return;
  ++revision;
  busy = true;
  const buttons = ["btnGuestEnd", "btnGuestCancel", "btnGuestSubmit", "prev"].map(byId);
  buttons.forEach(item => { item.disabled = true; });
  notice("");
  try {
    await action();
    sync.changed();
    if (button === byId("btnGuestSubmit")) {
      form.reset();
      step(false, false);
    }
    try {
      await load();
      notice(success);
    } catch {
      requestRefresh(success + " Muat ulang status kunjungan.");
    }
  } catch (error) {
    if (error.status === 401) {
      requestRefresh(error.message);
    } else if (error.status === 404 || error.status === 409) {
      try {
        await load();
        notice(error.message, true);
      } catch {
        requestRefresh(error.message);
      }
    } else if (!error.status || error.status >= 500) {
      requestRefresh("Status belum dapat dipastikan. Coba lagi untuk memeriksa kunjungan.");
    } else {
      notice(error.message, true);
    }
  } finally {
    busy = false;
    buttons.forEach(item => { item.disabled = false; });
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  if (busy || form.hidden || active) return;
  if (two.hidden) return forward();
  if (!validStep(two)) return;
  const fields = {
    name: "guestName", address: "guestAddress", block_id: "guestBlock", house: "guestHouse",
    host_name: "guestHost", purpose: "guestPurpose", phone: "guestPhone", plate: "guestPlate",
  };
  const body = Object.fromEntries(Object.entries(fields).map(([key, id]) => [key, byId(id).value.trim()]));
  write(byId("btnGuestSubmit"), () => api("/guest/report", { body }), "Laporan kunjungan terkirim ke pos keamanan.");
});

for (const [id, status] of [["btnGuestCancel", "dibatalkan"]]) {
  const button = byId(id);
  button.addEventListener("click", () => {
    if (!active) return;
    write(button, () => api("/guest/report/" + encodeURIComponent(active.id) + "/end", { body: { status } }),
      "Kunjungan " + status + ".");
  });
}

async function refreshVisit() {
  if (!active || busy || document.hidden || !retry.hidden) return;
  const ticket = revision;
  const old = active;
  try {
    const home = await readGate("/guest/home");
    if (ticket !== revision || busy || active !== old) return;
    const current = home.my_reports.find(r => r.id === old.id);
    if (current && old.status === current.status &&
        (current.is_active || (current.status === "menunggu_verifikasi" && current.seconds_left > 0))) {
      if (feedback.hasAttribute("data-error")) notice("");
      return;
    }
    render(home);
    const status = current?.status;
    notice(active ? "" : status === "ditolak" ? "Pengajuan ditolak. Silakan hubungi Satpam." :
      status === "selesai" ? "Kunjungan selesai." : "Pengajuan tidak lagi aktif.", status === "ditolak");
  } catch (error) {
    if (ticket !== revision || busy) return;
    if (error.status === 401) requestRefresh(error.message);
    else if (feedback.textContent !== error.message) notice(error.message, true);
    return error;
  }
}
retry.addEventListener("click", initialize);
initialize();
