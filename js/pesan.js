const { api } = window.CX;
const byId = id => document.getElementById(id);
const status = byId("messageStatus");
const threadList = byId("messageList");
const form = byId("messageForm");
const body = byId("messageBody");
const send = byId("messageSend");
const older = byId("messageOlder");
const date = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
});
let selected = null;
let version = 0;
let inboxVersion = 0;
let messages = [];
let hasOlder = false;
let pendingThread = false;

function note(text) {
  status.textContent = text;
}

function renderContacts(target, contacts, empty) {
  target.replaceChildren();
  if (!contacts.length) {
    const item = document.createElement("li");
    item.textContent = empty;
    target.append(item);
    return;
  }
  for (const contact of contacts) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.contact = contact.id;
    button.setAttribute("aria-current", String(contact.id === selected));
    const name = document.createElement("strong");
    name.textContent = contact.name + (contact.unread ? " (" + contact.unread + " belum dibaca)" : "");
    const detail = document.createElement("small");
    detail.textContent = contact.body ?? [contact.block, contact.role === "security" ? "Satpam" : contact.role].filter(Boolean).join(" · ");
    button.append(name, detail);
    button.addEventListener("click", () => open(contact.id));
    item.append(button);
    target.append(item);
  }
}

async function inbox(showError = false) {
  const current = ++inboxVersion;
  const response = await api("/messages");
  if (current !== inboxVersion) return;
  if (response.ok) renderContacts(byId("conversationList"), response.data.conversations, "Belum ada percakapan.");
  else if (showError) note(response.data.error);
}

function messageRow(message) {
  const item = document.createElement("li");
  if (message.outgoing) item.className = "message-outgoing";
  const copy = document.createElement("p");
  copy.textContent = message.body;
  const metadata = document.createElement("small");
  metadata.textContent = date.format(new Date(message.created_at)) + " WIB" +
    (message.outgoing ? message.read_at ? " · Dibaca" : " · Terkirim" : "");
  item.append(copy, metadata);
  return item;
}

function renderMessages(position) {
  const oldTop = threadList.scrollTop;
  const oldHeight = threadList.scrollHeight;
  threadList.replaceChildren(...messages.map(messageRow));
  if (!messages.length) {
    const empty = document.createElement("li");
    empty.textContent = "Belum ada pesan. Mulai percakapan dengan menulis pesan.";
    threadList.append(empty);
  }
  if (position === "bottom") threadList.scrollTop = threadList.scrollHeight;
  else if (position === "older") threadList.scrollTop = oldTop + threadList.scrollHeight - oldHeight;
  else threadList.scrollTop = oldTop;
  older.hidden = !hasOlder;
}

async function loadThread({ before, silence = false } = {}) {
  if (!selected || pendingThread) return;
  const contact = selected;
  const current = version;
  pendingThread = true;
  older.disabled = true;
  try {
    const response = await api("/messages/" + encodeURIComponent(contact) + (before ? "?before=" + before : ""));
    if (current !== version) return;
    if (!response.ok) {
      if (!silence) note(response.data.error);
      return;
    }
    const result = response.data;
    const initialized = !threadList.hidden;
    const wasNearBottom = threadList.scrollHeight - threadList.scrollTop - threadList.clientHeight < 48;
    const all = new Map(messages.map(message => [message.id, message]));
    for (const message of result.messages) all.set(message.id, message);
    if (before || !initialized || messages[0]?.id === result.messages[0]?.id) hasOlder = result.has_older;
    messages = [...all.values()].sort((left, right) => BigInt(left.id) < BigInt(right.id) ? -1 : 1);
    byId("messagePeer").textContent = result.contact.name;
    threadList.hidden = false;
    form.hidden = !result.can_send;
    renderMessages(before ? "older" : !initialized || wasNearBottom ? "bottom" : "same");
    const incoming = result.messages.findLast(message => !message.outgoing && !message.read_at);
    if (incoming && !document.hidden) {
      const marked = await api("/messages/" + encodeURIComponent(contact) + "/read", {
        method: "POST", body: { through: incoming.id },
      });
      if (marked.ok) inbox();
    }
  } finally {
    if (current === version) {
      pendingThread = false;
      older.disabled = false;
    }
  }
}

function open(contact) {
  if (selected === contact) return;
  setThread(contact);
  loadThread();
}

function setThread(contact) {
  selected = contact;
  pendingThread = false;
  version++;
  messages = [];
  hasOlder = false;
  body.value = "";
  threadList.hidden = form.hidden = older.hidden = true;
  byId("messagePeer").textContent = "Memuat percakapan…";
  const url = new URL(location.href);
  url.searchParams.set("dengan", contact);
  history.replaceState(null, "", url);
  for (const button of document.querySelectorAll("[data-contact]")) {
    button.setAttribute("aria-current", String(button.dataset.contact === contact));
  }
  note("");
}

older.addEventListener("click", () => {
  if (messages.length) loadThread({ before: messages[0].id });
});

byId("contactSearchForm").addEventListener("submit", async event => {
  event.preventDefault();
  const input = byId("messageContactSearch");
  const button = event.submitter;
  button.disabled = true;
  try {
    const response = await api("/messages/contacts?q=" + encodeURIComponent(input.value.trim()));
    if (response.ok) renderContacts(byId("messageContacts"), response.data.contacts, "Penerima tidak ditemukan.");
    else note(response.data.error);
  } finally {
    button.disabled = false;
  }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (send.disabled || !selected) return;
  const value = body.value.trim();
  if (!value) {
    note("Tulis pesan terlebih dahulu.");
    return;
  }
  const current = version;
  send.disabled = body.disabled = true;
  try {
    const response = await api("/messages/" + encodeURIComponent(selected), { method: "POST", body: { body: value } });
    if (!response.ok) {
      note(response.data.error);
      return;
    }
    if (current === version) {
      body.value = "";
      if (!messages.some(message => message.id === response.data.message.id)) messages.push(response.data.message);
      renderMessages("bottom");
      note("Pesan terkirim.");
    }
    inbox();
  } finally {
    send.disabled = body.disabled = false;
  }
});

function refresh() {
  if (document.hidden) return;
  inbox();
  loadThread({ silence: true });
}

inbox(true);
const deepLink = new URLSearchParams(location.search).get("dengan");
if (deepLink && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(deepLink)) open(deepLink);
window.addEventListener("focus", refresh);
setInterval(refresh, 15000);
