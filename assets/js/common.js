(function () {
  const root = document.documentElement.dataset.root || ".";
  const cfg = window.PORTAL_CONFIG || {};
  const iine = cfg.iinePalUrl || "https://palkana-soshikikaihatsu.github.io/soshikikaihatsu.github.io/";
  const active = document.body.dataset.page || "";

  function link(href, label, key) {
    const cls = key === active ? " is-active" : "";
    return `<a class="${cls.trim()}" href="${root}/${href}">${label}</a>`;
  }

  const header = document.getElementById("site-header");
  if (header) {
    header.innerHTML = `
      <div class="container header-inner">
        <a class="logo" href="${root}/index.html">
          <span class="logo-mark">OD</span>
          <span class="logo-text">
            <small>パルシステム神奈川</small>
            <strong>組織開発課ポータル</strong>
          </span>
        </a>
        <button class="nav-toggle" type="button" aria-label="メニュー"><span></span><span></span><span></span></button>
        <nav class="site-nav" id="site-nav">
          ${link("index.html", "ホーム", "home")}
          ${link("dx/index.html", "DX推進", "dx")}
          ${link("danjo/index.html", "男女共同参画", "danjo")}
          <a class="nav-ext" href="${iine}" target="_blank" rel="noopener">いいねパル</a>
          ${link("news/index.html", "お知らせ", "news")}
          ${link("admin/index.html", "管理者", "admin")}
        </nav>
        <div class="visitor-box" id="visitor-box" hidden>
          <span id="visitor-greet"></span>
          <button type="button" class="btn btn-outline btn-sm" id="visitor-exit">退出</button>
        </div>
      </div>`;
    const toggle = header.querySelector(".nav-toggle");
    const nav = header.querySelector("#site-nav");
    toggle.addEventListener("click", () => nav.classList.toggle("is-open"));
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.innerHTML = `
      <div class="container footer-inner">
        <div>
          <h3>パルシステム神奈川 人事部 組織開発課</h3>
          <p>〒222-0033 神奈川県横浜市港北区新横浜3-18-16 新横浜交通ビル4F</p>
        </div>
        <div>
          <p><span style="opacity:.7;margin-right:8px">TEL</span> 045-470-5314</p>
          <p><span style="opacity:.7;margin-right:8px">MAIL</span> <a href="mailto:palkana-soshikikaihatsu@pal.or.jp">palkana-soshikikaihatsu@pal.or.jp</a></p>
        </div>
      </div>`;
  }

  window.escapeHtml = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  };

  window.formatDate = function (value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}.${m}.${day}`;
  };

  window.formatDateTime = function (value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${window.formatDate(value)} ${hh}:${mm}`;
  };

  window.renderMarkdown = function (src) {
    const escaped = window.escapeHtml(src || "");
    const html = escaped
      .replace(/^### (.+)$/gm, "<h3>$1</h3>")
      .replace(/^## (.+)$/gm, "<h2>$1</h2>")
      .replace(/^# (.+)$/gm, "<h2>$1</h2>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[(.+?)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/^(?:- |\* )(.+)$/gm, "<li>$1</li>")
      .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`);
    return html
      .split(/\n{2,}/)
      .map((block) => {
        if (/^\s*<(h2|h3|ul|p)/.test(block)) return block;
        return `<p>${block.replace(/\n/g, "<br>")}</p>`;
      })
      .join("\n");
  };

  window.looksLikeHtml = function (src) {
    return /<\s*\/?\s*(p|div|h1|h2|h3|br|strong|b|em|i|u|span|img|ul|ol|li|font|blockquote|a)\b/i.test(src || "");
  };

  window.safeLinkUrl = function (href) {
    const value = String(href || "").trim();
    if (/^https?:\/\//i.test(value)) return value;
    return "";
  };

  function safeColor(value) {
    const v = String(value || "").trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
    const rgb = v.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i);
    if (!rgb) return "";
    const nums = [rgb[1], rgb[2], rgb[3]].map(Number);
    if (nums.some((n) => n > 255)) return "";
    return `rgb(${nums[0]}, ${nums[1]}, ${nums[2]})`;
  }

  function colorFromStyle(style) {
    const matched = String(style || "").match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
    return matched ? safeColor(matched[1]) : "";
  }

  function safeImageSrc(src, allowBlob) {
    const value = String(src || "").trim();
    if (allowBlob && /^blob:/i.test(value)) return value;
    if (/^https:\/\//i.test(value)) return value;
    return "";
  }

  function cleanRichNode(node, allowBlob) {
    if (node.nodeType === 3) return document.createTextNode(node.textContent);
    if (node.nodeType !== 1) return null;
    let tag = node.tagName.toUpperCase();
    if (tag === "H1") tag = "H2";
    if (tag === "FONT") tag = "SPAN";
    const drop = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, FORM: 1, INPUT: 1, TEXTAREA: 1, BUTTON: 1, SVG: 1 };
    if (drop[tag]) return null;
    const allow = { P: 1, DIV: 1, BR: 1, H2: 1, H3: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, UL: 1, OL: 1, LI: 1, A: 1, IMG: 1, SPAN: 1, BLOCKQUOTE: 1 };
    if (!allow[tag]) {
      const frag = document.createDocumentFragment();
      Array.from(node.childNodes).forEach((child) => {
        const cleaned = cleanRichNode(child, allowBlob);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }
    if (tag === "BR") return document.createElement("br");
    if (tag === "IMG") {
      const src = safeImageSrc(node.getAttribute("src"), allowBlob);
      if (!src) return null;
      const img = document.createElement("img");
      img.setAttribute("src", src);
      img.setAttribute("alt", String(node.getAttribute("alt") || "").slice(0, 200));
      const inlineId = String(node.getAttribute("data-inline") || "");
      if (/^inl_[a-z0-9]+$/.test(inlineId)) img.setAttribute("data-inline", inlineId);
      return img;
    }
    const el = document.createElement(tag.toLowerCase());
    if (tag === "A") {
      const href = window.safeLinkUrl(node.getAttribute("href"));
      if (!href) {
        const frag = document.createDocumentFragment();
        Array.from(node.childNodes).forEach((child) => {
          const cleaned = cleanRichNode(child, allowBlob);
          if (cleaned) frag.appendChild(cleaned);
        });
        return frag;
      }
      el.setAttribute("href", href);
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener");
    }
    if (tag === "SPAN") {
      const color = safeColor(node.getAttribute("color")) || colorFromStyle(node.getAttribute("style"));
      if (color) el.setAttribute("style", "color:" + color);
    }
    Array.from(node.childNodes).forEach((child) => {
      const cleaned = cleanRichNode(child, allowBlob);
      if (cleaned) el.appendChild(cleaned);
    });
    return el;
  }

  window.sanitizeRichHtml = function (html, options) {
    const allowBlob = !!(options && options.allowBlob);
    const src = new DOMParser().parseFromString(String(html || ""), "text/html");
    const dest = document.createElement("div");
    Array.from(src.body.childNodes).forEach((node) => {
      const cleaned = cleanRichNode(node, allowBlob);
      if (cleaned) dest.appendChild(cleaned);
    });
    return dest.innerHTML;
  };

  window.renderPostBody = function (src) {
    if (window.looksLikeHtml(src)) return window.sanitizeRichHtml(src);
    return window.renderMarkdown(src || "");
  };

  window.plainExcerpt = function (src, limit) {
    const max = limit || 120;
    const html = window.looksLikeHtml(src) ? String(src || "") : window.renderMarkdown(src || "");
    const doc = new DOMParser().parseFromString(html, "text/html");
    const text = (doc.body.textContent || "").replace(/\s+/g, " ").trim();
    if (text.length <= max) return text;
    return text.slice(0, max) + "…";
  };

  window.fileUrl = function (att) {
    if (!att) return "";
    if (att.url) return att.url;
    if (att.driveFileId) {
      if ((att.mimeType || "").startsWith("image/")) {
        return `https://lh3.googleusercontent.com/d/${att.driveFileId}`;
      }
      return `https://drive.google.com/uc?export=download&id=${att.driveFileId}`;
    }
    return "";
  };

  window.coverOf = function (post) {
    const body = String((post && post.body) || "");
    const inline = body.match(/<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["']/i);
    if (inline) return inline[1];
    const images = (post.attachments || []).filter((a) => (a.mimeType || "").startsWith("image/"));
    return images[0] ? window.fileUrl(images[0]) : "";
  };
})();
