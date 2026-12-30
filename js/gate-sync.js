// Only an invalidation signal crosses tabs. Data always comes from the current session.
export function watchGate(read, enabled, interval) {
  let timer, running = false, again = false, failures = 0, pausedUntil = 0, last = 0;
  let channel;
  function schedule(ms) {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(run, Math.max(ms, pausedUntil - Date.now()));
  }
  function wake() {
    if (document.hidden) return;
    if (running) { again = true; return; }
    schedule(Math.max(50, last + 650 - Date.now()));
  }
  async function run() {
    if (running || document.hidden) return;
    if (Date.now() < pausedUntil) return schedule(50);
    if (!enabled()) return schedule(850);
    last = Date.now();
    running = true;
    try {
      const error = await read();
      if (error) {
        failures += 1;
        pausedUntil = Date.now() + (error.status === 429 ? 30000 : Math.min(30000,4000 * 2 ** Math.min(3,failures-1)));
      } else failures = 0;
    } finally {
      running = false;
      if (again) { again = false; wake(); }
      else schedule(interval());
    }
  }
  try {
    channel = new window.BroadcastChannel("complex-gate-update");
    channel.onmessage = wake;
  } catch { /* Independent browsers still poll. */ }
  document.addEventListener("visibilitychange", () => document.hidden ? clearTimeout(timer) : wake());
  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);
  window.addEventListener("pageshow", e => { if (e.persisted) wake(); });
  schedule(interval());
  return {
    wake,
    changed() { try { channel?.postMessage("refresh"); } catch {} }
  };
}

// Bound slow background reads without retrying any write.
export async function readGate(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(path, {
      headers:{Accept:"application/json"}, credentials:"same-origin",
      cache:"no-store", signal:controller.signal
    });
    if (!res.ok) {
      const message = res.status === 401 ? "Sesi berakhir. Silakan masuk kembali." :
        res.status === 429 ? "Permintaan terlalu sering. Mencoba lagi dalam 30 detik." :
        "Data belum tersedia. Mencoba lagi otomatis.";
      throw Object.assign(new Error(message), {status:res.status});
    }
    return await res.json();
  } catch (e) {
    if (e.status) throw e;
    throw new Error("Koneksi terlambat. Mencoba lagi otomatis.");
  } finally { clearTimeout(timeout); }
}
