import { api, clearCsrf } from "./api.js";

export function goToLogin() {
  clearCsrf();
  location.replace("index.html");
}

const logout = document.getElementById("nav-logout");
const message = document.createElement("p");
message.setAttribute("role", "alert");
message.hidden = true;
logout.after(message);

logout.addEventListener("click", async event => {
  event.preventDefault();
  if (logout.getAttribute("aria-disabled") === "true") return;
  logout.setAttribute("aria-disabled", "true");
  message.hidden = true;

  try {
    await api("/auth/logout", { body: {}, csrf: true });
    goToLogin();
  } catch (error) {
    if (error.status === 401) {
      goToLogin();
      return;
    }
    message.textContent = error.status === 403
      ? "Buka tab tempat kamu login untuk keluar, atau login ulang di tab ini."
      : error.message;
    message.hidden = false;
  } finally {
    logout.removeAttribute("aria-disabled");
  }
});
