/* Birikim sekmesi: birikim takibi ve düzenli alım hesabı.
   Birikim: kullanıcının girdiği varlıklar, yalnız bu telefonda (localStorage 'gmi-birikim').
     Bugünkü değer piyasanın alış fiyatıyla (altında Truncgil, dövizde serbest piyasa) hesaplanır; kuyumcu fiyat defterinde
     aynı ürün için kayıt varsa kuyumcunun alışıyla tahmini değer de gösterilir.
     Kâr/zarar ayrımı: zarar = alıştan beri piyasa hareketi − alırken ödenen fark.
       alırken ödenen fark = ödenen birim fiyat − alış anındaki piyasa alışı
                           = (ödenen − piyasa satışı: kuyumcu/banka farkı) + (piyasa satışı − piyasa alışı: alış-satış farkı)
       piyasa hareketi     = bugünkü piyasa alışı − alış anındaki piyasa alışı
     Alış anındaki piyasa fiyatı: kayıt alış günü girildiyse o anki Truncgil fiyatı kayda yazılır ('piyasa'); eski tarihli kayıtta
     bugünkü fiyat, o günden bu yana gram altının (dövizde kurun) günlük kapanış hareketiyle geri ölçeklenir (yaklaşık, saklanmaz).
     Başa baş: piyasa alışının ödenen fiyata çıkması; fiyat defterinde kayıt varsa kuyumcuya satarak başa baş da.
   Düzenli alım: Yahoo aylık verisiyle her ayın ilk işlem günü açılışından alım; alış-satış farkı bir kez düşülür.
     Enflasyon karşılaştırması TCMB'nin yayımladığı TÜFE aylık değişim tablosundan (TÜİK verisi). */
(function () {
  'use strict';
  var KEY = 'gmi-birikim', OZ = 31.1034768;
  var TURLER = ['GRAM', 'CEYREK', 'YARIM', 'TAM', 'ATA', 'GUMUS_TL', 'USD', 'EUR'];
  function A() { return window.GMIAPP; }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function num(v, dp) { return A().num(v, dp); }
  function tl(v) { return num(v, 2) + ' TL'; }
  function pct(v) { return A().pct(v, 2); }
  function dirCls(v) { return v > 0.005 ? 'up' : (v < -0.005 ? 'down' : 'flat'); }
  function tarihTxt(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    return m ? (+m[3]) + ' ' + A().MON[+m[2] - 1] + ' ' + m[1] : '';
  }

  /* ---------------- birikim ---------------- */
  function liste() { return A().lsGet(KEY, []); }
  function kaydet(l) { A().lsSet(KEY, l); }
  function miktarBirimi(tur) { return (A().VARLIK[tur] || {}).miktar || ''; }

  // Satarken alınacak birim fiyat (piyasa alışı)
  function birimDeger(tur) {
    var f = A().fiyat(tur, 'alis');
    if (!f) return null;
    return { v: f.alis != null ? f.alis : f.v, src: f.src, time: f.time };
  }

  /* ---------------- kâr/zarar ayrımı ve başa baş ---------------- */
  function p2(x) { return ('0' + x).slice(-2); }
  function bugunStr() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function zaman() { var d = new Date(); return bugunStr() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function dpOf(tur) { return tur === 'USD' || tur === 'EUR' ? 4 : 2; }
  var DOVIZ = { USD: 1, EUR: 1 };
  var YEREL = { GRAM: 1, CEYREK: 1, YARIM: 1, TAM: 1, ATA: 1, GUMUS_TL: 1 };   // alarmda alış fiyatı seçilebilenler
  var DEFTERDE = { GRAM: 1, CEYREK: 1, YARIM: 1, TAM: 1, ATA: 1 };             // kuyumcu fiyat defterindeki ürünler
  var BASINA = { adet: 'adet', gram: 'gram', '$': 'dolar', '€': 'euro' };

  // Şu anki piyasa alış ve satışı; iki fiyat yoksa (ör. Truncgil alınamadı, teorik gram) ayrım yapılmaz
  function piyasaSimdi(tur) {
    var f = A().fiyat(tur, 'alis');
    if (!f || !(f.alis > 0) || !(f.satis > 0)) return null;
    return { alis: f.alis, satis: f.satis, time: f.time || '' };
  }
  function anlik(tur, kay) { var p = piyasaSimdi(tur); return p ? { alis: p.alis, satis: p.satis, time: p.time, t: zaman(), kay: kay } : null; }

  // Eski tarihli kayıtta alış günündeki piyasa (yaklaşık): bugünkü fiyat × (o günün kapanışı ÷ son kapanış)
  var SERI = { GRAM: 'GRAM', CEYREK: 'GRAM', YARIM: 'GRAM', TAM: 'GRAM', ATA: 'GRAM', USD: 'USDTRY', EUR: 'EURTRY' };
  function gunKey(t) { return new Date(t * 1000).toISOString().slice(0, 10); }
  function seriTahmini(x, now) {
    var G = window.GMIA, sk = SERI[x.tur], s = null;
    if (!sk || !G || !G.seriesFor) return null;
    try { s = G.seriesFor(sk); } catch (e) { s = null; }
    var d = s && s.d;
    if (!d || d.length < 2 || gunKey(d[0].t) > x.tarih) return null;
    var son = d[d.length - 1];
    if (Date.now() / 1000 - son.t > 4 * 86400) return null;   // seri güncel değil: oran güvenilmez
    var b = null;
    for (var i = d.length - 1; i >= 0; i--) { if (gunKey(d[i].t) <= x.tarih) { b = d[i]; break; } }
    if (!b || !(b.c > 0) || !(son.c > 0)) return null;
    var r = b.c / son.c;
    return { alis: now.alis * r, satis: now.satis * r, kay: 'seri', gun: gunKey(b.t) };
  }
  function alisAni(x, now) {
    if (x.piyasa && x.piyasa.alis > 0 && x.piyasa.satis > 0) return x.piyasa;
    if (!x.tarih || x.tarih >= bugunStr() || !now) return null;
    return seriTahmini(x, now);
  }
  // Bugün tarihli ama piyasa fiyatı yazılmamış kayıtlar (bu sürümden önce girilenler): o anki fiyatı bir kez yaz
  function tamamla(l) {
    var bugun = bugunStr(), degisti = false;
    l.forEach(function (x) {
      if (!x.maliyet || x.piyasa || x.tarih !== bugun) return;
      var p = anlik(x.tur, 'sonra');
      if (p) { x.piyasa = p; degisti = true; }
    });
    if (degisti) kaydet(l);
  }

  // Kâra etkisiyle (gider −, kazanç +), TL: fark = kuy + mk; toplam kâr/zarar = har + fark
  function ayrim(x, ref, now) {
    var q = x.miktar, m = x.maliyet;
    return { fark: -(m - ref.alis) * q, kuy: -(m - ref.satis) * q, mk: -(ref.satis - ref.alis) * q, har: (now.alis - ref.alis) * q };
  }
  function yuvarla(v) { return Math.round(v * 100) / 100; }
  function para(v) { v = yuvarla(v); return (v ? A().sign(v) : '') + tl(Math.abs(v)); }
  function satir(etiket, v, alt) {
    var r = el('div', 'bk-satir' + (alt ? ' bk-alt' : ''));
    r.append(el('span', null, etiket), el('b', dirCls(yuvarla(v)), para(v)));
    return r;
  }
  function ayrimBaslik(z, mal) {
    var e = Math.max(0.5, mal * 0.0005), top = z.har + z.fark;   // %0,05'ten küçük hareket "değişmedi" sayılır
    if (z.fark >= -e) return null;
    if (top >= 0) return 'Piyasanın yükselişi, alırken ödenen farkı karşıladı.';
    if (Math.abs(z.har) < e) return 'Piyasa fiyatı alıştan beri değişmedi: görünen zararın tamamı alırken ödenen farktan.';
    if (z.har > 0) return 'Piyasa alıştan beri yükseldi; alırken ödenen fark henüz kapanmadı.';
    return 'Zararın ' + tl(-z.har) + '\'si piyasanın düşüşünden, ' + tl(-z.fark) + '\'si alırken ödenen farktan.';
  }
  function refNot(x, ref) {
    var dp = dpOf(x.tur), fy = 'alış ' + num(ref.alis, dp) + ' · satış ' + num(ref.satis, dp) + ' TL';
    if (ref.kay === 'seri') return 'Alış günündeki piyasa (yaklaşık): ' + fy + '. Bugünkü fiyat, ' + tarihTxt(ref.gun) + ' kapanışından bu yana ' + (DOVIZ[x.tur] ? 'kurun' : 'gram altının') + ' hareketiyle geri hesaplandı.';
    var ne = 'Truncgil' + (ref.time ? ' ' + ref.time : '');
    if (ref.kay === 'sonra') return 'Alış günündeki piyasa: ' + fy + ' (' + ne + '; kayıttan sonra alındı, yaklaşık).';
    return 'Alış anındaki piyasa: ' + fy + ' (' + ne + ', kayıt anı).';
  }
  function ayrimKutu(x, ref, now, z) {
    var dp = dpOf(x.tur), box = el('div', 'bk-ayrim'), bas = ayrimBaslik(z, x.maliyet * x.miktar);
    var kp = 100 * (x.maliyet / ref.satis - 1), bf = x.maliyet - ref.satis, bs = BASINA[miktarBirimi(x.tur)] || 'birim';
    if (bas) box.append(el('p', 'bk-ayrim-bas', bas));
    box.append(satir('Alırken ödenen fark', z.fark));
    box.append(satir(kp >= 0 ? (DOVIZ[x.tur] ? 'Banka/büro farkı' : 'Kuyumcu farkı') + ': ' + bs + ' başına ' + num(bf, dp) + ' TL (piyasa satışının %⁠' + num(kp, 2) + ' üstü)'
      : 'Piyasa satışından ucuza aldın: ' + bs + ' başına ' + num(-bf, dp) + ' TL', z.kuy, true));
    box.append(satir('Piyasada alış-satış farkı', z.mk, true));
    box.append(satir('Alıştan beri piyasa hareketi', z.har));
    box.append(el('div', 'pmeta', refNot(x, ref)));
    return box;
  }
  function basabasKutu(x, now, D) {
    var dp = dpOf(x.tur), m = x.maliyet, g = 100 * (m / now.alis - 1), box = el('div', 'bk-basabas'), V = A().VARLIK[x.tur] || { ad: x.tur };
    box.append(el('div', null, g > 0.005 ? 'Başa baş: piyasa alışı ' + num(m, dp) + ' TL olunca (bugünden ' + pct(g) + ').'
      : 'Piyasa alışı ödediğin fiyatın üstünde (başa baş ' + num(m, dp) + ' TL).'));
    if (D && D.oran > 0) {
      var k = m / D.oran, gk = 100 * (k / now.alis - 1);
      box.append(el('div', 'pmeta', 'Kuyumcuna satarak başa baş: piyasa alışı yaklaşık ' + num(k, dp) + ' TL ' + (gk > 0.005 ? 'olunca (bugünden ' + pct(gk) + ')' : '(şu an üstünde)') +
        '; fiyat defterindeki ' + D.ad + ' kaydına göre.'));
    }
    if (g > 0.005 && YEREL[x.tur] && window.GMIALARM && window.GMIALARM.hazirla) {
      var row = el('div', 'btn-row'), b = el('button', 'btn btn-sm btn-ghost', 'Bu fiyata alarm kur');
      b.type = 'button';
      b.addEventListener('click', function () { window.GMIALARM.hazirla({ asset: x.tur, field: 'alis', dir: 'ust', price: m, note: 'Başa baş: ' + V.ad }); });
      row.append(b); box.append(row);
    }
    return box;
  }
  function defterIpucu(x) {
    var box = el('div', 'bk-ipucu'), row = el('div', 'btn-row'), b = el('button', 'btn btn-sm btn-ghost', 'Fiyat defterine yaz');
    box.append(el('div', null, 'Kuyumcuna geri satsan eline ne geçer? Kuyumcunun alış fiyatını fiyat defterine yazarsan burada gösteririm.'));
    b.type = 'button';
    b.addEventListener('click', function () { window.GMIDEFTER.hazirla(x.tur, x.tarih === bugunStr() ? x.maliyet : null); });
    row.append(b); box.append(row);
    return box;
  }

  function renderListe() {
    var ol = $('bk-list'), ozet = $('bk-ozet'), l = liste();
    A().clear(ol); A().clear(ozet);
    if (!l.length) {
      ozet.append(el('div', 'card bk-bos', 'Henüz kayıt yok. Aşağıdaki "Varlık ekle" ile elindeki altını ya da dövizi gir.'));
      return;
    }
    tamamla(l);
    var top = 0, topMal = 0, topMalDeger = 0, malYok = 0, degerYok = 0, kaynak = {}, topFark = 0, topHar = 0, ayrimN = 0, malN = 0;
    l.forEach(function (x) {
      var V = A().VARLIK[x.tur] || { ad: x.tur }, bd = birimDeger(x.tur), li = el('li', 'item bk-item');
      var deger = bd ? bd.v * x.miktar : null, mal = x.maliyet ? x.maliyet * x.miktar : null;
      var D = window.GMIDEFTER && window.GMIDEFTER.oran ? window.GMIDEFTER.oran(x.tur) : null;
      var head = el('div', 'bk-top');
      head.append(el('strong', null, V.ad), el('span', 'pmeta', num(x.miktar, x.miktar % 1 ? 2 : 0) + ' ' + miktarBirimi(x.tur) + (x.not ? ' · ' + x.not : '')));
      li.append(head);
      if (deger != null) {
        top += deger;
        kaynak[bd.src.replace(/^alış · /, '') + (bd.time ? ' ' + bd.time : '')] = 1;
        li.append(el('div', 'bk-deger', tl(deger)));
        li.append(el('div', 'pmeta', 'Birim ' + num(bd.v, x.tur === 'USD' || x.tur === 'EUR' ? 4 : 2) + ' TL (' + bd.src + ')'));
      } else {
        degerYok++;
        li.append(el('div', 'pmeta', 'Bugünkü fiyat alınamadı; değer hesaplanamadı.'));
      }
      if (mal != null) {
        var line = el('div', 'item-detail', 'Ödediğin: ' + num(x.maliyet, dpOf(x.tur)) + ' TL × ' + num(x.miktar, x.miktar % 1 ? 2 : 0) + ' = ' + tl(mal) + (x.tarih ? ' (' + tarihTxt(x.tarih) + ')' : ''));
        li.append(line);
        if (deger != null) {
          topMal += mal; topMalDeger += deger; malN++;
          var kz = deger - mal, kzEl = el('div', 'bk-kz ' + dirCls(kz), (kz >= 0 ? 'Kâr ' : 'Zarar ') + A().sign(kz) + tl(Math.abs(kz)) + ' (' + pct(100 * (deger / mal - 1)) + ')');
          li.append(kzEl);
          var now = piyasaSimdi(x.tur), ref = alisAni(x, now);
          if (now && ref) {
            var z = ayrim(x, ref, now);
            topFark += z.fark; topHar += z.har; ayrimN++;
            li.append(ayrimKutu(x, ref, now, z));
          } else if (!x.tarih) {
            li.append(el('div', 'pmeta', 'Alış tarihi girilmediği için kâr/zararın ne kadarının alırken ödenen farktan, ne kadarının piyasa hareketinden geldiği ayrılamadı.'));
          }
          if (now) li.append(basabasKutu(x, now, D));
          if (!D && DEFTERDE[x.tur] && window.GMIDEFTER && window.GMIDEFTER.hazirla) li.append(defterIpucu(x));
        }
      } else malYok++;
      if (D && deger != null) {
        li.append(el('div', 'pmeta', 'Kuyumcuna satarsan yaklaşık ' + tl(deger * D.oran) + ' (fiyat defteri: ' + D.ad + ', ' + tarihTxt(D.t) + '; piyasa alışının ' + pct(100 * (D.oran - 1)) + ' farkla).'));
      }
      var row = el('div', 'btn-row'), sil = el('button', 'btn btn-sm btn-ghost', 'Sil');
      sil.type = 'button';
      sil.addEventListener('click', function () {
        if (sil.dataset.onay !== '1') { sil.dataset.onay = '1'; sil.textContent = 'Silmek için yeniden dokun'; return; }
        kaydet(liste().filter(function (y) { return y.id !== x.id; }));
        render();
      });
      row.append(sil);
      li.append(row);
      ol.append(li);
    });
    var card = el('div', 'card bk-ozet');
    card.append(el('div', 'pmeta', 'Toplam bugünkü değer'), el('div', 'bk-toplam', tl(top)));
    var usd = A().fiyat('USD', 'satis');
    if (usd && usd.v) card.append(el('div', 'pmeta', '≈ ' + num(top / (usd.satis || usd.v), 0) + ' $ (dolar satış fiyatıyla)'));
    if (topMal > 0) {
      var kz = topMalDeger - topMal;
      card.append(el('div', 'bk-kz ' + dirCls(kz), 'Ödediğin fiyat girilen kayıtlarda: maliyet ' + tl(topMal) + ' → ' + ((kz >= 0) ? 'kâr ' : 'zarar ') + A().sign(kz) + tl(Math.abs(kz)) + ' (' + pct(100 * (topMalDeger / topMal - 1)) + ')'));
      if (ayrimN) {
        var ay = el('div', 'bk-ayrim bk-ayrim-top');
        ay.append(el('p', 'bk-ayrim-bas', ayrimN < malN ? 'Ayrım (' + ayrimN + ' / ' + malN + ' kayıt)' : 'Bu kâr/zararın kaynağı'));
        ay.append(satir('Alırken ödenen farklar', topFark), satir('Alıştan beri piyasa hareketi', topHar));
        card.append(ay);
      }
    }
    var notlar = [];
    if (malYok) notlar.push(malYok + ' kayıtta ödediğin fiyat yok; kâr/zarara katılmadı');
    if (degerYok) notlar.push(degerYok + ' kaydın bugünkü fiyatı alınamadı');
    if (Object.keys(kaynak).length) notlar.push('fiyatlar: ' + Object.keys(kaynak).join('; '));
    if (notlar.length) card.append(el('div', 'pmeta', notlar.join(' · ') + '.'));
    ozet.append(card);
  }

  function formHazirla() {
    var sel = $('bk-tur');
    TURLER.forEach(function (k) { var o = el('option', null, A().VARLIK[k].ad); o.value = k; sel.append(o); });
    var lbl = function () { $('bk-miktar-lbl').textContent = 'Miktar (' + miktarBirimi(sel.value) + ')'; };
    sel.addEventListener('change', lbl); lbl();
    $('bk-tarih').value = bugunStr();   // çoğu kayıt bugünkü alımdır; eski birikim için tarih değiştirilir
    $('bk-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var P = A().parseTr, mik = P($('bk-miktar').value), mal = P($('bk-maliyet').value), msg = $('bk-msg'), tarih = $('bk-tarih').value || '';
      if (!mik || mik <= 0) { msg.textContent = 'Miktarı yaz (ör. 10).'; return; }
      if ($('bk-maliyet').value.trim() && (!mal || mal <= 0)) { msg.textContent = 'Ödediğin birim fiyatı sayı olarak yaz ya da boş bırak.'; return; }
      if (tarih > bugunStr()) { msg.textContent = 'Alış tarihi ileri bir gün olamaz.'; return; }
      var bd = birimDeger(sel.value);
      if (mal && bd && (mal / bd.v > 3 || mal / bd.v < 0.05)) { msg.textContent = 'Ödediğin birim fiyat bugünkü fiyattan çok farklı (' + num(bd.v, 2) + ' TL). Toplam tutarı değil, bir birimin fiyatını yaz.'; return; }
      var l = liste(), x = { id: 'b' + Date.now().toString(36), tur: sel.value, miktar: mik, maliyet: mal || null, tarih: tarih, not: $('bk-not').value.trim() };
      // Bugünkü alımda o anki piyasa fiyatı saklanır: kâr/zarar, alırken ödenen fark ve piyasa hareketi diye ayrılır
      var pz = mal && tarih === bugunStr() ? anlik(sel.value, 'kayit') : null;
      if (pz) x.piyasa = pz;
      l.push(x);
      kaydet(l);
      ['bk-miktar', 'bk-maliyet', 'bk-not'].forEach(function (id) { $(id).value = ''; });
      $('bk-tarih').value = bugunStr();
      var dp = dpOf(sel.value), kp = pz ? 100 * (mal / pz.satis - 1) : null;
      msg.textContent = pz ? 'Eklendi. Şu an piyasa satışı ' + num(pz.satis, dp) + ' TL, sen ' + num(mal, dp) + ' TL ödedin (' + pct(kp) + '). ' +
        (mal > pz.alis ? 'Ödediğin fiyat piyasa alışının üstünde olduğu için kayıt zararla başlar; fiyatın düştüğü anlamına gelmez. Ayrımı kaydın altında.' : '') : 'Eklendi.';
      render();
    });
  }

  /* ---------------- düzenli alım hesabı ---------------- */
  var DCA = {
    GRAM: { syms: ['GC=F', 'TRY=X'], f: function (g, u) { return g * u / OZ; }, ad: 'gram altın', kaynak: 'COMEX vadeli ons × USD/TRY (Yahoo, teorik gram)', fark: 1.5, mk: true },
    USD: { syms: ['TRY=X'], f: function (u) { return u; }, ad: 'dolar', kaynak: 'USD/TRY (Yahoo)', fark: 0.5 },
    EUR: { syms: ['EURTRY=X'], f: function (e) { return e; }, ad: 'euro', kaynak: 'EUR/TRY (Yahoo)', fark: 0.5 },
    GUMUS: { syms: ['SI=F', 'TRY=X'], f: function (s, u) { return s * u / OZ; }, ad: 'gram gümüş', kaynak: 'COMEX vadeli gümüş × USD/TRY (Yahoo, teorik gram)', fark: 3 },
    BIST: { syms: ['XU100.IS'], f: function (x) { return x; }, ad: 'BIST 100 endeksi', kaynak: 'BIST 100 fiyat endeksi (Yahoo); temettüler dahil değil', fark: 0.2 }
  };
  function ayKey(t) { var d = new Date((t + 43200) * 1000); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  function ayTxt(k) { var p = k.split('-'); return A().MON[+p[1] - 1] + ' ' + p[0]; }

  async function aylik(sym) {
    var k = 'gmi-aylik:' + sym, c = A().lsGet(k, null);
    if (c && Date.now() - c.at < 2 * 864e5 && c.b && c.b.length) return c.b;
    var G = window.GMIA;
    if (!G || !G.chart) throw new Error('veri modülü yok');
    var r = await G.chart(sym, '10y', '1mo');
    if (!r || r.err || !r.bars || r.bars.length < 13) {
      if (c && c.b) return c.b;
      throw new Error(sym + ': ' + ((r && r.err) || 'veri yok'));
    }
    var m = {}, order = [];
    r.bars.forEach(function (x) {
      var key = ayKey(x.t);
      if (!m[key]) { m[key] = [key, x.o, x.c]; order.push(key); } else m[key][2] = x.c;
    });
    var b = order.map(function (key) { return m[key]; });
    var lp = r.meta && r.meta.regularMarketPrice;
    if (lp > 0 && b.length) b[b.length - 1][2] = lp;
    A().lsSet(k, { at: Date.now(), b: b });
    return b;
  }

  async function tufe() {
    var c = A().lsGet('gmi-tufe', null);
    if (c && Date.now() - c.at < 5 * 864e5 && c.m) return c;
    var G = window.GMIA;
    try {
      var r = await G.get('https://www.tcmb.gov.tr/wps/wcm/connect/TR/TCMB+TR/Main+Menu/Istatistikler/Enflasyon+Verileri/Tuketici+Fiyatlari', 20000);
      if (r.status !== 200) return c || null;
      var text = String(r.body).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
      var re = /\b(\d{2})-(\d{4})\s+(-?\d+(?:[.,]\d+)?)\s+(-?\d+(?:[.,]\d+)?)/g, mm, out = {};
      while ((mm = re.exec(text))) out[mm[2] + '-' + mm[1]] = parseFloat(mm[4].replace(',', '.'));
      var keys = Object.keys(out).sort();
      if (keys.length < 24) return c || null;
      var res = { at: Date.now(), m: out, son: keys[keys.length - 1] };
      A().lsSet('gmi-tufe', res);
      return res;
    } catch (e) { return c || null; }
  }

  async function seri(kod) {
    var D = DCA[kod], parts = [];
    for (var i = 0; i < D.syms.length; i++) parts.push(await aylik(D.syms[i]));
    var maps = parts.map(function (b) { var m = {}; b.forEach(function (x) { m[x[0]] = x; }); return m; });
    var out = [];
    parts[0].forEach(function (x) {
      var row = maps.map(function (m) { return m[x[0]]; });
      if (row.some(function (r) { return !r; })) return;
      var o = D.f.apply(null, row.map(function (r) { return r[1]; })), c = D.f.apply(null, row.map(function (r) { return r[2]; }));
      if (o > 0 && c > 0) out.push({ k: x[0], o: o, c: c });
    });
    return out;
  }

  function hesap(s, ay, tutar, fark, T) {
    var bas = Math.max(0, s.length - ay), P = s[s.length - 1].c, k = 1 - fark / 100;
    var adet = 0, yat = 0, nokta = [];
    // enflasyon: ayın başında yatırılan paranın bugünkü karşılığı = tutar × Π(1 + aylık TÜFE) (o aydan son yayımlanan aya kadar)
    var enfK = null, enfTam = !!T;
    if (T) {
      var keys = Object.keys(T.m).sort(), cum = {}, prod = 1;
      for (var j = keys.length - 1; j >= 0; j--) { prod *= 1 + T.m[keys[j]] / 100; cum[keys[j]] = prod; }
      enfK = function (ayk) {
        if (ayk > T.son) return 1;
        if (cum[ayk] == null) { enfTam = false; return null; }
        return cum[ayk];
      };
    }
    var enfToplam = 0;
    for (var i = bas; i < s.length; i++) {
      adet += tutar / s[i].o; yat += tutar;
      var e = enfK ? enfK(s[i].k) : null;
      if (e != null) enfToplam += tutar * e;
      nokta.push({ k: s[i].k, yat: yat, deger: adet * s[i].c * k });
    }
    return { yat: yat, deger: adet * P * k, tek: yat / s[bas].o * P * k, ay: s.length - bas, bas: s[bas].k, son: s[s.length - 1].k, nokta: nokta,
      enf: enfK && enfTam ? enfToplam : null };
  }

  function cizim(n) {
    var W = 340, H = 150, L = 6, R = 6, Tp = 10, B = 18, ns = 'http://www.w3.org/2000/svg';
    var max = 0;
    n.forEach(function (p) { max = Math.max(max, p.yat, p.deger); });
    if (!(max > 0)) return null;
    var x = function (i) { return L + (W - L - R) * (n.length < 2 ? 0 : i / (n.length - 1)); }, y = function (v) { return Tp + (H - Tp - B) * (1 - v / max); };
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'dca-svg'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Yatırılan tutar ve birikimin değeri, aylara göre');
    function path(key, cls) {
      var d = n.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[key]).toFixed(1); }).join(' ');
      var pe = document.createElementNS(ns, 'path'); pe.setAttribute('d', d); pe.setAttribute('class', cls); svg.append(pe);
    }
    path('yat', 'dca-yat'); path('deger', 'dca-deger');
    [[0, 'start'], [n.length - 1, 'end']].forEach(function (q) {
      var t = document.createElementNS(ns, 'text'); t.setAttribute('x', x(q[0])); t.setAttribute('y', H - 4); t.setAttribute('text-anchor', q[1]); t.setAttribute('class', 'dca-lbl');
      t.textContent = ayTxt(n[q[0]].k); svg.append(t);
    });
    return svg;
  }

  async function dcaHesapla(e) {
    if (e) e.preventDefault();
    var kod = $('dca-varlik').value, D = DCA[kod], P = A().parseTr, msg = $('dca-msg'), out = $('dca-sonuc');
    var tutar = P($('dca-tutar').value), yil = +$('dca-yil').value, fark = $('dca-fark').value.trim() ? P($('dca-fark').value) : D.fark;
    if (!tutar || tutar <= 0) { msg.textContent = 'Aylık tutarı yaz (ör. 2.000).'; return; }
    if (fark == null || fark < 0 || fark > 20) { msg.textContent = 'Alış-satış farkını %0 ile %20 arasında yaz.'; return; }
    msg.textContent = 'Geçmiş fiyatlar alınıyor…';
    A().clear(out);
    var s, T = null;
    try { s = await seri(kod); } catch (err) { msg.textContent = 'Geçmiş fiyatlar alınamadı: ' + (err && err.message ? err.message : err) + '. İnternet bağlantısını kontrol edip yeniden dene.'; return; }
    if (!s || s.length < 13) { msg.textContent = 'Yeterli geçmiş veri yok.'; return; }
    try { T = await tufe(); } catch (err) { T = null; }
    msg.textContent = '';
    var ay = yil * 12, h = hesap(s, ay, tutar, fark, T), card = el('div', 'card dca-card');
    card.append(el('div', 'pname', 'Her ay ' + num(tutar, 0) + ' TL ile ' + D.ad + ' alsaydın (başlangıç ' + ayTxt(h.bas) + ', ' + h.ay + ' alım)'));
    if (h.ay < ay) card.append(el('div', 'pmeta', 'Bu varlık için ' + yil + ' yıllık veri yok; ' + h.ay + ' ay hesaplandı.'));
    var g = 100 * (h.deger / h.yat - 1);
    var grid = el('div', 'dca-grid');
    [['Yatırdığın', tl(h.yat), ''], ['Bugünkü değeri', tl(h.deger), dirCls(g)], ['Getiri', pct(g), dirCls(g)],
      ['Tek seferde başta yatırsaydın', tl(h.tek) + ' (' + pct(100 * (h.tek / h.yat - 1)) + ')', '']].forEach(function (r) {
      var c = el('div', 'dca-cell'); c.append(el('span', 'pmeta', r[0]), el('strong', r[2] ? 'dca-v ' + r[2] : 'dca-v', r[1])); grid.append(c);
    });
    card.append(grid);
    if (h.enf) {
      var fe = 100 * (h.deger / h.enf - 1);
      card.append(el('div', 'item-detail', 'Enflasyona göre: yatırdığın paranın bugünkü karşılığı ' + tl(h.enf) + ' (TÜFE, son yayımlanan ay ' + ayTxt(T.son) + '). Birikimin bunun ' +
        (fe >= 0 ? pct(fe) + ' üstünde: alım gücünü korumuş.' : pct(fe) + ' altında: alım gücünü korumamış.')));
    } else {
      card.append(el('div', 'pmeta', 'Enflasyon karşılaştırması yapılamadı: TÜFE verisi (TCMB) ' + (T ? 'bu dönemin tamamı için bulunamadı.' : 'alınamadı.')));
    }
    var svg = cizim(h.nokta);
    if (svg) {
      card.append(svg);
      var lg = el('div', 'dca-lg');
      lg.append(el('span', 'dca-k dca-k-yat', 'Yatırılan'), el('span', 'dca-k dca-k-deger', 'Birikimin değeri'));
      card.append(lg);
    }
    card.append(el('div', 'pmeta', 'Her ayın ilk işlem günündeki açılış fiyatından alındı; bugünkü değerden alış-satış farkı %' + num(fark, 2) + ' bir kez düşüldü. Fiyat: ' + D.kaynak +
      '. Vergi, komisyon ve saklama masrafı dahil değil. Geçmiş sonuç geleceği göstermez; bu bir hesaptır, öneri değildir.'));
    out.append(card);
  }

  var farkElle = false;
  function farkVarsayilan() {
    if (farkElle) return;
    var kod = $('dca-varlik').value, D = DCA[kod], mk = A().makasGet && A().makasGet();
    var v = D.mk && mk && mk.kayip ? mk.kayip : D.fark;
    $('dca-fark').value = num(v, 2);
    $('dca-fark').title = D.mk && mk && mk.kayip ? 'Alış-satış farkı hesabından (' + mk.tarih + ')' : 'Varsayılan tahmin; kendi bankanın ya da kuyumcunun farkını yaz';
  }

  function render() { if (A() && $('bk-list')) renderListe(); }

  function init() {
    if (!$('bk-form') || !A()) return;
    formHazirla();
    $('dca-form').addEventListener('submit', dcaHesapla);
    $('dca-varlik').addEventListener('change', function () { farkElle = false; farkVarsayilan(); });
    $('dca-fark').addEventListener('input', function () { farkElle = true; });
    document.addEventListener('gmi:makas', farkVarsayilan);
    farkVarsayilan();
    render();
    document.addEventListener('gmi:data', render);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Özet ekranı için: toplam bugünkü değer ve alış fiyatı girilen kayıtlarda kâr/zarar (birikim listesiyle aynı hesap)
  function ozet() {
    var l = liste();
    if (!l.length) return null;
    var top = 0, mal = 0, malDeger = 0, eksik = 0;
    l.forEach(function (x) {
      var bd = birimDeger(x.tur);
      if (!bd) { eksik++; return; }
      var d = bd.v * x.miktar; top += d;
      if (x.maliyet) { mal += x.maliyet * x.miktar; malDeger += d; }
    });
    return { adet: l.length, top: top, eksik: eksik, kz: mal > 0 ? malDeger - mal : null, kzPct: mal > 0 ? 100 * (malDeger / mal - 1) : null };
  }
  window.GMIBIRIKIM = { render: render, hesap: hesap, tufe: tufe, seri: seri, ozet: ozet };
})();
