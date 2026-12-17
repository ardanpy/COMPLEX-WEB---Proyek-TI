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
    el.title = "Hanya pengurus yang dapat mengubah data ini";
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
    document.querySelector(".profile-summary-caption").textContent =
      p.role === "warga" ? "Anggota komunitas COMPLEX" : label + " COMPLEX";
    document.querySelector(".profile-summary-badges").hidden = p.role !== "warga";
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

    var filled = [p.name, p.phone, p.email, p.block, p.house_number].filter(Boolean).length;
    setText("profileCompletionValue", filled + " dari 5 data");
    var bar = $("profileCompletionBar");
    if (bar) bar.style.width = filled * 20 + "%";
    setText("profileResidenceValue", p.block && p.house_number ? "Blok " + p.block + ", No. " + p.house_number : "Alamat belum diisi");
    setText("profileContactValue", p.phone ? "Kontak lengkap" : "Kontak belum lengkap");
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
    var name = $("profileNama").value.trim();
    if (name.length < 2) return fail("pf-fg-nama", "pf-err-nama", "Nama lengkap minimal 2 karakter.");
    var btn = $("btnSaveProfile");
    btn.disabled = true;
    CX.api("/api/profile", { method: "PATCH", body: { name: name, phone: $("profileTelp").value.trim() } })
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
    if (jump) jump.addEventListener("click", function () { $("profileNama").focus(); });
  }

  /* ===== iuran rumah: daftar tagihan dan unggah bukti bayar */
  function money(value) {
    return "Rp " + Number(value).toLocaleString("id-ID");
  }

  function proofForm(bill, item) {
    var amount = document.createElement("input");
    amount.className = "form-input";
    amount.type = "number";
    amount.min = "1";
    amount.value = String(bill.amount);
    amount.setAttribute("aria-label", "Jumlah dibayar");

    var paidOn = document.createElement("input");
    paidOn.className = "form-input";
    paidOn.type = "date";
    paidOn.valueAsDate = new Date();
    paidOn.setAttribute("aria-label", "Tanggal bayar");

    var method = document.createElement("select");
    method.className = "form-input";
    method.setAttribute("aria-label", "Cara bayar");
    [["transfer", "Transfer"], ["tunai", "Tunai"], ["qris", "QRIS"]].forEach(function (pair) {
      var option = document.createElement("option");
      option.value = pair[0];
      option.textContent = pair[1];
      method.appendChild(option);
    });

    var file = document.createElement("input");
    file.className = "form-input";
    file.type = "file";
    file.accept = "image/jpeg,image/png,image/webp";
    file.setAttribute("aria-label", "Foto bukti bayar");

    var send = document.createElement("button");
    send.className = "btn btn-primary";
    send.type = "button";
    send.textContent = "Kirim bukti bayar";
    send.addEventListener("click", function () {
      if (!file.files[0]) {
        toast("Pilih foto bukti bayar terlebih dahulu.", "error");
        return;
      }
      var data = new FormData();
      data.append("photo", file.files[0]);
      data.append("amount", amount.value);
      data.append("paid_on", paidOn.value);
      data.append("method", method.value);
      send.disabled = true;
      CX.api("/api/dues/" + encodeURIComponent(bill.id) + "/proof", { method: "POST", body: data })
        .then(function (response) {
          send.disabled = false;
          if (!response.ok) {
            toast((response.data && response.data.error) || "Bukti bayar gagal dikirim.", "error");
            return;
          }
          toast("Bukti bayar terkirim. Menunggu verifikasi pengurus.", "success");
          loadDues();
        })
        .catch(function () {
          send.disabled = false;
          toast("Bukti bayar gagal dikirim. Periksa koneksi.", "error");
        });
    });

    item.appendChild(amount);
    item.appendChild(paidOn);
    item.appendChild(method);
    item.appendChild(file);
    item.appendChild(send);
  }

  function renderReview(bill, item) {
    var file = document.createElement("a");
    file.href = "/dues/proofs/" + encodeURIComponent(bill.proof_id) + "/photo";
    file.target = "_blank";
    file.rel = "noopener";
    file.textContent = "Lihat foto bukti bayar";
    var reason = document.createElement("input");
    reason.className = "form-input";
    reason.placeholder = "Alasan penolakan";
    reason.setAttribute("aria-label", "Alasan penolakan");
    item.append(file, reason);
    ["diterima", "ditolak"].forEach(function (status) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-outline";
      button.textContent = status === "diterima" ? "Terima bukti" : "Tolak bukti";
      button.onclick = async function () {
        button.disabled = true;
        var response = await CX.api("/admin/dues/proofs/" + encodeURIComponent(bill.proof_id),
          { method: "PATCH", body: { status: status, reason: reason.value.trim() } });
        button.disabled = false;
        if (response.ok) loadDues();
        toast(response.ok ? "Bukti bayar diperbarui." : response.data.error, response.ok ? "success" : "error");
      };
      item.append(button);
    });
  }

  function loadDues() {
    var list = $("duesList");
    if (!list) return;
    CX.api("/api/dues").then(function (response) {
      if (!response.ok) return;
      list.textContent = "";
      var bills = response.data.bills || [];
      if (!bills.length) {
        var empty = document.createElement("p");
        empty.className = "status-empty";
        empty.textContent = "Belum ada tagihan iuran untuk rumah Anda.";
        list.appendChild(empty);
        return;
      }
      bills.forEach(function (bill) {
        var item = document.createElement("article");
        item.className = "status-item";
        var title = document.createElement("h3");
        title.textContent = "Periode " + bill.period.slice(0, 7) + " · " + money(bill.amount);
        var info = document.createElement("p");
        info.className = "status-routing";
        info.textContent =
          "Jatuh tempo " +
          bill.due_date +
          " · " +
          bill.status +
          (bill.proof_status ? " · bukti " + bill.proof_status.toLowerCase() : "") +
          (bill.reject_reason ? " · alasan: " + bill.reject_reason : "");
        item.appendChild(title);
        item.appendChild(info);
        if (CX.user.role === "warga" && bill.status_raw === "belum_dibayar") proofForm(bill, item);
        if (CX.isAdmin && bill.proof_status === "menunggu") renderReview(bill, item);
        list.appendChild(item);
      });
    });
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
    if (CX.user.role !== "security") loadDues();
    else $("iuran").hidden = true;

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

    if (window.location.hash === "#iuran") {
      var target = $("iuran");
      if (target) target.scrollIntoView({ behavior: "smooth" });
    }
  }
  init();
})();
