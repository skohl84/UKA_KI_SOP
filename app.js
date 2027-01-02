/* SOP-Sammlung: Übersicht, Stichwortsuche, Dokumentansicht. Keine externen Abhängigkeiten. */
window.SOP_START = function () {
  'use strict';
  var D = window.SOP_DATA, docs = D.docs, FACH = D.fach;
  var app = document.getElementById('app'), qInput = document.getElementById('q'), qClear = document.getElementById('qclear');
  var state = { q: '', fach: '', status: '', alter: '' };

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
    if (d.seiten && d.seiten.length) { d.text = d.seiten.join(' '); d._pg = d.seiten.map(normKeep); }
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
  function bySlug(s) { return docs.filter(function (x) { return x.slug === s; })[0]; }
  var old5 = (new Date().getFullYear() - 5) + new Date().toISOString().slice(4, 10);
  // Aktualität: rev = Revisionsdatum überschritten, alt = Stand älter als 5 Jahre (ohne Revisionsdatum), unb = kein Datum
  function ageKey(d) {
    if (overdue(d)) return 'rev';
    if (d.revisionISO) return '';
    if (d.standISO) return d.standISO < old5 ? 'alt' : '';
    return d.anlage ? '' : 'unb';
  }
  var AGE_LABEL = { rev: 'Revision fällig', alt: 'Stand älter als 5 Jahre', unb: 'Stand unbekannt' };
  function abgeloest(d) { return !!(d.vergleich && d.vergleich.rolle === 'abgeloest'); }
  function docHref(slug, page, q) { return '#/d/' + slug + (page ? '/p' + page : '') + (q ? '?q=' + encodeURIComponent(q) : ''); }
  function overdue(d) { return d.revisionISO && d.revisionISO < today; }
  function pdfLabel(d) { return d.warnung && d.warnung.alarm ? 'PDF mit Fehlerhinweis' : 'Original als PDF'; }
  function badges(d) {
    var k = statusKey(d), h = '<span class="badge b-' + k + '">' + STATUS_LABEL[k] + '</span>';
    var a = ageKey(d); if (a) h += '<span class="badge b-' + a + '">' + AGE_LABEL[a] + '</span>';
    if (d.warnung) h = '<span class="badge b-abw">' + (d.warnung.alarm ? 'wahrscheinlicher Dosierungsfehler' : 'bitte prüfen') + '</span>' + h;
    if (abgeloest(d)) h = '<span class="badge b-abg">abgelöst</span>' + h;
    else if (d.vergleich && d.vergleich.rolle === 'teilweise') h += '<span class="badge b-teil">teilweise überholt</span>';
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
      if (d.vergleich && d.vergleich.rolle === 'teilweise') score *= 0.3;   // überholte Fassungen hinter die aktuelle
      if (ok) res.push({ d: d, score: score });
    });
    res.sort(function (a, b) { return (abgeloest(a.d) - abgeloest(b.d)) || b.score - a.score; });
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
  // Ausschnitt um die Stelle, an der die meisten Suchwörter nah beieinander stehen
  function excerpt(text, nk, ts, q) {
    var pos = [];
    ts.forEach(function (t, k) { var i = -1, n = 0; while ((i = nk.indexOf(t, i + 1)) >= 0 && n++ < 200) pos.push([i, k]); });
    if (!pos.length) return '';
    pos.sort(function (a, b) { return a[0] - b[0]; });
    var best = pos[0][0], bn = 0;
    pos.forEach(function (p, x) {
      var seen = {}, n = 0;
      for (var y = x; y < pos.length && pos[y][0] - p[0] < 140; y++) if (!seen[pos[y][1]]) { seen[pos[y][1]] = 1; n++; }
      if (n > bn) { bn = n; best = p[0]; }
    });
    var a = Math.max(0, best - 60), b = Math.min(text.length, best + 160);
    if (a > 0) { var sp = text.indexOf(' ', a); if (sp > 0 && sp < best) a = sp + 1; }
    return (a > 0 ? '… ' : '') + highlightPlain(text.slice(a, b), q) + (b < text.length ? ' …' : '');
  }
  function snippet(d, q) { return excerpt(d.text, normKeep(d.text), termsKeep(q), q); }

  // Fundstellen in PDF-Dokumenten: Seiten mit allen Suchwörtern, sonst Seiten mit einzelnen
  function pageHits(d, q) {
    var ts = termsKeep(q); if (!d._pg || !ts.length) return { list: [], all: true };
    function find(all) {
      var r = [];
      d._pg.forEach(function (t, i) {
        var n = ts.filter(function (x) { return t.indexOf(x) >= 0; }).length;
        if (all ? n === ts.length : n) r.push({ p: i + 1, n: n });
      });
      return r;
    }
    var l = find(true), all = l.length > 0; if (!all) l = find(false);
    var b = d.bevorzugt || [];
    l.forEach(function (x) { x.pref = b.length && x.p >= b[0] && x.p <= b[1] ? 1 : 0; });
    l.sort(function (x, y) { return y.pref - x.pref || (all ? 0 : y.n - x.n) || x.p - y.p; });
    return { list: l, all: all };
  }
  function chapter(d, p) {
    var h = '', u = '';
    (d.kapitel || []).forEach(function (k) { if (k[1] > p) return; if (k[2]) u = k[0]; else { h = k[0]; u = ''; } });
    if (/^(Slide|Page|PowerPoint)/.test(h)) h = '';
    return h + (u ? (h ? ' › ' : '') + u : '');
  }
  function hitsHtml(d, q, max) {
    var r = pageHits(d, q), ts = termsKeep(q);
    function li(x) {
      var c = chapter(d, x.p);
      return '<li><a href="' + docHref(d.slug, x.p, q) + '"><b>S. ' + x.p + '</b>' + (c ? ' ' + esc(c) : '') + '</a><span>' + excerpt(d.seiten[x.p - 1], d._pg[x.p - 1], ts, q) + '</span></li>';
    }
    if (!r.list.length) return '';
    var rest = r.list.slice(max);
    return (r.all ? '' : '<p class="hitnote">Keine Seite enthält alle Suchwörter. Seiten mit einzelnen Wörtern:</p>') +
      '<ul class="hits">' + r.list.slice(0, max).map(li).join('') + '</ul>' +
      (rest.length ? '<details class="morehits"><summary>' + rest.length + (rest.length === 1 ? ' weitere Seite' : ' weitere Seiten') + '</summary><ul class="hits">' + rest.map(li).join('') + '</ul></details>' : '');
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
      '<div class="meta">' + m.join('') + '</div>' + (q ? '<div class="snip">' + ((d._pg && d._pg.length > 1 && hitsHtml(d, q, 3)) || snippet(d, q)) + '</div>' : '') + kidsLine(d, q) + '</li>';
  }

  function hasParent(d) { return d.anlage && related(d).length > 0; }
  function inList(d) { return !hasParent(d) && !abgeloest(d); }
  function kidsLine(d, q) {
    if (d.anlage) { var p = related(d)[0]; return (q && p) ? '<div class="kids">Gehört zu: <a href="#/d/' + p.slug + '">' + esc(p.nr + ' ' + p.titel) + '</a></div>' : ''; }
    var olds = docs.filter(function (x) { return abgeloest(x) && x.vergleich.durch === d.slug; });
    var o = olds.length ? '<div class="kids">Abgelöste Fassung: ' + olds.map(function (x) { return '<a href="#/d/' + x.slug + '">' + esc(x.titel) + (x.stand ? ' (' + esc(x.stand) + ')' : '') + '</a>'; }).join(' · ') + '</div>' : '';
    var kids = related(d); if (!kids.length) return o;
    return o + '<div class="kids">Anlagen/Anhänge: ' + kids.map(function (x) {
      var m = /(Anlage|Anhang)\s*\d+/.exec(x.titel), rest = x.titel.replace(d.titel, '').replace(/(Anlage|Anhang)\s*\d+\s*:?/, '').replace(/^[\s-]+|[\s-]+$/g, '');
      return '<a href="#/d/' + x.slug + '">' + esc((m ? m[0] : 'Anlage') + (rest ? ' ' + rest : '')) + '</a>';
    }).join(' · ') + '</div>';
  }
  function chip(label, key, val, n) {
    return '<button class="chip" type="button" data-k="' + key + '" data-v="' + val + '" aria-pressed="' + (state[key] === val) + '">' + esc(label) +
      (n != null ? '<span class="n">' + n + '</span>' : '') + '</button>';
  }

  var ART = { W: 'wahrscheinlicher Fehler', B: 'Fehler belegt', F: 'unklar', V: 'möglicherweise veraltet', L: 'Angabe fehlt', U: 'vorläufig' };
  function warnTab(d) {
    return '<table><thead><tr><th>Nr.</th><th>In diesem Dokument</th><th>Hinweis</th><th>Prüfung</th></tr></thead><tbody>' + d.warnung.punkte.map(function (x, i) {
      return '<tr class="a-' + x[3] + (x[4] === 'verworfen' || x[4] === 'korrigiert' ? ' zu' : '') + '"><td>' + (i + 1) + '</td><td>' + esc(x[0]) + '</td><td><b class="art">' + ART[x[3]] + '</b> ' + esc(x[1]) + ' <i>(' + esc(x[2]) + ')</i></td><td>' + esc(x[4]) + (x[5] ? '<br><small>' + esc(x[5]) + '</small>' : '') + rueckHtml(x[10]) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }
  function warnHtml(d) {
    var vor = d.warnung.punkte.some(function (x) { return x[3] === 'U'; });
    var al = d.warnung.alarm;
    return (al ? '<div class="alarm" role="alert"><strong>' + esc(al[0]) + '</strong><ul>' + al[1].map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul><p>' + esc(al[2]) + ' <a href="' + docHref(d.slug, 5) + '">Seite 5 öffnen</a></p></div>' : '') + '<div class="abw" role="note"><strong>Achtung: möglicher Fehler oder veraltete Information</strong><p>Der Text des Dokuments ist unverändert. Die Punkte unten vor der Anwendung prüfen und im Zweifel den Hintergrund fragen.' + (d.warnung.gilt ? ' <b>' + esc(d.warnung.gilt) + '</b>' : '') + '</p>' + warnTab(d) +
      '<small>' + (d.warnung.punkte.some(function (x) { return x[3] === 'B'; }) ? '„Fehler belegt“ = durch eine weitere Quelle gestützt, über die Korrektur entscheidet der Fachbereich. ' : '') + (vor ? '„Vorläufig“ = die Leitlinie wurde noch nicht im Original gelesen. ' : '') + 'Abgleich vom ' + esc(D.warnungStand) + ' (KI-gestützt), fachlich noch nicht bestätigt und nicht abschließend. <a href="#/pruefung/' + d.fach[0] + '/' + d.warnung.punkte[0][6] + '">Rückmeldung geben</a> · <a href="#/pruefliste">Alle offenen Punkte</a></small></div>';
  }
  function warnDocs() { return docs.filter(function (d) { return d.warnung; }); }
  function renderPruefliste() {
    document.title = 'Prüfliste · SOP-Sammlung';
    var w = warnDocs().sort(function (a, b) { return a.titel.localeCompare(b.titel, 'de'); }), n = 0, o = 0;
    w.forEach(function (d) { d.warnung.punkte.forEach(function (x) { n++; if (x[4] === 'offen') o++; }); });
    app.innerHTML = '<p><a href="#/">← Übersicht</a></p><div class="intro"><h1>Prüfliste</h1><span class="count">' + o + ' von ' + n + ' Punkten offen, ' + w.length + ' Dokumente</span></div>' +
      '<p>Mögliche Fehler und veraltete Angaben aus dem KI-gestützten Abgleich vom ' + esc(D.warnungStand) + '. Jeder Punkt wird einzeln fachlich geprüft. Runde 1 enthält nur klare Widersprüche; Angaben innerhalb der Leitlinienspanne und fehlende Angaben sind zurückgestellt.</p><p><a class="pbtn" href="#/pruefung">Zu den Prüfseiten der Fachabteilungen</a></p>' +
      w.map(function (d) { return '<section class="abw pl"><h2><a href="#/d/' + d.slug + '">' + (d.nr ? esc(d.nr) + ' ' : '') + esc(d.titel) + '</a></h2>' + warnTab(d) + '</section>'; }).join('');
  }

  /* Prüfseiten je Fachabteilung: Antworten bleiben im Browser, Versand als vorbereitete E-Mail */
  var RK = 'sop_rueck_v1', rueck = { name: '', a: {}, sent: {} };
  try { var _r = JSON.parse(localStorage.getItem(RK) || 'null'); if (_r && _r.a) rueck = { name: _r.name || '', a: _r.a, sent: _r.sent || {}, e: _r.e || {} }; } catch (e) { /* ohne Speicher weiter */ }
  function saveRueck() { try { localStorage.setItem(RK, JSON.stringify(rueck)); } catch (e) { /* ohne Speicher weiter */ } }
  function rueckHtml(l) {
    return (l || []).map(function (r) { return '<br><small>Rückmeldung ' + esc(r.name) + ', ' + esc(r.datum) + ': <b>' + esc(r.antwort || 'nur Kommentar') + '</b>' + (r.kommentar ? '. ' + esc(r.kommentar) : '') + '</small>'; }).join('');
  }
  function pGruppen(f) { /* gleiche Frage in mehreren Dokumenten = eine Karte */
    var g = [], idx = {};
    warnDocs().sort(function (a, b) { return a.titel.localeCompare(b.titel, 'de'); }).forEach(function (d) {
      d.warnung.punkte.forEach(function (x) {
        if (x[4] === 'verworfen' || x[4] === 'korrigiert') return;
        if (!idx[x[7]]) { idx[x[7]] = { id: x[6], frage: x[7], ant: x[8], p: [] }; g.push(idx[x[7]]); }
        idx[x[7]].p.push([d, x]);
      });
    });
    return g.filter(function (x) { return x.p.some(function (y) { return y[0].fach.indexOf(f) >= 0; }); });
  }
  function pDone(g) { var a = rueck.a[g.id]; return !!(a && (a.n || a.k)); }
  function dName(d) { return (d.nr ? d.nr + ' ' : '') + d.titel; }
  function renderPruefung() {
    document.title = 'Prüfseiten · SOP-Sammlung';
    app.innerHTML = '<p><a href="#/">← Übersicht</a></p><div class="intro"><h1>Prüfseiten der Fachabteilungen</h1></div>' +
      '<p>Hier stehen Stellen, an denen unsere Dokumente einer Leitlinie, einer Fachinformation oder einem anderen Dokument der Klinik klar widersprechen. Bitte die eigene Abteilung öffnen und die Fragen per Klick beantworten.</p><div class="pfach">' +
      Object.keys(FACH).map(function (f) {
        var g = pGruppen(f), n = g.filter(pDone).length;
        return g.length ? '<a href="#/pruefung/' + f + '"><b>' + esc(FACH[f]) + '</b><span>' + g.length + (g.length === 1 ? ' Frage' : ' Fragen') + (n ? ', ' + n + ' beantwortet' : '') + '</span></a>' : '<div><b>' + esc(FACH[f]) + '</b><span>keine Fragen in Runde 1</span></div>';
      }).join('') + '</div><p class="nfnote">KI-gestützter Abgleich vom ' + esc(D.warnungStand) + '. Angaben innerhalb der Leitlinienspanne, fehlende Angaben und Kleinigkeiten sind für eine spätere Runde zurückgestellt.</p>';
  }
  function pKarte(g, i) {
    var a = rueck.a[g.id] || {}, gleich = {};
    return '<section class="pk' + (pDone(g) ? ' ok' : '') + '" id="p-' + g.id + '"><h2><span>' + (i + 1) + '</span> ' + esc(g.frage) + '</h2>' +
      g.p.map(function (y) {
        var d = y[0], x = y[1], z = x[9], hin = x[1] + '|' + x[2], b = !gleich[hin]; gleich[hin] = 1;
        return '<div class="pd"><p class="pq"><a href="' + docHref(d.slug, z && d.nurPdf ? z.s : 0) + '">' + esc(dName(d)) + '</a>' + (z && z.s ? ', S. ' + z.s : '') + '</p>' +
          '<div class="pv"><div><h3>Bei uns steht</h3><p>' + esc(x[0]) + '</p>' + (z ? '<blockquote><b>Wortlaut</b>' + z.t.map(esc).join('<br>') + '</blockquote>' : '') + '</div>' +
          (b ? '<div class="pl2"><h3>' + (x[3] === 'W' ? 'Wahrscheinlicher Fehler' : x[3] === 'B' ? 'Fehler belegt' : 'Leitlinie oder Quelle') + '</h3><p>' + esc(x[1]) + '</p><small>' + x[11].map(function (q) { return q[1] ? '<a href="' + esc(q[1]) + '"' + (q[1][0] === '#' ? '' : ' target="_blank" rel="noopener"') + '>' + esc(q[0]) + '</a>' : esc(q[0]); }).join('; ') + '</small></div>' : '<div class="pl2"><p>Wie oben.</p></div>') + '</div>' + ((x[10] || []).length ? '<div class="pr">Schon eingegangen:' + rueckHtml(x[10]) + '</div>' : '') + '</div>';
      }).join('') +
      '<div class="pa" role="group" aria-label="' + esc(g.frage) + '">' + g.ant.map(function (t) { return '<button type="button" data-id="' + g.id + '" data-t="' + esc(t) + '" aria-pressed="' + (a.n === t) + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<label class="pc">Kommentar (freiwillig)<textarea rows="2" maxlength="600" data-id="' + g.id + '">' + esc(a.k || '') + '</textarea></label></section>';
  }
  function pText(f, gs) {
    var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
    var L = ['SOP-RUECKMELDUNG 1', 'Abteilung: ' + f, 'Name: ' + rueck.name, 'Datum: ' + z(d.getDate()) + '.' + z(d.getMonth() + 1) + '.' + d.getFullYear(), ''];
    gs.filter(pDone).forEach(function (g) {
      var a = rueck.a[g.id];
      L.push('[' + g.p.map(function (y) { return y[1][6]; }).join('+') + '] ' + g.frage, 'Antwort: ' + (a.n || '-'));
      if (a.k) L.push('Kommentar: ' + a.k.replace(/\s+/g, ' ').trim());
      L.push('');
    });
    return L.concat('ENDE').join('\r\n');
  }
  function renderPruefFach(f, ziel) {
    var gs = pGruppen(f);
    document.title = 'Prüfseite ' + FACH[f] + ' · SOP-Sammlung';
    app.innerHTML = '<p><a href="#/pruefung">← Alle Prüfseiten</a></p><div class="intro"><h1>Prüfseite ' + esc(FACH[f]) + '</h1><span class="count" id="pz"></span></div>' +
      '<form id="pn" class="pn"></form>' + (gs.length ? gs.map(pKarte).join('') : '<p>Für diese Abteilung gibt es in Runde 1 keine Fragen.</p>') +
      (gs.length ? '<section class="ps"><h2>Rückmeldung absenden</h2><p>Der Knopf öffnet eine fertige E-Mail an ' + esc(D.rueckMail) + '. Sie müssen sie nur noch abschicken. Teilantworten sind möglich. Bitte keine Patientendaten eintragen.</p><button type="button" id="psend" class="pbtn">E-Mail öffnen</button> <button type="button" id="pcopy" class="pbtn2">Text kopieren</button><p id="pmsg" role="status"></p></section>' : '');
    function nameBox(edit) {
      var el = document.getElementById('pn');
      el.innerHTML = rueck.name && !edit ? '<span>Rückmeldung von <b>' + esc(rueck.name) + '</b></span> <button type="button" class="pbtn2" id="pnew">Ändern</button>'
        : '<label for="pname">Bitte einmal Ihren Nachnamen eingeben. Danach können Sie antworten.</label><div><input id="pname" autocomplete="family-name" maxlength="60" value="' + esc(rueck.name) + '"><button class="pbtn">Speichern</button></div><p id="pnerr" role="alert"></p>';
      var nw = document.getElementById('pnew'); if (nw) nw.onclick = function () { nameBox(true); document.getElementById('pname').focus(); };
      stand();
    }
    function stand() {
      var n = gs.filter(pDone).length; document.getElementById('pz').textContent = n + ' von ' + gs.length + ' beantwortet';
      app.querySelectorAll('.pa button,.pc textarea').forEach(function (b) { b.disabled = !rueck.name; });
      ['psend', 'pcopy'].forEach(function (i) { var b = document.getElementById(i); if (b) b.disabled = !rueck.name || !n; });
      if (rueck.sent[f] && document.getElementById('pmsg') && !document.getElementById('pmsg').textContent) document.getElementById('pmsg').textContent = 'Zuletzt vorbereitet am ' + rueck.sent[f] + '.';
    }
    function set(id, k, v) { var a = rueck.a[id] || (rueck.a[id] = {}); a[k] = v; if (!a.n && !a.k) delete rueck.a[id]; saveRueck(); document.getElementById('p-' + id).classList.toggle('ok', !!rueck.a[id]); stand(); }
    function copy(t) {
      function alt() { var x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = '0'; document.body.appendChild(x); x.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } x.remove(); return ok; }
      return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t).then(function () { return true; }, alt) : Promise.resolve(alt());
    }
    function msg(t) { document.getElementById('pmsg').textContent = t; }
    document.getElementById('pn').onsubmit = function (e) {
      e.preventDefault(); var inp = document.getElementById('pname'), v = inp.value.replace(/\s+/g, ' ').trim();
      if (!/[A-Za-zÀ-ž]{2}/.test(v)) { document.getElementById('pnerr').textContent = 'Bitte den Nachnamen eingeben.'; inp.focus(); return; }
      rueck.name = v; saveRueck(); nameBox();
    };
    app.querySelectorAll('.pa button').forEach(function (b) { b.onclick = function () {
      var an = b.getAttribute('aria-pressed') !== 'true';
      b.parentNode.querySelectorAll('button').forEach(function (o) { o.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', String(an));
      set(b.dataset.id, 'n', an ? b.dataset.t : '');
      if (an && /^(Ander|Ja, aber|Ja, µg\/kg\/h, aber)|im Kommentar/.test(b.dataset.t)) app.querySelector('textarea[data-id="' + b.dataset.id + '"]').focus();
    }; });
    app.querySelectorAll('.pc textarea').forEach(function (t) { t.oninput = function () { set(t.dataset.id, 'k', t.value.trim()); }; });
    if (gs.length) {
      document.getElementById('pcopy').onclick = function () { copy(pText(f, gs)).then(function (ok) { msg(ok ? 'Kopiert. Bitte in eine E-Mail an ' + D.rueckMail + ' einfügen.' : 'Kopieren ist hier nicht möglich.'); }); };
      document.getElementById('psend').onclick = function () {
        var t = pText(f, gs), kopf = 'mailto:' + D.rueckMail + '?subject=' + encodeURIComponent('SOP-Rückmeldung ' + FACH[f] + ', ' + rueck.name) + '&body=', u = kopf + encodeURIComponent(t);
        rueck.sent[f] = new Date().toLocaleDateString('de-DE'); saveRueck();
        if (u.length <= 1900) { msg('E-Mail ist vorbereitet. Bitte dort auf Senden klicken.'); location.href = u; return; }
        copy(t).then(function (ok) {
          if (!ok) { msg('Die Rückmeldung ist zu lang für eine automatische E-Mail und Kopieren ist hier nicht möglich. Bitte in kleineren Teilen senden.'); return; }
          msg('Der Text ist kopiert, weil er für eine automatische E-Mail zu lang ist. Bitte in der geöffneten E-Mail mit Strg+V einfügen und senden.');
          location.href = kopf + encodeURIComponent('Bitte hier den kopierten Text einfügen (Strg+V):\r\n\r\n');
        });
      };
    }
    app.querySelectorAll('.pk a[href^="#"]').forEach(function (l) { l.addEventListener('click', function () { try { history.replaceState(null, '', '#/pruefung/' + f + '/' + l.closest('.pk').id.slice(2)); } catch (e) { /* egal */ } }); });
    nameBox();
    var el = null; if (ziel) gs.forEach(function (g) { if (g.p.some(function (y) { return y[1][6] === ziel; })) el = document.getElementById('p-' + g.id); });
    if (el && rueck.name) el.scrollIntoView(); else window.scrollTo(0, 0);
  }

  /* KI-Espressi: Kurzfassungen der AWMF-Leitlinien, getrennt von den SOPs, mit Rückmeldung zur ärztlichen Prüfung */
  var ESP = (D.espresso && D.espresso.liste) || [], TASSE = '<svg class="tasse" viewBox="0 0 64 56" aria-hidden="true"><g fill="none" stroke="#00549f" stroke-width="2.6" stroke-linecap="round"><path d="M23 14c-4-4 4-6 0-11M33 14c-4-4 4-6 0-11" stroke="#8a5a34"/><path d="M46 25h4a7 7 0 0 1 0 14h-6"/></g><path d="M10 20h36v12a14 14 0 0 1-14 14h-8a14 14 0 0 1-14-14z" fill="#00549f"/><path d="M13.5 22.5h29v4h-29z" fill="#8a5a34"/><rect x="4" y="49" width="48" height="4" rx="2" fill="#00549f"/></svg>';
  var EURT = ['Stimmt so', 'Fehler gefunden', 'Etwas fehlt', 'Unklar formuliert'];
  ESP.forEach(function (e) { e._t = norm(e.titel + ' ' + e.nr); e._x = norm(e.html.replace(/<[^>]+>/g, ' ') + ' ' + e.name + ' Espresso'); });
  if (!rueck.e) rueck.e = {};
  function eDone(e) { var a = rueck.e[e.nr]; return !!(a && a.n); }
  function eStatus(e) { return e.frei ? '<span class="badge b-frei">geprüft: ' + esc(e.frei) + '</span>' : '<span class="badge b-entw">KI-erstellt, nicht ärztlich geprüft</span>'; }
  function eItem(e) {
    return '<li class="item esp"><div>' + TASSE + '<a class="t" href="#/espresso/' + e.nr + '">' + esc(e.titel) + '</a></div><div class="badges">' + eStatus(e) + '</div><div class="meta"><span>' + esc(e.daten.split(/ (?:Federf|Herausgeber|Träger)/)[0]) + '</span>' +
      (e.rueck.length ? '<span>' + e.rueck.length + (e.rueck.length === 1 ? ' Rückmeldung' : ' Rückmeldungen') + '</span>' : '') + (eDone(e) ? '<span><b>von Ihnen geprüft</b></span>' : '') + '</div></li>';
  }
  function eSuche(q) {
    var ts = terms(q); if (!ts.length) return [];
    return ESP.map(function (e) { var s = 0, ok = ts.every(function (t) { var a = e._t.indexOf(t) >= 0, b = e._x.indexOf(t) >= 0; s += (a ? 10 : 0) + (b ? 1 : 0); return a || b; }); return { e: e, s: ok ? s : 0 }; })
      .filter(function (x) { return x.s; }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.e; });
  }
  function eTreffer(q) {
    var l = eSuche(q); if (!l.length) return '';
    var li = l.map(eItem);
    return '<section class="group espgroup"><h2>KI-Espresso: Kurzfassungen<small>' + l.length + ' Treffer</small></h2><ul class="list">' + li.slice(0, 3).join('') + '</ul>' + (li.length > 3 ? '<details class="morehits"><summary>' + (li.length - 3) + ' weitere</summary><ul class="list">' + li.slice(3).join('') + '</ul></details>' : '') + '</section>';
  }
  function eStart() {
    return ESP.length ? '<section class="espstart">' + TASSE + '<div><h2><a href="#/espresso">KI-Espresso</a></h2><p>' + ESP.filter(function (e) { return !e.info; }).length + ' AWMF-Leitlinien als Kurzfassung und Kurzinformationen für die Praxis, je 2 Seiten. Neu: ' + ESP.filter(function (e) { return e.info; }).map(function (e) { return '<a href="#/espresso/' + e.nr + '">' + esc(e.titel) + '</a>'; }).join(', ') + ' Von KI erstellt, <b>ärztliche Prüfung läuft</b>.</p></div><a class="pbtn" href="#/espresso">Lesen und prüfen</a></section>' : '';
  }
  function eZuSop(slug) {
    var l = ESP.filter(function (e) { return e.sops.indexOf(slug) >= 0; });
    return l.length ? '<div class="annex espbox"><strong>KI-Espresso zum Thema</strong><ul class="rel">' + l.map(function (e) { return '<li>' + TASSE + '<a href="#/espresso/' + e.nr + '">' + esc(e.titel) + '</a></li>'; }).join('') + '</ul><small>Kurzfassung der AWMF-Leitlinie, kein hausinternes Dokument.</small></div>' : '';
  }
  function renderEspressi() {
    document.title = 'KI-Espresso · SOP-Sammlung';
    app.innerHTML = '<p><a href="#/">← Übersicht</a></p><div class="intro"><h1>' + TASSE + ' KI-Espresso</h1><span class="count">' + ESP.filter(eDone).length + ' von ' + ESP.length + ' von Ihnen geprüft</span></div>' +
      '<p class="warn entw"><strong>Von KI erstellt, noch nicht ärztlich geprüft.</strong> Nicht als Grundlage für Dosierungen verwenden. Verbindlich ist die Originalleitlinie.</p>' +
      '<p>Bitte prüfen: eigenen Fachbereich wählen, Kurzfassung lesen, unten auf der Seite per Klick bewerten.</p><nav class="filters" aria-label="Fachbereiche">' +
      Object.keys(FACH).map(function (f) { var n = ESP.filter(function (e) { return e.fach === f; }).length; return n ? '<a class="chip" href="#/espresso/f-' + f + '">' + esc(FACH[f]) + '<span class="n">' + n + '</span></a>' : ''; }).join('') + '</nav>' +
      Object.keys(FACH).map(function (f) {
        var l = ESP.filter(function (e) { return e.fach === f; }).sort(function (a, b) { return a.titel.localeCompare(b.titel, 'de'); });
        return l.length ? '<section class="group" id="f-' + f + '"><h2>' + esc(FACH[f]) + '<small>' + l.length + '</small></h2><ul class="list">' + l.map(eItem).join('') + '</ul></section>' : '';
      }).join('');
  }
  function renderEspresso(nr) {
    var e = ESP.filter(function (x) { return x.nr === nr; })[0]; if (!e) { renderEspressi(); return; }
    var a = rueck.e[nr] || {}, l = ESP.filter(function (x) { return x.fach === e.fach; }).sort(function (x, y) { return x.titel.localeCompare(y.titel, 'de'); }), nx = l[(l.indexOf(e) + 1) % l.length];
    document.title = e.titel + ' · KI-Espresso';
    app.innerHTML = '<p><a href="#/espresso">← Alle KI-Espressi</a></p><div class="doc"><article class="paper"><header><div class="kicker">' + (e.info ? 'KI-Espresso · Kurzinformation · ' : 'KI-Espresso AWMF · ') + esc(FACH[e.fach]) + '</div>' + TASSE + '<h1>' + esc(e.titel) + '</h1><p class="docline">' + eStatus(e) + '<span>' + esc(e.daten) + '</span></p>' +
      (e.frei ? '' : e.info ? '<p class="warn entw"><strong>Von KI erstellt, noch nicht ärztlich und nicht juristisch geprüft.</strong> Keine Rechtsberatung. Im Zweifel Oberärztin oder Oberarzt und Rechtsabteilung fragen.</p>' : '<p class="warn entw"><strong>Von KI erstellt, noch nicht ärztlich geprüft.</strong> Nicht als Grundlage für Dosierungen verwenden. Verbindlich ist die Originalleitlinie.</p>') + '</header><div class="content espresso" id="content">' + e.html + '</div></article><aside class="side"><div class="box"><h2>Quelle</h2>' + (e.info ? '<p>Die Nummern in Klammern verweisen auf die Quellen am Ende des Textes.</p>' : '<p><a href="' + esc(e.link) + '" target="_blank" rel="noopener">Originalleitlinie öffnen</a></p><p>Graue Seitenzahlen verweisen auf die Originalleitlinie.</p>') + '<p class="srcbtns"><button class="btn pdf" type="button" data-pdf="' + esc(e.pdf) + '" data-name="' + esc(e.name) + '" data-label="Espresso als PDF">Espresso als PDF</button><a class="btn" href="#ebew" id="ezu">Zur Bewertung</a></p><p class="pdfmsg" role="status"></p></div>' +
      (e.sops.length ? '<div class="box"><h2>Unsere Dokumente zum Thema</h2><ul class="toc">' + e.sops.map(function (s) { return '<li><a href="#/d/' + s + '">' + esc(dName(bySlug(s))) + '</a></li>'; }).join('') + '</ul></div>' : '') + '</aside></div>' +
      '<section class="pk ebew" id="ebew"><h2>Stimmt diese Kurzfassung?</h2>' + (e.rueck.length ? '<div class="pr">Schon eingegangen:' + rueckHtml(e.rueck) + '</div>' : '') + '<label class="pc" for="ename">Ihr Nachname</label><input id="ename" class="ename" autocomplete="family-name" maxlength="60" value="' + esc(rueck.name) + '">' +
      '<div class="pa" role="group" aria-label="Bewertung">' + EURT.map(function (t) { return '<button type="button" data-t="' + t + '" aria-pressed="' + (a.n === t) + '">' + t + '</button>'; }).join('') + '</div>' +
      '<label class="pc">Was soll geändert werden? Bitte Abschnitt nennen, wenn möglich mit Quelle.<textarea id="ek" rows="3" maxlength="1200">' + esc(a.k || '') + '</textarea></label><p>Der Knopf öffnet eine fertige E-Mail an ' + esc(D.rueckMail) + '. Bitte keine Patientendaten eintragen.</p>' +
      '<button type="button" class="pbtn" id="esend">E-Mail öffnen</button> <button type="button" class="pbtn2" id="ecopy">Text kopieren</button> ' + (nx !== e ? '<a class="pbtn2" href="#/espresso/' + nx.nr + '">Nächster: ' + esc(nx.titel) + '</a>' : '') + '<p id="emsg" role="status"></p></section>';
    var $ = function (i) { return document.getElementById(i); };
    function save() { rueck.name = $('ename').value.replace(/\s+/g, ' ').trim(); if (a.n || a.k) rueck.e[nr] = a; else delete rueck.e[nr]; saveRueck(); }
    function text() { return ['ESPRESSO-RUECKMELDUNG 1', 'Nummer: ' + nr, 'Titel: ' + e.titel, 'Stand: ' + e.stand, 'Name: ' + rueck.name, 'Datum: ' + new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }), 'Bewertung: ' + a.n, 'Kommentar: ' + ((a.k || '').replace(/\s+/g, ' ').trim() || '-'), 'ENDE'].join('\r\n'); }
    function ok() {
      save(); var m = !/[A-Za-zÀ-ž]{2}/.test(rueck.name) ? ['Bitte den Nachnamen eingeben.', 'ename'] : !a.n ? ['Bitte eine Bewertung anklicken.'] : a.n !== EURT[0] && !(a.k || '').trim() ? ['Bitte kurz schreiben, was geändert werden soll.', 'ek'] : null;
      if (m) { $('emsg').textContent = m[0]; if (m[1]) $(m[1]).focus(); } return !m;
    }
    function copy(t) { function alt() { var x = document.createElement('textarea'); x.value = t; x.style.position = 'fixed'; x.style.opacity = '0'; document.body.appendChild(x); x.select(); var r = false; try { r = document.execCommand('copy'); } catch (z) { r = false; } x.remove(); return r; }
      return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t).then(function () { return true; }, alt) : Promise.resolve(alt()); }
    app.querySelectorAll('.ebew .pa button').forEach(function (b) { b.onclick = function () {
      a.n = a.n === b.dataset.t ? '' : b.dataset.t; app.querySelectorAll('.ebew .pa button').forEach(function (o) { o.setAttribute('aria-pressed', String(o.dataset.t === a.n)); }); save(); $('emsg').textContent = ''; if (a.n && a.n !== EURT[0]) $('ek').focus();
    }; });
    $('ek').oninput = function () { a.k = this.value; save(); }; $('ename').oninput = save;
    $('ezu').onclick = function (ev) { ev.preventDefault(); $('ebew').scrollIntoView(); };
    $('ecopy').onclick = function () { if (ok()) copy(text()).then(function (r) { $('emsg').textContent = r ? 'Kopiert. Bitte in eine E-Mail an ' + D.rueckMail + ' einfügen.' : 'Kopieren ist hier nicht möglich.'; }); };
    $('esend').onclick = function () {
      if (!ok()) return; var t = text(), kopf = 'mailto:' + D.rueckMail + '?subject=' + encodeURIComponent('KI-Espresso ' + nr + ': ' + a.n + ', ' + rueck.name) + '&body=', u = kopf + encodeURIComponent(t);
      if (u.length <= 1900) { $('emsg').textContent = 'E-Mail ist vorbereitet. Bitte dort auf Senden klicken.'; location.href = u; return; }
      copy(t).then(function (r) { if (!r) { $('emsg').textContent = 'Der Text ist zu lang für eine automatische E-Mail. Bitte kürzen.'; return; } $('emsg').textContent = 'Der Text ist kopiert, weil er zu lang ist. Bitte in der geöffneten E-Mail mit Strg+V einfügen und senden.'; location.href = kopf + encodeURIComponent('Bitte hier den kopierten Text einfügen (Strg+V):\r\n\r\n'); });
    };
  }

  function notfallHtml() {
    if (!D.notfall) return '';
    return '<section class="notfall" aria-labelledby="nf"><h2 id="nf">Notfälle im Dienst</h2><div class="nfgrid">' + D.notfall.map(function (g) {
      return '<div class="nf"><h3>' + esc(g[0]) + '</h3><ul>' + g[1].map(function (l) {
        var d = bySlug(l[0]), a = ageKey(d), jahr = (d.gueltigAb || d.stand || '').match(/\d{4}/), n = a === 'rev' ? 'Revision fällig' : '';
        return '<li><a href="' + docHref(l[0], l[2]) + '">' + esc(l[1]) + (l[2] ? ', S. ' + l[2] : '') + '</a> <small' + (a ? ' class="old"' : '') + '>' + (jahr ? jahr[0] : 'ohne Datum') + (n ? ', ' + n : '') + '</small>' + (d.warnung ? ' <b class="nfw">bitte prüfen</b>' : '') + '</li>';
      }).join('') + '</ul></div>';
    }).join('') + '</div><p class="nfnote">Jahreszahl = Stand des Dokuments; rot = älter als 5 Jahre, ohne Datum oder Revision fällig. „Bitte prüfen“ = rote Box im Dokument beachten. Der Block ersetzt keine Notfallalarmierung. <a href="#/pruefung">Prüfseiten der Fachabteilungen</a> · <a href="#/pruefliste">Prüfliste: mögliche Fehler und veraltete Angaben</a></p></section>';
  }

  function renderOverview() {
    document.title = 'SOP-Sammlung · Klinik für Kinder- und Jugendmedizin';
    var res = search(state.q), pool = res ? res.map(function (r) { return r.d; }) : docs.filter(inList);
    var nAnnex = docs.filter(hasParent).length, nOld = docs.filter(abgeloest).length;
    var filtered = pool.filter(function (d) {
      return (!state.fach || d.fach.indexOf(state.fach) >= 0) && (!state.status || statusKey(d) === state.status) && (!state.alter || ageKey(d) === state.alter);
    });
    var h = '<div class="intro"><h1>' + (res ? 'Suchergebnisse für „' + esc(state.q) + '“' : 'Übersicht nach Fachbereichen') + '</h1>' +
      '<span class="count">' + (res ? filtered.length + ' Treffer in ' + docs.length + ' Dokumenten' : filtered.length + ' von ' + pool.length + ' Dokumenten' + (nAnnex ? ' · ' + nAnnex + ' Anlagen/Anhänge beim jeweiligen Hauptdokument' : '') + (nOld ? ' · ' + nOld + ' abgelöste Fassungen beim führenden Dokument' : '')) + '</span></div>';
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
    h += '</div><div class="filters"><span class="lbl">Aktualität</span>' + chip('Alle', 'alter', '', null);
    ['rev', 'alt', 'unb'].forEach(function (s) {
      h += chip(AGE_LABEL[s], 'alter', s, pool.filter(function (d) { return ageKey(d) === s; }).length);
    });
    h += '</div>';
    if (!res && !state.fach && !state.status && !state.alter) h = notfallHtml() + eStart() + h;
    if (!filtered.length) {
      h += '<div class="empty">Kein Dokument gefunden. Bitte Suchbegriff oder Filter ändern.</div>' + (res ? eTreffer(state.q) : '');
    } else if (res) {
      h += '<ul class="list">' + filtered.map(function (d) { return itemHtml(d, state.q); }).join('') + '</ul>' + eTreffer(state.q);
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
        '<dt><span class="badge b-rev">Revision fällig</span></dt><dd>Das im Quelldokument genannte Revisionsdatum ist überschritten.</dd>' +
        '<dt><span class="badge b-alt">Stand älter als 5 Jahre</span></dt><dd>Das Dokument nennt kein Revisionsdatum und wurde seit mehr als 5 Jahren nicht aktualisiert.</dd>' +
        '<dt><span class="badge b-teil">teilweise überholt</span></dt><dd>Zu einem Teil des Inhalts gibt es in dieser Sammlung neuere Angaben. Redaktioneller Hinweis, fachlich noch nicht bestätigt.</dd></dl>';
    }
    app.innerHTML = h;
  }

  function people(list) { return list.map(function (p) { return esc(p.replace(/\s+\d{2}:\d{2}:\d{2}$/, '')); }).join('<br>'); }

  function renderDoc(slug, q, page) {
    var d = docs.filter(function (x) { return x.slug === slug; })[0];
    if (!d) { app.innerHTML = '<div class="empty">Dokument nicht gefunden. <a href="#/">Zur Übersicht</a></div>'; return; }
    document.title = (d.nr ? d.nr + ' ' : '') + d.titel + ' · SOP-Sammlung';
    var k = statusKey(d), h = '<a class="back" href="#/' + (q ? '?q=' + encodeURIComponent(q) : '') + '">← ' + (q ? 'Zurück zu den Suchergebnissen' : 'Zur Übersicht') + '</a><div class="doc"><article class="paper"><header>';
    h += '<div class="kicker">' + esc(d.typ) + (d.nr ? ' · ' + esc(d.nr) : '') + ' · ' + d.fach.map(function (f) { return esc(FACH[f]); }).join(' / ') + '</div>';
    h += '<h1>' + esc(d.titel) + '</h1>';
    h += '<p class="docline">' + badges(d) + '<span>' + (d.version ? 'Version ' + esc(d.version) + ' · ' : '') +
      (d.gueltigAb ? 'gültig ab ' + esc(d.gueltigAb) : (d.stand ? 'Stand ' + esc(d.stand) : '')) + '</span><span>Quelle: ' + esc(d.quelle) + '</span></p>';
    if (d.beschreibung) h += '<p class="desc">' + esc(d.beschreibung) + '</p>';
    if (d.pdf) h += '<p class="toppdf"><button class="btn pdf" type="button" data-pdf="' + esc(d.pdf) + '" data-name="' + esc(d.quelle.replace(/\.[a-z]+$/i, '')) + '" data-label="' + pdfLabel(d) + '">' + pdfLabel(d) + '</button> <span class="pdfmsg" role="status"></span></p>';
    h += '</header>';
    var rel = related(d), kids = rel.filter(function (x) { return x.anlage; }), parent = rel.filter(function (x) { return !x.anlage; });
    if (!d.anlage && kids.length) h += '<div class="annex"><strong>Anlagen und Anhänge zu diesem Dokument</strong>' + relList(kids) + '<p class="pdfmsg" role="status"></p></div>';
    if (d.anlage && parent.length) h += '<p class="annex">Gehört zu: <a href="#/d/' + parent[0].slug + '">' + esc(parent[0].nr + ' ' + parent[0].titel) + '</a></p>';
    if (k === 'entw') h += '<p class="warn entw"><strong>Entwurf.</strong> Dieses Dokument ist noch nicht freigegeben und keine verbindliche Vorgabe.</p>';
    if (k === 'ohne') h += '<p class="warn ohne"><strong>Ohne Freigabevermerk.</strong> Das Quelldokument nennt keine Freigabe' + (d.stand ? ' (Stand: ' + esc(d.stand) + ')' : '') + (ageKey(d) === 'alt' ? ' und ist älter als 5 Jahre' : '') + '. Bitte Aktualität vor Anwendung prüfen.</p>';
    if (k === 'ungepr') h += '<p class="warn ohne"><strong>Freigabe ungeprüft.</strong> Dieses Dokument trägt einen Freigabevermerk' + (d.stand ? ' (Stand: ' + esc(d.stand) + ')' : '') + ', ist aber eine Kopie aus einer Sammlung. Bitte die aktuelle Fassung in roXtra prüfen.</p>';
    if (k === 'ext') h += '<p class="warn ext"><strong>Externe Leitlinie.</strong> Kein hausinternes Dokument.</p>';
    if (overdue(d)) h += '<p class="warn rev"><strong>Revision fällig.</strong> Das Revisionsdatum (' + esc(d.revision) + ') ist überschritten.</p>';
    if (d.warnung) h += warnHtml(d);
    if (ageKey(d) === 'alt' && k !== 'ohne') h += '<p class="warn alt"><strong>Älter als 5 Jahre.</strong> Stand: ' + esc(d.stand || d.gueltigAb) + '. Kein Revisionsdatum angegeben.</p>';
    if (d.vergleich) {
      var v = d.vergleich, vk = { abgeloest: 'Abgelöste Fassung.', teilweise: 'Teilweise überholt.', info: 'Zusammengehörige Dokumente.' }[v.rolle];
      h += '<div class="warn vgl v-' + v.rolle + '"><strong>' + vk + '</strong> ' + esc(v.text) + '<br>Siehe: ' + v.zu.map(function (z) { return '<a href="' + docHref(z[0], z[2]) + '">' + esc(z[1]) + '</a>'; }).join(' · ') +
        '<br><small>Redaktioneller Hinweis aus dem Dokumentenvergleich vom ' + esc(D.vergleichStand) + ' (KI-gestützt), fachlich noch nicht bestätigt.</small></div>';
    }
    if (d.extern && d.extern.length) {
      var yr = +(d.standISO || '0').slice(0, 4);
      h += '<div class="annex extern"><strong>Externe Leitlinien zum Thema</strong><ul>' + d.extern.map(function (x) {
        return '<li><a href="' + esc(x[3]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a> <small>' + esc(x[1]) + (yr && x[2] > yr ? ' · <b>neuer als dieses Dokument</b>' : '') + '</small></li>';
      }).join('') + '</ul></div>';
    }
    h += eZuSop(d.slug);
    if (d.hinweis) h += '<p class="warn ohne">' + esc(d.hinweis) + '</p>';
    var hits = q && d._pg && d._pg.length > 1 ? hitsHtml(d, q, 6) : '';
    if (hits) h += '<div class="hitbox"><strong>Fundstellen für „' + esc(q) + '“</strong>' + hits + '</div>';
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
    h += '</dl><p class="srcbtns">' + (d.pdf ? '<button class="btn pdf" type="button" data-pdf="' + esc(d.pdf) + '" data-name="' + esc(d.quelle.replace(/\.[a-z]+$/i, '')) + '" data-label="' + pdfLabel(d) + '">' + pdfLabel(d) + '</button>' : '') +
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
    linkFigures(document.getElementById('content'), d);
    if (!d.anlage && kids.length) linkAnnexes(document.getElementById('content'), kids);
    if (q) markInDom(document.getElementById('content'), q, d.nurPdf);
    if (d.nurPdf) showPdf(d, page || (hits ? pageHits(d, q).list[0].p : 0), !!page);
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

  function markInDom(root, q, still) {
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
    if (first && !still) setTimeout(function () { first.scrollIntoView({ block: 'center' }); }, 60);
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
  function isSmall() { return window.matchMedia('(max-width: 900px)').matches; }
  function showPdf(d, page, scroll) {
    var box = document.querySelector('#content .pdfview'); if (!box || !d.pdf) return;
    var small = isSmall(), det = document.querySelector('#content details.pdftext');
    if (small) { box.innerHTML = '<p class="pdfhint">Dieses Dokument liegt als PDF vor. Bitte über „' + pdfLabel(d) + '“ öffnen. Darunter steht eine automatisch ausgelesene Textfassung. <strong>In Tabellen können Zeilen verrutscht sein: Dosierungen immer im Original-PDF prüfen' + (page ? ' (S. ' + page + ')' : '') + '.</strong></p>'; if (det) det.open = true;
      var pg = page && document.getElementById('p' + page); if (pg) setTimeout(function () { pg.scrollIntoView(); }, 60);
      return; }
    box.innerHTML = '<p class="pdfhint">PDF wird geladen …</p>';
    loadPdf(d.pdf).then(function (url) {
      if (!document.body.contains(box)) return;
      box.innerHTML = '<iframe class="pdfframe" title="' + esc(d.titel) + '" src="' + url + '#' + (page ? 'page=' + page + '&' : '') + 'view=FitH"></iframe>';
      box.dataset.page = page || '';
      if (scroll) box.scrollIntoView({ block: 'start' });
    }).catch(function () { box.innerHTML = '<p class="pdfhint">Das PDF konnte nicht geladen werden. Bitte „' + pdfLabel(d) + '“ verwenden.</p>'; if (det) det.open = true; });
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
    if (state.alter) a.push('a=' + state.alter);
    return '#/' + (a.length ? '?' + a.join('&') : '');
  }
  var currentDoc = null;
  function route() {
    var r = parseHash();
    if (r.path[0] === 'd' && r.path[1]) {
      var key = r.path[1] + '|' + (r.p.q || ''), pm = /^p(\d+)$/.exec(r.path[2] || ''), page = pm ? +pm[1] : 0, cd = bySlug(r.path[1]);
      if (currentDoc !== key) { renderDoc(r.path[1], r.p.q || '', page); currentDoc = key; if (!r.path[2]) { if (!r.p.q || (cd && cd.nurPdf)) window.scrollTo(0, 0); } }
      else if (page && cd && cd.nurPdf) showPdf(cd, page, true);
      if (r.path[2] && !(page && cd && cd.nurPdf)) { var el = document.getElementById(r.path[2]); if (el) { el.scrollIntoView(); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }
      qInput.value = r.p.q || ''; qClear.hidden = !qInput.value;
    } else if (r.path[0] === 'pruefung') {
      currentDoc = null; if (FACH[r.path[1]]) renderPruefFach(r.path[1], r.path[2]); else { renderPruefung(); window.scrollTo(0, 0); }
    } else if (r.path[0] === 'espresso') {
      currentDoc = null; if (r.path[1] && r.path[1].indexOf('f-') !== 0) { renderEspresso(r.path[1]); window.scrollTo(0, 0); } else { renderEspressi(); var ef = document.getElementById(r.path[1] || ''); if (ef) ef.scrollIntoView(); else window.scrollTo(0, 0); }
    } else if (r.path[0] === 'pruefliste') {
      currentDoc = null; renderPruefliste(); window.scrollTo(0, 0);
    } else {
      currentDoc = null;
      state.q = r.p.q || ''; state.fach = FACH[r.p.f] ? r.p.f : ''; state.status = STATUS_LABEL[r.p.s] ? r.p.s : ''; state.alter = AGE_LABEL[r.p.a] ? r.p.a : '';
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
      if (/^(d|espresso)$/.test(parseHash().path[0])) location.hash = h; else { history.replaceState(null, '', h); currentDoc = null; renderOverview(); }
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
  document.getElementById('buildinfo').textContent = 'Stand der Sammlung: ' + D.stand + ' · ' + docs.length + ' Dokumente' + (ESP.length ? ' · ' + ESP.length + ' KI-Espressi' : '');
  route();
};
