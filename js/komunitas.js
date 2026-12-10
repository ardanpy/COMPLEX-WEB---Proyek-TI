/* =========================================================
   COMPLEX - Interaksi halaman Komunitas
   Feed, suka, dan komentar diambil dari server (/api/community/*).
   Unggah foto (maksimal 4) memakai penyimpanan server: gambar disimpan
   ulang sebagai JPEG tanpa metadata. Video belum didukung.
   ========================================================= */
(function () {
  "use strict";

  var feed = document.getElementById("communityFeed");
  var form = document.getElementById("postComposer");
  var textInput = document.getElementById("postText");
  var publishButton = document.getElementById("btnPublish");
  var charCount = document.getElementById("charCount");
  var feedCount = document.getElementById("feedCount");
  var blockFilter = document.getElementById("postBlockFilter");
  var sortSelect = document.getElementById("sortPosts");
  var memberList = document.getElementById("communityMemberList");
  var memberCount = document.getElementById("memberCount");
  var memberFilter = document.getElementById("memberBlockFilter");
  var mediaButton = document.getElementById("btnAddMedia");
  var mediaCount = document.getElementById("mediaCount");
  var mediaInput = document.getElementById("mediaInput");
  var mediaPreview = document.getElementById("selectedMediaPreview");

  var MAX_MEDIA = 4;
  var posts = [];
  var chosen = [];

  function byId(id) {
    return document.getElementById(id);
  }

  function isAdmin() {
    return !!(window.CX && window.CX.isAdmin);
  }

  function toast(message, type) {
    if (typeof showToast === "function") showToast(message, type || "info");
  }

  function createElement(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function initials(name) {
    var parts = String(name || "W").trim().split(/\s+/);
    return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
  }

  function relativeTime(value) {
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Baru saja";
    var minutes = Math.floor((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return "Baru saja";
    if (minutes < 60) return minutes + " menit lalu";
    if (minutes < 1440) return Math.floor(minutes / 60) + " jam lalu";
    if (minutes < 2880) return "Kemarin";
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  }

  function identity() {
    var user = window.CX && window.CX.user;
    if (!user) return;
    var avatar = byId("composerAvatar");
    if (avatar) avatar.textContent = initials(user.name);
    var name = byId("composerAuthorName");
    if (name) name.textContent = user.name || "Warga COMPLEX";
    var residence = byId("composerResidence");
    if (residence) {
      residence.textContent =
        user.block && user.house_number
          ? user.block + " No. " + user.house_number
          : "Warga komunitas";
    }
  }

  function likeButton(post) {
    var button = createElement(
      "button",
      "community-post-action" + (post.liked ? " is-liked" : ""),
    );
    button.type = "button";
    button.textContent = (post.liked ? "Disukai " : "Suka ") + post.likes;
    button.addEventListener("click", function () {
      button.disabled = true;
      window.CX.api("/api/community/posts/" + encodeURIComponent(post.id) + "/like", {
        method: "POST",
      }).then(function (response) {
        button.disabled = false;
        if (!response.ok) {
          toast((response.data && response.data.error) || "Gagal menyukai.", "error");
          return;
        }
        post.liked = response.data.liked;
        post.likes = response.data.likes;
        button.className =
          "community-post-action" + (post.liked ? " is-liked" : "");
        button.textContent = (post.liked ? "Disukai " : "Suka ") + post.likes;
      });
    });
    return button;
  }

  function commentForm(post, listNode, countNode) {
    var wrap = createElement("form", "community-comment-form");
    var input = createElement("input", "community-comment-input");
    input.type = "text";
    input.maxLength = 500;
    input.placeholder = "Tulis komentar";
    input.setAttribute("aria-label", "Tulis komentar");
    var submit = createElement("button", "community-comment-submit", "Kirim");
    submit.type = "submit";
    wrap.appendChild(input);
    wrap.appendChild(submit);
    wrap.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = input.value.trim();
      if (!value) return;
      submit.disabled = true;
      window.CX.api(
        "/api/community/posts/" + encodeURIComponent(post.id) + "/comments",
        { method: "POST", body: { body: value } },
      ).then(function (response) {
        submit.disabled = false;
        if (!response.ok) {
          toast(
            (response.data && response.data.error) || "Komentar gagal dikirim.",
            "error",
          );
          return;
        }
        input.value = "";
        post.comments.push(response.data.comment);
        post.comments_count = post.comments.length;
        listNode.appendChild(commentNode(post, response.data.comment, listNode, countNode));
        countNode.textContent = "Komentar " + post.comments_count;
        if (window.ComplexNotifications) window.ComplexNotifications.refresh();
      });
    });
    return wrap;
  }

  function commentNode(post, comment, listNode, countNode) {
    var item = createElement("div", "community-comment");
    item.appendChild(createElement("span", "community-avatar", initials(comment.author)));
    var body = createElement("div", "community-comment-body");
    body.appendChild(createElement("strong", "", comment.author + " · " + relativeTime(comment.created_at)));
    body.appendChild(createElement("p", "", comment.body));
    item.appendChild(body);
    if (comment.mine || isAdmin()) {
      var remove = createElement("button", "community-post-delete", "Hapus");
      remove.type = "button";
      remove.addEventListener("click", function () {
        remove.disabled = true;
        window.CX.api("/api/community/comments/" + encodeURIComponent(comment.id), {
          method: "DELETE",
        }).then(function (response) {
          remove.disabled = false;
          if (!response.ok) {
            toast("Komentar gagal dihapus.", "error");
            return;
          }
          post.comments = post.comments.filter(function (row) {
            return row.id !== comment.id;
          });
          post.comments_count = post.comments.length;
          countNode.textContent = "Komentar " + post.comments_count;
          listNode.removeChild(item);
        });
      });
      item.appendChild(remove);
    }
    return item;
  }

  function postCard(post) {
    var card = createElement("article", "community-post-card");

    var header = createElement("div", "community-post-header");
    header.appendChild(createElement("span", "community-avatar", initials(post.author)));
    var author = createElement("div", "community-post-author");
    author.appendChild(createElement("strong", "", post.author));
    var meta = createElement("div", "community-post-meta");
    meta.appendChild(createElement("span", "", relativeTime(post.created_at)));
    if (post.block) meta.appendChild(createElement("span", "", post.block));
    author.appendChild(meta);
    header.appendChild(author);
    if (post.role === "admin") {
      header.appendChild(createElement("span", "community-post-tag", "PENGURUS"));
    }
    if (post.mine || isAdmin()) {
      var remove = createElement("button", "community-post-delete", "Hapus");
      remove.type = "button";
      remove.setAttribute("aria-label", "Hapus postingan");
      remove.addEventListener("click", function () {
        if (!window.confirm("Hapus postingan ini?")) return;
        remove.disabled = true;
        window.CX.api("/api/community/posts/" + encodeURIComponent(post.id), {
          method: "DELETE",
        }).then(function (response) {
          remove.disabled = false;
          if (!response.ok) {
            toast("Postingan gagal dihapus.", "error");
            return;
          }
          posts = posts.filter(function (row) {
            return row.id !== post.id;
          });
          render();
          toast("Postingan dihapus.", "success");
        });
      });
      header.appendChild(remove);
    }
    card.appendChild(header);

    card.appendChild(createElement("p", "community-post-text", post.body));
    renderMedia(post, card);

    var actions = createElement("div", "community-post-actions");
    actions.appendChild(likeButton(post));
    var commentsWrap = createElement("div", "community-post-comments");
    var countNode = createElement(
      "button",
      "community-post-action",
      "Komentar " + post.comments_count,
    );
    countNode.type = "button";
    countNode.addEventListener("click", function () {
      commentsWrap.hidden = !commentsWrap.hidden;
    });
    actions.appendChild(countNode);
    card.appendChild(actions);

    var list = createElement("div", "community-comments-list");
    if (!post.comments.length) {
      list.appendChild(
        createElement("p", "community-no-comments", "Belum ada komentar."),
      );
    }
    post.comments.forEach(function (comment) {
      list.appendChild(commentNode(post, comment, list, countNode));
    });
    commentsWrap.appendChild(list);
    commentsWrap.appendChild(commentForm(post, list, countNode));
    commentsWrap.hidden = true;
    card.appendChild(commentsWrap);

    return card;
  }

  function render() {
    if (!feed) return;
    feed.textContent = "";
    if (!posts.length) {
      var empty = createElement("div", "community-empty-state");
      empty.appendChild(createElement("strong", "", "Belum ada postingan"));
      empty.appendChild(
        createElement("span", "", "Jadilah warga pertama yang membagikan kabar."),
      );
      feed.appendChild(empty);
    } else {
      posts.forEach(function (post) {
        feed.appendChild(postCard(post));
      });
    }
    if (feedCount) {
      feedCount.textContent = posts.length + " postingan";
    }
  }

  function renderMembers(members) {
    if (!memberList) return;
    memberList.textContent = "";
    if (!members.length) {
      memberList.appendChild(
        createElement("p", "community-member-empty", "Belum ada warga terdaftar."),
      );
    }
    members.forEach(function (member) {
      var item = createElement("div", "community-member-item");
      item.appendChild(createElement("span", "community-avatar", initials(member.name)));
      var details = createElement("div", "community-member-details");
      details.appendChild(createElement("strong", "", member.name));
      details.appendChild(
        createElement("span", "", member.block || "Pengurus komplek"),
      );
      item.appendChild(details);
      item.appendChild(
        createElement(
          "span",
          "community-member-role",
          member.role === "admin" ? "Pengurus" : "Warga",
        ),
      );
      memberList.appendChild(item);
    });
    if (memberCount) memberCount.textContent = String(members.length);
  }

  /* Pratinjau foto yang dipilih, dengan tombol buang per berkas. */
  function renderChosen() {
    if (!mediaPreview) return;
    mediaPreview.textContent = "";
    mediaPreview.hidden = chosen.length === 0;
    chosen.forEach(function (file, index) {
      var item = createElement("div", "community-preview-item");
      var image = document.createElement("img");
      image.alt = "Pratinjau " + file.name;
      image.src = URL.createObjectURL(file);
      var remove = createElement("button", "community-preview-remove", "Hapus");
      remove.type = "button";
      remove.addEventListener("click", function () {
        URL.revokeObjectURL(image.src);
        chosen.splice(index, 1);
        renderChosen();
      });
      item.appendChild(image);
      item.appendChild(createElement("span", "community-preview-name", file.name));
      item.appendChild(remove);
      mediaPreview.appendChild(item);
    });
    if (mediaCount) {
      mediaCount.textContent =
        chosen.length
          ? chosen.length + " dari " + MAX_MEDIA + " foto dipilih"
          : "Foto JPG, PNG, atau WebP · maksimal " + MAX_MEDIA + " file";
    }
    if (publishButton) {
      publishButton.disabled = textInput.value.trim().length === 0;
    }
  }

  function renderMedia(post, card) {
    if (!post.media || !post.media.length) return;
    var wrap = createElement("div", "community-post-media");
    post.media.forEach(function (key) {
      var item = createElement("div", "community-post-media-item");
      var image = document.createElement("img");
      image.loading = "lazy";
      image.alt = "Foto dari " + post.author;
      image.src = "/community/photos/" + encodeURIComponent(key);
      item.appendChild(image);
      wrap.appendChild(item);
    });
    card.appendChild(wrap);
  }

  function loadPosts() {
    var params =
      "?block=" +
      encodeURIComponent(blockFilter ? blockFilter.value : "all") +
      "&sort=" +
      encodeURIComponent(sortSelect ? sortSelect.value : "newest");
    window.CX.api("/api/community/posts" + params).then(function (response) {
      if (!response.ok) {
        toast(
          (response.data && response.data.error) || "Feed gagal dimuat.",
          "error",
        );
        return;
      }
      posts = response.data.posts;
      render();
    });
  }

  function loadMembers() {
    var block = memberFilter ? memberFilter.value : "all";
    window.CX.api("/api/community/members?block=" + encodeURIComponent(block)).then(
      function (response) {
        if (response.ok) renderMembers(response.data.members);
      },
    );
  }

  function bindEvents() {
    if (textInput) {
      textInput.addEventListener("input", function () {
        var length = textInput.value.length;
        if (charCount) charCount.textContent = length + "/1000";
        if (publishButton) publishButton.disabled = textInput.value.trim().length === 0;
      });
    }
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var value = textInput.value.trim();
        if (!value) return;
        publishButton.disabled = true;
        var done = function (response) {
          publishButton.disabled = false;
          if (!response.ok) {
            toast(
              (response.data && response.data.error) ||
                "Postingan gagal dikirim.",
              "error",
            );
            return;
          }
          textInput.value = "";
          if (charCount) charCount.textContent = "0/1000";
          publishButton.disabled = true;
          chosen = [];
          renderChosen();
          posts.unshift(response.data.post);
          render();
          toast("Postingan terbit di komunitas.", "success");
        };

        if (!chosen.length) {
          window.CX.api("/api/community/posts", { method: "POST", body: { body: value } }).then(done);
          return;
        }

        var data = new FormData();
        data.append("body", value);
        chosen.forEach(function (file) {
          data.append("photo[]", file);
        });
        window.CX.api("/api/community/posts", { method: "POST", body: data })
          .then(done)
          .catch(function () {
            publishButton.disabled = false;
            toast("Postingan gagal dikirim. Periksa koneksi.", "error");
          });
      });
    }
    if (blockFilter) blockFilter.addEventListener("change", loadPosts);
    if (sortSelect) sortSelect.addEventListener("change", loadPosts);
    if (memberFilter) memberFilter.addEventListener("change", loadMembers);
    if (mediaButton && mediaInput) {
      mediaInput.setAttribute("accept", "image/jpeg,image/png,image/webp");
      mediaButton.addEventListener("click", function () {
        mediaInput.click();
      });
      mediaInput.addEventListener("change", function () {
        Array.prototype.slice.call(mediaInput.files).forEach(function (file) {
          if (chosen.length < MAX_MEDIA) chosen.push(file);
        });
        mediaInput.value = "";
        renderChosen();
      });
      renderChosen();
    }
  }

  function init() {
    identity();
    bindEvents();
    loadPosts();
    loadMembers();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
