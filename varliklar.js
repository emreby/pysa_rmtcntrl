/* BIST hisseleri ve kripto paralar (Piyasalar → BIST hisseleri, Kripto).
   İzleme listesi yalnız bu telefonda saklanır. Fiyatlar Yahoo Finance'ten: BIST yaklaşık 15 dakika gecikmeli, kripto anlık.
   Grafik ve teknik görünüm, varlık sayfası açılınca telefonda hesaplanır. Liste ve öneriler yatırım tavsiyesi değildir. */
(function () {
  'use strict';
  var HL = 'gmi-hisseler', KE = 'gmi-kripto-ek', QK = 'gmi-vq';
  // Sık izlenen hisseler: yalnız ekleme kolaylığı için; endeks üyeliği ya da öneri değildir.
  var ONERI = [['THYAO', 'Türk Hava Yolları'], ['ASELS', 'Aselsan'], ['GARAN', 'Garanti BBVA'], ['AKBNK', 'Akbank'], ['ISCTR', 'İş Bankası (C)'],
    ['YKBNK', 'Yapı Kredi'], ['KCHOL', 'Koç Holding'], ['SAHOL', 'Sabancı Holding'], ['BIMAS', 'BİM Mağazalar'], ['TUPRS', 'Tüpraş'],
    ['EREGL', 'Ereğli Demir Çelik'], ['FROTO', 'Ford Otosan'], ['TOASO', 'Tofaş'], ['SISE', 'Şişecam'], ['TCELL', 'Turkcell'], ['TTKOM', 'Türk Telekom'],
    ['PGSUS', 'Pegasus'], ['ENKAI', 'Enka İnşaat'], ['ARCLK', 'Arçelik'], ['PETKM', 'Petkim'], ['SASA', 'Sasa Polyester'], ['MGROS', 'Migros'],
    ['TAVHL', 'TAV Havalimanları'], ['EKGYO', 'Emlak Konut GYO']];
  var KRIPTO = [['BTC-USD', 'Bitcoin'], ['ETH-USD', 'Ethereum'], ['XRP-USD', 'XRP'], ['BNB-USD', 'BNB'], ['SOL-USD', 'Solana'], ['DOGE-USD', 'Dogecoin'],
    ['ADA-USD', 'Cardano'], ['TRX-USD', 'TRON'], ['AVAX-USD', 'Avalanche'], ['LINK-USD', 'Chainlink'], ['DOT-USD', 'Polkadot'], ['LTC-USD', 'Litecoin']];
  var Q = {}, yuk = {}, analizHata = {}, analizZaman = {}, aktif = null, duzen = { hisse: false, kripto: false }, araT = null, araNo = 0;

  function A() { return window.GMIAPP; }
  function G() { return window.GMIA; }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function num(v, dp) { return A().num(v, dp); }
  function lsGet(k, d) { return A().lsGet(k, d); }
  function lsSet(k, v) { return A().lsSet(k, v); }

  function hisseMi(sym) { return /\.IS$/i.test(sym); }
  function kod(sym) { return String(sym).replace(/\.IS$/i, '').replace(/-USD$/i, ''); }
  function anahtar(sym) { return sym === 'BTC-USD' ? 'BTC' : 'Y:' + sym; }
  function sembol(key) { return key === 'BTC' ? 'BTC-USD' : String(key).slice(2); }
  function dinamik(key) { return /^Y:/.test(String(key)); }
  function kriptoDp(v) { return v == null ? 2 : (v >= 1000 ? 0 : (v >= 1 ? 2 : (v >= 0.01 ? 4 : 6))); }

  function hisseler() { return lsGet(HL, []); }
  function kriptoEk() { return lsGet(KE, []); }
  function kriptolar() { return KRIPTO.map(function (x) { return { sym: x[0], ad: x[1] }; }).concat(kriptoEk()); }
  function adBul(sym) {
    var x = hisseler().concat(kriptolar()).filter(function (y) { return y.sym === sym; })[0];
    if (x && x.ad) return x.ad;
    var o = ONERI.filter(function (y) { return y[0] + '.IS' === sym; })[0];
    return o ? o[1] : (Q[sym] && Q[sym].ad) || kod(sym);
  }

  // Varlığı analiz motoruna ve uygulamanın varlık listesine (alarm, birikim) tanıt
  function tanit(sym, ad) {
    if (!G() || !A()) return;
    var key = anahtar(sym), h = hisseMi(sym), q = Q[sym];
    if (key === 'BTC') return;
    var dp = h ? 2 : kriptoDp(q && q.fiyat);
    G().addAsset(key, sym, { name: h ? kod(sym) + ' (' + ad + ')' : ad, group: h ? 'BIST hisseleri' : 'Kripto', unit: h ? 'TL' : '$', dp: dp, intra: 1,
      lat: h ? '≈15 dk gecikmeli' : 'anlık', sess: h ? ['10:00', '18:10'] : null, order: h ? 70 : 61 });
    A().VARLIK[key] = { ad: h ? kod(sym) + ' (' + ad + ')' : ad, birim: h ? 'TL' : '$', dp: dp, ysym: sym, grup: h ? 'BIST hisseleri' : 'Kripto' };
  }
  function hepsiniTanit() {
    hisseler().forEach(function (x) { tanit(x.sym, x.ad); });
    kriptolar().forEach(function (x) { tanit(x.sym, x.ad); });
    try { document.dispatchEvent(new CustomEvent('gmi:varlik')); } catch (e) { /* yok say */ }
  }

  /* ---------- fiyatlar ---------- */
  function qYukle() { var c = lsGet(QK, {}); Object.keys(c).forEach(function (k) { if (!Q[k]) { Q[k] = c[k]; Q[k].onbellek = true; } }); }
  function qKaydet() { var o = {}; Object.keys(Q).forEach(function (k) { var x = Q[k]; if (x && x.fiyat != null) o[k] = { fiyat: x.fiyat, onceki: x.onceki, chg: x.chg, saat: x.saat, closes: x.closes, ad: x.ad, t: x.t }; }); lsSet(QK, o); }
  function bayat(sym, dk) { var x = Q[sym]; return !x || !x.t || x.onbellek || Date.now() - x.t > (dk || 4) * 6e4; }
  function getir(syms, zorla) {
    if (!G() || !G().quote) return Promise.resolve();
    var l = syms.filter(function (s) { return !yuk[s] && (zorla || bayat(s)); });
    if (!l.length) return Promise.resolve();
    l.forEach(function (s) { yuk[s] = true; });
    return G().pool(l, 3, async function (s) {
      var r = await G().quote(s);
      yuk[s] = false;
      if (r.err && r.price == null) { Q[s] = Object.assign(Q[s] || {}, { hata: r.err, t: Date.now() }); return; }
      Q[s] = { fiyat: r.price, onceki: r.prev, chg: r.chg, saat: r.time, closes: r.closes, ad: r.name, para: r.currency, t: Date.now(), hata: null, onbellek: !!r.stale };
      tanit(s, adBul(s));
    }).then(function () { qKaydet(); ciz(); if (window.GMIALARM) GMIALARM.kontrol(); if (A().izlenenCiz) A().izlenenCiz(); if (window.GMIBIRIKIM) GMIBIRIKIM.render(); });
  }

  function trtSimdi() { var d = new Date(Date.now() + 10800000); return { gun: d.getUTCDay(), dk: d.getUTCHours() * 60 + d.getUTCMinutes(), tarih: d.toISOString().slice(0, 10) }; }
  function saatYaz(s) {
    if (!s) return '';
    var n = trtSimdi(), m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(s);
    if (!m) return s;
    return (m[1] + '-' + m[2] + '-' + m[3]) === n.tarih ? m[4] : (+m[3]) + ' ' + A().MON[+m[2] - 1] + ' ' + m[4];
  }
  function tur(sym) {
    var x = Q[sym];
    if (!hisseMi(sym)) return 'anlık';
    var n = trtSimdi(), bugun = x && x.saat && x.saat.slice(0, 10) === n.tarih;
    if (!bugun) return 'son seans kapanışı';
    return (n.gun >= 1 && n.gun <= 5 && n.dk >= 600 && n.dk < 1090) ? '≈15 dk gecikmeli' : 'kapanış';
  }
  function usdTry() { var f = A().fiyat ? A().fiyat('USD', null) : null; return f && f.v ? f.v : null; }

  // Uygulamanın geri kalanı için: güncel fiyat (alarm, birikim) ve varlık sayfası başlığı
  function fiyat(key) {
    var s = sembol(key), x = Q[s];
    if (!x || x.fiyat == null) return null;
    return { v: x.fiyat, src: 'Yahoo Finance', time: saatYaz(x.saat) };
  }
  function bilgi(key) {
    var s = sembol(key), x = Q[s], h = hisseMi(s), V = A().VARLIK[key] || {};
    var dp = h ? 2 : kriptoDp(x && x.fiyat);
    return { ad: V.ad || adBul(s), baslik: h ? kod(s) : adBul(s), fiyat: x ? x.fiyat : null, chg: x ? x.chg : null, saat: x ? saatYaz(x.saat) : '', tur: tur(s), kaynak: 'Yahoo Finance',
      birim: h ? 'TL' : '$', dp: dp, grup: h ? adBul(s) + ', BIST hissesi' : kod(s) + ', kripto para' };
  }
  function kapanislar(key) { var x = Q[sembol(key)]; return x && x.closes ? x.closes : null; }
  function hata(key) { return analizHata[key] || null; }

  /* ---------- satırlar ---------- */
  function satirVerisi(sym, ekle) {
    var x = Q[sym] || {}, h = hisseMi(sym), ad = adBul(sym), key = anahtar(sym), dp = h ? 2 : kriptoDp(x.fiyat);
    var meta = [];
    if (h) meta.push(ad);
    else { var u = usdTry(); meta.push(kod(sym) + (x.fiyat != null && u ? ', ≈ ' + num(x.fiyat * u, x.fiyat * u >= 100 ? 0 : 2) + ' TL' : '')); }
    meta.push(x.hata && x.fiyat == null ? 'Yahoo Finance: veri alınamadı (' + x.hata + ')' : 'Yahoo Finance' + (x.saat ? ', ' + saatYaz(x.saat) : '') + (h ? ', ' + tur(sym) : '') + (x.onbellek ? ' (önbellek)' : ''));
    return Object.assign({ key: key, ad: h ? kod(sym) : ad, meta: meta, fiyatTxt: x.fiyat != null ? num(x.fiyat, dp) : (yuk[sym] ? '…' : '—'), birim: h ? 'TL' : '$',
      chg: x.chg, chgTxt: x.chg != null ? A().pct(x.chg) : '', yon: A().dir(x.chg), closes: x.closes, onClick: function () { ac(sym); } }, ekle || {});
  }
  function satir(key) {
    var s = sembol(key);
    if (bayat(s, 4)) getir([s]);
    return A().qrow(satirVerisi(s));
  }

  /* ---------- varlık sayfası ---------- */
  function ac(sym) {
    var key = anahtar(sym);
    if (key === 'BTC') { A().openChart('BTC'); return; }
    tanit(sym, adBul(sym));
    var t = G().techFor(key), eski = !analizZaman[key] || Date.now() - analizZaman[key] > 10 * 6e4;
    A().openChart(key, { bekle: !t });
    if (!t || eski) {
      analizHata[key] = null;
      G().analyzeKey(key).then(function (r) {
        analizZaman[key] = Date.now(); analizHata[key] = r.err && !r.tech ? r.err : null;
        var son = function () { if (A().chartYenile) A().chartYenile(key); };
        if (!Q[sym] || bayat(sym, 1)) getir([sym], true).then(son); else son();
      });
    }
  }

  /* ---------- paneller ---------- */
  function aramaKutusu(ph, onAra) {
    var k = el('label', 'ara'); k.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ara"/></svg>';
    var i = el('input'); i.type = 'search'; i.placeholder = ph; i.setAttribute('autocomplete', 'off'); i.setAttribute('autocapitalize', 'characters'); i.setAttribute('aria-label', ph);
    i.addEventListener('input', function () { clearTimeout(araT); var v = i.value.trim(); araT = setTimeout(function () { onAra(v); }, 350); });
    k.append(i);
    return { kutu: k, input: i };
  }
  function listeBasligi(baslik, tur2, adet) {
    var b = el('div', 'blok-bas'); b.append(el('h2', 'h2', baslik));
    if (adet) {
      var d = el('button', 'link-btn', duzen[tur2] ? 'Bitti' : 'Düzenle'); d.type = 'button';
      d.addEventListener('click', function () { duzen[tur2] = !duzen[tur2]; ciz(); });
      b.append(d);
    }
    return b;
  }
  function hisseEkle(sym, ad) {
    sym = sym.toUpperCase(); if (!/\.IS$/.test(sym)) sym += '.IS';
    var l = hisseler();
    if (l.some(function (x) { return x.sym === sym; })) return false;
    l.push({ sym: sym, ad: ad || kod(sym) }); lsSet(HL, l);
    tanit(sym, ad || kod(sym)); hepsiniTanit(); getir([sym], true); ciz();
    return true;
  }
  function hisseSil(sym) { lsSet(HL, hisseler().filter(function (x) { return x.sym !== sym; })); hepsiniTanit(); ciz(); }
  function kriptoEkle(sym, ad) {
    if (kriptolar().some(function (x) { return x.sym === sym; })) return false;
    var l = kriptoEk(); l.push({ sym: sym, ad: ad || kod(sym) }); lsSet(KE, l);
    tanit(sym, ad); hepsiniTanit(); getir([sym], true); ciz(); return true;
  }
  function kriptoSil(sym) { lsSet(KE, kriptoEk().filter(function (x) { return x.sym !== sym; })); hepsiniTanit(); ciz(); }

  var araSonuc = { hisse: null, kripto: null };
  function ara(tur2, q) {
    var no = ++araNo;
    if (!q || q.length < 2) { araSonuc[tur2] = null; ciz(); return; }
    var Q2 = q.toLocaleUpperCase('tr-TR');
    var yerel = tur2 === 'hisse'
      ? ONERI.filter(function (x) { return x[0].indexOf(Q2) === 0 || x[1].toLocaleUpperCase('tr-TR').indexOf(Q2) >= 0; }).map(function (x) { return { sym: x[0] + '.IS', ad: x[1] }; })
      : KRIPTO.filter(function (x) { return x[0].indexOf(Q2) === 0 || x[1].toLocaleUpperCase('tr-TR').indexOf(Q2) >= 0; }).map(function (x) { return { sym: x[0], ad: x[1] }; });
    araSonuc[tur2] = { q: q, list: yerel, bekliyor: true };
    ciz();
    G().search(q).then(function (r) {
      if (no !== araNo) return;
      var uzak = (r.list || []).filter(function (x) { return tur2 === 'hisse' ? (/\.IS$/.test(x.sym) && (x.tur === 'EQUITY' || !x.tur)) : x.tur === 'CRYPTOCURRENCY'; });
      var hepsi = yerel.slice();
      uzak.forEach(function (x) { if (!hepsi.some(function (y) { return y.sym === x.sym; })) hepsi.push({ sym: x.sym, ad: x.ad }); });
      araSonuc[tur2] = { q: q, list: hepsi.slice(0, 10), bekliyor: false, hata: r.err || null };
      ciz();
    });
  }
  function aramaSonuclari(tur2, kutu) {
    var s = araSonuc[tur2];
    if (!s) return;
    var w = el('div', 'ara-sonuc');
    var eklenmis = tur2 === 'hisse' ? hisseler() : kriptolar();
    var list = el('div', 'qlist');
    s.list.forEach(function (x) {
      var var_ = eklenmis.some(function (y) { return y.sym === x.sym; });
      var r = el('button', 'qrow'); r.type = 'button';
      var sol = el('div'); sol.append(el('div', 'q-ad', tur2 === 'hisse' ? kod(x.sym) : x.ad), el('div', 'q-meta', tur2 === 'hisse' ? x.ad : x.sym));
      r.append(sol, el('span'), el('span', 'chgpill' + (var_ ? '' : ' up'), var_ ? 'Listede' : '+ Ekle'));
      r.addEventListener('click', function () {
        if (var_) { ac(x.sym); return; }
        if (tur2 === 'hisse') hisseEkle(x.sym, x.ad); else kriptoEkle(x.sym, x.ad);
        araSonuc[tur2] = null; kutu.input.value = ''; ciz();
      });
      list.append(r);
    });
    if (s.list.length) w.append(list);
    var kodGibi = tur2 === 'hisse' && /^[A-Za-z0-9]{4,6}$/.test(s.q) && !s.list.some(function (x) { return kod(x.sym) === s.q.toUpperCase(); });
    if (kodGibi && !s.bekliyor) {
      var dk = el('button', 'btn btn-ghost btn-sm', s.q.toUpperCase() + ' kodunu listeye ekle'); dk.type = 'button';
      dk.addEventListener('click', function () { hisseEkle(s.q, s.q.toUpperCase()); araSonuc.hisse = null; kutu.input.value = ''; ciz(); });
      w.append(dk);
    }
    var durum = s.bekliyor ? 'Yahoo Finance\'te aranıyor…' : (s.hata ? 'Çevrim içi arama yapılamadı (' + s.hata + '); yalnız uygulamadaki liste gösteriliyor.' : (!s.list.length ? 'Sonuç yok.' : ''));
    if (durum) w.append(el('p', 'pmeta', durum));
    return w;
  }

  var kutular = {};
  function cizHisse() {
    var box = $('hisse-panel'); if (!box) return;
    var odak = document.activeElement && kutular.hisse && document.activeElement === kutular.hisse.input;
    A().clear(box);
    if (!kutular.hisse) kutular.hisse = aramaKutusu('Hisse kodu ya da şirket adı', function (q) { ara('hisse', q); });
    box.append(kutular.hisse.kutu);
    var sonuc = aramaSonuclari('hisse', kutular.hisse); if (sonuc) box.append(sonuc);
    var l = hisseler();
    box.append(listeBasligi('İzleme listen', 'hisse', l.length));
    if (!l.length) {
      var b = el('div', 'bos'); b.append(el('strong', null, 'Listende hisse yok')); b.append(document.createTextNode('Yukarıdan ara ya da aşağıdaki sık izlenen hisselerden ekle. Liste yalnız bu telefonda saklanır.'));
      box.append(b);
    } else {
      var ql = el('div', 'qlist');
      l.forEach(function (x) {
        ql.append(A().qrow(satirVerisi(x.sym, duzen.hisse ? { duzen: true, sil: function () { hisseSil(x.sym); } } : null)));
      });
      box.append(ql);
    }
    box.append(el('h3', 'h3', 'Sık izlenen hisseler'));
    var o = el('div', 'oneri');
    ONERI.forEach(function (x) {
      var sym = x[0] + '.IS', var_ = l.some(function (y) { return y.sym === sym; });
      var b2 = el('button', var_ ? 'ekli' : null); b2.type = 'button';
      b2.append(el('b', null, (var_ ? '✓ ' : '+ ') + x[0]), el('span', null, x[1]));
      b2.setAttribute('aria-label', x[1] + (var_ ? ', listende; açmak için dokun' : ', listeye ekle'));
      b2.addEventListener('click', function () { if (var_) ac(sym); else hisseEkle(sym, x[1]); });
      o.append(b2);
    });
    box.append(o);
    box.append(el('p', 'pmeta', 'Fiyatlar Yahoo Finance\'ten, seans içinde yaklaşık 15 dakika gecikmeli. Bu liste hisseleri bulmayı kolaylaştırmak içindir; öneri ya da endeks listesi değildir.'));
    if (odak) kutular.hisse.input.focus();
  }
  function cizKripto() {
    var box = $('kripto-panel'); if (!box) return;
    var odak = document.activeElement && kutular.kripto && document.activeElement === kutular.kripto.input;
    A().clear(box);
    box.append(el('p', 'sub', 'Fiyatlar dolar cinsinden ve anlık (Yahoo Finance). TL karşılığı dolar kuruyla hesaplanır. Değişim, bir önceki günlük kapanışa (03:00 TSİ) göredir.'));
    var ek = kriptoEk();
    box.append(listeBasligi('Büyük kripto paralar', 'kripto', ek.length));
    var ql = el('div', 'qlist');
    kriptolar().forEach(function (x) {
      var silinebilir = ek.some(function (y) { return y.sym === x.sym; });
      ql.append(A().qrow(satirVerisi(x.sym, duzen.kripto && silinebilir ? { duzen: true, sil: function () { kriptoSil(x.sym); } } : null)));
    });
    box.append(ql);
    if (!kutular.kripto) kutular.kripto = aramaKutusu('Başka kripto para ara (ör. Polygon)', function (q) { ara('kripto', q); });
    box.append(el('h3', 'h3', 'Listeye ekle'));
    box.append(kutular.kripto.kutu);
    var sonuc = aramaSonuclari('kripto', kutular.kripto); if (sonuc) box.append(sonuc);
    box.append(el('p', 'pmeta', 'Kripto paralar çok oynaktır; buradaki fiyat ve analizler bilgi amaçlıdır, yatırım tavsiyesi değildir.'));
    if (odak) kutular.kripto.input.focus();
  }
  function ciz() { if (aktif === 'hisse') cizHisse(); else if (aktif === 'kripto') cizKripto(); }
  function goster(t) {
    aktif = t; ciz();
    getir(t === 'hisse' ? hisseler().map(function (x) { return x.sym; }) : kriptolar().map(function (x) { return x.sym; }));
  }
  function aramaOdak() { if (kutular.hisse) kutular.hisse.input.focus(); }

  function alarmVarliklar() {
    return hisseler().concat(kriptolar()).filter(function (x) { return x.sym !== 'BTC-USD'; }).map(function (x) { return anahtar(x.sym); });
  }
  // İzlediklerin (Özet) için gereken dinamik varlıkların fiyatları
  function yenile(zorla) {
    var fav = (A().favoriler ? A().favoriler() : []).filter(dinamik).map(sembol);
    var l = fav.concat(window.GMIBIRIKIM && GMIBIRIKIM.semboller ? GMIBIRIKIM.semboller() : []);   // birikimdeki hisse ve kriptolar
    if (aktif === 'hisse') l = l.concat(hisseler().map(function (x) { return x.sym; }));
    if (aktif === 'kripto') l = l.concat(kriptolar().map(function (x) { return x.sym; }));
    return getir(l.filter(function (s, i) { return l.indexOf(s) === i; }), zorla);
  }

  function init() {
    if (!A() || !G()) return;
    qYukle();
    hepsiniTanit();
    document.addEventListener('gmi:data', function () { yenile(false); });
    document.addEventListener('gmi:yenile', function () { yenile(true); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);
  window.GMIVARLIK = { goster: goster, satir: satir, bilgi: bilgi, fiyat: fiyat, dinamik: dinamik, ac: ac, alarmVarliklar: alarmVarliklar, hata: hata,
    yenile: yenile, kapanislar: kapanislar, aramaOdak: aramaOdak, hisseEkle: hisseEkle, sembol: sembol, anahtar: anahtar, hisseler: hisseler, kriptolar: kriptolar };
})();
