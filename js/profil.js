/* Halaman Profil: data dari /api/profile. Blok, nomor rumah, dan email hanya dibaca (diubah pengurus). */
(function () {
  var profile = null;
  var $ = function (id) { return document.getElementById(id); };

  function toast(msg, type) {
    if (typeof showToast === "function") showToast(msg, type || "info");
  }

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function lockField(id) {
    var el = $(id);
    if (!el) return;
    if (el.tagName === "SELECT") el.disabled = true;
    else el.readOnly = true;
    el.setAttribute("aria-readonly", "true");
    el.title = "Data identitas hanya dapat dibaca di Profil";
  }

  function phoneLocal(p) {
    if (!p) return "";
    return p.indexOf("62") === 0 ? "0" + p.slice(2) : p;
  }

  function fill(p) {
    profile = p;
    var photo = $("profilePhoto");
    var label = { admin: "Admin", warga: "Warga", security: "Satpam" }[p.role] || "Pengguna";
    setText("profileRoleTitle", "Profil " + label);
    const resident = p.role === "warga";
    const guard = p.role === "security";
    document.querySelector(".profile-page-heading .profile-eyebrow").textContent = "AKUN " + label.toUpperCase();
    document.querySelector(".profile-summary-caption").textContent = resident ? "Warga COMPLEX" : guard ? "Petugas keamanan" : "Pengurus kompleks";
    document.querySelector(".profile-summary-badges").hidden = !resident;
    ["pf-fg-blok", "pf-fg-norumah", "houseHelp"].forEach(id => $(id).hidden = !resident);
    $("staffRole").hidden = resident;
    $("roleLabel").value = label;
    $("guardTime").hidden = !guard;
    if (guard) $("shiftLabel").value = CX.user.guard_shift || "Belum dijadwalkan";
    setText("accountNote", resident ? "Untuk koreksi nama, email, blok, atau nomor rumah, hubungi pengurus." : "Nama, email, dan jabatan mengikuti data akun terdaftar.");
    $("cxDeletePhoto").hidden = !p.photo;
    $("cxChoosePhoto").textContent = p.photo ? "Ubah foto" : "Tambah foto";
    photo.hidden = true;
    $("cxViewPhoto").disabled = true;
    photo.onload = function () {
      photo.hidden = false;
      $("cxViewPhoto").disabled = false;
    };
    photo.onerror = function () {
      photo.hidden = true;
      $("cxPhotoStatus").hidden = false;
      setText("cxPhotoStatus", "Foto gagal dimuat. Silakan unggah ulang.");
    };
    if (p.photo) photo.src = "/profile/photo?version=" + encodeURIComponent(p.photo);
    else photo.removeAttribute("src");
    CX.user.photo = p.photo;
    window.dispatchEvent(new Event("cx:photo"));
    $("profileNama").value = p.name || "";
    $("profileTelp").value = phoneLocal(p.phone);
    $("profileEmail").value = p.email || "";
    var blok = $("profileBlok");
    if (blok) blok.value = p.block || "";
    $("profileNoRumah").value = p.house_number || "";

    setText("profileDisplayName", p.name || "Pengguna");
    setText("topbarUsername", (p.name || "Pengguna").split(/\s+/)[0]);
    setText("profileSummaryBlock", p.block ? "BLOK " + p.block.replace(/^Jati\s*/i, "") : "BLOK -");
    setText("profileSummaryHouse", p.house_number ? "No. " + p.house_number : "-");
    setText("profileSummaryTelp", phoneLocal(p.phone) || "Belum diisi");
    setText("profileSummaryEmail", p.email || "Belum diisi");

  }

  function clearErrors() {
    ["nama", "telp"].forEach(function (k) {
      if (typeof clearFieldError === "function") clearFieldError("pf-fg-" + k, $("pf-err-" + k));
    });
  }

  function fail(group, errId, msg) {
    if (typeof showFieldError === "function") showFieldError(group, $(errId), msg);
    else toast(msg, "error");
  }

  function save(ev) {
    ev.preventDefault();
    clearErrors();
    var phone = $("profileTelp").value.trim();
    if (!phone) return fail("pf-fg-telp", "pf-err-telp", "Nomor HP wajib diisi.");
    var btn = $("btnSaveProfile");
    btn.disabled = true;
    CX.api("/api/profile", { method: "PATCH", body: { phone: phone } })
      .then(function (r) {
        btn.disabled = false;
        if (r.ok) {
          fill(r.data.profile);
          toast("Profil berhasil disimpan.", "success");
        } else if (/telepon/i.test((r.data && r.data.error) || "")) {
          fail("pf-fg-telp", "pf-err-telp", r.data.error);
        } else {
          toast((r.data && r.data.error) || "Gagal menyimpan profil.", "error");
        }
      });
  }

  function loadActivity() {
    CX.api("/api/profile/activity").then(function (r) {
      var panel = $("profileActivityPanel");
      if (!r.ok || !r.data.items || !r.data.items.length) return;
      var ul = document.createElement("ul");
      ul.className = "profile-activity-list";
      r.data.items.forEach(function (it) {
        var li = document.createElement("li");
        var when = new Date(it.at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
        li.textContent = when + "  " + it.label;
        ul.appendChild(li);
      });
      panel.innerHTML = "";
      panel.appendChild(ul);
    });
  }

  function tabs() {
    var buttons = document.querySelectorAll("[data-profile-tab]");
    buttons.forEach(function (b) {
      b.addEventListener("click", function () {
        var which = b.getAttribute("data-profile-tab");
        buttons.forEach(function (x) {
          var on = x === b;
          x.classList.toggle("is-active", on);
          x.setAttribute("aria-selected", on ? "true" : "false");
        });
        $("profileDetailsPanel").hidden = which !== "details";
        $("profileActivityPanel").hidden = which !== "activity";
      });
    });
    var jump = $("btnJumpToProfileForm");
    if (jump) jump.addEventListener("click", function () { $("tabProfileDetails").click(); $("profileTelp").focus(); });
  }

  /* ===== ubah password */
  function changePassword(event) {
    event.preventDefault();
    ["pwlama", "pwbaru", "pwulang"].forEach(function (key) {
      if (typeof clearFieldError === "function") clearFieldError("pf-fg-" + key, $("pf-err-" + key));
    });
    var current = $("passwordLama").value;
    var next = $("passwordBaru").value;
    var repeat = $("passwordUlang").value;
    if (!current) return fail("pf-fg-pwlama", "pf-err-pwlama", "Password saat ini wajib diisi.");
    if (next.length < 12) return fail("pf-fg-pwbaru", "pf-err-pwbaru", "Password baru minimal 12 karakter.");
    if (next !== repeat) return fail("pf-fg-pwulang", "pf-err-pwulang", "Ulangan password tidak sama.");
    var button = $("btnSimpanPassword");
    button.disabled = true;
    CX.api("/api/auth/change-password", { method: "POST", body: { current: current, password: next } }).then(
      function (response) {
        button.disabled = false;
        if (!response.ok) {
          var message = (response.data && response.data.error) || "Password gagal diubah.";
          if (response.status === 400) {
            fail("pf-fg-pwlama", "pf-err-pwlama", message);
          } else {
            fail("pf-fg-pwbaru", "pf-err-pwbaru", message);
          }
          return;
        }
        $("passwordForm").reset();
        $("passwordForm").style.display = "none";
        toast("Password berhasil diubah. Perangkat lain sudah dikeluarkan.", "success");
      },
    );
  }

  function init() {
    lockField("profileNama");
    lockField("profileEmail");
    lockField("profileBlok");
    lockField("profileNoRumah");
    tabs();
    var viewer = $("cxPreview");
    var full = $("cxFullPhoto");
    $("cxViewPhoto").onclick = function () {
      var thumb = $("profilePhoto");
      if (thumb.hidden || !thumb.naturalWidth) return;
      full.src = thumb.src;
      viewer.showModal();
    };
    $("cxClosePreview").onclick = function () { viewer.close(); };
    viewer.addEventListener("click", function (event) {
      if (event.target !== viewer) return;
      var r = viewer.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right ||
          event.clientY < r.top || event.clientY > r.bottom) viewer.close();
    });
    viewer.addEventListener("close", function () { full.removeAttribute("src"); });
    var photoInput = $("profilePhotoInput");
    var choose = $("cxChoosePhoto"), remove = $("cxDeletePhoto");
    async function changePhoto(method, body) {
      choose.disabled = remove.disabled = photoInput.disabled = true;
      $("cxPhotoStatus").hidden = false;
      setText("cxPhotoStatus", "Memproses foto…");
      try {
        var response = await CX.api("/profile/photo", { method: method, body: body });
        if (!response.ok) throw new Error(response.data.error || "Gagal menyimpan perubahan.");
        fill(response.data.profile);
        setText("cxPhotoStatus", method === "DELETE" ? "Foto dihapus." : "Foto diperbarui.");
      } catch (err) {
        setText("cxPhotoStatus", err.message);
      } finally {
        photoInput.value = "";
        choose.disabled = remove.disabled = photoInput.disabled = false;
      }
    }
    choose.onclick = function () { photoInput.click(); };
    remove.onclick = function () {
      if (confirm("Hapus foto profil dan gunakan ikon bawaan?")) changePhoto("DELETE");
    };
    photoInput.onchange = function () {
      if (!photoInput.files.length) return;
      var data = new FormData();
      data.append("photo", photoInput.files[0]);
      changePhoto("POST", data);
    };
    var form = $("profileForm");
    form.addEventListener("submit", save);
    var reset = $("btnResetProfile");
    if (reset) reset.addEventListener("click", function () { if (profile) fill(profile); clearErrors(); });
    fill(CX.user);
    loadActivity();


    var toggle = $("btnUbahPassword");
    if (toggle) {
      toggle.addEventListener("click", function () {
        var form = $("passwordForm");
        var open = form.style.display === "none";
        form.style.display = open ? "" : "none";
        if (open) $("passwordLama").focus();
      });
    }
    var passwordForm = $("passwordForm");
    if (passwordForm) passwordForm.addEventListener("submit", changePassword);

  }
  init();
})();
