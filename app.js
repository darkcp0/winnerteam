/* WinerTeam — data-driven catalogue.
   Content lives in three JSON files:
     conditions.json  one record per treatment group (his text, its cards, its products)
     products.json    one record per product (name, price, image)
     categories.json  the row titles on the home page
   Adding anything = adding a record. No code changes. */
(function () {
  'use strict';

  var D = { conditions: [], products: [], categories: [], i18n: {} };
  var LANG = 'ar';
  var LANGS = ['ar', 'darija', 'fr', 'en'];
  var RTL = { ar: true, darija: true, fr: false, en: false };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function t(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    return v[LANG] || v.ar || v.en || v.fr || '';
  }
  function tr(key) {
    var pack = D.i18n[LANG] || D.i18n.ar || {};
    return pack[key] != null ? pack[key] : (D.i18n.ar && D.i18n.ar[key]) || key;
  }

  /* ---------- normalising + matching (Arabic, Darija, French, English) ---------- */
  var MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  function norm(s) {
    if (!s) return '';
    s = String(s).toLowerCase().replace(MARKS, '');
    s = s.replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
         .replace(/\u0649/g, '\u064A')
         .replace(/\u0629/g, '\u0647')
         .replace(/\u0624/g, '\u0648')
         .replace(/\u0626/g, '\u064A')
         .replace(/\u06A4/g, '\u0641')   /* ڤ -> ف */
         .replace(/\u067E/g, '\u0628');  /* پ -> ب */
    s = s.replace(/[\u0300-\u036f]/g, '');
    s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }

  function allText(v) {
    if (v == null) return [];
    if (typeof v === 'string') return [v];
    if (Array.isArray(v)) return v;
    var out = [];
    for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) out = out.concat(allText(v[k]));
    return out;
  }

  function buildIndex() {
    D.conditions.forEach(function (c) {
      var bag = [];
      bag = bag.concat(allText(c.title), allText(c.keywords), allText(c.category));
      (c.products || []).forEach(function (pid) {
        var p = productById(pid);
        if (p) bag = bag.concat(allText(p.name), allText(p.keywords));
      });
      c._bag = bag.map(norm);
      c._title = allText(c.title).map(norm);
    });
    D.products.forEach(function (p) {
      p._name = allText(p.name).map(norm);
      p._bag = allText(p.name).concat(allText(p.keywords)).map(norm);
    });
  }

  function hit(str, tok) {
    if (!str) return 0;
    if (str === tok) return 1;
    if (str.indexOf(tok) === 0) return .85;
    if (str.indexOf(' ' + tok) !== -1) return .75;
    if (str.indexOf(tok) !== -1) return .6;
    return 0;
  }

  function scoreCondition(c, tokens) {
    var total = 0;
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i], best = 0;
      c._title.forEach(function (v) { best = Math.max(best, hit(v, tok) * 120); });
      c._bag.forEach(function (v) { best = Math.max(best, hit(v, tok) * 70); });
      if (!best) return 0;
      total += best;
    }
    return total;
  }
  function scoreProduct(p, tokens) {
    var total = 0;
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i], best = 0;
      p._name.forEach(function (v) { best = Math.max(best, hit(v, tok) * 110); });
      p._bag.forEach(function (v) { best = Math.max(best, hit(v, tok) * 60); });
      if (!best) return 0;
      total += best;
    }
    return total;
  }

  function search(query) {
    var tokens = norm(query).split(' ').filter(Boolean);
    if (!tokens.length) return { conditions: [], products: [] };
    var conds = D.conditions.map(function (c) { return { c: c, s: scoreCondition(c, tokens) }; })
      .filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; });
    var prods = D.products.map(function (p) { return { p: p, s: scoreProduct(p, tokens) }; })
      .filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; });
    return { conditions: conds.map(function (x) { return x.c; }), products: prods.map(function (x) { return x.p; }) };
  }

  /* ---------- lookups ---------- */
  function productById(id) {
    for (var i = 0; i < D.products.length; i++) if (D.products[i].id === id) return D.products[i];
    return null;
  }
  function conditionById(id) {
    for (var i = 0; i < D.conditions.length; i++) if (D.conditions[i].id === id) return D.conditions[i];
    return null;
  }
  function conditionsUsing(productId) {
    return D.conditions.filter(function (c) { return (c.products || []).indexOf(productId) !== -1; });
  }
  function categoryById(id) {
    for (var i = 0; i < D.categories.length; i++) if (D.categories[i].id === id) return D.categories[i];
    return null;
  }

  /* ---------- pieces ---------- */
  function art(src, alt) {
    var box = el('div', 'wt-tile-art');
    if (src) {
      var img = document.createElement('img');
      img.src = src; img.alt = alt || ''; img.loading = 'lazy';
      box.appendChild(img);
    }
    return box;
  }

  function conditionTile(c, badge) {
    var a = el('a', 'wt-tile');
    a.href = '#/c/' + encodeURIComponent(c.id);
    var box = art(coverOf(c), t(c.title));
    if (badge) box.appendChild(el('span', 'wt-tile-badge', badge));
    a.appendChild(box);
    var body = el('div', 'wt-tile-body');
    body.appendChild(el('p', 'wt-tile-title', t(c.title)));
    var meta = [];
    if (c.days) meta.push(c.days + ' ' + tr('days'));
    if ((c.products || []).length) meta.push((c.products || []).length + ' ' + tr('products_word'));
    if (meta.length) body.appendChild(el('p', 'wt-tile-meta', meta.join(' · ')));
    a.appendChild(body);
    return a;
  }

  function productTile(p) {
    var a = el('a', 'wt-tile');
    a.href = '#/p/' + encodeURIComponent(p.id);
    a.appendChild(art(p.image, t(p.name)));
    var body = el('div', 'wt-tile-body');
    body.appendChild(el('p', 'wt-tile-title', t(p.name)));
    body.appendChild(el('p', 'wt-tile-price', p.price + ' ' + (p.currency || 'DH')));
    a.appendChild(body);
    return a;
  }

  function coverOf(c) {
    if (c.cover) return c.cover;
    if (c.cards && c.cards.length) return 'images/' + c.cards[0];
    return '';
  }

  function rail(items) {
    var r = el('div', 'wt-rail');
    items.forEach(function (n) { r.appendChild(n); });
    return r;
  }

  function row(title, nodes, moreHref, moreLabel) {
    if (!nodes.length) return null;
    var sec = el('section', 'wt-row wt-wrap');
    var head = el('div', 'wt-row-head');
    head.appendChild(el('h2', null, title));
    if (moreHref) {
      var a = el('a', null, moreLabel || tr('see_all'));
      a.href = moreHref;
      head.appendChild(a);
    }
    sec.appendChild(head);
    sec.appendChild(rail(nodes));
    return sec;
  }

  /* ---------- views ---------- */
  function renderHero(host) {
    var feat = D.conditions.filter(function (c) { return coverOf(c); })[0] ||
               D.conditions[0] || null;
    var art0 = coverOf(feat) || (D.products[0] && D.products[0].image) || '';
    var hero = el('section', 'wt-hero');
    var artBox = el('div', 'wt-hero-art');
    if (art0) {
      var img = document.createElement('img');
      img.src = art0; img.alt = ''; artBox.appendChild(img);
    }
    hero.appendChild(artBox);
    var body = el('div', 'wt-wrap wt-hero-body');
    body.appendChild(el('span', 'wt-kicker', tr('hero_kicker')));
    body.appendChild(el('h1', null, feat ? t(feat.title) : tr('brand_line')));
    body.appendChild(el('p', null, feat ? tr('hero_sub') : tr('brand_sub')));
    var actions = el('div', 'wt-hero-actions');
    if (feat) {
      var b1 = el('a', 'wt-btn wt-btn-primary', tr('hero_cta'));
      b1.href = '#/c/' + encodeURIComponent(feat.id);
      actions.appendChild(b1);
    }
    var b2 = el('a', 'wt-btn wt-btn-ghost', tr('hero_secondary'));
    b2.href = '#/s/' + encodeURIComponent(LANG === 'fr' ? 'diabète' : LANG === 'en' ? 'diabetes' : 'السكري');
    actions.appendChild(b2);
    body.appendChild(actions);
    hero.appendChild(body);
    host.appendChild(hero);
  }

  function renderHome(host) {
    renderHero(host);
    var wrap = el('div', 'wt-wrap');

    /* every product, in the order he sent them, side by side, first on the page */
    if (D.products.length) {
      var meds = D.products.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      var mrow = row(tr('row_medicines'), meds.map(productTile), '#/s/' + encodeURIComponent(''));
      if (mrow) wrap.appendChild(mrow);
    }

    var byCat = {};
    D.conditions.forEach(function (c) {
      var k = c.category || 'other';
      (byCat[k] = byCat[k] || []).push(c);
    });
    D.categories.forEach(function (cat) {
      var list = byCat[cat.id] || [];
      var r = row(t(cat.title), list.map(function (c) { return conditionTile(c); }));
      if (r) wrap.appendChild(r);
    });
    var rest = D.conditions.filter(function (c) { return !categoryById(c.category); });
    var rAll = row(tr('row_all'), rest.map(function (c) { return conditionTile(c); }));
    if (rAll) wrap.appendChild(rAll);

    host.appendChild(wrap);
  }

  function renderCondition(host, id) {
    var c = conditionById(id);
    if (!c) { location.hash = '#/'; return; }
    var wrap = el('div', 'wt-wrap wt-detail');
    var back = el('a', 'wt-back', tr('back'));
    back.href = '#/';
    wrap.appendChild(back);

    var grid = el('div', 'wt-detail-grid');
    var artBox = el('div', 'wt-detail-art');
    if (coverOf(c)) {
      var img = document.createElement('img');
      img.src = coverOf(c); img.alt = t(c.title);
      artBox.appendChild(img);
    }
    grid.appendChild(artBox);

    var info = el('div');
    info.appendChild(el('h1', null, t(c.title)));
    if (c.subtitle) info.appendChild(el('p', 'wt-sub', t(c.subtitle)));

    var pills = el('div', 'wt-pills');
    if (c.category) {
      var cat = categoryById(c.category);
      if (cat) pills.appendChild(el('span', 'wt-pill', t(cat.title)));
    }
    if (c.days) pills.appendChild(el('span', 'wt-pill', c.days + ' ' + tr('days')));
    (c.products || []).forEach(function (pid) {
      var p = productById(pid);
      if (p) pills.appendChild(el('span', 'wt-pill', t(p.name)));
    });
    info.appendChild(pills);

    if (c.body) {
      var block = el('div', 'wt-block');
      block.appendChild(el('h2', null, tr('about_group')));
      var ul = el('ul');
      String(c.body).split('\n').forEach(function (line) {
        if (line.trim()) ul.appendChild(el('li', null, line.trim()));
      });
      block.appendChild(ul);
      info.appendChild(block);
    }

    var prods = (c.products || []).map(productById).filter(Boolean);
    if (prods.length) {
      var pb = el('div', 'wt-block');
      pb.appendChild(el('h2', null, tr('products_in_group')));
      var pg = el('div', 'wt-grid');
      prods.forEach(function (p) { pg.appendChild(productTile(p)); });
      pb.appendChild(pg);
      info.appendChild(pb);
    }

    if (c.cards && c.cards.length) {
      var gb = el('div', 'wt-block');
      gb.appendChild(el('h2', null, tr('gallery') + ' (' + c.cards.length + ')'));
      var gal = el('div', 'wt-gallery');
      c.cards.forEach(function (file) {
        var a = el('a');
        a.href = 'images/' + file;
        a.target = '_blank';
        a.rel = 'noopener';
        var im = document.createElement('img');
        im.src = 'images/' + file; im.alt = t(c.title); im.loading = 'lazy';
        a.appendChild(im);
        gal.appendChild(a);
      });
      gb.appendChild(gal);
      info.appendChild(gb);
    }

    info.appendChild(el('p', 'wt-note', tr('disclaimer')));
    grid.appendChild(info);
    wrap.appendChild(grid);
    host.appendChild(wrap);
  }

  function renderProduct(host, id) {
    var p = productById(id);
    if (!p) { location.hash = '#/'; return; }
    var wrap = el('div', 'wt-wrap wt-detail');
    var back = el('a', 'wt-back', tr('back'));
    back.href = '#/';
    wrap.appendChild(back);

    var grid = el('div', 'wt-detail-grid');
    var artBox = el('div', 'wt-detail-art');
    if (p.image) {
      var img = document.createElement('img');
      img.src = p.image; img.alt = t(p.name);
      artBox.appendChild(img);
    }
    grid.appendChild(artBox);

    var info = el('div');
    info.appendChild(el('h1', null, t(p.name)));
    info.appendChild(el('p', 'wt-sub', p.price + ' ' + (p.currency || 'DH')));

    var used = conditionsUsing(p.id);
    if (used.length) {
      var b = el('div', 'wt-block');
      b.appendChild(el('h2', null, tr('used_in')));
      var pills = el('div', 'wt-pills');
      used.forEach(function (c) {
        var a = el('a', 'wt-pill', t(c.title));
        a.href = '#/c/' + encodeURIComponent(c.id);
        pills.appendChild(a);
      });
      b.appendChild(pills);
      info.appendChild(b);
    }
    info.appendChild(el('p', 'wt-note', tr('disclaimer')));
    grid.appendChild(info);
    wrap.appendChild(grid);
    host.appendChild(wrap);
  }

  function renderSearch(host, query) {
    var wrap = el('div', 'wt-wrap wt-searchpage');
    wrap.appendChild(el('h1', null, tr('search_title')));
    var form = el('form', 'wt-searchform');
    var input = document.createElement('input');
    input.type = 'search'; input.value = query || '';
    input.placeholder = tr('search_ph');
    form.appendChild(input);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      location.hash = '#/s/' + encodeURIComponent(input.value.trim());
    });
    wrap.appendChild(form);

    if (!query) {
      wrap.appendChild(el('p', 'wt-empty', tr('search_hint')));
      host.appendChild(wrap);
      return;
    }
    var res = search(query);
    wrap.appendChild(el('p', 'wt-sub', tr('results_for') + ' “' + query + '”'));
    if (!res.conditions.length && !res.products.length) {
      var empty = el('div', 'wt-empty');
      empty.appendChild(el('strong', null, tr('no_results')));
      empty.appendChild(document.createTextNode(tr('no_results_hint')));
      wrap.appendChild(empty);
    }
    if (res.conditions.length) {
      wrap.appendChild(row(tr('row_conditions'), res.conditions.map(function (c) { return conditionTile(c); })));
    }
    if (res.products.length) {
      wrap.appendChild(row(tr('row_products'), res.products.map(productTile)));
    }
    host.appendChild(wrap);
  }

  /* ---------- chrome ---------- */
  function renderChrome() {
    document.documentElement.lang = LANG === 'darija' ? 'ar' : LANG;
    document.documentElement.dir = RTL[LANG] ? 'rtl' : 'ltr';
    $('#wt-q').placeholder = tr('search_ph');
    $('#wt-foot-note').textContent = tr('footer_note');

    var nav = $('#wt-nav');
    nav.textContent = '';
    [['#/', 'nav_home'], ['#/s/' + encodeURIComponent(LANG === 'fr' ? 'diabète' : LANG === 'en' ? 'diabetes' : 'السكري'), 'nav_search']].forEach(function (pair) {
      var a = el('a', null, tr(pair[1]));
      a.href = pair[0];
      nav.appendChild(a);
    });

    var lang = $('#wt-lang');
    lang.textContent = '';
    LANGS.forEach(function (code) {
      var b = el('button', code === LANG ? 'is-active' : '', (D.i18n.labels && D.i18n.labels[code]) || code);
      b.type = 'button';
      b.addEventListener('click', function () { LANG = code; render(); });
      lang.appendChild(b);
    });
  }

  function route() {
    var host = $('#wt-view');
    host.textContent = '';
    var h = location.hash || '#/';
    var m;
    if ((m = h.match(/^#\/c\/(.+)$/))) renderCondition(host, decodeURIComponent(m[1]));
    else if ((m = h.match(/^#\/p\/(.+)$/))) renderProduct(host, decodeURIComponent(m[1]));
    else if ((m = h.match(/^#\/s\/(.*)$/))) renderSearch(host, decodeURIComponent(m[1] || ''));
    else renderHome(host);
    window.scrollTo(0, 0);
  }

  function render() { renderChrome(); route(); }

  /* ---------- boot ---------- */
  function getJSON(path, fallback) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' ' + r.status);
      return r.json();
    }).catch(function () { return fallback; });
  }

  Promise.all([
    getJSON('conditions.json', []),
    getJSON('products.json', []),
    getJSON('categories.json', []),
    getJSON('i18n.json', {})
  ]).then(function (res) {
    D.conditions = res[0] || [];
    D.products = res[1] || [];
    D.categories = res[2] || [];
    D.i18n = res[3] || {};
    buildIndex();
    render();

    var form = $('#wt-search-form'), input = $('#wt-q');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      location.hash = '#/s/' + encodeURIComponent(input.value.trim());
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        location.hash = '#/s/' + encodeURIComponent(input.value.trim());
      }
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('scroll', function () {
      $('#wt-head').classList.toggle('is-solid', window.scrollY > 24);
    }, { passive: true });
  });
})();
