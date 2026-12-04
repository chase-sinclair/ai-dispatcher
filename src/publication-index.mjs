// Normalize the dated cards on the small set of publisher indexes in sources.json.
export function publicationIndexFeed(sourceId, base, html, URLImpl = URL) {
  const clean = value => String(value || '').replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|quot|lt|gt|nbsp);|&#(?:39|8217|x27);/ig, entity => ({
      '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ',
      '&#39;': "'", '&#8217;': '’', '&#x27;': "'",
    })[entity.toLowerCase()])
    .replace(/\s+/g, ' ').trim();
  const escape = value => value.replace(/[&<>]/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;'})[char]);
  const entries = new Map();
  function add(path, label, date, description) {
    if (!/^\/(?:[a-z\d._-]+\/)*[a-z\d._-]+\/?$/i.test(path || '')) return;
    const title = clean(label);
    const day = clean(date);
    const time = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(day) ? day : day + ' UTC');
    if (!title || !Number.isFinite(time)) return;
    const url = new URLImpl(path, base).href;
    const excerpt = clean(description).slice(0, 1200);
    if (!entries.has(url) || entries.get(url).excerpt.length < excerpt.length) {
      entries.set(url, {url, title, date: new Date(time).toISOString(), excerpt});
    }
  }

  if (sourceId === 'anthropic-news' || sourceId === 'anthropic-research') {
    const cards = html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>|<li\b[^>]*>[\s\S]*?<\/li>/gi);
    for (const [card] of cards) {
      const date = card.match(/<time\b[^>]*>([^<]+)<\/time>/i)?.[1];
      if (!date) continue;
      // News lists may wrap the heading in an anchor. Research cards also use the inverse.
      const wrapped = card.match(/<a\b[^>]*href="([^"]+)"[^>]*>\s*<h[234]\b[^>]*>([\s\S]*?)<\/h[234]>/i);
      const nested = card.match(/<h[234]\b[^>]*>\s*<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      const [, path, label] = wrapped || nested || [];
      const paragraphs = Array.from(card.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi), match => clean(match[1]));
      add(path, label, date, paragraphs.sort((a, b) => b.length - a.length)[0]);
    }
  } else if (sourceId === 'deepseek-news') {
    for (const [, path, card] of html.matchAll(/<a\b[^>]*href="(\/en\/news\/[a-z\d-]+\/)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const date = card.match(/\b[A-Z][a-z]+ \d{1,2}, \d{4}\b/)?.[0];
      const title = card.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i)?.[1];
      const excerpt = card.match(/<\/h[23]>\s*<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1];
      add(path, title, date, excerpt);
    }
  } else if (sourceId === 'metr-updates') {
    for (const [, path, card] of html.matchAll(/<a\b[^>]*href="(\/blog\/\d{4}-\d{2}-\d{2}-[a-z\d-]+\/)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const title = card.match(/<div class="card-title">([\s\S]*?)<\/div>/i)?.[1];
      const date = card.match(/<div class="card-date">([\s\S]*?)<\/div>/i)?.[1];
      const excerpt = card.match(/<div class="card-description">([\s\S]*?)<\/div>/i)?.[1];
      add(path, title, date, excerpt);
    }
  } else if (sourceId === 'xai-news') {
    for (const [, , card] of html.matchAll(/<(article|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const path = card.match(/href="(\/news\/[a-z\d.-]+)"/i)?.[1];
      const title = card.match(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/i)?.[1];
      const date = card.match(/<time\b[^>]*datetime="([^"]+)"/i)?.[1];
      add(path, title, date);
    }
    for (const [, path, card] of html.matchAll(/<a\b[^>]*href="(\/news\/[a-z\d.-]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const date = card.match(/<time\b[^>]*datetime="([^"]+)"[^>]*>[^<]*<\/time>/i);
      const title = card.match(/<span\b[^>]*class="[^"]*\btext-pretty\b[^"]*"[^>]*>([^<]+)<\/span>/i)?.[1];
      if (date && title) add(path, title, date[1]);
    }
  }

  if (!entries.size) throw new Error('publication_index_empty');
  const items = [...entries.values()].map(({url, title, date, excerpt}) =>
    '<item><title>' + escape(title) + '</title><link>' + escape(url) + '</link><pubDate>' + date
    + '</pubDate><description>' + escape(excerpt) + '</description></item>');
  return '<rss version="2.0"><channel>' + items.join('') + '</channel></rss>';
}

// Only first-party article paths where the index or feed can be too thin to use.
export function sourceArticleAllowed(sourceId, url) {
  if (url.search) return false;
  const paths = {
    'huggingface-blog': ['huggingface.co', /^\/blog\/(?:[a-z\d_-]+\/)?[a-z\d_-]+$/i],
    'deepmind-blog': ['deepmind.google', /^\/blog\/[a-z\d-]+\/?$/i],
    'google-ai-blog': ['blog.google', /^\/(?:innovation-and-ai|products-and-platforms|technology|products)(?:\/[a-z\d-]+)+\/$/i],
    'anthropic-news': ['www.anthropic.com', /^\/(?:news\/)?[a-z\d-]+$/i],
    'anthropic-research': ['www.anthropic.com', /^\/research\/[a-z\d-]+$/i],
    'xai-news': ['spacexsi.com', /^\/news\/[a-z\d.-]+$/i],
    'deepseek-news': ['www.deepseek.com', /^\/en\/news\/[a-z\d-]+\/$/i],
    'mistral-news': ['mistral.ai', /^\/news\/[a-z\d-]+\/$/i],
  };
  const entry = paths[sourceId];
  return Boolean(entry && url.hostname === entry[0] && entry[1].test(url.pathname));
}

export function sourceArticleExcerpt(sourceId, html, cleanText) {
  const article = sourceId === 'huggingface-blog'
    ? html.match(/<div\b[^>]*class="[^"]*\bblog-content\b[^"]*"[^>]*>([\s\S]*)/i)?.[1]
    : html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]
      || html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  // Grok's publisher page exposes its article prose after the headline without a main landmark.
  const content = article || (sourceId === 'xai-news' ? html.split(/<\/h1>/i)[1] : '');
  const paragraphs = Array.from((content || '').slice(0, 150000).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi), match => cleanText(match[1], 500));
  return cleanText(paragraphs.filter(paragraph => paragraph.length >= 60).slice(0, 6).join(' '), 1200);
}
