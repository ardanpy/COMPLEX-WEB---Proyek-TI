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
const labels = { aktif: "Aktif", selesai: "Selesai", dibatalkan: "Dibatalkan", kedaluwarsa: "Kedaluwarsa" };
let active = null;

function render(home) {
  const selected = block.value;
  block.replaceChildren(new Option("Pilih blok", ""));
  for (const item of home.blocks) block.add(new Option(item.name, item.id));
  block.value = selected;
  if (block.selectedIndex < 0) block.selectedIndex = 0;

  active = home.my_reports.find(report => report.is_active);
  activeBox.hidden = !active;
  form.hidden = Boolean(active);
  if (active) {
    byId("guestActiveInfo").textContent = "Kunjungan ke " + active.host_block + " No. " +
      active.host_house + " tercatat hingga " + date.format(new Date(active.valid_until)) + " WIB.";
  }

  const history = byId("guestHistoryList");
  history.replaceChildren();
  for (const report of home.my_reports) {
    const item = document.createElement("li");
    const label = report.status === "aktif" && !report.is_active ? "Kedaluwarsa" : labels[report.status];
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

async function initialize() {
  retry.hidden = true;
  try {
    await load(true);
    feedback.textContent = "";
  } catch (error) {
    feedback.textContent = error.message;
    retry.hidden = false;
  }
}

async function write(button, action, success) {
  byId("btnGuestEnd").disabled = byId("btnGuestCancel").disabled = byId("btnGuestSubmit").disabled = true;
  try {
    await action();
    if (button === byId("btnGuestSubmit")) form.reset();
    feedback.textContent = success;
    await load();
  } catch (error) {
    feedback.textContent = error.message;
    if (error.status === 401) {
      activeBox.hidden = form.hidden = true;
      retry.hidden = false;
    } else if (error.status === 404 || error.status === 409) {
      await load().catch(() => { retry.hidden = false; });
    }
  } finally {
    byId("btnGuestEnd").disabled = byId("btnGuestCancel").disabled = byId("btnGuestSubmit").disabled = false;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const fields = {
    name: "guestName", address: "guestAddress", block_id: "guestBlock", house: "guestHouse",
    host_name: "guestHost", purpose: "guestPurpose", phone: "guestPhone", plate: "guestPlate",
  };
  const body = Object.fromEntries(Object.entries(fields).map(([key, id]) => [key, byId(id).value.trim()]));
  write(byId("btnGuestSubmit"), () => api("/guest/report", { body }), "Laporan kunjungan terkirim ke pos keamanan.");
});

for (const [id, status] of [["btnGuestEnd", "selesai"], ["btnGuestCancel", "dibatalkan"]]) {
  const button = byId(id);
  button.addEventListener("click", () => {
    if (!active) return;
    write(button, () => api("/guest/report/" + encodeURIComponent(active.id) + "/end", { body: { status } }),
      "Kunjungan " + status + ".");
  });
}

retry.addEventListener("click", initialize);
initialize();
