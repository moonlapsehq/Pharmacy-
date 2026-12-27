// Turns a blog post (the dashboard editor's JSON) into HTML, at build time. An allowlist: only the
// tags below are ever written, every text is escaped, links/photos/videos are checked again here,
// and anything unknown keeps only its text. So even a bad feed can't put a script on the website.

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const BLOG_IMG = new RegExp(`^https://[a-z0-9.-]+/storage/v1/object/public/jaimini-products/blog/${UUID}/${UUID}-(600|1200)\\.webp$`);
const HREF = /^(https:\/\/[^\s"'<>`]+|mailto:[^\s"'<>`]+|tel:[+0-9() -]{3,30})$/;
// A photo inside a product's Description: …/jaimini-products/<product>/desc/<photo>-1200.webp (a 600 copy sits beside it).
const DESC_IMG = new RegExp(`^https://[a-z0-9.-]+/storage/v1/object/public/jaimini-products/${UUID}/desc/${UUID}-1200\\.webp$`);
export const isSafeHref = (href) => typeof href === 'string' && HREF.test(href);
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);

function youtubeId(src) {
  let u;
  try {
    u = new URL(src);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !YT_HOSTS.has(u.hostname)) return null;
  const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? '');
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

const align = (attrs) => (attrs?.textAlign === 'center' || attrs?.textAlign === 'right' ? ` class="al-${attrs.textAlign}"` : '');
const count = (v) => (Number.isInteger(v) && v > 1 && v <= 100 ? v : null);

function mark(html, m) {
  switch (m?.type) {
    case 'bold':
      return `<strong>${html}</strong>`;
    case 'italic':
      return `<em>${html}</em>`;
    case 'underline':
      return `<u>${html}</u>`;
    case 'strike':
      return `<s>${html}</s>`;
    case 'link': {
      const href = typeof m.attrs?.href === 'string' ? m.attrs.href : '';
      if (!HREF.test(href)) return html;
      return m.attrs.target === '_blank' ? `<a href="${esc(href)}" target="_blank" rel="noopener nofollow">${html}</a>` : `<a href="${esc(href)}">${html}</a>`;
    }
    default:
      return html;
  }
}

function node(n, depth = 0) {
  if (!n || typeof n !== 'object' || depth > 30) return '';
  const inner = () => (Array.isArray(n.content) ? n.content.map((c) => node(c, depth + 1)).join('') : '');
  const a = n.attrs ?? {};
  switch (n.type) {
    case 'text':
      return (Array.isArray(n.marks) ? [...n.marks].reverse() : []).reduce(mark, esc(n.text));
    case 'doc':
      return inner();
    case 'paragraph':
      return `<p${align(a)}>${inner()}</p>`;
    case 'heading': {
      const l = [2, 3, 4].includes(a.level) ? a.level : 2;
      return `<h${l}${align(a)}>${inner()}</h${l}>`;
    }
    case 'bulletList':
      return `<ul>${inner()}</ul>`;
    case 'orderedList': {
      const start = count(a.start);
      return `<ol${start ? ` start="${start}"` : ''}>${inner()}</ol>`;
    }
    case 'listItem':
      return `<li>${inner()}</li>`;
    case 'blockquote':
      return `<blockquote>${inner()}</blockquote>`;
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    case 'image': {
      if (typeof a.src === 'string' && DESC_IMG.test(a.src)) {
        const small = a.src.replace(/-1200\.webp$/, '-600.webp');
        return `<figure class="desc-photo"><img src="${esc(a.src)}" srcset="${esc(small)} 600w, ${esc(a.src)} 1200w" sizes="(max-width: 720px) 100vw, 640px" alt="${esc(a.alt)}" loading="lazy" decoding="async"></figure>`;
      }
      if (typeof a.src !== 'string' || !BLOG_IMG.test(a.src)) return '';
      const caption = a.title ? `<figcaption>${esc(a.title)}</figcaption>` : '';
      return `<figure><img src="${esc(a.src)}" alt="${esc(a.alt)}" loading="lazy" decoding="async">${caption}</figure>`;
    }
    case 'youtube': {
      const id = typeof a.src === 'string' ? youtubeId(a.src) : null;
      return id
        ? `<div class="post-video"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`
        : '';
    }
    case 'table':
      return `<div class="post-table"><table><tbody>${inner()}</tbody></table></div>`;
    case 'tableRow':
      return `<tr>${inner()}</tr>`;
    case 'tableHeader':
    case 'tableCell': {
      const tag = n.type === 'tableHeader' ? 'th' : 'td';
      const span = `${count(a.colspan) ? ` colspan="${count(a.colspan)}"` : ''}${count(a.rowspan) ? ` rowspan="${count(a.rowspan)}"` : ''}`;
      return `<${tag}${span}>${inner()}</${tag}>`;
    }
    default:
      return postText(n) ? esc(postText(n)) : '';
  }
}

/** The post body as safe HTML. */
export const renderPost = (doc) => node(doc);

/** All the words in the post (for reading time and search descriptions). */
export function postText(n) {
  if (!n || typeof n !== 'object') return '';
  if (n.type === 'text') return String(n.text ?? '');
  return Array.isArray(n.content) ? n.content.map(postText).filter(Boolean).join(' ') : '';
}

export const readingMinutes = (doc) => Math.max(1, Math.round(postText(doc).split(/\s+/).filter(Boolean).length / 200));
