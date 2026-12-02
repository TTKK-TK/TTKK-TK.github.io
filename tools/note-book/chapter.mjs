// Executed in the original field note's browser document. Preserve its prose,
// tables and links while making all interactive states explicit in the book.
export function chapterDocument({ slug, lang, states, images }) {
  const en = lang === 'en',
    source = document.querySelector('main'),
    ns = 'http://www.w3.org/1999/xhtml';
  const xml = document.implementation.createDocument(ns, 'html');
  const node = (tag, text) => {
    const el = xml.createElementNS(ns, tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  xml.documentElement.setAttribute('lang', en ? 'en' : 'zh-CN');
  xml.documentElement.setAttributeNS(
    'http://www.w3.org/XML/1998/namespace',
    'xml:lang',
    en ? 'en' : 'zh-CN',
  );
  const head = node('head'),
    body = node('body'),
    article = node('article'),
    title = source.querySelector('h1').textContent.trim();
  xml.documentElement.append(head, body);
  body.append(article);
  head.append(node('title', title));
  const sheet = node('link');
  sheet.setAttribute('rel', 'stylesheet');
  sheet.setAttribute('href', '../book.css');
  head.append(sheet);
  const allowed = new Set(
    'section div p h1 h2 h3 h4 a ol ul li strong b em i span small code pre figure figcaption img table caption thead tbody tr th td dl dt dd blockquote br time'.split(
      ' ',
    ),
  );
  function copy(dom) {
    if (dom.nodeType === Node.TEXT_NODE) return xml.createTextNode(dom.textContent);
    if (
      dom.nodeType !== Node.ELEMENT_NODE ||
      dom.matches('script,style,noscript,button,input,svg,[aria-hidden="true"]')
    )
      return null;
    const tag = dom.localName;
    if (!allowed.has(tag)) return null;
    const out = node(tag);
    if (tag === 'img') {
      const file = images[dom.getAttribute('src')];
      if (!file) throw Error('Missing book image ' + dom.getAttribute('src'));
      out.setAttribute('src', '../media/' + file);
      out.setAttribute('alt', dom.getAttribute('alt') || '');
      return out;
    }
    if (tag === 'a') {
      if (
        dom.children.length === 1 &&
        dom.firstElementChild?.matches('img') &&
        !dom.textContent.trim()
      )
        return copy(dom.firstElementChild);
      const raw = dom.getAttribute('href');
      if (!raw) return null;
      const url = new URL(raw, 'https://ttkk-tk.github.io/notes/' + (en ? 'en/' : '') + slug + '/');
      if (url.protocol !== 'https:') throw Error('Unexpected source link');
      const note = /^\/notes\/(?:en\/)?([a-z-]+)\/$/.exec(url.pathname);
      out.setAttribute(
        'href',
        url.origin === 'https://ttkk-tk.github.io' && note && !url.hash
          ? note[1] + '.xhtml'
          : url.href,
      );
    }
    for (const attr of ['scope', 'colspan', 'rowspan', 'datetime'])
      if (dom.hasAttribute(attr)) out.setAttribute(attr, dom.getAttribute(attr));
    if (dom.classList.contains('deskbox') || dom.classList.contains('trace-stats'))
      out.setAttribute('class', 'compact-group');
    for (const child of dom.childNodes) {
      const converted = copy(child);
      if (converted) {
        if (out.lastChild && converted.nodeType === 1 && !['img', 'br'].includes(tag))
          out.append(xml.createTextNode(' '));
        out.append(converted);
      }
    }
    if (
      !out.textContent.trim() &&
      !out.querySelector('img') &&
      tag !== 'br' &&
      tag !== 'td' &&
      tag !== 'th'
    )
      return null;
    return out;
  }
  function appendCopy(parent, el) {
    if (el) {
      const out = copy(el);
      if (out) parent.append(out);
    }
  }
  function link(parent, href, text) {
    const a = node('a', text);
    a.setAttribute('href', href);
    parent.append(a);
  }
  appendCopy(article, source.querySelector('.article-intro'));
  const experiment = source.querySelector('.experiment'),
    section = node('section');
  appendCopy(section, experiment.querySelector('h2'));
  article.append(section);
  const variants = [...experiment.querySelectorAll('.variants>.variant')];
  if (variants.length) {
    const names = [...experiment.querySelectorAll('label.variant-label')];
    if (names.length !== variants.length) throw Error('Unlabelled experiment state');
    variants.forEach((variant, index) => {
      const part = node('section');
      part.append(node('h3', names[index].textContent.trim()));
      appendCopy(part, variant);
      section.append(part);
    });
  } else {
    for (const state of states) {
      const part = node('section');
      part.append(node('h3', state.label));
      const figure = node('figure'),
        img = node('img');
      img.setAttribute('src', '../media/' + state.image);
      img.setAttribute('alt', state.alt);
      figure.append(img);
      part.append(figure);
      for (const text of state.observations) part.append(node('p', text));
      if (state.audio) {
        const audio = node('audio');
        audio.setAttribute('controls', 'controls');
        audio.setAttribute('src', '../media/' + state.audio);
        audio.setAttribute('aria-label', state.label);
        audio.append(
          node(
            'span',
            en ? 'This reader may not support embedded audio.' : '当前阅读器可能不支持内置音频。',
          ),
        );
        part.append(audio);
      }
      section.append(part);
    }
    if (slug === 'whistle')
      section.append(
        node(
          'p',
          en
            ? 'The two MP3 excerpts are listening copies. The measurements in the text were taken from the source WAV.'
            : '这两段 MP3 用于试听，正文里的分贝读数取自原始 WAV。',
        ),
      );
  }
  appendCopy(section, experiment.querySelector('.caption'));
  appendCopy(article, source.querySelector('.story'));
  const originalLinks = source.querySelector('section.links');
  if (!originalLinks || !source.querySelector('.story')) throw Error('Expected a complete note');
  appendCopy(article, originalLinks);
  const credit = node('p');
  link(
    credit,
    'https://ttkk-tk.github.io/notes/' + (en ? 'en/' : '') + slug + '/',
    en ? 'Open this interactive note on the website' : '打开这篇手记的在线互动版',
  );
  article.append(credit);
  return {
    title,
    xml:
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      new XMLSerializer().serializeToString(xml) +
      '\n',
  };
}
