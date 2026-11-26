/* =========================================================
   COMPLEX - SIGAP
   Tombol darurat mengirim peringatan ke server (/api/sigap).
   Pengurus melihat peringatan yang masih berjalan dan dapat
   memperbarui statusnya.
   ========================================================= */
(function () {
  "use strict";

  var ADMIN_ACTIONS = [
    { status: "diterima", label: "Tandai diterima" },
    { status: "menuju_lokasi", label: "Satpam menuju lokasi" },
    { status: "selesai", label: "Tandai selesai" },
  ];

  function byId(id) {
    return document.getElementById(id);
  }

  function canRespond() {
    return ["admin", "security"].includes(window.CX.user.role);
  }

  function notify(message, type) {
    if (typeof showToast === "function") showToast(message, type || "info");
  }

  function activateSigapStep(stepNumber) {
    for (var i = 1; i <= 4; i++) {
      var step = byId("step" + i);
      if (!step) continue;
      var circle = step.querySelector(".step-circle");
      if (circle) circle.classList.toggle("step-circle-active", i <= stepNumber);
      step.classList.toggle("sigap-step-active", i === stepNumber);
    }
  }

  function createElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function panel() {
    var existing = byId("sigapStatusPanel");
    if (existing) return existing;
    var card = byId("sigapFlowCard");
    var created = createElement("div", "sigap-tip");
    created.id = "sigapStatusPanel";
    if (card) card.appendChild(created);
    return created;
  }

  function renderMine(alert) {
    var button = byId("sigapPanicBtn");
    var box = panel();
    box.textContent = "";
    if (!alert) {
      activateSigapStep(1);
      if (button) button.disabled = window.CX.user.role === "security";
      box.appendChild(
        createElement("span", "", "Belum ada peringatan dari akun Anda."),
      );
      return;
    }
    activateSigapStep(Math.min(4, alert.step || 2));
    box.appendChild(
      createElement("span", "", "Peringatan Anda berstatus " + alert.status.toLowerCase() + "."),
    );
    if (alert.status_raw === "terkirim") {
      var cancel = createElement("button", "btn btn-outline", "Batalkan peringatan");
      cancel.type = "button";
      cancel.addEventListener("click", function () {
        cancel.disabled = true;
        window.CX.api("/api/sigap/" + encodeURIComponent(alert.id), {
          method: "PATCH",
          body: { status: "dibatalkan" },
        }).then(function (response) {
          cancel.disabled = false;
          if (!response.ok) {
            notify((response.data && response.data.error) || "Gagal membatalkan.", "error");
            return;
          }
          notify("Peringatan dibatalkan.", "success");
          renderMine(response.data.alert);
          if (window.ComplexNotifications) window.ComplexNotifications.refresh();
        });
      });
      box.appendChild(cancel);
    }
    if (button) button.disabled = alert.status_raw !== "selesai" && alert.status_raw !== "dibatalkan";
  }

  /* Daftar peringatan berjalan untuk pengurus. */
  function renderAdmin(alerts) {
    var card = byId("sigapMainCard");
    if (!card) return;
    var list = byId("sigapAdminList");
    if (!list) {
      list = createElement("div", "sigap-admin-list");
      list.id = "sigapAdminList";
      card.appendChild(list);
    }
    list.textContent = "";
    list.appendChild(createElement("p", "sigap-instruction", "Peringatan yang sedang berjalan"));
    if (!alerts.length) {
      list.appendChild(createElement("p", "sigap-subinstruction", "Tidak ada peringatan aktif."));
      return;
    }
    alerts.forEach(function (alert) {
      var item = createElement("div", "sigap-notice");
      item.appendChild(
        createElement(
          "span",
          "",
          (alert.contact_name || "Warga") +
            (alert.block ? " · " + alert.block + " No. " + alert.house_number : "") +
            " · " +
            alert.status +
            (alert.contact_phone ? " · " + alert.contact_phone : ""),
        ),
      );
      ADMIN_ACTIONS.forEach(function (action) {
        if (action.status !== { terkirim: "diterima", diterima: "menuju_lokasi", menuju_lokasi: "selesai" }[alert.status_raw]) return;
        var button = createElement("button", "btn btn-outline-sm", action.label);
        button.type = "button";
        button.addEventListener("click", function () {
          button.disabled = true;
          window.CX.api("/api/sigap/" + encodeURIComponent(alert.id), {
            method: "PATCH",
            body: { status: action.status },
          }).then(function (response) {
            button.disabled = false;
            if (!response.ok) {
              notify((response.data && response.data.error) || "Status gagal diubah.", "error");
              return;
            }
            notify("Status SIGAP diperbarui.", "success");
            load();
            if (window.ComplexNotifications) window.ComplexNotifications.refresh();
          });
        });
        item.appendChild(button);
      });
      list.appendChild(item);
    });
  }

  function load() {
    if (window.CX.user.role !== "security") window.CX.api("/api/sigap?scope=mine").then(function (response) {
      if (!response.ok) return;
      var open = (response.data.alerts || []).filter(function (alert) {
        return alert.mine && ["terkirim", "diterima", "menuju_lokasi"].indexOf(alert.status_raw) !== -1;
      });
      renderMine(open[0] || response.data.alerts[0] || null);
    });
    if (canRespond()) {
      window.CX.api("/api/sigap?scope=open").then(function (response) {
        if (response.ok) renderAdmin(response.data.alerts || []);
      });
    }
  }

  window.onSigapPressed = function () {
    if (window.CX.user.role === "security") return;
    byId("sigapConfirmModal").style.display = "flex";
    document.body.style.overflow = "hidden";
  };

  window.closeSigapModal = function () {
    byId("sigapConfirmModal").style.display = "none";
    document.body.style.overflow = "";
  };

  window.confirmSigap = function () {
    window.closeSigapModal();
    var send = byId("btnSigapYa");
    if (send) send.disabled = true;
    window.CX.api("/api/sigap", { method: "POST", body: {} }).then(function (response) {
      if (send) send.disabled = false;
      if (!response.ok) {
        notify((response.data && response.data.error) || "Peringatan gagal dikirim.", "error");
        load();
        return;
      }
      notify("Peringatan tercatat dan diteruskan ke petugas.", "success");
      renderMine(response.data.alert);
      if (window.ComplexNotifications) window.ComplexNotifications.refresh();
    });
  };

  function init() {
    byId("sigapPanicBtn").onclick = window.onSigapPressed;
    if (window.CX.user.role === "security") byId("sigapPanicBtn").disabled = true;
    byId("btnSigapTidak").onclick = window.closeSigapModal;
    byId("btnSigapYa").onclick = window.confirmSigap;
    document.addEventListener("keydown", event => { if (event.key === "Escape") window.closeSigapModal(); });
    var notice = document.querySelector(".sigap-notice span");
    if (notice) {
      notice.textContent = "Tekan hanya untuk situasi darurat. Peringatan tercatat atas nama akun Anda.";
    }
    var modal = byId("sigapConfirmModal");
    if (modal) {
      modal.addEventListener("click", function (event) {
        if (event.target === modal) window.closeSigapModal();
      });
    }
    load();

    // Peringatan darurat harus terlihat cepat oleh pengurus.
    window.setInterval(function () {
      if (!document.hidden) load();
    }, 10000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
