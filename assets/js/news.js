(function () {
  const listEl = document.getElementById("news-list");
  const articleEl = document.getElementById("article");
  let currentPostId = "";
  let articleReady = false;
  let engageBusy = false;

  function renderAttachments(attachments, body) {
    if (!attachments || !attachments.length) return "";
    const source = String(body || "");
    const images = attachments.filter((a) => {
      if (!(a.mimeType || "").startsWith("image/")) return false;
      return !a.driveFileId || source.indexOf(a.driveFileId) < 0;
    });
    const files = attachments.filter((a) => !(a.mimeType || "").startsWith("image/"));
    const imageHtml = images.map((a) => {
      const url = fileUrl(a);
      return `<figure class="image-attach"><img src="${url}" alt="${escapeHtml(a.name || "")}"><figcaption>${escapeHtml(a.name || "画像")}</figcaption></figure>`;
    }).join("");
    const fileHtml = files.map((a) => {
      const url = fileUrl(a);
      return `<a class="file-chip" href="${url}" target="_blank" rel="noopener"><span>${escapeHtml(a.name || "ファイル")}</span><span>開く</span></a>`;
    }).join("");
    return `<div class="attachments">${imageHtml}${fileHtml}</div>`;
  }

  function likeIcon(filled) {
    return filled
      ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.2-4.35-9.33-8.1C.8 10.2 1.7 6.8 4.7 5.4 6.7 4.5 9 5 12 7.4 15 5 17.3 4.5 19.3 5.4c3 1.4 3.9 4.8 2.03 7.5C19.2 16.65 12 21 12 21z"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21s-7.2-4.35-9.33-8.1C.8 10.2 1.7 6.8 4.7 5.4 6.7 4.5 9 5 12 7.4 15 5 17.3 4.5 19.3 5.4c3 1.4 3.9 4.8 2.03 7.5C19.2 16.65 12 21 12 21z"/></svg>';
  }

  function renderEngagePlaceholder(message) {
    return `<section class="engage" id="engage">
      <p class="engage-note">${escapeHtml(message)}</p>
    </section>`;
  }

  function renderEngage(data) {
    const comments = data.comments || [];
    const commentHtml = comments.length
      ? comments.map((c) => `<article class="comment-item">
          <div class="comment-meta">
            <strong>${escapeHtml(c.name || "職員")}</strong>
            <span>${escapeHtml(formatDateTime(c.createdAt))}${c.mine ? ` · <button type="button" class="comment-del" data-comment-del="${escapeHtml(c.id)}">削除</button>` : ""}</span>
          </div>
          <p class="comment-body">${escapeHtml(c.body || "")}</p>
        </article>`).join("")
      : '<p class="comment-empty">まだコメントはありません。</p>';
    return `<section class="engage" id="engage">
      <div class="engage-stats">
        <div class="engage-stat">閲覧数 <strong>${Number(data.viewCount || 0)}</strong></div>
        <button type="button" class="like-btn${data.liked ? " is-liked" : ""}" id="like-btn" aria-pressed="${data.liked ? "true" : "false"}">
          ${likeIcon(!!data.liked)}
          <span>いいね</span>
          <strong>${Number(data.likeCount || 0)}</strong>
        </button>
      </div>
      <p class="engage-note">閲覧数は、入場した職員番号ごとに1回だけ数えます。</p>
      <div class="comment-block">
        <h2>コメント</h2>
        <div class="comment-list">${commentHtml}</div>
        <form class="comment-form" id="comment-form">
          <label for="comment-body">コメントを書く</label>
          <textarea id="comment-body" name="body" maxlength="1000" placeholder="感想や質問を入力してください" required></textarea>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">コメントする</button>
          </div>
          <p class="error" id="comment-error"></p>
        </form>
      </div>
    </section>`;
  }

  function bindEngage(postId) {
    const likeBtn = document.getElementById("like-btn");
    const form = document.getElementById("comment-form");
    if (likeBtn) {
      likeBtn.onclick = async () => {
        if (engageBusy) return;
        engageBusy = true;
        likeBtn.disabled = true;
        try {
          const data = await PortalAPI.toggleLike(postId);
          paintEngage(postId, data);
        } catch (err) {
          likeBtn.disabled = false;
          const note = document.querySelector("#engage .engage-note");
          if (note) note.textContent = err.message;
        } finally {
          engageBusy = false;
        }
      };
    }
    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (engageBusy) return;
        const err = document.getElementById("comment-error");
        const body = form.body.value.trim();
        err.textContent = "";
        if (!body) {
          err.textContent = "コメントを入力してください";
          return;
        }
        engageBusy = true;
        const submit = form.querySelector("button[type=submit]");
        if (submit) submit.disabled = true;
        try {
          const data = await PortalAPI.addComment(postId, body);
          paintEngage(postId, data);
        } catch (ex) {
          err.textContent = ex.message;
          if (submit) submit.disabled = false;
        } finally {
          engageBusy = false;
        }
      });
    }
    articleEl.querySelectorAll("[data-comment-del]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("このコメントを削除しますか？")) return;
        try {
          const data = await PortalAPI.deleteComment(btn.dataset.commentDel);
          paintEngage(postId, data);
        } catch (err) {
          alert(err.message);
        }
      };
    });
  }

  function paintEngage(postId, data) {
    const current = document.getElementById("engage");
    const html = renderEngage(data);
    if (current) current.outerHTML = html;
    else articleEl.insertAdjacentHTML("beforeend", html);
    bindEngage(postId);
  }

  async function loadEngagement(postId) {
    if (!postId || !articleReady) return;
    const visitor = PortalAPI.getVisitor();
    if (!visitor) {
      const current = document.getElementById("engage");
      const html = renderEngagePlaceholder("入場後に、閲覧数・いいね・コメントが表示されます。");
      if (current) current.outerHTML = html;
      else articleEl.insertAdjacentHTML("beforeend", html);
      return;
    }
    const current = document.getElementById("engage");
    if (!current) articleEl.insertAdjacentHTML("beforeend", renderEngagePlaceholder("閲覧数を読み込み中…"));
    try {
      const data = await PortalAPI.getEngagement(postId);
      paintEngage(postId, data);
    } catch (err) {
      var msg = err.message || "";
      if (/未知のアクション/.test(msg)) {
        msg = "公開中のGASが古いです。Apps Scriptで最新の Code.gs を保存し、「デプロイ → デプロイを管理 → 鉛筆 → バージョンを新バージョン」を実行してください。";
      }
      const box = document.getElementById("engage");
      const html = renderEngagePlaceholder(msg);
      if (box) box.outerHTML = html;
      else articleEl.insertAdjacentHTML("beforeend", html);
    }
  }

  if (listEl) {
    PortalAPI.listPosts().then((data) => {
      const posts = data.posts || [];
      if (!posts.length) {
        listEl.innerHTML = '<div class="empty-state">まだお知らせはありません。</div>';
        return;
      }
      listEl.innerHTML = posts.map((post) => {
        const cover = coverOf(post);
        const demo = post.demo ? '<span class="badge badge-demo">デモ</span>' : `<span class="badge">${escapeHtml(post.category || "お知らせ")}</span>`;
        return `<a class="news-item" href="detail.html?id=${encodeURIComponent(post.id)}">
          <div class="news-thumb">${cover ? `<img src="${cover}" alt="">` : "NEWS"}</div>
          <div class="news-body">
            <div class="news-meta">${demo}<span>${formatDate(post.createdAt)}</span></div>
            <h3>${escapeHtml(post.title)}</h3>
            <p>${escapeHtml(plainExcerpt(post.body, 120))}</p>
          </div>
        </a>`;
      }).join("");
    }).catch((err) => {
      listEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    });
  }

  if (articleEl) {
    const id = new URLSearchParams(location.search).get("id");
    if (!id) {
      articleEl.innerHTML = '<div class="empty-state">記事が指定されていません。</div>';
      return;
    }
    currentPostId = id;
    document.addEventListener("portal:visitor", () => {
      loadEngagement(currentPostId);
    });
    PortalAPI.getPost(id).then((post) => {
      document.title = `${post.title} | 組織開発課ポータル`;
      articleEl.innerHTML = `
        <div class="news-meta">
          <span class="badge">${escapeHtml(post.category || "お知らせ")}</span>
          <span>${formatDate(post.createdAt)}</span>
          ${post.author ? `<span>${escapeHtml(post.author)}</span>` : ""}
        </div>
        <h1>${escapeHtml(post.title)}</h1>
        <div class="article-body${looksLikeHtml(post.body) ? " is-rich" : ""}">${renderPostBody(post.body || "")}</div>
        ${renderAttachments(post.attachments, post.body)}
      `;
      articleReady = true;
      loadEngagement(id);
    }).catch((err) => {
      articleEl.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    });
  }
})();
