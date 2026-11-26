(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const form = byId("registerForm");
  const submit = byId("btnDaftar");
  const password = byId("regPass");
  const confirmation = byId("regKonfPass");

  const fields = {
    nama: byId("regNama"),
    email: byId("regEmail"),
    telp: byId("regHP"),
    blok: byId("regBlok"),
    noRumah: byId("regNoRumah"),
  };

  const signupKey = "cx_local_registration_v1";
  const accountKey = (email) => "cx_local_account_v1:" + email;
  const encode = (value) => new TextEncoder().encode(value);
  const hex = (buffer) =>
    Array.from(new Uint8Array(buffer), (value) =>
      value.toString(16).padStart(2, "0"),
    ).join("");
  const randomHex = () => hex(crypto.getRandomValues(new Uint8Array(16)));

  function rejectField(input, message) {
    input.setCustomValidity(message);
    input.reportValidity();
  }

  for (const input of [...Object.values(fields), password, confirmation]) {
    input.addEventListener("input", () => input.setCustomValidity(""));
  }

  password.addEventListener("input", () => confirmation.setCustomValidity(""));
  byId("toggleRegPass").onclick = () => togglePasswordField("regPass");
  byId("toggleRegKonfPass").onclick = () => togglePasswordField("regKonfPass");

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;

    const profile = {};
    for (const [key, field] of Object.entries(fields)) {
      const value = field.value.trim();
      if (!value || value === "-") {
        rejectField(field, "Kolom ini wajib diisi.");
        return;
      }
      profile[key] = value;
    }

    profile.email = profile.email.toLowerCase();

    if (
      !/^\+?[0-9][0-9\s()-]*$/.test(profile.telp) ||
      !/^\d{8,15}$/.test(profile.telp.replace(/\D/g, ""))
    ) {
      rejectField(fields.telp, "Isi nomor HP dengan 8–15 digit.");
      return;
    }

    const value = password.value;
    if (value.length < 6 || !value.trim()) {
      rejectField(password, "Isi password minimal 6 karakter.");
      return;
    }

    if (value !== confirmation.value) {
      rejectField(confirmation, "Konfirmasi password belum sama.");
      return;
    }

    submit.disabled = true;

    try {
      if (!window.crypto?.subtle) {
        showToast(
          "Buka halaman melalui Live Server di localhost atau HTTPS.",
          "warning",
        );
        return;
      }

      const storageKey = accountKey(profile.email);
      if (localStorage.getItem(storageKey) !== null) {
        rejectField(fields.email, "Email ini sudah terdaftar. Silakan login.");
        return;
      }

      const salt = randomHex();
      const code = randomHex();

      const key = await crypto.subtle.importKey(
        "raw",
        encode(value),
        "PBKDF2",
        false,
        ["deriveBits"],
      );

      const hash = hex(
        await crypto.subtle.deriveBits(
          {
            name: "PBKDF2",
            hash: "SHA-256",
            salt: encode(salt),
            iterations: 600000,
          },
          key,
          256,
        ),
      );

      const recovery = hex(await crypto.subtle.digest("SHA-256", encode(code)));

      if (localStorage.getItem(storageKey) !== null) {
        rejectField(fields.email, "Email ini sudah terdaftar. Silakan login.");
        return;
      }

      localStorage.setItem(
        storageKey,
        JSON.stringify({
          profile,
          salt,
          hash,
          recovery,
        }),
      );

      try {
        sessionStorage.setItem(
          signupKey,
          JSON.stringify({
            email: profile.email,
            recoveryCode: code.match(/.{4}/g).join("-"),
          }),
        );
      } catch {
        // Akun sudah tersimpan. Formulir Login tetap bisa diisi secara manual.
      }

      location.replace("index.html?daftar=berhasil");
    } catch {
      showToast("Pendaftaran lokal belum bisa diproses. Coba lagi.", "warning");
    } finally {
      submit.disabled = false;
    }
  };
})();
