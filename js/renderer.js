// 渲染器：把游戏数据对象转成 HTML 字符串。

const slug = (s) =>
  s.replace(/[^\w\u4e00-\u9fa5]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

// 极简行内语法：**粗** / *斜*z
const inline = (s = '') =>
  String(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');

function renderTable(b) {
  const head = b.headers
    ? `<thead><tr>${b.headers.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead>`
    : '';
  const body = `<tbody>${b.rows
    .map((row) => `<tr>${row.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody>`;
  return `<div class="table-wrap"><table>${head}${body}</table></div>`;
}

function renderBlock(b, toc) {
  switch (b.type) {
    case 'h2': {
      const id = b.id || slug(b.text);
      toc.push({ id, text: b.text, level: 2 });
      return `<h2 id="${id}">${inline(b.text)}</h2>`;
    }
    case 'h3': {
      const id = b.id || slug(b.text);
      toc.push({ id, text: b.text, level: 3 });
      return `<h3 id="${id}">${inline(b.text)}</h3>`;
    }
    case 'p':
      return `<p>${inline(b.text ?? b.html)}</p>`;
    case 'quote':
      return `<blockquote>${inline(b.text ?? b.html)}</blockquote>`;
    case 'ul':
      return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`;
    case 'ol':
      return `<ol>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ol>`;
    case 'table':
      return renderTable(b);
    case 'callout': {
      const title = b.title ? `<div class="callout-title">${inline(b.title)}</div>` : '';
      return `<aside class="callout ${b.tone || ''}">${title}<div>${inline(b.text ?? b.html)}</div></aside>`;
    }
    // 新增：支持正文内部插图
    case 'image': {
      const caption = b.caption ? `<div class="image-caption">${inline(b.caption)}</div>` : '';
      return `<figure class="article-image"><img src="${b.src}" alt="${b.alt || ''}" loading="lazy" />${caption}</figure>`;
    }
    case 'hr':
      return '<hr />';

    // 相关平台 / 外链卡片：{ type:'links', title, note, items:[{name, desc, url, tag}] }
    case 'links': {
      const items = (b.items || []).map(function (it) {
        let host = '';
        try { host = new URL(it.url).hostname.replace(/^www\./, ''); } catch (e) { host = ''; }
        const tag = it.tag ? `<span class="link-card-tag">${it.tag}</span>` : '';
        const desc = it.desc ? `<span class="link-card-desc">${inline(it.desc)}</span>` : '';
        return `<a class="link-card" href="${it.url}" target="_blank" rel="noopener noreferrer">
            <span class="link-card-head">
              <span class="link-card-name">${inline(it.name)}</span>
              ${tag}
            </span>
            ${desc}
            <span class="link-card-url">${host}<span class="link-card-arrow" aria-hidden="true">↗</span></span>
          </a>`;
      }).join('');

      const title = b.title ? `<div class="link-cards-title">${inline(b.title)}</div>` : '';
      const note = b.note ? `<p class="link-cards-note">${inline(b.note)}</p>` : '';

      return `<section class="link-cards">${title}<div class="link-cards-grid">${items}</div>${note}</section>`;
    }

    default:
      console.warn('未知 block 类型：', b.type);
      return '';
  }
}

// 修改：增加了 meta 参数，用于接收 registry 里的封面图等数据
function renderGame(game, meta) {
  const toc = [];
  const body = game.blocks.map((b) => renderBlock(b, toc)).join('\n');

  const tocHtml = toc
    .filter((t) => t.level === 2)
    .map((t) => `<a href="#${t.id}" class="toc-link">${t.text}</a>`)
    .join('');

  const tags = (game.tags || [])
    .map((t) => `<span class="tag">${inline(t)}</span>`)
    .join('');

  return `
    <article class="game">
      <header class="game-hero">
        <img class="game-art" src=".${meta.cover}" alt="" fetchpriority="high">
        <div class="hero-overlay">
          <div class="eyebrow game-en" lang="en">${game.en || ''}</div>
          <h1 class="game-title">${game.title}</h1>
          <p class="game-tagline">${inline(game.tagline || '')}</p>
          <div class="tags">${tags}</div>
          <div class="game-metrics">
            <span><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 1 3.2 6.9L23 9l-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.8-1.1Z"/></svg>评分 <b>${Number(meta.rating).toFixed(1)}</b></span>
            <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>游玩 <b>${meta.hours} h</b></span>
          </div>
        </div>
      </header>

      <!-- 正文与侧边目录 -->
      <div class="layout">
        <div class="game-body">${body}</div>
        ${tocHtml ? `<nav class="toc" aria-label="目录导航">
          <button type="button" class="toc-title" aria-expanded="true" aria-controls="toc-content">
            目录导航 <span lang="en">CONTENTS</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>
          </button>
          <div id="toc-content">${tocHtml}</div>
        </nav>` : ''}
      </div>
    </article>
  `;
}
