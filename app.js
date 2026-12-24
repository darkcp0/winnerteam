/* WinerTeam — data-driven site.
   Content lives in medicines.json (one record per medicine or treatment card)
   and sections.json (free text + image blocks). Adding content = adding a record. */
(function () {
  'use strict';

  var DATA = { medicines: [], sections: [], synonyms: {} };
  var state = { q: '', family: 'all' };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- normalisation ---------- */
  var AR_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  function norm(s) {
    if (!s) return '';
    s = String(s).toLowerCase().replace(AR_MARKS, '');
    s = s.replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
         .replace(/\u0649/g, '\u064A')
         .replace(/\u0629/g, '\u0647')
         .replace(/\u0624/g, '\u0648')
         .replace(/\u0626/g, '\u064A');
    s = s.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }
  function normLatin(s) {
    if (!s) return '';
    return String(s).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  /* ---------- index ---------- */
  function buildIndex(list) {
    return list.map(function (m) {
      var treats = (m.treats || []).map(norm);
      var tags = (m.tags || []).map(norm);
      var body = norm([m.summary, m.details, (m.tags || []).join(' '), m.kind].join(' '));
      return Object.assign({}, m, {
        _i: {
          title: norm(m.title || m.name || ''),
          titleL: normLatin(m.title_latin || m.name_latin || ''),
          subtitle: norm(m.subtitle || m.substance || ''),
          subtitleL: normLatin(m.substance_latin || ''),
          treats: treats,
          tags: tags,
          body: body
        }
      });
    });
  }

  function scoreField(val, tok, weight, exact) {
    if (!val) return 0;
    if (val === tok) return exact;
    if (val.indexOf(tok) === 0) return weight * 0.86;
    if (val.indexOf(' ' + tok) !== -1) return weight * 0.8;
    if (val.indexOf(tok) !== -1) return weight * 0.68;
    return 0;
  }

  function itemScore(item, tok) {
    var i = item._i, best = 0;
    best = Math.max(best, scoreField(i.title, tok, 120, 150));
    best = Math.max(best, scoreField(i.titleL, tok, 115, 145));
    best = Math.max(best, scoreField(i.subtitle, tok, 80, 95));
    best = Math.max(best, scoreField(i.subtitleL, tok, 80, 95));
    i.treats.forEach(function (t) { best = Math.max(best, scoreField(t, tok, 90, 110)); });
    i.tags.forEach(function (t) { best = Math.max(best, scoreField(t, tok, 45, 55)); });
    if (i.body.indexOf(tok) !== -1) best = Math.max(best, 26);
    return best;
  }

  function expand(tok) {
    var out = [tok];
    var syn = DATA.synonyms[tok];
    if (Array.isArray(syn)) syn.forEach(function (s) { var n = norm(s); if (n && out.indexOf(n) === -1) out.push(n); });
    return out;
  }

  function search(query) {
    var q = norm(query);
    var tokens = q.split(' ').filter(Boolean);
    if (!tokens.length) return [];
    var scored = [];
    DATA.medicines.forEach(function (item) {
      var total = 0, ok = true;
      for (var k = 0; k < tokens.length; k++) {
        var cands = expand(tokens[k]), best = 0;
        for (var c = 0; c < cands.length; c++) best = Math.max(best, itemScore(item, cands[c]));
        if (best === 0) { ok = false; break; }
        total += best;
      }
      if (!ok) return;
      if (item._i.title.indexOf(q) !== -1 || item._i.titleL.indexOf(normLatin(query)) !== -1) total += 40;
      scored.push({ item: item, score: total });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.map(function (s) { return s.item; });
  }

  function levenshtein(a, b) {
    var m = a.length, n = b.length, i, j, prev = [], cur = [];
    if (!m) return n; if (!n) return m;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[n];
  }

  /* ---------- rendering ---------- */
  function initials(title) {
    var t = (title || '').replace(/^(علاج|دوا|دواء)\s+/, '').trim();
    return t.slice(0, 2) || 'WT';
  }

  function mediaNode(item, cls) {
    var wrap = el('div', cls);
    if (item.image) {
      var img = document.createElement('img');
      img.src = item.image;
      img.alt = item.title || '';
      img.loading = 'lazy';
      img.onerror = function () { img.remove(); wrap.appendChild(fallbackNode(item)); };
      wrap.appendChild(img);
    } else {
      wrap.appendChild(fallbackNode(item));
    }
    return wrap;
  }
  function fallbackNode(item) {
    var f = el('div', 'wt-card-fallback');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('width', '56'); svg.setAttribute('height', '56');
    svg.innerHTML = '<rect x="14" y="24" width="36" height="16" rx="8" fill="none" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="3"/><path d="M32 24v16" stroke="#FFFFFF" stroke-opacity=".85" stroke-width="3"/>';
    f.appendChild(svg);
    return f;
  }

  function card(item) {
    var a = el('a', 'wt-card');
    a.href = '#/item/' + encodeURIComponent(item.id);
    a.appendChild(mediaNode(item, 'wt-card-media'));
    var body = el('div', 'wt-card-body');
    body.appendChild(el('h3', 'wt-card-name', item.title || item.name || ''));
    if (item.title_latin || item.substance_latin) {
      body.appendChild(el('p', 'wt-card-latin', item.title_latin || item.substance_latin));
    }
    var treats = (item.treats || []).slice(0, 3);
    if (treats.length) {
      var tags = el('div', 'wt-card-tags');
      treats.forEach(function (t) { tags.appendChild(el('span', 'wt-tag', t)); });
      if ((item.treats || []).length > 3) tags.appendChild(el('span', 'wt-tag', '+' + (item.treats.length - 3)));
      body.appendChild(tags);
    }
    a.appendChild(body);
    return a;
  }

  function renderFilters() {
    var box = $('#wt-filters');
    box.textContent = '';
    var families = [];
    DATA.medicines.forEach(function (m) {
      if (m.family && families.indexOf(m.family) === -1) families.push(m.family);
    });
    if (!families.length) return;
    var all = el('button', 'wt-chip' + (state.family === 'all' ? ' is-active' : ''), 'الكل');
    all.type = 'button';
    all.addEventListener('click', function () { state.family = 'all'; renderFilters(); renderResults(); });
    box.appendChild(all);
    families.forEach(function (f) {
      var b = el('button', 'wt-chip' + (state.family === f ? ' is-active' : ''), f);
      b.type = 'button';
      b.addEventListener('click', function () { state.family = f; renderFilters(); renderResults(); });
      box.appendChild(b);
    });
  }

  function renderResults() {
    var grid = $('#wt-grid'), empty = $('#wt-empty'), count = $('#wt-results-count'), title = $('#wt-results-title');
    grid.textContent = '';
    var list = state.q ? search(state.q) : DATA.medicines.slice();
    if (state.family !== 'all') {
      list = list.filter(function (m) { return m.family === state.family; });
    }
    title.textContent = state.q ? 'نتائج البحث' : 'الأدوية';
    count.textContent = list.length ? (list.length + ' نتيجة') : '';
    empty.hidden = list.length > 0;
    if (!list.length) {
      var hint = $('#wt-empty-hint');
      var near = suggest(state.q);
      hint.textContent = near.length
        ? 'قريب من: ' + near.join('، ')
        : 'جرب كلمة أخرى، ولا ابحث باسم المرض: صداع، حساسية، نحافة…';
    }
    list.forEach(function (item) { grid.appendChild(card(item)); });
  }

  function suggest(q) {
    var n = norm(q);
    if (!n) return [];
    return DATA.medicines
      .map(function (m) { return { t: m.title || m.name, d: levenshtein(n, m._i.title) }; })
      .filter(function (x) { return x.d <= Math.max(2, Math.round(n.length / 3)); })
      .sort(function (a, b) { return a.d - b.d; })
      .slice(0, 3)
      .map(function (x) { return x.t; });
  }

  function renderQuick() {
    var box = $('#wt-quick');
    box.textContent = '';
    var terms = DATA.quick_terms && DATA.quick_terms.length ? DATA.quick_terms
      : ['صداع', 'حمى', 'حساسية', 'ألم الأسنان', 'نحافة'];
    terms.forEach(function (t) {
      var b = el('button', 'wt-chip', t);
      b.type = 'button';
      b.addEventListener('click', function () {
        $('#wt-q').value = t;
        state.q = t;
        state.family = 'all';
        renderFilters();
        renderResults();
        document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      box.appendChild(b);
    });
  }

  function renderBlocks() {
    var box = $('#wt-blocks');
    box.textContent = '';
    if (!DATA.sections.length) {
      var p = el('p', 'wt-muted', 'المحتوى كيتزاد هنا: كل كتابة مع الصورة اللي كتمشي معاها.');
      box.appendChild(p);
      return;
    }
    DATA.sections.forEach(function (s, idx) {
      var block = el('article', 'wt-block' + (idx % 2 === 1 ? ' is-flipped' : ''));
      block.id = 'topic-' + s.id;
      var media = el('div', 'wt-block-media');
      if (s.image) {
        var img = document.createElement('img');
        img.src = s.image; img.alt = s.image_alt || s.title || ''; img.loading = 'lazy';
        img.onerror = function () { img.remove(); };
        media.appendChild(img);
      }
      var body = el('div', 'wt-block-body');
      body.appendChild(el('h3', null, s.title || ''));
      String(s.text || '').split(/\n{2,}/).forEach(function (para) {
        if (para.trim()) body.appendChild(el('p', null, para.trim()));
      });
      if (s.image) block.appendChild(media);
      block.appendChild(body);
      box.appendChild(block);
    });
  }

  function renderDetail(id) {
    var item = DATA.medicines.filter(function (m) { return String(m.id) === String(id); })[0];
    var sec = $('#detail');
    sec.textContent = '';
    if (!item) { location.hash = '#/'; return; }
    var wrap = el('div', 'wt-wrap');
    var back = el('a', 'wt-back', '→ رجوع للبحث');
    back.href = '#/';
    wrap.appendChild(back);

    var grid = el('div', 'wt-detail-grid');
    grid.appendChild(mediaNode(item, 'wt-detail-media'));
    var info = el('div');
    info.appendChild(el('h1', null, item.title || item.name || ''));
    if (item.title_latin || item.substance_latin) {
      info.appendChild(el('p', 'wt-detail-latin', item.title_latin || item.substance_latin));
    }
    if (item.subtitle) info.appendChild(el('p', 'wt-muted', item.subtitle));

    var meta = el('div', 'wt-meta');
    [['النوع', item.kind], ['العائلة', item.family], ['الشكل', item.form]].forEach(function (pair) {
      if (!pair[1]) return;
      var box = el('div', 'wt-meta-item');
      box.appendChild(el('span', 'wt-meta-label', pair[0]));
      box.appendChild(el('span', 'wt-meta-value', pair[1]));
      meta.appendChild(box);
    });
    if (meta.children.length) info.appendChild(meta);

    if ((item.treats || []).length) {
      var block = el('div', 'wt-detail-block');
      block.appendChild(el('h2', null, 'كيعالج'));
      var tags = el('div', 'wt-card-tags');
      item.treats.forEach(function (t) { tags.appendChild(el('span', 'wt-tag', t)); });
      block.appendChild(tags);
      info.appendChild(block);
    }
    if (item.summary || item.details) {
      var b2 = el('div', 'wt-detail-block');
      b2.appendChild(el('h2', null, 'الوصف'));
      [item.summary, item.details].forEach(function (txt) {
        if (!txt) return;
        String(txt).split(/\n{2,}/).forEach(function (para) {
          if (para.trim()) b2.appendChild(el('p', null, para.trim()));
        });
      });
      info.appendChild(b2);
    }
    info.appendChild(el('p', 'wt-note', 'المعلومات هنا للتعريف فقط. ما كتعوضش الطبيب ولا الصيدلي، وأي دوا كيحتاج وصفة خاصو وصفة.'));
    grid.appendChild(info);
    wrap.appendChild(grid);
    sec.appendChild(wrap);
    sec.hidden = false;
    $('#results').hidden = true;
    $('#topics').hidden = true;
    $('#home').hidden = true;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function showHome() {
    $('#detail').hidden = true;
    $('#results').hidden = false;
    $('#topics').hidden = false;
    $('#home').hidden = false;
  }

  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/item\/(.+)$/);
    if (m) renderDetail(decodeURIComponent(m[1]));
    else showHome();
  }

  /* ---------- boot ---------- */
  function getJSON(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' ' + r.status);
      return r.json();
    });
  }

  Promise.all([
    getJSON('medicines.json').catch(function () { return []; }),
    getJSON('sections.json').catch(function () { return []; }),
    getJSON('synonyms.json').catch(function () { return {}; })
  ]).then(function (res) {
    DATA.medicines = buildIndex(res[0] || []);
    DATA.sections = (res[1] || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    DATA.synonyms = res[2] || {};
    renderQuick();
    renderFilters();
    renderResults();
    renderBlocks();
    route();

    var input = $('#wt-q'), clear = $('#wt-clear'), timer = null;
    input.addEventListener('input', function () {
      clear.hidden = !input.value;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        state.q = input.value.trim();
        renderResults();
      }, 120);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        state.q = input.value.trim();
        renderResults();
        document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    clear.addEventListener('click', function () {
      input.value = ''; clear.hidden = true; state.q = ''; renderResults(); input.focus();
    });
    window.addEventListener('hashchange', route);
  });
})();
