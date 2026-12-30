import { api, saveCsrf } from "./api.js";

const byId = id => document.getElementById(id);
const form = byId("loginForm");
const email = byId("loginEmail");
const password = byId("loginPassword");
const dialog = byId("otpDialog");
const otpForm = byId("otpForm");
const otpEmail = byId("otpEmail");
const otpCode = byId("otpCode");
const newPassword = byId("newPassword");
const confirmation = byId("confirmPassword");
const message = byId("otpMessage");
const next = byId("otpSubmit");
let purpose;
let stage;
let ticket;

function showStage(value, detail = "") {
  stage = value;
  otpEmail.readOnly = value !== "request";
  byId("otpCodeField").hidden = value !== "verify";
  otpCode.disabled = value !== "verify";
  byId("newPasswordFields").hidden = value !== "password";
  newPassword.disabled = confirmation.disabled = value !== "password";
  next.textContent = {
    request: "Kirim OTP",
    verify: "Verifikasi OTP",
    password: "Simpan kata sandi",
  }[value];
  message.textContent = detail;
}

function openOtp(flow, address, stage, detail) {
  otpForm.reset();
  purpose = flow;
  ticket = undefined;
  otpEmail.value = address;
  byId("otpTitle").textContent = flow === "activation" ? "Aktivasi akun" : "Lupa kata sandi";
  showStage(stage, detail);
  dialog.showModal();
  (stage === "request" ? otpEmail : otpCode).focus();
}

const toggle = byId("toggleLoginPass");
toggle.onclick = () => {
  togglePasswordField("loginPassword", "eyeIconLogin");
  toggle.setAttribute("aria-label", password.type === "password"
    ? "Tampilkan kata sandi" : "Sembunyikan kata sandi");
};
byId("btnLupaPassword").onclick = () => openOtp("password_reset", email.value, "request");
byId("otpClose").onclick = () => dialog.close();
dialog.addEventListener("cancel", event => {
  if (next.disabled) event.preventDefault();
});
dialog.addEventListener("close", () => {
  ticket = undefined;
  otpForm.reset();
});

form.onsubmit = async event => {
  event.preventDefault();
  const submit = byId("btnSignIn");
  if (submit.disabled) return;
  submit.disabled = true;
  byId("toastNotif").textContent = "";
  const address = email.value.trim();
  const remember = byId("rememberMe").checked;
  try {
    const result = await api("/auth/login", {
      body: { email: address, password: password.value, remember },
    });
    password.value = "";
    if (password.type === "text") toggle.click();
    if (result.next === "otp") {
      openOtp("activation", address, "verify", result.message);
    } else if (result.ok && result.csrf) {
      saveCsrf(result.csrf, remember);
      location.replace("beranda.html");
    } else {
      throw new Error("Respons masuk tidak lengkap.");
    }
  } catch (error) {
    byId("toastNotif").className = "warning";
    byId("toastNotif").textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};

otpForm.onsubmit = async event => {
  event.preventDefault();
  if (next.disabled) return;
  next.disabled = byId("otpClose").disabled = true;
  message.textContent = "";
  const emailAddress = otpEmail.value.trim();
  try {
    if (stage === "request") {
      const result = await api("/auth/forgot", { body: { email: emailAddress } });
      showStage("verify", result.message);
      otpCode.focus();
    } else if (stage === "verify") {
      const result = await api("/auth/otp/verify", {
        body: { email: emailAddress, purpose, code: otpCode.value },
      });
      if (!result.ticket) throw new Error("Respons verifikasi tidak lengkap.");
      ticket = result.ticket;
      otpCode.value = "";
      showStage("password");
      newPassword.focus();
    } else {
      if (newPassword.value !== confirmation.value) throw new Error("Kedua kata sandi belum sama.");
      const result = await api("/auth/set-password", {
        body: { ticket, password: newPassword.value },
      });
      dialog.close();
      email.value = emailAddress;
      password.focus();
      byId("toastNotif").className = "success";
      byId("toastNotif").textContent = result.message || "Kata sandi disimpan. Silakan masuk.";
    }
  } catch (error) {
    message.textContent = error.message;
  } finally {
    next.disabled = byId("otpClose").disabled = false;
  }
};

byId("btnSignIn").disabled = false;
