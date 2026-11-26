(() => {
  "use strict";

  const byId = id => document.getElementById(id);
  const form = byId("loginForm");
  const rememberKey = "cx_local_remember_v1";
  const signupKey = "cx_local_registration_v1";
  const accountKey = email => "cx_local_account_v1:" + email;

  const fields = {
    nama: "loginNama",
    telp: "loginTelp",
    email: "loginEmail",
    blok: "loginBlok",
    noRumah: "loginNoRumah"
  };

  const read = (store, key) => JSON.parse(store.getItem(key) || "null");
  const emailOf = value => value.trim().toLowerCase();
  const hex = buffer => Array.from(
    new Uint8Array(buffer),
    value => value.toString(16).padStart(2, "0")
  ).join("");
  const random = size => hex(crypto.getRandomValues(new Uint8Array(size)));
  const encode = value => new TextEncoder().encode(value);

  async function verifier(password, salt) {
    const key = await crypto.subtle.importKey(
      "raw", encode(password), "PBKDF2", false, ["deriveBits"]
    );

    return hex(await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: encode(salt), iterations: 600000 },
      key,
      256
    ));
  }

  async function recoveryDigest(code) {
    const normalized = code.replace(/[\s-]/g, "").toLowerCase();
    return hex(await crypto.subtle.digest("SHA-256", encode(normalized)));
  }

  function fill(profile) {
    for (const [name, id] of Object.entries(fields)) {
      byId(id).value = profile[name] || "";
    }
  }

  function clearProfile(store) {
    const keys = [
      "cx_active_profile",
      "cx_profile",
      "cx_login_completed",
      "cx_fromSigap",
      ...Object.keys(fields).map(key => "cx_" + key)
    ];

    for (const key of keys) store.removeItem(key);
  }

  function enter(profile, remember) {
    clearProfile(localStorage);
    sessionStorage.removeItem(signupKey);
    sessionStorage.setItem("cx_active_profile", JSON.stringify(profile));

    for (const [key, value] of Object.entries(profile)) {
      sessionStorage.setItem("cx_" + key, value);
    }

    sessionStorage.setItem("cx_login_completed", "true");
    sessionStorage.setItem("cx_fromSigap", "false");

    if (remember) {
      localStorage.setItem(rememberKey, profile.email);
      localStorage.setItem("cx_profile", JSON.stringify(profile));

      for (const [key, value] of Object.entries(profile)) {
        localStorage.setItem("cx_" + key, value);
      }
    } else {
      localStorage.removeItem(rememberKey);
    }

    location.replace("beranda.html");
  }

  function requireCrypto() {
    if (!window.crypto?.subtle) {
      throw new Error("Buka lewat localhost atau HTTPS agar login lokal dapat digunakan.");
    }
  }

  function requireText(input) {
    if (input.value.trim() && input.value.trim() !== "-") return true;

    input.setCustomValidity("Kolom ini wajib diisi.");
    input.reportValidity();
    return false;
  }

  for (const input of form.elements) {
    input.addEventListener("input", () => input.setCustomValidity(""));
  }

  byId("toggleLoginPass").onclick = () => {
    togglePasswordField("loginPassword", "eyeIconLogin");
  };

  form.onsubmit = async event => {
    event.preventDefault();

    const submit = byId("btnSignIn");
    if (submit.disabled || !form.reportValidity()) return;

    const profile = {};
    for (const [name, id] of Object.entries(fields)) {
      const input = byId(id);
      if (!requireText(input)) return;
      profile[name] = input.value.trim();
    }

    profile.email = emailOf(profile.email);

    if (!/^\+?[0-9][0-9\s()-]*$/.test(profile.telp) ||
        !/^\d{8,15}$/.test(profile.telp.replace(/\D/g, ""))) {
      const input = byId("loginTelp");
      input.setCustomValidity("Isi nomor telepon dengan 8–15 digit.");
      input.reportValidity();
      return;
    }

    const passwordInput = byId("loginPassword");
    const password = passwordInput.value;
    if (!password.trim()) {
      passwordInput.setCustomValidity("Isi password.");
      passwordInput.reportValidity();
      return;
    }

    submit.disabled = true;

    try {
      requireCrypto();

      const key = accountKey(profile.email);
      const account = read(localStorage, key);
      const remember = byId("rememberMe").checked;

      if (!account) {
        showToast("Email belum terdaftar. Buat akun di halaman Daftar.", "warning");
        return;
      }

      if (await verifier(password, account.salt) !== account.hash) {
        showToast("Password salah. Gunakan Lupa Password jika diperlukan.", "warning");
        return;
      }

      localStorage.setItem(key, JSON.stringify({ ...account, profile }));
      enter(profile, remember);
    } catch (error) {
      showToast(error.message || "Login lokal gagal.", "warning");
    } finally {
      submit.disabled = false;
    }
  };

  byId("btnLupaPassword").onclick = () => {
    byId("resetForm").reset();
    byId("resetMessage").textContent = "";
    byId("resetEmail").value = byId("loginEmail").value.trim();
    byId("resetDialog").showModal();
  };

  byId("resetClose").onclick = () => byId("resetDialog").close();

  byId("resetForm").onsubmit = async event => {
    event.preventDefault();

    const submit = byId("resetSave");
    if (submit.disabled) return;

    const email = emailOf(byId("resetEmail").value);
    const next = byId("resetPass").value;
    submit.disabled = true;

    try {
      requireCrypto();

      if (!next.trim() || next !== byId("resetAgain").value) {
        throw new Error("Isi dan ulangi password baru yang sama.");
      }

      const key = accountKey(email);
      const account = read(localStorage, key);
      if (!account || account.recovery !== await recoveryDigest(byId("resetKey").value)) {
        throw new Error("Email atau kode pemulihan tidak sesuai.");
      }

      const salt = random(16);
      const hash = await verifier(next, salt);
      localStorage.setItem(key, JSON.stringify({ ...account, salt, hash }));

      if (localStorage.getItem(rememberKey) === email) {
        localStorage.removeItem(rememberKey);
        clearProfile(localStorage);
      }

      fill(account.profile);
      byId("loginPassword").value = "";
      byId("resetForm").reset();
      byId("resetDialog").close();
      showToast("Password berhasil diganti. Masuk dengan password baru.", "success");
      byId("loginPassword").focus();
    } catch (error) {
      byId("resetMessage").textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };

  try {
    const url = new URL(location.href);

    if (url.searchParams.has("logout")) {
      localStorage.removeItem(rememberKey);
      clearProfile(localStorage);
      clearProfile(sessionStorage);
      sessionStorage.removeItem(signupKey);

      url.searchParams.delete("logout");
      url.searchParams.delete("daftar");
      history.replaceState(null, "", url);
    } else if (url.searchParams.get("daftar") === "berhasil") {
      showToast("Pendaftaran berhasil. Masukkan password lalu klik Sign In.", "success");

      const registration = read(sessionStorage, signupKey);
      const account = registration?.email &&
        read(localStorage, accountKey(registration.email));

      if (account?.profile) {
        fill(account.profile);
        byId("signupRecoveryCode").textContent = registration.recoveryCode;
        byId("signupRecovery").hidden = false;
        byId("loginPassword").focus();
      }
    } else {
      const email = localStorage.getItem(rememberKey);
      const account = email && read(localStorage, accountKey(email));

      if (account) {
        enter(account.profile, true);
        return;
      }

      const profile = read(sessionStorage, "cx_pending_profile");
      if (profile) {
        fill(profile);
        sessionStorage.removeItem("cx_pending_profile");
      }
    }
  } catch {
    showToast("Penyimpanan browser tidak tersedia.", "warning");
  }
})();