/* SOP-Sammlung: Übersicht, Stichwortsuche, Dokumentansicht. Keine externen Abhängigkeiten. */
window.SOP_START = function () {
  'use strict';
  var D = window.SOP_DATA, docs = D.docs, FACH = D.fach;
  var app = document.getElementById('app'), qInput = document.getElementById('q'), qClear = document.getElementById('qclear');
  var state = { q: '', fach: '', status: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // Suche ohne Rücksicht auf Groß-/Kleinschreibung, Umlaute und ß
  function norm(s) {
    return String(s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  // Normalisierung, die die Zeichenpositionen beibehält (für Hervorhebungen)
  function normKeep(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s[i].toLowerCase(), n = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
      out += (c === 'ß') ? 's' : (n.length === 1 ? n : c.length === 1 ? c : ' ');
    }
    return out;
  }
  function terms(q) { return norm(q).split(/[\s,;]+/).filter(function (t) { return t.length > 1 || /\d/.test(t); }); }
  function termsKeep(q) {
    return String(q).split(/[\s,;]+/).map(function (t) { return normKeep(t); }).filter(function (t) { return t.length > 1 || /\d/.test(t); });
  }

  docs.forEach(function (d) {
    d._title = norm(d.titel + ' ' + d.nr);
    d._kw = norm(d.stichworte + ' ' + d.beschreibung + ' ' + d.typ + ' ' + d.dokId + ' ' + d.quelle + ' ' + d.fach.map(function (f) { return FACH[f]; }).join(' '));
    d._text = norm(d.text);
  });

  var today = new Date().toISOString().slice(0, 10);
  function statusKey(d) {
    var s = d.status.toLowerCase();
    if (s === 'freigegeben') return 'frei';
    if (s === 'entwurf') return 'entw';
    if (s === 'extern') return 'ext';
    if (s === 'freigabe ungeprüft') return 'ungepr';
    return 'ohne';
  }
  var STATUS_LABEL = { frei: 'freigegeben', ungepr: 'Freigabe ungeprüft', entw: 'Entwurf', ohne: 'ohne Freigabevermerk', ext: 'externe Leitlinie' };
  function overdue(d) { return d.revisionISO && d.revisionISO < today; }
  function badges(d) {
    var k = statusKey(d), h = '<span class="badge b-' + k + '">' + STATUS_LABEL[k] + '</span>';
    if (overdue(d)) h += '<span class="badge b-rev">Revision fällig</span>';
    return h;
  }

  function search(q) {
    var ts = terms(q);
    if (!ts.length) return null;
    var res = [];
    docs.forEach(function (d) {
      var score = 0, ok = true;
      ts.forEach(function (t) {
        var s = 0;
        if (d._title.indexOf(t) >= 0) s += 20;
        if (d._kw.indexOf(t) >= 0) s += 8;
        var i = -1, n = 0;
        while ((i = d._text.indexOf(t, i + 1)) >= 0 && n < 50) n++;
        s += Math.min(n, 10);
        if (!s) ok = false;
        score += s;
      });
      if (ok) res.push({ d: d, score: score });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res;
  }

  function highlightPlain(text, q) {
    var ts = termsKeep(q); if (!ts.length) return esc(text);
    var nk = normKeep(text), marks = [];
    ts.forEach(function (t) {
      var i = -1;
      while ((i = nk.indexOf(t, i + 1)) >= 0) marks.push([i, i + t.length]);
    });
    if (!marks.length) return esc(text);
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var out = '', pos = 0;
    marks.forEach(function (m) {
      if (m[0] < pos) return;
      out += esc(text.slice(pos, m[0])) + '<mark>' + esc(text.slice(m[0], m[1])) + '</mark>';
      pos = m[1];
    });
    return out + esc(text.slice(pos));
  }
  function snippet(d, q) {
    var ts = termsKeep(q), nk = normKeep(d.text), best = -1;
    for (var i = 0; i < ts.length; i++) { var p = nk.indexOf(ts[i]); if (p >= 0 && (best < 0 || p < best)) best = p; }
    if (best < 0) return '';
    var a = Math.max(0, best - 70), b = Math.min(d.text.length, best + 150);
    if (a > 0) { var sp = d.text.indexOf(' ', a); if (sp > 0 && sp < best) a = sp + 1; }
    return (a > 0 ? '… ' : '') + highlightPlain(d.text.slice(a, b), q) + (b < d.text.length ? ' …' : '');
  }

  function itemHtml(d, q) {
    var m = [];
    m.push('<span>' + esc(d.typ) + '</span>');
    if (d.version) m.push('<span>Version <b>' + esc(d.version) + '</b></span>');
    if (d.gueltigAb) m.push('<span>gültig ab <b>' + esc(d.gueltigAb) + '</b></span>');
    else if (d.stand) m.push('<span>Stand <b>' + esc(d.stand) + '</b></span>');
    if (d.revision) m.push('<span>nächste Revision ' + esc(d.revision) + '</span>');
    m.push('<span>Quelle: ' + esc(d.quelle) + '</span>');
    var href = '#/d/' + d.slug + (q ? '?q=' + encodeURIComponent(q) : '');
    return '<li class="item"><div><a class="t" href="' + href + '">' + (d.nr ? '<span class="nr">' + esc(d.nr) + '</span>' : '') +
      (q ? highlightPlain(d.titel, q) : esc(d.titel)) + '</a></div><div class="badges">' + badges(d) + '</div>' +
      '<div class="meta">' + m.join('') + '</div>' + (q ? '<div class="snip">' + snippet(d, q) + '</div>' : '') + kidsLine(d, q) + '</li>';
  }

  function hasParent(d) { return d.anlage && related(d).length > 0; }
  function kidsLine(d, q) {
    if (d.anlage) { var p = related(d)[0]; return (q && p) ? '<div class="kids">Gehört zu: <a href="#/d/' + p.slug + '">' + esc(p.nr + ' ' + p.titel) + '</a></div>' : ''; }
    var kids = related(d); if (!kids.length) return '';
    return '<div class="kids">Anlagen/Anhänge: ' + kids.map(function (x) {
      var m = /(Anlage|Anhang)\s*\d+/.exec(x.titel), rest = x.titel.replace(d.titel, '').replace(/(Anlage|Anhang)\s*\d+\s*:?/, '').replace(/^[\s-]+|[\s-]+$/g, '');
      return '<a href="#/d/' + x.slug + '">' + esc((m ? m[0] : 'Anlage') + (rest ? ' ' + rest : '')) + '</a>';
    }).join(' · ') + '</div>';
  }
  function chip(label, key, val, n) {
    return '<button class="chip" type="button" data-k="' + key + '" data-v="' + val + '" aria-pressed="' + (state[key] === val) + '">' + esc(label) +
      (n != null ? '<span class="n">' + n + '</span>' : '') + '</button>';
  }

  function renderOverview() {
    document.title = 'SOP-Sammlung · Klinik für Kinder- und Jugendmedizin';
    var res = search(state.q), pool = res ? res.map(function (r) { return r.d; }) : docs.filter(function (d) { return !hasParent(d); });
    var nAnnex = docs.length - docs.filter(function (d) { return !hasParent(d); }).length;
    var filtered = pool.filter(function (d) {
      return (!state.fach || d.fach.indexOf(state.fach) >= 0) && (!state.status || statusKey(d) === state.status);
    });
    var h = '<div class="intro"><h1>' + (res ? 'Suchergebnisse für „' + esc(state.q) + '“' : 'Übersicht nach Fachbereichen') + '</h1>' +
      '<span class="count">' + (res ? filtered.length + ' Treffer in ' + docs.length + ' Dokumenten' : filtered.length + ' von ' + pool.length + ' Dokumenten' + (nAnnex ? ' · ' + nAnnex + ' Anlagen/Anhänge beim jeweiligen Hauptdokument' : '')) + '</span></div>';
    h += '<div class="filters"><span class="lbl">Fachbereich</span>' + chip('Alle', 'fach', '', null);
    Object.keys(FACH).forEach(function (f) {
      var n = pool.filter(function (d) { return d.fach.indexOf(f) >= 0; }).length;
      h += chip(FACH[f], 'fach', f, n);
    });
    h += '</div><div class="filters"><span class="lbl">Freigabestatus</span>' + chip('Alle', 'status', '', null);
    ['frei', 'ungepr', 'entw', 'ohne', 'ext'].forEach(function (s) {
      var n = pool.filter(function (d) { return statusKey(d) === s; }).length;
      h += chip(STATUS_LABEL[s], 'status', s, n);
    });
    h += '</div>';
    if (!filtered.length) {
      h += '<div class="empty">Kein Dokument gefunden. Bitte Suchbegriff oder Filter ändern.</div>';
    } else if (res) {
      h += '<ul class="list">' + filtered.map(function (d) { return itemHtml(d, state.q); }).join('') + '</ul>';
    } else {
      Object.keys(FACH).forEach(function (f) {
        if (state.fach && state.fach !== f) return;
        var ds = filtered.filter(function (d) { return d.fach.indexOf(f) >= 0; });
        if (!ds.length) return;
        ds.sort(function (a, b) { return ((a.sort || '') + a.titel).localeCompare((b.sort || '') + b.titel, 'de'); });
        h += '<section class="group"><h2>' + esc(FACH[f]) + '<small>' + ds.length + (ds.length === 1 ? ' Dokument' : ' Dokumente') + '</small></h2><ul class="list">' +
          ds.map(function (d) { return itemHtml(d, ''); }).join('') + '</ul></section>';
      });
      h += '<dl class="legend"><dt><span class="badge b-frei">freigegeben</span></dt><dd>Im Dokumentenlenkungssystem (roXtra) freigegeben. Der Status stammt aus den Eigenschaften des Quelldokuments.</dd>' +
        '<dt><span class="badge b-ungepr">Freigabe ungeprüft</span></dt><dd>Das Dokument trägt einen Freigabevermerk, stammt aber aus einer Kopiensammlung. Ob es in roXtra noch gültig ist, wurde nicht geprüft.</dd>' +
        '<dt><span class="badge b-entw">Entwurf</span></dt><dd>Noch nicht freigegeben. Nicht als verbindliche Vorgabe verwenden.</dd>' +
        '<dt><span class="badge b-ohne">ohne Freigabevermerk</span></dt><dd>Das Quelldokument enthält keine Angabe zur Freigabe. Aktualität vor Anwendung prüfen.</dd>' +
        '<dt><span class="badge b-ext">externe Leitlinie</span></dt><dd>Dokument einer Fachgesellschaft, kein hausinternes Dokument.</dd>' +
        '<dt><span class="badge b-rev">Revision fällig</span></dt><dd>Das im Quelldokument genannte Revisionsdatum ist überschritten.</dd></dl>';
    }
    app.innerHTML = h;
  }

  function people(list) { return list.map(function (p) { return esc(p.replace(/\s+\d{2}:\d{2}:\d{2}$/, '')); }).join('<br>'); }

  function renderDoc(slug, q) {
    var d = docs.filter(function (x) { return x.slug === slug; })[0];
    if (!d) { app.innerHTML = '<div class="empty">Dokument nicht gefunden. <a href="#/">Zur Übersicht</a></div>'; return; }
    document.title = (d.nr ? d.nr + ' ' : '') + d.titel + ' · SOP-Sammlung';
    var k = statusKey(d), h = '<a class="back" href="#/' + (q ? '?q=' + encodeURIComponent(q) : '') + '">← ' + (q ? 'Zurück zu den Suchergebnissen' : 'Zur Übersicht') + '</a><div class="doc"><article class="paper"><header>';
    h += '<div class="kicker">' + esc(d.typ) + (d.nr ? ' · ' + esc(d.nr) : '') + ' · ' + d.fach.map(function (f) { return esc(FACH[f]); }).join(' / ') + '</div>';
    h += '<h1>' + esc(d.titel) + '</h1>';
    h += '<p class="docline">' + badges(d) + '<span>' + (d.version ? 'Version ' + esc(d.version) + ' · ' : '') +
      (d.gueltigAb ? 'gültig ab ' + esc(d.gueltigAb) : (d.stand ? 'Stand ' + esc(d.stand) : '')) + '</span><span>Quelle: ' + esc(d.quelle) + '</span></p>';
    if (d.beschreibung) h += '<p class="desc">' + esc(d.beschreibung) + '</p>';
    if (d.pdf) h += '<p class="toppdf"><button class="btn pdf" type="button" data-pdf="' + esc(d.pdf) + '" data-name="' + esc(d.quelle.replace(/\.[a-z]+$/i, '')) + '" data-label="Original als PDF">Original als PDF</button> <span class="pdfmsg" role="status"></span></p>';
    h += '</header>';
    var rel = related(d), kids = rel.filter(function (x) { return x.anlage; }), parent = rel.filter(function (x) { return !x.anlage; });
    if (!d.anlage && kids.length) h += '<div class="annex"><strong>Anlagen und Anhänge zu diesem Dokument</strong>' + relList(kids) + '<p class="pdfmsg" role="status"></p></div>';
    if (d.anlage && parent.length) h += '<p class="annex">Gehört zu: <a href="#/d/' + parent[0].slug + '">' + esc(parent[0].nr + ' ' + parent[0].titel) + '</a></p>';
    if (k === 'entw') h += '<p class="warn entw"><strong>Entwurf.</strong> Dieses Dokument ist noch nicht freigegeben und keine verbindliche Vorgabe.</p>';
    if (k === 'ohne') h += '<p class="warn ohne"><strong>Ohne Freigabevermerk.</strong> Das Quelldokument nennt keine Freigabe' + (d.stand ? ' (Stand: ' + esc(d.stand) + ')' : '') + '. Bitte Aktualität vor Anwendung prüfen.</p>';
    if (k === 'ungepr') h += '<p class="warn ohne"><strong>Freigabe ungeprüft.</strong> Dieses Dokument trägt einen Freigabevermerk' + (d.stand ? ' (Stand: ' + esc(d.stand) + ')' : '') + ', ist aber eine Kopie aus einer Sammlung. Bitte die aktuelle Fassung in roXtra prüfen.</p>';
    if (k === 'ext') h += '<p class="warn ext"><strong>Externe Leitlinie.</strong> Kein hausinternes Dokument.</p>';
    if (overdue(d)) h += '<p class="warn rev"><strong>Revision fällig.</strong> Das Revisionsdatum (' + esc(d.revision) + ') ist überschritten.</p>';
    if (d.hinweis) h += '<p class="warn ohne">' + esc(d.hinweis) + '</p>';
    h += '<div class="content" id="content">' + d.html + '</div></article><aside class="side">';
    h += '<div class="box status-' + k + '"><h2>Freigabestatus</h2><div class="big">' + STATUS_LABEL[k] + '</div><dl>';
    if (d.statusQuelle) h += '<dt>Herkunft der Angabe</dt><dd>' + esc(d.statusQuelle) + '</dd>';
    if (d.freigabe.length) h += '<dt>Freigabe durch</dt><dd>' + people(d.freigabe) + '</dd>';
    if (d.geprueft.length) h += '<dt>Geprüft durch</dt><dd>' + people(d.geprueft) + '</dd>';
    if (d.erstellt.length) h += '<dt>Erstellt / überarbeitet</dt><dd>' + people(d.erstellt) + '</dd>';
    if (d.gueltigAb) h += '<dt>Gültig ab</dt><dd>' + esc(d.gueltigAb) + '</dd>';
    if (d.revision) h += '<dt>Nächste Revision</dt><dd>' + esc(d.revision) + '</dd>';
    h += '</dl></div>';
    h += '<div class="box"><h2>Quelle</h2><dl><dt>Quelldokument</dt><dd>' + esc(d.quelle) + '</dd><dt>Format</dt><dd>' + esc(d.quelleFormat) + '</dd>';
    if (d.dokId) h += '<dt>Dok-ID (roXtra)</dt><dd>' + esc(d.dokId) + '</dd>';
    if (d.version) h += '<dt>Version</dt><dd>' + esc(d.version) + (d.roxRevision && d.roxRevision !== d.version ? ' (roXtra-Revision ' + esc(d.roxRevision) + ')' : '') + '</dd>';
    if (d.stand) h += '<dt>Stand</dt><dd>' + esc(d.stand) + '</dd>';
    if (d.herkunft) h += '<dt>Herkunft</dt><dd>' + esc(d.herkunft) + '</dd>';
    if (d.autor) h += '<dt>Autor</dt><dd>' + esc(d.autor) + '</dd>';
    if (d.schutzklasse) h += '<dt>Schutzklasse</dt><dd>' + esc(d.schutzklasse) + '</dd>';
    if (d.stichworte) h += '<dt>Stichworte</dt><dd>' + esc(d.stichworte) + '</dd>';
    h += '</dl><p class="srcbtns">' + (d.pdf ? '<button class="btn pdf" type="button" data-pdf="' + esc(d.pdf) + '" data-name="' + esc(d.quelle.replace(/\.[a-z]+$/i, '')) + '" data-label="Original als PDF">Original als PDF</button>' : '') +
      '<button class="btn" type="button" id="printbtn">Lesefassung drucken</button></p><p class="pdfmsg" role="status"></p></div>';
    if (rel.length) {
      h += '<div class="box"><h2>' + (d.anlage ? 'Gehört zu' : 'Anlagen und Anhänge') + '</h2>' + relList(rel) + '<p class="pdfmsg" role="status"></p></div>';
    }
    if (d.toc.length > 2) {
      h += '<div class="box tocbox"><h2>Inhalt</h2><ul class="toc">' + d.toc.map(function (t) {
        return '<li class="l' + t[0] + '"><a href="#/d/' + d.slug + '/' + t[1] + '" data-anchor="' + t[1] + '">' + esc(t[2]) + '</a></li>';
      }).join('') + '</ul></div>';
    }
    h += '</aside></div>';
    app.innerHTML = h;
    if (d.nurPdf) showPdf(d);
    linkFigures(document.getElementById('content'), d);
    if (!d.anlage && kids.length) linkAnnexes(document.getElementById('content'), kids);
    if (q) markInDom(document.getElementById('content'), q);
  }

  // Zusammengehörige Dokumente: gleiche Dokumentnummer (z. B. MED 022 und „MED 022 Anhang 1“)
  function related(d) {
    if (!d.nr) return [];
    var r = docs.filter(function (x) { return x.nr === d.nr && x.slug !== d.slug && (d.anlage ? !x.anlage : x.anlage); });
    r.sort(function (a, b) { return (a.sort || '').localeCompare(b.sort || '', 'de'); });
    return r;
  }
  function annexNo(x) { var m = /(Anlage|Anhang)\s*(\d+)/.exec(x.titel); return m ? m[2] : ''; }
  function relList(list) {
    return '<ul class="rel">' + list.map(function (x) {
      return '<li><a href="#/d/' + x.slug + '">' + esc(x.anlage ? x.titel : x.nr + ' ' + x.titel) + '</a>' +
        (x.pdf ? ' <button class="pdf" type="button" data-pdf="' + esc(x.pdf) + '" data-name="' + esc(x.nr + ' ' + x.titel) + '">PDF</button>' : '') + '</li>';
    }).join('') + '</ul>';
  }
  // Verweise wie „Anhang, Tab. 1“ oder „Abb. 1“ springen zur Tabelle/Abbildung im selben Dokument
  function linkFigures(root, d) {
    var cap = /^\s*(Tab\.|Tabelle|Abb\.|Abbildung)\s*(\d+)/, targets = {};
    function key(w, n) { return (/^T/i.test(w) ? 'tab' : 'abb') + '-' + n; }
    Array.prototype.forEach.call(root.querySelectorAll('p, h2, h3, h4, caption, li'), function (el) {
      var t = el.textContent, m = cap.exec(t);
      if (!m || t.length > 220 || el.closest('table')) return;
      var k = key(m[1], m[2]);
      if (!targets[k]) { targets[k] = el; el.id = 'x-' + k; el.classList.add('figcap'); }
    });
    if (!Object.keys(targets).length) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n;
    while ((n = walker.nextNode())) if (!n.parentNode.closest('a, .figcap')) nodes.push(n);
    nodes.forEach(function (node) {
      var text = node.nodeValue, re = /((?:Anhang|Anlage)\s*,\s*)?(Tab\.|Tabelle|Abb\.|Abbildung)\s*(\d+)/g, m, pos = 0, frag = null;
      while ((m = re.exec(text))) {
        var k = key(m[2], m[3]); if (!targets[k]) continue;
        frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(text.slice(pos, m.index)));
        var a = document.createElement('a'); a.href = '#/d/' + d.slug + '/x-' + k; a.className = 'annexlink';
        a.title = targets[k].textContent.trim().slice(0, 120); a.textContent = m[0];
        frag.appendChild(a); pos = m.index + m[0].length;
      }
      if (frag) { frag.appendChild(document.createTextNode(text.slice(pos))); node.parentNode.replaceChild(frag, node); }
    });
  }
  // Erwähnungen wie „Anhang 1“ oder „Anlage 2“ im Text des Mutterdokuments verlinken
  function linkAnnexes(root, kids) {
    var map = {};
    kids.forEach(function (x) { var n = annexNo(x); if (n && !map[n]) map[n] = x; });
    if (!Object.keys(map).length) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n;
    while ((n = walker.nextNode())) if (!n.parentNode.closest('a')) nodes.push(n);
    nodes.forEach(function (node) {
      var text = node.nodeValue, re = /(Anlage|Anhang)\s*(\d+)/g, m, pos = 0, frag = null;
      while ((m = re.exec(text))) {
        var x = map[m[2]]; if (!x) continue;
        var before = /(MED|ORG)\s*(\d{3})[^.;]{0,30}$/.exec(text.slice(0, m.index));
        if (before && (before[1] + ' ' + before[2]) !== x.nr) continue;   // Anlage eines anderen Dokuments
        frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(text.slice(pos, m.index)));
        var a = document.createElement('a'); a.href = '#/d/' + x.slug; a.className = 'annexlink'; a.title = x.titel; a.textContent = m[0];
        frag.appendChild(a); pos = m.index + m[0].length;
      }
      if (frag) { frag.appendChild(document.createTextNode(text.slice(pos))); node.parentNode.replaceChild(frag, node); }
    });
  }

  function markInDom(root, q) {
    var ts = termsKeep(q); if (!ts.length) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    var first = null;
    nodes.forEach(function (node) {
      var text = node.nodeValue, nk = normKeep(text), marks = [];
      ts.forEach(function (t) { var i = -1; while ((i = nk.indexOf(t, i + 1)) >= 0) marks.push([i, i + t.length]); });
      if (!marks.length) return;
      marks.sort(function (a, b) { return a[0] - b[0]; });
      var frag = document.createDocumentFragment(), pos = 0;
      marks.forEach(function (m) {
        if (m[0] < pos) return;
        frag.appendChild(document.createTextNode(text.slice(pos, m[0])));
        var mk = document.createElement('mark'); mk.textContent = text.slice(m[0], m[1]); frag.appendChild(mk);
        if (!first) first = mk;
        pos = m[1];
      });
      frag.appendChild(document.createTextNode(text.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
    if (first) setTimeout(function () { first.scrollIntoView({ block: 'center' }); }, 60);
  }

  // Dokumente, die nur als PDF vorliegen: PDF direkt auf der Seite anzeigen
  var pdfUrls = {};
  function loadPdf(name) {
    if (pdfUrls[name]) return Promise.resolve(pdfUrls[name]);
    if (!window.SOP_KEY) return Promise.resolve('pdf/' + name);
    return fetch('files/' + name + '.enc').then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(function (buf) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12) }, window.SOP_KEY, new Uint8Array(buf, 12));
    }).then(function (pdf) { pdfUrls[name] = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' })); return pdfUrls[name]; });
  }
  function showPdf(d) {
    var box = document.querySelector('#content .pdfview'); if (!box || !d.pdf) return;
    var small = window.matchMedia('(max-width: 900px)').matches, det = document.querySelector('#content details.pdftext');
    if (small) { box.innerHTML = '<p class="pdfhint">Dieses Dokument liegt als PDF vor. Bitte über „Original als PDF“ öffnen. Darunter steht eine einfache Textfassung.</p>'; if (det) det.open = true; return; }
    box.innerHTML = '<p class="pdfhint">PDF wird geladen …</p>';
    loadPdf(d.pdf).then(function (url) {
      if (!document.body.contains(box)) return;
      box.innerHTML = '<iframe class="pdfframe" title="' + esc(d.titel) + '" src="' + url + '#view=FitH"></iframe>';
    }).catch(function () { box.innerHTML = '<p class="pdfhint">Das PDF konnte nicht geladen werden. Bitte „Original als PDF“ verwenden.</p>'; if (det) det.open = true; });
  }

  // Anlagen-PDF: liegt verschlüsselt auf dem Server und wird erst im Browser entschlüsselt
  function openPdf(btn) {
    var name = btn.dataset.pdf, nice = btn.dataset.name.replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf';
    var msgEl = (btn.closest('.box, .annex, .toppdf') || btn.parentNode).querySelector('.pdfmsg');
    function say(t) { if (msgEl) msgEl.textContent = t; }
    if (!window.SOP_KEY) { window.open('pdf/' + name, '_blank'); return; }
    if (btn.disabled) return;
    btn.disabled = true;
    say('PDF wird geladen …');
    fetch('files/' + name + '.enc').then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(function (buf) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12) }, window.SOP_KEY, new Uint8Array(buf, 12));
    }).then(function (pdf) {
      // Der Knopf wird zum normalen Link auf das entschlüsselte PDF; falls der Browser das
      // automatische Öffnen blockiert, genügt ein zweiter Klick.
      var url = URL.createObjectURL(new File([pdf], nice, { type: 'application/pdf' }));
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.className = btn.className; a.title = nice;
      a.textContent = btn.dataset.label || 'PDF'; a.download = nice;
      btn.parentNode.replaceChild(a, btn);
      say('');
      a.click();
    }).catch(function () { btn.disabled = false; say('Das PDF konnte nicht geladen werden.'); });
  }

  function parseHash() {
    var h = location.hash.replace(/^#\/?/, ''), qs = '', i = h.indexOf('?');
    if (i >= 0) { qs = h.slice(i + 1); h = h.slice(0, i); }
    var p = {}; qs.split('&').forEach(function (kv) { if (!kv) return; var a = kv.split('='); p[a[0]] = decodeURIComponent((a[1] || '').replace(/\+/g, ' ')); });
    return { path: h.split('/').filter(Boolean), p: p };
  }
  function overviewHash() {
    var a = [];
    if (state.q) a.push('q=' + encodeURIComponent(state.q));
    if (state.fach) a.push('f=' + state.fach);
    if (state.status) a.push('s=' + state.status);
    return '#/' + (a.length ? '?' + a.join('&') : '');
  }
  var currentDoc = null;
  function route() {
    var r = parseHash();
    if (r.path[0] === 'd' && r.path[1]) {
      var key = r.path[1] + '|' + (r.p.q || '');
      if (currentDoc !== key) { renderDoc(r.path[1], r.p.q || ''); currentDoc = key; if (!r.path[2] && !r.p.q) window.scrollTo(0, 0); }
      if (r.path[2]) { var el = document.getElementById(r.path[2]); if (el) { el.scrollIntoView(); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }
      qInput.value = r.p.q || ''; qClear.hidden = !qInput.value;
    } else {
      currentDoc = null;
      state.q = r.p.q || ''; state.fach = FACH[r.p.f] ? r.p.f : ''; state.status = STATUS_LABEL[r.p.s] ? r.p.s : '';
      if (document.activeElement !== qInput) qInput.value = state.q;
      qClear.hidden = !qInput.value;
      renderOverview();
    }
  }

  var timer;
  qInput.addEventListener('input', function () {
    qClear.hidden = !qInput.value;
    clearTimeout(timer);
    timer = setTimeout(function () {
      state.q = qInput.value.trim();
      var h = overviewHash();
      if (parseHash().path[0] === 'd') location.hash = h; else { history.replaceState(null, '', h); currentDoc = null; renderOverview(); }
    }, 140);
  });
  document.getElementById('searchform').addEventListener('submit', function (e) { e.preventDefault(); state.q = qInput.value.trim(); location.hash = overviewHash(); });
  qClear.addEventListener('click', function () { qInput.value = ''; qClear.hidden = true; state.q = ''; location.hash = overviewHash(); qInput.focus(); });
  app.addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (c) { state[c.dataset.k] = c.dataset.v; history.replaceState(null, '', overviewHash()); renderOverview(); return; }
    if (e.target.id === 'printbtn') window.print();
    var pb = e.target.closest('[data-pdf]');
    if (pb) openPdf(pb);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== qInput && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); qInput.focus(); }
  });
  window.addEventListener('hashchange', route);
  document.getElementById('buildinfo').textContent = 'Stand der Sammlung: ' + D.stand + ' · ' + docs.length + ' Dokumente';
  route();
};
