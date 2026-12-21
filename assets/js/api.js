(function () {
  const cfg = window.PORTAL_CONFIG || {};
  const SESSION_KEY = cfg.sessionKey || "od_portal_session";

  const DEMO_POSTS = [
    {
      id: "demo-1",
      title: "組織開発課ポータルを公開しました",
      category: "お知らせ",
      body: "職員の皆さまへ。\n\n組織開発課の取り組みを一覧できるポータルサイトを公開しました。\n\n- **DX推進特設ページ** で考え方と実践ステップを共有します\n- **いいね！パルプロジェクト** への導線を設けています\n- このお知らせ欄から、課からの発信を随時更新します\n\nご意見・ご相談は組織開発課までお寄せください。",
      published: true,
      author: "組織開発課",
      createdAt: "2026-04-01T09:00:00+09:00",
      updatedAt: "2026-04-01T09:00:00+09:00",
      attachments: [],
      demo: true
    }
  ];

  function gasConfigured() {
    return Boolean(cfg.gasUrl && cfg.gasUrl.indexOf("http") === 0);
  }

  async function request(payload) {
    if (!gasConfigured()) {
      return handleDemo(payload);
    }
    if (payload.action === "uploadAttachment") {
      return uploadFile(payload);
    }
    return requestGet(payload);
  }

  async function requestGet(payload) {
    const params = new URLSearchParams();
    Object.keys(payload).forEach((key) => {
      const val = payload[key];
      if (val == null || val === "") return;
      params.set(key, typeof val === "object" ? JSON.stringify(val) : String(val));
    });
    const joiner = cfg.gasUrl.indexOf("?") >= 0 ? "&" : "?";
    const url = cfg.gasUrl + joiner + params.toString();
    let res;
    try {
      res = await fetch(url, { method: "GET", redirect: "follow", cache: "no-store" });
    } catch (err) {
      throw new Error("サーバーに接続できませんでした。ファイルが大きい場合は、より小さいファイルで試すか、GASを最新コードで新しくデプロイしてください。");
    }
    const text = await res.text();
    return parseGasJson(text);
  }

  async function requestPost(payload) {
    let res;
    try {
      res = await fetch(cfg.gasUrl, {
        method: "POST",
        redirect: "follow",
        cache: "no-store",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
    } catch (err) {
        throw new Error("サーバーに接続できませんでした。通信環境を確認して、もう一度お試しください。");
    }
    return parseGasJson(await res.text());
  }

  function parseGasJson(text) {
    const raw = String(text || "").replace(/^\)\]\}',?\s*/, "").trim();
    try {
      return JSON.parse(raw);
    } catch (err) {
      throw new Error("サーバー応答を解析できませんでした。GASの最新コードを保存し、「デプロイ → 新しいデプロイ」を実行してください。");
    }
  }

  async function uploadFile(payload) {
    return requestPost({
      action: "uploadAttachment",
      token: payload.token,
      postId: payload.postId,
      name: payload.name,
      mimeType: payload.mimeType,
      data: String(payload.data || "")
    });
  }

  function readFileBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new Error("ファイルの読み込みに失敗しました"));
      reader.readAsDataURL(file);
    });
  }

  function shrinkImage(file) {
    if (!file || !/^image\//.test(file.type || "") || file.type === "image/gif") {
      return Promise.resolve(file);
    }
    const maxEdge = 1600;
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const longest = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
        const scale = Math.min(1, maxEdge / longest);
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url);
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const base = String(file.name || "image").replace(/\.[^.]+$/, "");
          resolve(new File([blob], base + ".jpg", { type: "image/jpeg" }));
        }, "image/jpeg", 0.82);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  }

  function handleDemo(payload) {
    const action = payload.action;
    if (action === "listPosts" || action === "adminListPosts") {
      return Promise.resolve({ ok: true, demo: true, posts: DEMO_POSTS });
    }
    if (action === "getPost") {
      const post = DEMO_POSTS.find((p) => p.id === payload.id) || DEMO_POSTS[0];
      return Promise.resolve({ ok: true, demo: true, post });
    }
    if (action === "getEngagement" || action === "toggleLike" || action === "addComment" || action === "deleteComment") {
      return Promise.resolve(handleDemoEngagement(payload));
    }
    if (action === "enterPortal") {
      return Promise.resolve({
        ok: false,
        demo: true,
        error: "バックエンド未設定のため、入場できません。GASを最新の Code.gs でデプロイしてください。"
      });
    }
    return Promise.resolve({
      ok: false,
      demo: true,
      error: "バックエンド未設定のため、投稿・ログインはできません。gas/README.md の手順でGASを接続してください。"
    });
  }

  const ENGAGE_KEY = "od_portal_engagement";

  function readEngage() {
    try {
      return JSON.parse(localStorage.getItem(ENGAGE_KEY) || "{}");
    } catch (e) {
      return {};
    }
  }

  function writeEngage(data) {
    localStorage.setItem(ENGAGE_KEY, JSON.stringify(data));
  }

  function demoBucket(all, postId) {
    if (!all[postId]) all[postId] = { views: {}, likes: {}, comments: [] };
    if (!all[postId].views) all[postId].views = {};
    if (!all[postId].likes) all[postId].likes = {};
    if (!all[postId].comments) all[postId].comments = [];
    return all[postId];
  }

  function demoEngagementResult(bucket, staffId) {
    const visitor = getVisitor();
    const name = (visitor && visitor.name) || "";
    return {
      ok: true,
      demo: true,
      viewCount: Object.keys(bucket.views).length,
      likeCount: Object.keys(bucket.likes).length,
      liked: Boolean(staffId && bucket.likes[staffId]),
      comments: (bucket.comments || []).map((c) => ({
        id: c.id,
        postId: c.postId,
        name: c.name || name || "職員",
        body: c.body,
        createdAt: c.createdAt,
        mine: Boolean(staffId && c.staffId === staffId)
      }))
    };
  }

  function handleDemoEngagement(payload) {
    const staffId = String(payload.staffId || "").trim();
    const visitor = getVisitor();
    if (!staffId || !visitor || visitor.staffId !== staffId) {
      return { ok: false, demo: true, error: "職員番号を確認できません。再度入場してください。" };
    }
    const all = readEngage();
    let postId = String(payload.postId || "");
    if (payload.action === "deleteComment") {
      Object.keys(all).forEach((key) => {
        const found = (all[key].comments || []).some((c) => c.id === payload.id);
        if (found) postId = key;
      });
    }
    if (!postId) postId = String(payload.id || "");
    const bucket = demoBucket(all, postId);
    if (payload.action === "getEngagement") {
      bucket.views[staffId] = true;
    }
    if (payload.action === "toggleLike") {
      if (bucket.likes[staffId]) delete bucket.likes[staffId];
      else bucket.likes[staffId] = true;
    }
    if (payload.action === "addComment") {
      const body = String(payload.body || "").trim();
      if (!body) return { ok: false, demo: true, error: "コメントを入力してください" };
      if (body.length > 1000) return { ok: false, demo: true, error: "コメントは1000文字以内にしてください" };
      bucket.comments.push({
        id: "c_" + Date.now() + "_" + Math.random().toString(16).slice(2),
        postId,
        staffId,
        name: visitor.name || "職員",
        body,
        createdAt: new Date().toISOString()
      });
    }
    if (payload.action === "deleteComment") {
      const idx = bucket.comments.findIndex((c) => c.id === payload.id);
      if (idx < 0) return { ok: false, demo: true, error: "コメントが見つかりません" };
      if (bucket.comments[idx].staffId !== staffId) {
        return { ok: false, demo: true, error: "自分のコメントだけ削除できます" };
      }
      bucket.comments.splice(idx, 1);
    }
    writeEngage(all);
    return demoEngagementResult(bucket, staffId);
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    } catch (e) {
      return null;
    }
  }

  function setSession(session) {
    if (!session) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  const VISITOR_KEY = cfg.visitorKey || "od_portal_visitor";

  function getVisitor() {
    try {
      const v = JSON.parse(localStorage.getItem(VISITOR_KEY) || "null");
      if (!v || !v.staffId) return null;
      if (v.expiresAt && new Date(v.expiresAt).getTime() < Date.now()) {
        localStorage.removeItem(VISITOR_KEY);
        return null;
      }
      return v;
    } catch (e) {
      return null;
    }
  }

  function setVisitor(visitor) {
    if (!visitor) localStorage.removeItem(VISITOR_KEY);
    else localStorage.setItem(VISITOR_KEY, JSON.stringify(visitor));
  }

  window.PortalAPI = {
    gasConfigured,
    request,
    getSession,
    setSession,
    getVisitor,
    setVisitor,
    async enterPortal(staffId) {
      const data = await request({ action: "enterPortal", staffId: String(staffId || "").trim() });
      if (!data.ok) throw new Error(data.error || "入場できませんでした");
      setVisitor({
        staffId: data.staffId,
        name: data.name || "",
        greeting: data.greeting,
        expiresAt: data.expiresAt
      });
      return data;
    },
    leavePortal() {
      setVisitor(null);
    },
    async listPosts() {
      const data = await request({ action: "listPosts" });
      if (!data.ok) throw new Error(data.error || "お知らせを取得できませんでした");
      return data;
    },
    async getPost(id, token) {
      const data = await request({ action: "getPost", id, token });
      if (!data.ok) throw new Error(data.error || "記事を取得できませんでした");
      return data.post;
    },
    staffPayload() {
      const visitor = getVisitor();
      return visitor && visitor.staffId ? { staffId: visitor.staffId } : {};
    },
    async getEngagement(postId) {
      const data = await request(Object.assign({ action: "getEngagement", postId }, this.staffPayload()));
      if (!data.ok) throw new Error(data.error || "閲覧情報を取得できませんでした");
      return data;
    },
    async toggleLike(postId) {
      const data = await request(Object.assign({ action: "toggleLike", postId }, this.staffPayload()));
      if (!data.ok) throw new Error(data.error || "いいねを更新できませんでした");
      return data;
    },
    async addComment(postId, body) {
      const payload = Object.assign({ action: "addComment", postId, body }, this.staffPayload());
      const data = gasConfigured() ? await requestPost(payload) : await handleDemo(payload);
      if (!data.ok) throw new Error(data.error || "コメントを投稿できませんでした");
      return data;
    },
    async deleteComment(id) {
      const session = getSession();
      const data = await request(Object.assign({
        action: "deleteComment",
        id,
        token: session && session.token
      }, this.staffPayload()));
      if (!data.ok) throw new Error(data.error || "コメントを削除できませんでした");
      return data;
    },
    async login(username, password) {
      const data = await request({ action: "login", username, password });
      if (!data.ok) throw new Error(data.error || "ログインに失敗しました");
      setSession({ token: data.token, username: data.username, expiresAt: data.expiresAt });
      return data;
    },
    async logout() {
      const session = getSession();
      if (session && session.token) {
        try { await request({ action: "logout", token: session.token }); } catch (e) { /* ignore */ }
      }
      setSession(null);
    },
    async adminListPosts() {
      const session = getSession();
      const data = await request({ action: "adminListPosts", token: session && session.token });
      if (!data.ok) throw new Error(data.error || "一覧を取得できませんでした");
      return data.posts;
    },
    async savePost(post) {
      const session = getSession();
      const payload = {
        action: post.id ? "updatePost" : "createPost",
        token: session && session.token,
        id: post.id,
        title: post.title,
        body: post.body,
        category: post.category,
        published: post.published
      };
      const data = gasConfigured() ? await requestPost(payload) : await handleDemo(payload);
      if (!data.ok) throw new Error(data.error || "保存に失敗しました");
      return data.post;
    },
    async deletePost(id) {
      const session = getSession();
      const data = await request({ action: "deletePost", token: session && session.token, id });
      if (!data.ok) throw new Error(data.error || "削除に失敗しました");
      return data;
    },
    async uploadAttachment(postId, file) {
      const session = getSession();
      const prepared = await shrinkImage(file);
      const data = await request({
        action: "uploadAttachment",
        token: session && session.token,
        postId,
        name: prepared.name,
        mimeType: prepared.type || "application/octet-stream",
        size: prepared.size,
        data: await readFileBase64(prepared)
      });
      if (!data.ok || !data.attachment || !data.attachment.driveFileId) {
        throw new Error(data.error || "画像を保存できませんでした。公開は止めてあるので、もう一度保存してください。");
      }
      return data.attachment;
    },
    async deleteAttachment(id) {
      const session = getSession();
      const data = await request({ action: "deleteAttachment", token: session && session.token, id });
      if (!data.ok) throw new Error(data.error || "添付の削除に失敗しました");
      return data;
    },
    readAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          const comma = result.indexOf(",");
          resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(new Error("ファイルの読み込みに失敗しました"));
        reader.readAsDataURL(file);
      });
    }
  };
})();
