(function () {
  const app = document.getElementById("admin-app");
  const cfg = window.PORTAL_CONFIG || {};
  let view = "list";
  let editing = null;
  let pendingFiles = [];
  let pendingInline = [];
  let savedRange = null;
  let message = "";

  function sessionValid() {
    const s = PortalAPI.getSession();
    if (!s || !s.token) return false;
    if (s.expiresAt && new Date(s.expiresAt).getTime() < Date.now()) {
      PortalAPI.setSession(null);
      return false;
    }
    return true;
  }

  function setMsg(text) {
    message = text || "";
    render();
  }

  function render() {
    if (!sessionValid()) {
      app.innerHTML = loginView();
      bindLogin();
      return;
    }
    if (view === "edit") {
      app.innerHTML = editorView();
      bindEditor();
      return;
    }
    app.innerHTML = `<div class="status-msg">読み込み中…</div>`;
    PortalAPI.adminListPosts().then((posts) => {
      app.innerHTML = listView(posts);
      bindList();
    }).catch((err) => {
      if (/認証|ログイン|token/i.test(err.message)) {
        PortalAPI.setSession(null);
        render();
        return;
      }
      app.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>
        <p><button class="btn btn-outline" id="logout-btn" type="button">ログアウト</button></p>`;
      document.getElementById("logout-btn").onclick = async () => {
        await PortalAPI.logout();
        render();
      };
    });
  }

  function loginView() {
    const warn = PortalAPI.gasConfigured()
      ? ""
      : `<p class="error">GASのURLが未設定です。<code>assets/js/config.js</code> の gasUrl を設定してください。</p>`;
    return `
      <div class="login-wrap">
        <h1>管理者ログイン</h1>
          <p class="section-lead">組織開発課のお知らせを投稿・編集します。ユーザー名は <code>admin</code>（bootstrapAdmin で設定した値）です。</p>
        <form class="form-card" id="login-form">
          ${warn}
          <label for="username">ユーザー名</label>
          <input id="username" name="username" type="text" autocomplete="username" required>
          <label for="password">パスワード</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required>
          <div class="form-actions">
            <button class="btn btn-primary" type="submit">ログイン</button>
          </div>
          <p class="error" id="login-error">${escapeHtml(message)}</p>
        </form>
      </div>`;
  }

  function bindLogin() {
    const form = document.getElementById("login-form");
    if (!form) return;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = form.username.value.trim();
      const password = form.password.value;
      try {
        await PortalAPI.login(username, password);
        message = "";
        view = "list";
        render();
      } catch (err) {
        document.getElementById("login-error").textContent = err.message;
      }
    });
  }

  function listView(posts) {
    const rows = (posts || []).map((p) => `
      <tr>
        <td>${escapeHtml(formatDate(p.createdAt))}</td>
        <td>${escapeHtml(p.title)}</td>
        <td>${p.published ? '<span class="badge">公開</span>' : '<span class="badge badge-draft">下書き</span>'}</td>
        <td>
          <button class="btn btn-outline btn-sm" data-edit="${p.id}" type="button">編集</button>
          <button class="btn btn-danger btn-sm" data-del="${p.id}" type="button">削除</button>
        </td>
      </tr>`).join("");
    return `
      <div class="admin-toolbar">
        <div>
          <h1>お知らせ管理</h1>
          <p class="section-lead">投稿、画像・資料の添付、公開／下書きを切り替えできます。</p>
        </div>
        <div>
          <button class="btn btn-primary" id="new-post" type="button">新規投稿</button>
          <button class="btn btn-outline" id="logout-btn" type="button">ログアウト</button>
        </div>
      </div>
      ${message ? `<p class="ok">${escapeHtml(message)}</p>` : ""}
      <div style="overflow:auto">
        <table class="table">
          <thead><tr><th>日付</th><th>タイトル</th><th>状態</th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4">まだ投稿がありません。</td></tr>'}</tbody>
        </table>
      </div>`;
  }

  function bindList() {
    document.getElementById("logout-btn").onclick = async () => {
      await PortalAPI.logout();
      render();
    };
    document.getElementById("new-post").onclick = () => {
      editing = { title: "", body: "", category: "お知らせ", published: true, attachments: [] };
      pendingFiles = [];
      pendingInline = [];
      savedRange = null;
      view = "edit";
      render();
    };
    app.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.onclick = async () => {
        editing = await PortalAPI.getPost(btn.dataset.edit, PortalAPI.getSession().token);
        pendingFiles = [];
        pendingInline = [];
        savedRange = null;
        view = "edit";
        render();
      };
    });
    app.querySelectorAll("[data-del]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("このお知らせを削除しますか？")) return;
        await PortalAPI.deletePost(btn.dataset.del);
        message = "削除しました。";
        render();
      };
    });
  }

  const EMOJI_GROUPS = [
    { id: "face", label: "顔", emojis: ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😗", "😚", "😙", "😋", "😛", "😜", "🤪", "😝", "🤗", "🤭", "🫢", "🫣", "🤔", "🫡", "🤨", "😐", "😑", "😶", "😏", "😒", "🙄", "😬", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "😎", "🤓", "😕", "😟", "😮", "😯", "😲", "😳", "🥺", "😢", "😭", "😤", "😠", "🤯", "😱", "😰", "😓", "🫠"] },
    { id: "hand", label: "手", emojis: ["👋", "🤚", "🖐️", "✋", "🖖", "👌", "🤌", "🤏", "✌️", "🤞", "🫰", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇", "☝️", "👍", "👎", "✊", "👊", "🤛", "🤜", "👏", "🙌", "🫶", "👐", "🤲", "🤝", "🙏", "💪", "✍️", "🤳"] },
    { id: "work", label: "仕事", emojis: ["💼", "👔", "📁", "📂", "🗂️", "📅", "📆", "🗓️", "📌", "📍", "📝", "✏️", "🖊️", "📊", "📈", "📉", "📋", "📎", "📏", "🔒", "🔑", "💡", "💻", "🖥️", "⌨️", "🖱️", "📱", "☎️", "📧", "📨", "📤", "📥", "📦", "🏷️", "🏆", "🎯", "⏱️", "⏰", "📢", "📣", "🔔", "👀", "💬", "💭", "✅", "☑️", "❌", "❗", "❓", "💯"] },
    { id: "event", label: "行事", emojis: ["🎉", "🎊", "🎈", "🎁", "🎀", "🎂", "✨", "⭐", "🌟", "💫", "🔥", "🍀", "🌸", "🌷", "🌺", "🌻", "🌼", "💐", "🌹", "☘️", "🌱", "☀️", "🌤️", "⛅", "🌧️", "☔", "❄️", "☃️", "🌈", "🌙", "🎆", "🎇", "🎄", "🎃", "🎏", "🎍", "🎎", "🎋", "🥇", "🥈", "🥉", "🎖️", "📷"] },
    { id: "food", label: "食事", emojis: ["☕", "🍵", "🧃", "🥤", "🍶", "🍺", "🍻", "🥂", "🍷", "🍩", "🍪", "🍰", "🧁", "🍫", "🍬", "🍎", "🍊", "🍋", "🍇", "🍓", "🍑", "🍞", "🥐", "🧀", "🍳", "🍙", "🍚", "🍛", "🍜", "🍝", "🍣", "🍱", "🥟", "🍤", "🍢", "🍡"] },
    { id: "mark", label: "記号", emojis: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "❣️", "💕", "💖", "💗", "💞", "💝", "💘", "⭕", "🔴", "🟠", "🟡", "🟢", "🔵", "🟣", "⚫", "⚪", "🔺", "🔻", "🔶", "🔷", "▶️", "⬆️", "⬇️", "⬅️", "➡️", "↗️", "↘️", "↙️", "↖️", "🔁", "🔄", "➕", "➖", "✔️", "⚠️", "🚫", "♻️", "🆕", "🆗"] }
  ];

  function emojiPanelHtml() {
    const tabs = EMOJI_GROUPS.map((group, index) => `<button type="button" role="tab" data-emoji-tab="${group.id}" aria-selected="${index === 0 ? "true" : "false"}">${group.label}</button>`).join("");
    const grids = EMOJI_GROUPS.map((group, index) => `<div class="emoji-grid" role="tabpanel" data-emoji-grid="${group.id}"${index === 0 ? "" : " hidden"}>${group.emojis.map((emoji) => `<button type="button" data-emoji="${emoji}" aria-label="${emoji}">${emoji}</button>`).join("")}</div>`).join("");
    return `<div class="emoji-tabs" role="tablist" aria-label="絵文字のジャンル">${tabs}</div>${grids}`;
  }

  function editorView() {
    const atts = (editing.attachments || []).map((a) => `
      <div class="file-chip">
        <span>${escapeHtml(a.name)}</span>
        <button class="btn btn-outline btn-sm" data-att-del="${a.id}" type="button">削除</button>
      </div>`).join("");
    const queued = pendingFiles.map((f, i) => `<div class="file-chip"><span>${escapeHtml(f.name)}（未アップロード）</span><button class="btn btn-outline btn-sm" data-qdel="${i}" type="button">取消</button></div>`).join("");
    return `
      <div class="admin-toolbar">
        <h1>${editing.id ? "お知らせを編集" : "新規投稿"}</h1>
        <button class="btn btn-outline" id="back-list" type="button">一覧へ</button>
      </div>
      <form class="form-card" id="post-form">
        <label for="title">タイトル</label>
        <input id="title" name="title" type="text" required value="${escapeHtml(editing.title || "")}">
        <label for="category">カテゴリ</label>
        <select id="category" name="category">
          ${["お知らせ", "研修", "DX", "プロジェクト", "イベント"].map((c) => `<option ${editing.category === c ? "selected" : ""}>${c}</option>`).join("")}
        </select>
        <label for="body">本文</label>
        <div class="editor-shell">
          <div class="editor-toolbar" role="toolbar" aria-label="本文の装飾">
            <button class="editor-btn" type="button" data-cmd="undo">戻す</button>
            <button class="editor-btn" type="button" data-cmd="redo">やり直す</button>
            <button class="editor-btn" type="button" data-cmd="bold"><b>B</b> 太字</button>
            <button class="editor-btn" type="button" data-cmd="h2">見出し</button>
            <button class="editor-btn" type="button" data-cmd="ul">箇条書き</button>
            <button class="editor-btn" type="button" data-cmd="ol">番号</button>
            <span class="color-tools" role="group" aria-label="文字色">
              <button class="color-swatch" type="button" data-color="#0f2744" style="background:#0f2744" title="紺"></button>
              <button class="color-swatch" type="button" data-color="#0369a1" style="background:#0369a1" title="青"></button>
              <button class="color-swatch" type="button" data-color="#059669" style="background:#059669" title="緑"></button>
              <button class="color-swatch" type="button" data-color="#d97706" style="background:#d97706" title="橙"></button>
              <button class="color-swatch" type="button" data-color="#b91c1c" style="background:#b91c1c" title="赤"></button>
              <label class="color-custom" title="その他の色">
                <input id="text-color" type="color" value="#0f2744" aria-label="その他の色">
              </label>
            </span>
            <button class="editor-btn" type="button" data-cmd="clear" title="太字・文字色・見出しを戻す">標準</button>
            <button class="editor-btn" type="button" data-cmd="link">リンク</button>
            <button class="editor-btn" type="button" data-cmd="image">画像</button>
            <span class="emoji-wrap">
              <button class="editor-btn" type="button" data-cmd="emoji" aria-expanded="false" aria-controls="emoji-panel">絵文字</button>
              <div class="emoji-panel" id="emoji-panel" hidden>
                ${emojiPanelHtml()}
              </div>
            </span>
          </div>
          <div id="body" class="rich-editor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="本文を入力してください"></div>
          <input id="inline-image" type="file" accept="image/*" hidden>
        </div>
        <p class="editor-hint">標準で太字・文字色・見出しを戻せます。画像は本文のカーソル位置に入り、保存時にアップロードされます。</p>
        <label><input type="checkbox" id="published" ${editing.published ? "checked" : ""}> 公開する</label>
        <label>画像・ファイル</label>
        <div class="dropzone" id="dropzone">ここにファイルをドロップ、またはクリックして選択<br><small>1ファイル ${Math.round(cfg.maxFileBytes / 1024 / 1024)}MBまで（画像・PDF・Office・ZIP）</small>
          <input id="file-input" type="file" multiple hidden>
        </div>
        <div class="file-list">${atts}${queued}</div>
        <div class="form-actions">
          <button class="btn btn-outline" id="preview-open" type="button">プレビュー</button>
          <button class="btn btn-primary" type="submit">保存</button>
        </div>
        <p class="error" id="edit-error">${escapeHtml(message)}</p>
      </form>
      <div class="preview-layer" id="preview-layer" hidden>
        <div class="preview-panel">
          <div class="admin-toolbar">
            <h2>公開プレビュー</h2>
            <button class="btn btn-outline" id="preview-close" type="button">閉じる</button>
          </div>
          <article class="article">
            <div class="news-meta">
              <span class="badge" id="preview-category"></span>
              <span id="preview-date"></span>
            </div>
            <h1 id="preview-title"></h1>
            <div class="article-body is-rich" id="preview-body"></div>
            <div class="attachments" id="preview-files"></div>
          </article>
          <p class="editor-hint">この画面は保存前の確認です。まだ公開されていません。</p>
        </div>
      </div>`;
  }

  function bindEditor() {
    const editor = document.getElementById("body");
    editor.innerHTML = editorInitialHtml(editing.body || "");
    editor.addEventListener("keyup", saveSelection);
    editor.addEventListener("mouseup", saveSelection);
    editor.addEventListener("paste", onEditorPaste);
    editor.addEventListener("drop", onEditorDrop);
    editor.addEventListener("dragover", (e) => e.preventDefault());

    const toolbar = app.querySelector(".editor-toolbar");
    toolbar.addEventListener("mousedown", (e) => {
      if (e.target.closest("input, .color-custom")) return;
      e.preventDefault();
    });
    toolbar.addEventListener("click", (e) => {
      const color = e.target.closest("[data-color]");
      const cmd = e.target.closest("[data-cmd]");
      if (color) {
        applyColor(color.dataset.color);
        return;
      }
      const emojiTab = e.target.closest("[data-emoji-tab]");
      if (emojiTab) {
        showEmojiTab(emojiTab.dataset.emojiTab);
        return;
      }
      const emoji = e.target.closest("[data-emoji]");
      if (emoji) {
        insertEmoji(emoji.dataset.emoji);
        return;
      }
      if (!cmd) return;
      if (cmd.dataset.cmd === "undo") historyEdit("undo");
      if (cmd.dataset.cmd === "redo") historyEdit("redo");
      if (cmd.dataset.cmd === "bold") exec("bold");
      if (cmd.dataset.cmd === "h2") exec("formatBlock", "H2");
      if (cmd.dataset.cmd === "ul") exec("insertUnorderedList");
      if (cmd.dataset.cmd === "ol") exec("insertOrderedList");
      if (cmd.dataset.cmd === "clear") clearFormat();
      if (cmd.dataset.cmd === "link") applyLink();
      if (cmd.dataset.cmd === "image") document.getElementById("inline-image").click();
      if (cmd.dataset.cmd === "emoji") toggleEmojiPanel();
    });
    document.getElementById("preview-open").addEventListener("click", openPreview);
    document.getElementById("preview-close").addEventListener("click", closePreview);
    document.getElementById("preview-layer").addEventListener("click", (e) => {
      if (e.target.id === "preview-layer") closePreview();
    });
    if (!document.body.dataset.emojiKey) {
      document.addEventListener("click", (e) => {
        const panel = document.getElementById("emoji-panel");
        if (!panel || panel.hidden || e.target.closest(".emoji-wrap")) return;
        panel.hidden = true;
        const toggle = document.querySelector("[data-cmd='emoji']");
        if (toggle) toggle.setAttribute("aria-expanded", "false");
      });
      document.body.dataset.emojiKey = "1";
    }
    if (!document.body.dataset.previewKey) {
      document.addEventListener("keydown", onPreviewKey);
      document.body.dataset.previewKey = "1";
    }
    document.getElementById("text-color").addEventListener("input", (e) => applyColor(e.target.value));
    document.getElementById("inline-image").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (file) insertInlineImage(file);
    });

    document.getElementById("back-list").onclick = () => {
      view = "list";
      message = "";
      render();
    };
    const drop = document.getElementById("dropzone");
    const input = document.getElementById("file-input");
    drop.addEventListener("click", () => input.click());
    drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("is-over"); });
    drop.addEventListener("dragleave", () => drop.classList.remove("is-over"));
    drop.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("is-over");
      addFiles(e.dataTransfer.files);
    });
    input.addEventListener("change", () => addFiles(input.files));
    app.querySelectorAll("[data-qdel]").forEach((btn) => {
      btn.onclick = () => {
        captureForm();
        pendingFiles.splice(Number(btn.dataset.qdel), 1);
        render();
      };
    });
    app.querySelectorAll("[data-att-del]").forEach((btn) => {
      btn.onclick = async () => {
        captureForm();
        if (!confirm("この添付を削除しますか？")) return;
        await PortalAPI.deleteAttachment(btn.dataset.attDel);
        editing.attachments = (editing.attachments || []).filter((a) => a.id !== btn.dataset.attDel);
        render();
      };
    });
    document.getElementById("post-form").addEventListener("submit", onSave);
  }

  function captureForm() {
    const form = document.getElementById("post-form");
    const editor = document.getElementById("body");
    if (!form || !editing || !editor) return;
    editing.title = form.title.value;
    editing.body = editor.innerHTML;
    editing.category = form.category.value;
    editing.published = document.getElementById("published").checked;
  }

  function editorInitialHtml(src) {
    if (!src) return "";
    if (looksLikeHtml(src)) return sanitizeRichHtml(src, { allowBlob: true });
    return sanitizeRichHtml(renderMarkdown(src));
  }

  function saveSelection() {
    const editor = document.getElementById("body");
    const sel = window.getSelection();
    if (!editor || !sel || !sel.rangeCount) return;
    if (!editor.contains(sel.anchorNode)) return;
    savedRange = sel.getRangeAt(0).cloneRange();
  }

  function restoreSelection() {
    const editor = document.getElementById("body");
    if (!editor) return;
    editor.focus();
    if (!savedRange) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedRange);
  }

  function exec(command, value) {
    restoreSelection();
    document.execCommand(command, false, value);
    saveSelection();
  }

  function insertEmoji(emoji) {
    restoreSelection();
    document.execCommand("insertText", false, emoji);
    saveSelection();
    const panel = document.getElementById("emoji-panel");
    const toggle = document.querySelector("[data-cmd='emoji']");
    if (panel) panel.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }

  function showEmojiTab(id) {
    document.querySelectorAll("[data-emoji-tab]").forEach((btn) => {
      btn.setAttribute("aria-selected", btn.dataset.emojiTab === id ? "true" : "false");
    });
    document.querySelectorAll("[data-emoji-grid]").forEach((grid) => {
      grid.hidden = grid.dataset.emojiGrid !== id;
    });
  }

  function toggleEmojiPanel() {
    const panel = document.getElementById("emoji-panel");
    const toggle = document.querySelector("[data-cmd='emoji']");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (toggle) toggle.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
  }

  function applyColor(color) {
    exec("foreColor", color);
  }

  function historyEdit(command) {
    const editor = document.getElementById("body");
    if (!editor) return;
    editor.focus();
    document.execCommand(command, false, null);
    saveSelection();
  }

  function clearFormat() {
    restoreSelection();
    document.execCommand("removeFormat", false, null);
    const block = String(document.queryCommandValue("formatBlock") || "");
    if (/^h[1-6]$/i.test(block)) document.execCommand("formatBlock", false, "P");
    saveSelection();
  }

  function onPreviewKey(e) {
    if (e.key === "Escape") closePreview();
  }

  function closePreview() {
    const layer = document.getElementById("preview-layer");
    if (layer) layer.hidden = true;
  }

  function openPreview() {
    const layer = document.getElementById("preview-layer");
    const editor = document.getElementById("body");
    if (!layer || !editor) return;
    const title = document.getElementById("title").value.trim() || "（タイトル未入力）";
    const category = document.getElementById("category").value || "お知らせ";
    const when = (editing && editing.createdAt) || new Date().toISOString();
    document.getElementById("preview-title").textContent = title;
    document.getElementById("preview-category").textContent = category;
    document.getElementById("preview-date").textContent = formatDate(when);
    const safe = sanitizeRichHtml(editor.innerHTML, { allowBlob: true });
    document.getElementById("preview-body").innerHTML = safe || "<p>本文はまだありません。</p>";
    const savedFiles = (editing.attachments || []).filter((att) => {
      if (!(att.mimeType || "").startsWith("image/")) return true;
      return !att.driveFileId || editor.innerHTML.indexOf(att.driveFileId) < 0;
    });
    const fileHtml = savedFiles.map((att) => {
      if ((att.mimeType || "").startsWith("image/")) {
        return `<figure class="image-attach"><img src="${fileUrl(att)}" alt="${escapeHtml(att.name || "")}"><figcaption>${escapeHtml(att.name || "画像")}</figcaption></figure>`;
      }
      return `<div class="file-chip"><span>${escapeHtml(att.name || "ファイル")}</span><span>添付</span></div>`;
    }).join("");
    const queuedHtml = pendingFiles.map((file) => `<div class="file-chip"><span>${escapeHtml(file.name)}（保存後に添付）</span></div>`).join("");
    const files = document.getElementById("preview-files");
    files.innerHTML = fileHtml + queuedHtml;
    files.hidden = !files.innerHTML;
    layer.hidden = false;
  }

  function applyLink() {
    restoreSelection();
    const raw = window.prompt("リンク先のURL（https:// から）", "https://");
    if (!raw) return;
    const href = safeLinkUrl(raw.trim());
    if (!href) {
      document.getElementById("edit-error").textContent = "リンクは http:// または https:// で始まるURLにしてください。";
      return;
    }
    const sel = window.getSelection();
    const text = sel && !sel.isCollapsed ? sel.toString() : href;
    document.execCommand("insertHTML", false, `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`);
    saveSelection();
  }

  function onEditorPaste(e) {
    const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
    const imageItem = items.find((item) => item.type && item.type.indexOf("image/") === 0);
    if (imageItem) {
      e.preventDefault();
      const file = imageItem.getAsFile();
      if (file) insertInlineImage(file);
      return;
    }
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (html) document.execCommand("insertHTML", false, sanitizeRichHtml(html));
    else document.execCommand("insertText", false, text);
    saveSelection();
  }

  function onEditorDrop(e) {
    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter((file) => file.type.indexOf("image/") === 0);
    if (!files.length) return;
    e.preventDefault();
    files.forEach(insertInlineImage);
  }

  function insertInlineImage(file) {
    const editor = document.getElementById("body");
    const err = document.getElementById("edit-error");
    if (!file.type || file.type.indexOf("image/") !== 0) {
      err.textContent = "本文に入れられるのは画像ファイルです。";
      return;
    }
    if (file.size > (cfg.maxFileBytes || 8 * 1024 * 1024)) {
      err.textContent = `${file.name || "画像"} がサイズ上限を超えています。`;
      return;
    }
    const id = "inl_" + Math.random().toString(36).slice(2, 10);
    const url = URL.createObjectURL(file);
    pendingInline.push({ id, file, url });
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    img.setAttribute("data-inline", id);
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !editor.contains(sel.anchorNode)) {
      editor.appendChild(img);
    } else {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(img);
      range.setStartAfter(img);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    saveSelection();
    if (err) err.textContent = "";
  }

  function bodyForStorage(html) {
    const clean = sanitizeRichHtml(html, { allowBlob: true });
    const doc = new DOMParser().parseFromString(clean, "text/html");
    const pending = [];
    doc.querySelectorAll("img[data-inline]").forEach((img) => {
      const id = img.getAttribute("data-inline");
      const item = pendingInline.find((entry) => entry.id === id);
      if (!item) {
        img.remove();
        return;
      }
      pending.push(item);
      img.remove();
    });
    return { html: doc.body.innerHTML, pending };
  }

  function replaceInlineImages(html, urls) {
    const clean = sanitizeRichHtml(html, { allowBlob: true });
    const doc = new DOMParser().parseFromString(clean, "text/html");
    doc.querySelectorAll("img[data-inline]").forEach((img) => {
      const url = urls[img.getAttribute("data-inline")];
      if (!url) {
        img.remove();
        return;
      }
      img.setAttribute("src", url);
      img.removeAttribute("data-inline");
    });
    return sanitizeRichHtml(doc.body.innerHTML);
  }

  function addFiles(fileList) {
    captureForm();
    const allowed = (cfg.allowedExtensions || []).map((x) => x.toLowerCase());
    const next = Array.from(fileList);
    for (const file of next) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (allowed.length && !allowed.includes(ext)) {
        message = `${file.name} は許可されていない形式です。`;
        render();
        return;
      }
      if (file.size > (cfg.maxFileBytes || 8 * 1024 * 1024)) {
        message = `${file.name} がサイズ上限を超えています。`;
        render();
        return;
      }
      pendingFiles.push(file);
    }
    message = "";
    render();
  }

  async function onSave(e) {
    e.preventDefault();
    const form = e.target;
    const err = document.getElementById("edit-error");
    err.textContent = "保存しています…";
    try {
      const prepared = bodyForStorage(document.getElementById("body").innerHTML);
      if (prepared.html.length > 49000) {
        err.textContent = "本文が長すぎます。文章を短くするか、画像の枚数を減らしてください。";
        return;
      }
      const published = document.getElementById("published").checked;
      const hasMedia = prepared.pending.length > 0 || pendingFiles.length > 0;
      let body = prepared.html;
      let saved = await PortalAPI.savePost({
        id: editing.id,
        title: form.title.value.trim(),
        body,
        category: form.category.value,
        published: hasMedia ? false : published
      });
      if (prepared.pending.length) {
        const urls = {};
        for (const item of prepared.pending) {
          err.textContent = `${item.file.name || "画像"} を保存しています…`;
          const att = await PortalAPI.uploadAttachment(saved.id, item.file);
          if (!att.url) throw new Error("画像の公開URLを取得できませんでした。もう一度保存してください。");
          urls[item.id] = att.url;
          const live = document.querySelector(`#body img[data-inline="${item.id}"]`);
          if (live) {
            live.src = att.url;
            live.removeAttribute("data-inline");
          }
          pendingInline = pendingInline.filter((entry) => entry.id !== item.id);
        }
        body = replaceInlineImages(document.getElementById("body").innerHTML, urls);
        if (body.length > 49000) {
          err.textContent = "本文が長すぎます。文章を短くするか、画像の枚数を減らしてください。";
          return;
        }
      }
      for (const file of pendingFiles) {
        err.textContent = `${file.name} を保存しています…`;
        const att = await PortalAPI.uploadAttachment(saved.id, file);
        saved.attachments = saved.attachments || [];
        saved.attachments.push(att);
      }
      pendingFiles = [];
      if (hasMedia) {
        saved = await PortalAPI.savePost({
          id: saved.id,
          title: form.title.value.trim(),
          body,
          category: form.category.value,
          published
        });
      }
      editing = saved;
      message = "保存しました。";
      view = "list";
      render();
    } catch (ex) {
      err.textContent = ex.message;
    }
  }

  render();
})();
