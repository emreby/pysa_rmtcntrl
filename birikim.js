/* Birikim sekmesi: birikim takibi ve düzenli alım hesabı.
   Birikim: kullanıcının girdiği varlıklar, yalnız bu telefonda (localStorage 'gmi-birikim'; satışlar 'gmi-birikim-satis';
     mevduat karşılaştırmasının faizi 'gmi-mevduat').
     Türler: gram, çeyrek, yarım, tam, Ata altını, 22 ayar bilezik (gram), gümüş, dolar, euro; ayrıca izleme listesindeki BIST
     hisseleri ve kripto paralar (Piyasalar'dan eklenir).
     Bugünkü değer satarken alınacak fiyatla: altında Truncgil alışı; 22 ayar bilezikte Altınkaynak'ın 22 ayar alışı (yoksa gram
     alışı × 0,916); dövizde serbest piyasa alışı; hissede Yahoo fiyatı (≈15 dk gecikmeli); kriptoda Yahoo dolar fiyatı × dolar alışı.
     Kuyumcu fiyat defterinde aynı ürün için kayıt varsa kuyumcunun alışıyla tahmini değer de gösterilir.
     Kâr/zarar ayrımı (alış ve satış fiyatı olan türlerde): zarar = alıştan beri piyasa hareketi − alırken ödenen fark.
       alırken ödenen fark = ödenen birim fiyat − alış anındaki piyasa alışı
                           = (ödenen − piyasa satışı: kuyumcu/banka farkı) + (piyasa satışı − piyasa alışı: alış-satış farkı)
       piyasa hareketi     = bugünkü piyasa alışı − alış anındaki piyasa alışı
     Alış anındaki piyasa fiyatı: kayıt alış günü girildiyse o anki fiyat kayda yazılır ('piyasa'); eski tarihli kayıtta
     bugünkü fiyat, o günden bu yana gram altının (dövizde kurun) günlük kapanış hareketiyle geri ölçeklenir (yaklaşık, saklanmaz).
     Başa baş: fiyatın ödenen fiyata çıkması; fiyat defterinde kayıt varsa kuyumcuya satarak başa baş da. 20 işlem günü içinde
     başa başa en az bir kez değme ve 20 gün sonra üstünde olma olasılığı GMIAPP.esikOlasilik ile (tahmin.js'in dağılımı; sikkede
     ve bilezikte gram altının serisi). Olası aralıktır, yön tahmini değildir.
     Satış: kısmi ya da tam; gerçekleşen kâr/zarar = (satış birim fiyatı − ödenen birim fiyat) × miktar. Satış geri alınabilir.
     Karşılaştırma (alış tarihi ve fiyatı olan kayıtlarda): aynı para TÜFE kadar artsaydı (TCMB aylık TÜFE, son yayımlanan aya
     kadar; alış ayı kalan günleri oranında), o gün dolara çevrilseydi (o günün dolar satışı yaklaşık; bugün dolar alışıyla
     bozdurulur), 32 günlük vadeli mevduatta yenilenseydi (kullanıcının yazdığı yıllık net faizle).
   Düzenli alım: Yahoo aylık verisiyle her ayın ilk işlem günü açılışından alım; alış-satış farkı bir kez düşülür.
     Enflasyon karşılaştırması TCMB'nin yayımladığı TÜFE aylık değişim tablosundan (TÜİK verisi). */
(function () {
  'use strict';
  var KEY = 'gmi-birikim', KEY_S = 'gmi-birikim-satis', KEY_M = 'gmi-mevduat', OZ = 31.1034768, MILYEM22 = 0.916;
  var ALTIN_TUR = ['GRAM', 'CEYREK', 'YARIM', 'TAM', 'ATA', 'B22', 'GUMUS_TL'], DOVIZ_TUR = ['USD', 'EUR'];
  var EK = { B22: { ad: '22 ayar bilezik', miktar: 'gram' } };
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
  function oranTxt(p) { return p == null ? '—' : (p < 0.01 ? '%1\'den az' : (p > 0.99 ? '%99\'dan fazla' : '%' + Math.round(p * 100))); }
  function btn(txt, ana) { var b = el('button', 'btn btn-sm' + (ana ? '' : ' btn-ghost'), txt); b.type = 'button'; return b; }
  function sayiGiris(v) { return v == null ? '' : String(+(+v).toFixed(8)).replace('.', ','); }
  function miktarTxt(v) {
    if (v % 1 === 0) return num(v, 0);
    var s = num(v, Math.abs(v) >= 100 ? 2 : (Math.abs(v) >= 1 ? 4 : 8));
    return s.indexOf(',') >= 0 ? s.replace(/0+$/, '').replace(/,$/, '') : s;
  }
  function kriptoDp(v) { return v == null ? 2 : (v >= 1000 ? 0 : (v >= 1 ? 2 : (v >= 0.01 ? 4 : 6))); }

  /* ---------------- türler ---------------- */
  function dinamik(tur) { return /^Y:/.test(String(tur)); }
  function hisseMi(tur) { return dinamik(tur) && /\.IS$/i.test(tur); }
  function kriptoMu(tur) { return tur === 'BTC' || (dinamik(tur) && /-USD$/i.test(tur)); }
  function kodu(tur) { return tur === 'BTC' ? 'BTC' : String(tur).slice(2).replace(/\.IS$/i, '').replace(/-USD$/i, ''); }
  function adi(tur) {
    if (EK[tur]) return EK[tur].ad;
    var V = A().VARLIK[tur];
    if (V && V.ad) return V.ad;
    return dinamik(tur) ? kodu(tur) : tur;
  }
  function miktarBirimi(tur) {
    if (EK[tur]) return EK[tur].miktar;
    if (hisseMi(tur)) return 'adet';
    if (kriptoMu(tur)) return kodu(tur);
    return (A().VARLIK[tur] || {}).miktar || '';
  }
  function dpOf(tur) { return tur === 'USD' || tur === 'EUR' ? 4 : 2; }
  var DOVIZ = { USD: 1, EUR: 1 };
  var YEREL = { GRAM: 1, CEYREK: 1, YARIM: 1, TAM: 1, ATA: 1, GUMUS_TL: 1 };          // alarmda alış fiyatı seçilebilenler
  var DEFTERDE = { GRAM: 1, CEYREK: 1, YARIM: 1, TAM: 1, ATA: 1, B22: 1 };            // kuyumcu fiyat defterindeki ürünler
  var BASINA = { adet: 'adet', gram: 'gram', '$': 'dolar', '€': 'euro' };
  // Olasılık serisi: sikke ve bilezikte gram altın (sikkenin türevini app.js çözer), dövizde kur, hissede kendi serisi (yüklüyse)
  var OLAS = { GRAM: 'GRAM', CEYREK: 'CEYREK', YARIM: 'YARIM', TAM: 'TAM', ATA: 'ATA', B22: 'GRAM', USD: 'USDTRY', EUR: 'EURTRY' };
  function olasKey(tur) { return OLAS[tur] || (hisseMi(tur) ? tur : null); }

  /* ---------------- kayıtlar ---------------- */
  function liste() { return A().lsGet(KEY, []); }
  function kaydet(l) { A().lsSet(KEY, l); }
  function satislar() { return A().lsGet(KEY_S, []); }
  function satisKaydet(l) { A().lsSet(KEY_S, l); }
  function mevduatFaizi() { var m = A().lsGet(KEY_M, null); return m && m.faiz > 0 ? m.faiz : null; }
  function p2(x) { return ('0' + x).slice(-2); }
  function bugunStr() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function zaman() { var d = new Date(); return bugunStr() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function yeniId(on) { return on + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function yuvarla(v) { return Math.round(v * 100) / 100; }
  function yuvarla8(v) { return Math.round(v * 1e8) / 1e8; }
  function gunFarki(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }

  /* ---------------- fiyatlar ---------------- */
  // 22 ayar bilezik (gram): Altınkaynak'ın 22 ayar alış ve satışı; yoksa ya da gram alışı × 0,916'dan %25'ten fazla uzaksa gram × 0,916
  function fiyatB22() {
    var d = A().data() || {}, g = d.local && d.local.gram, ak = d.ak && d.ak.altin, ref = g ? g[0] * MILYEM22 : null;
    if (ak && ak.length) {
      var x = ak.filter(function (y) { return /22\s*ayar/i.test(y.ad || '') && !/eski|hurda/i.test(y.ad || ''); })[0];
      if (x && x.alis > 0 && x.satis >= x.alis && (!ref || Math.abs(x.alis / ref - 1) < 0.25)) {
        return { v: x.alis, alis: x.alis, satis: x.satis, time: x.saat || '', src: 'alış · Altınkaynak, ' + x.ad, kaynak: 'Altınkaynak' };
      }
    }
    if (g) return { v: ref, alis: ref, satis: g[1] * MILYEM22, time: d.local.time || '', src: 'alış · gram altın × 0,916 (Truncgil)', kaynak: 'Truncgil, gram × 0,916' };
    return null;
  }
  function dolarAlis() { var u = A().fiyat('USD', 'alis'); return u ? (u.alis != null ? u.alis : u.v) : null; }
  // Satarken alınacak birim fiyat (TL); kisa: özet kartındaki kaynak listesi için
  function birimDeger(tur) {
    if (tur === 'B22') { var b = fiyatB22(); return b ? { v: b.v, src: b.src, time: b.time, kisa: b.kaynak + (b.time ? ' ' + b.time : '') } : null; }
    var f = A().fiyat(tur, 'alis');
    if (!f || !((f.alis != null ? f.alis : f.v) > 0)) return null;
    if (kriptoMu(tur)) {
      var u = dolarAlis();
      if (!u) return null;
      return { v: f.v * u, usd: f.v, src: 'Yahoo Finance' + (f.time ? ' ' + f.time : '') + ' × dolar alışı', time: f.time, kisa: 'Yahoo Finance (kripto, dolar alışıyla)' };
    }
    if (dinamik(tur)) {
      var bi = window.GMIVARLIK && window.GMIVARLIK.bilgi ? window.GMIVARLIK.bilgi(tur) : null;
      return { v: f.v, src: 'Yahoo Finance' + (f.time ? ', ' + f.time : '') + (bi && bi.tur ? ', ' + bi.tur : ''), time: f.time, kisa: 'Yahoo Finance (hisse)' };
    }
    return { v: f.alis != null ? f.alis : f.v, src: f.src, time: f.time, kisa: f.src.replace(/^alış · /, '') + (f.time ? ' ' + f.time : '') };
  }
  function fiyatKontrol(tur, c) {
    var bd = birimDeger(tur);
    if (c && bd && (c / bd.v > 3 || c / bd.v < 0.05)) return 'Birim fiyat bugünkü fiyattan çok farklı (' + num(bd.v, dpOf(tur)) + ' TL). Toplam tutarı değil, bir birimin fiyatını yaz.';
    return null;
  }

  /* ---------------- kâr/zarar ayrımı ---------------- */
  // Şu anki piyasa alış ve satışı; ikisi birden yoksa (hisse, kripto, teorik gram) ayrım yapılmaz
  function piyasaSimdi(tur) {
    if (dinamik(tur) || kriptoMu(tur)) return null;
    var f = tur === 'B22' ? fiyatB22() : A().fiyat(tur, 'alis');
    if (!f || !(f.alis > 0) || !(f.satis > 0)) return null;
    return { alis: f.alis, satis: f.satis, time: f.time || '', kaynak: f.kaynak || (/TCMB/.test(f.src || '') ? 'TCMB' : 'Truncgil') };
  }
  function anlik(tur, kay) { var p = piyasaSimdi(tur); return p ? { alis: p.alis, satis: p.satis, time: p.time, kaynak: p.kaynak, t: zaman(), kay: kay } : null; }

  // Eski tarihli kayıtta alış günündeki piyasa (yaklaşık): bugünkü fiyat × (o günün kapanışı ÷ son kapanış)
  var SERI = { GRAM: 'GRAM', CEYREK: 'GRAM', YARIM: 'GRAM', TAM: 'GRAM', ATA: 'GRAM', B22: 'GRAM', USD: 'USDTRY', EUR: 'EURTRY' };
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
  // Bugün tarihli ama piyasa fiyatı yazılmamış kayıtlar (önceki sürümde girilenler, düzeltilenler): o anki fiyatı bir kez yaz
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
    var ne = (ref.kaynak || 'Truncgil') + (ref.time ? ' ' + ref.time : '');
    if (ref.kay === 'sonra') return 'Alış günündeki piyasa: ' + fy + ' (' + ne + '; kayıttan sonra alındı, yaklaşık).';
    return 'Alış anındaki piyasa: ' + fy + ' (' + ne + ', kayıt anı).';
  }
  function ayrimKutu(x, ref, now, z) {
    var dp = dpOf(x.tur), box = el('div', 'bk-ayrim'), bas = ayrimBaslik(z, x.maliyet * x.miktar);
    var kp = 100 * (x.maliyet / ref.satis - 1), bf = x.maliyet - ref.satis, bs = BASINA[miktarBirimi(x.tur)] || 'birim';
    var satici = DOVIZ[x.tur] ? 'Banka/büro farkı' : (x.tur === 'B22' ? 'Kuyumcu farkı (işçilik dahil)' : 'Kuyumcu farkı');
    if (bas) box.append(el('p', 'bk-ayrim-bas', bas));
    box.append(satir('Alırken ödenen fark', z.fark));
    box.append(satir(kp >= 0 ? satici + ': ' + bs + ' başına ' + num(bf, dp) + '\u00a0TL (piyasa satışının %\u2060' + num(kp, 2) + ' üstü)'
      : 'Piyasa satışından ucuza aldın: ' + bs + ' başına ' + num(-bf, dp) + '\u00a0TL', z.kuy, true));
    box.append(satir('Piyasada alış-satış farkı', z.mk, true));
    box.append(satir('Alıştan beri piyasa hareketi', z.har));
    box.append(el('div', 'pmeta', refNot(x, ref)));
    return box;
  }

  /* ---------------- başa baş ve olasılığı ---------------- */
  // simdi: { v: bugünkü birim fiyat, ad: 'piyasa alışı' | 'fiyat', in: tamlayan hâli }
  function basabasKutu(x, simdi, D) {
    var dp = dpOf(x.tur), m = x.maliyet, g = 100 * (m / simdi.v - 1), box = el('div', 'bk-basabas');
    box.append(el('div', null, g > 0.005 ? 'Başa baş: ' + simdi.ad + ' ' + num(m, dp) + ' TL olunca (bugünden ' + pct(g) + ').'
      : simdi.ad.charAt(0).toLocaleUpperCase('tr-TR') + simdi.ad.slice(1) + ' ödediğin fiyatın üstünde (başa baş ' + num(m, dp) + ' TL).'));
    var k = null;
    if (D && D.oran > 0) {
      k = m / D.oran;
      var gk = 100 * (k / simdi.v - 1);
      box.append(el('div', 'pmeta', 'Kuyumcuna satarak başa baş: ' + simdi.ad + ' yaklaşık ' + num(k, dp) + ' TL ' + (gk > 0.005 ? 'olunca (bugünden ' + pct(gk) + ')' : '(şu an üstünde)') +
        '; fiyat defterindeki ' + D.ad + ' kaydına göre.'));
    }
    var ok = g > 0.005 ? olasKey(x.tur) : null, O = ok && A().esikOlasilik ? A().esikOlasilik(ok, m / simdi.v, 20) : null;
    if (O && O.ust != null && O.deg != null) {
      var ol = el('div', 'bk-olas');
      ol.append(el('div', null, '1 ay (20 işlem günü) içinde ' + simdi.in + ' en az bir kez başa başa çıkma olasılığı ' + oranTxt(O.deg) +
        '; 1 ay sonra başa başın üstünde olma olasılığı ' + oranTxt(O.ust) + '.'));
      if (k && k > simdi.v) {
        var Ok = A().esikOlasilik(ok, k / simdi.v, 20);
        if (Ok && Ok.ust != null && Ok.deg != null) ol.append(el('div', null, 'Kuyumcuna satarak başa baş için: 1 ay içinde ' + oranTxt(Ok.deg) + ', 1 ay sonra ' + oranTxt(Ok.ust) + '.'));
      }
      ol.append(el('div', 'pmeta', 'Son ' + num(O.yil, 1) + ' yılın günlük hareketlerinden hesaplanır' + (OLAS[x.tur] === 'GRAM' || /^(CEYREK|YARIM|TAM|ATA)$/.test(x.tur) ? ' (gram altının serisi)' : '') +
        '; olası aralıktır, yön tahmini değildir. Kısa vadede alıp satarken ödenen fark bu olasılıkları düşürür.'));
      box.append(ol);
    }
    var alarmAlan = YEREL[x.tur] ? 'alis' : (hisseMi(x.tur) ? null : false);
    if (g > 0.005 && alarmAlan !== false && window.GMIALARM && window.GMIALARM.hazirla) {
      var row = el('div', 'btn-row'), b = btn('Bu fiyata alarm kur');
      b.addEventListener('click', function () { window.GMIALARM.hazirla({ asset: x.tur, field: alarmAlan, dir: 'ust', price: m, note: 'Başa baş: ' + adi(x.tur) }); });
      row.append(b); box.append(row);
    }
    return box;
  }
  function defterIpucu(x) {
    var box = el('div', 'bk-ipucu'), row = el('div', 'btn-row'), b = btn('Fiyat defterine yaz');
    box.append(el('div', null, 'Kuyumcuna geri satsan eline ne geçer? Kuyumcunun alış fiyatını fiyat defterine yazarsan burada gösteririm.'));
    b.addEventListener('click', function () { window.GMIDEFTER.hazirla(x.tur, x.tarih === bugunStr() ? x.maliyet : null); });
    row.append(b); box.append(row);
    return box;
  }
  // Bugünün özeti için: kuyumcuda alıp satmanın toplam farkı (oran). Önce fiyat defteri (kuyumcunun alış ve satışı),
  // yoksa bu üründeki son alımın piyasa satışına farkı (bugün alıp piyasa alışından satmış gibi). Bilinmiyorsa null.
  function alSatFarki(tur) {
    var now = piyasaSimdi(tur);
    if (!now) return null;
    var df = window.GMIDEFTER && window.GMIDEFTER.oranlar ? window.GMIDEFTER.oranlar(tur) : null;
    if (df && df.alis > 0 && df.satis > 0) { var g0 = now.satis * df.satis / (now.alis * df.alis) - 1; return g0 > 0 ? { g: g0, kaynak: 'fiyat defterine göre' } : null; }
    var son = liste().filter(function (x) { return x.tur === tur && x.maliyet > 0 && x.piyasa && x.piyasa.satis > 0; })
      .sort(function (a, b) { return String(b.tarih || '').localeCompare(String(a.tarih || '')); })[0];
    if (!son) return null;
    var g = now.satis * (son.maliyet / son.piyasa.satis) / now.alis - 1;
    return g > 0 ? { g: g, kaynak: 'son alımına göre' } : null;
  }

  /* ---------------- karşılaştırma: enflasyon, dolar, mevduat ---------------- */
  var tufeIstendi = false;
  function tufeOnbellek() {
    var c = A().lsGet('gmi-tufe', null);
    if ((!c || Date.now() - c.at > 5 * 864e5) && !tufeIstendi && window.GMIA && window.GMIA.get) {
      tufeIstendi = true;
      tufe().then(function (r) { if (r && r.m && (!c || r.at !== c.at)) render(); }).catch(function () { /* yok say */ });
    }
    return c && c.m && c.son ? c : null;
  }
  function ayEkle(a) { var y = +a.slice(0, 4), m = +a.slice(5, 7); return m === 12 ? (y + 1) + '-01' : y + '-' + p2(m + 1); }
  // Alış gününden son yayımlanan aya kadar TÜFE çarpanı (alış ayı, kalan günleri oranında). Bir ay eksikse null.
  function enfCarpani(T, tarih) {
    var ay = tarih.slice(0, 7);
    if (ay > T.son) return { k: 1, son: T.son, bos: true };
    var k = 1, n = 0;
    for (var a = ay; a <= T.son && n < 600; a = ayEkle(a), n++) {
      var r = T.m[a];
      if (r == null || !isFinite(r)) return null;
      if (a === ay) {
        var gun = +tarih.slice(8, 10), ayGun = new Date(Date.UTC(+tarih.slice(0, 4), +tarih.slice(5, 7), 0)).getUTCDate();
        k *= Math.pow(1 + r / 100, (ayGun - gun + 1) / ayGun);
      } else k *= 1 + r / 100;
    }
    return { k: k, son: T.son, bos: false };
  }
  function dolarAlternatif(tarih, mal) {
    var u = A().fiyat('USD', 'alis');
    if (!u || !(u.alis > 0) || !(u.satis > 0)) return null;
    var now = { alis: u.alis, satis: u.satis }, ref = tarih >= bugunStr() ? now : seriTahmini({ tur: 'USD', tarih: tarih }, now);
    if (!ref) return null;
    return { deger: mal / ref.satis * now.alis, yaklasik: ref !== now };
  }
  function karsilastir(x, mal, deger, T, faiz, bugun) {
    if (!x.tarih || x.tarih > bugun) return null;
    var K = { gun: gunFarki(x.tarih, bugun), mal: mal, deger: deger, enf: null, dolar: null, mev: null, faiz: faiz, tarih: x.tarih, tufeVar: !!T };
    if (T) { var e = enfCarpani(T, x.tarih); if (e) K.enf = { deger: mal * e.k, son: e.son, bos: e.bos }; }
    if (x.tur === 'USD') K.dolar = { deger: deger, ayni: true };
    else K.dolar = dolarAlternatif(x.tarih, mal);
    if (faiz) K.mev = mal * Math.pow(1 + faiz / 100 * 32 / 365, K.gun / 32);
    return K;
  }
  function karsiSatir(etiket, alt, deger) {
    var r = el('div', 'bk-satir'), sol = el('span', null, etiket);
    if (deger != null && alt > 0) {
      var f = 100 * (deger / alt - 1);
      sol.append(el('small', 'bk-karsi-f ' + dirCls(f), f >= 0 ? 'birikimin bundan %' + num(f, 1) + ' önde' : 'birikimin bundan %' + num(-f, 1) + ' geride'));
    }
    r.append(sol, el('b', null, tl(alt)));
    return r;
  }
  function karsiHukum(K) {
    if (K.enf && !K.enf.bos) {
      var f = 100 * (K.deger / K.enf.deger - 1);
      return f >= 0 ? 'Enflasyona göre alım gücün %' + num(f, 1) + ' arttı.' : 'Enflasyona göre alım gücün %' + num(-f, 1) + ' azaldı.';
    }
    if (K.enf && K.enf.bos) return 'Alımdan bu yana enflasyon verisi henüz yayımlanmadı.';
    return K.tufeVar ? 'Bu dönem için enflasyon verisi eksik.' : 'Enflasyon verisi (TCMB) henüz alınamadı.';
  }
  function karsiKutu(K, baslik, acik) {
    var d = el(acik ? 'div' : 'details', acik ? 'bk-karsi bk-karsi-acik' : 'bk-karsi'), box = el('div', 'bk-ayrim');
    d.append(el(acik ? 'div' : 'summary', acik ? 'bk-ayrim-bas' : null, baslik));
    box.append(el('p', 'bk-ayrim-bas', karsiHukum(K)));
    box.append(karsiSatir(acik ? 'Birikiminin bugünkü değeri' : 'Bugünkü değeri', K.deger, null));
    if (K.enf) box.append(karsiSatir('Enflasyon kadar artsaydı' + (K.enf.bos ? '' : ' (TÜFE, son ay ' + ayTxt(K.enf.son) + ')'), K.enf.deger, K.deger));
    if (K.dolar && !K.dolar.ayni) box.append(karsiSatir('O gün dolar alsaydın' + (K.dolar.yaklasik ? ' (yaklaşık)' : ''), K.dolar.deger, K.deger));
    if (K.mev != null) box.append(karsiSatir('Mevduatta tutsaydın (%' + num(K.faiz, 2) + ' net, 32 günlük)', K.mev, K.deger));
    box.append(el('div', 'pmeta', (acik ? '' : 'Alış ' + tarihTxt(K.tarih) + ', ' + K.gun + ' gün önce. ') +
      'Enflasyon: TCMB\'nin yayımladığı aylık TÜFE (alış ayı kalan günleri oranında; henüz yayımlanmayan aylar dahil değil). Dolar: o günün dolar satışıyla alınıp bugünkü dolar alışıyla bozdurulmuş gibi. ' +
      (K.mev != null ? 'Mevduat: yazdığın yıllık net faizle, her 32 günde faiziyle yenilenmiş gibi.' : 'Mevduatla karşılaştırmak için özet kartına yıllık net faizi yaz.')));
    d.append(box);
    return d;
  }
  function faizFormu(faiz) {
    var f = el('form', 'bk-faiz'), lb = el('label', null, 'Mevduat faizi (yıllık, net %)'), i = el('input'), b = btn(faiz ? 'Güncelle' : 'Kaydet'), m = el('span', 'pmeta');
    i.inputMode = 'decimal'; i.placeholder = 'ör. 40'; i.value = faiz ? sayiGiris(faiz) : ''; i.setAttribute('aria-label', 'Mevduat faizi, yıllık net yüzde');
    b.type = 'submit';
    lb.append(i); f.append(lb, b, m);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!i.value.trim()) { A().lsSet(KEY_M, null); render(); return; }
      var v = A().parseTr(i.value);
      if (!v || v <= 0 || v > 200) { m.textContent = 'Yüzde olarak yaz (ör. 40).'; return; }
      A().lsSet(KEY_M, { faiz: v, t: zaman() }); render();
    });
    return f;
  }

  /* ---------------- düzeltme ve satış ---------------- */
  function alan(etiket, input) { var l = el('label', null, etiket); l.append(input); return l; }
  function girdi(deger, ph, tip) { var i = el('input'); if (tip) i.type = tip; else i.inputMode = 'decimal'; if (ph) i.placeholder = ph; if (deger != null) i.value = deger; return i; }
  function duzenForm(x) {
    var f = el('form', 'frm bk-inline'), P = A().parseTr, dp = dpOf(x.tur), r1 = el('div', 'frm-row'), r2 = el('div', 'frm-row');
    var mik = girdi(sayiGiris(x.miktar)), mal = girdi(x.maliyet ? num(x.maliyet, dp) : '', 'isteğe bağlı'), tar = girdi(x.tarih || '', null, 'date'), not = girdi(x.not || '', 'isteğe bağlı', 'text');
    not.maxLength = 60;
    r1.append(alan('Miktar (' + miktarBirimi(x.tur) + ')', mik), alan('Ödediğin birim fiyat (TL)', mal));
    r2.append(alan('Alış tarihi', tar), alan('Not', not));
    var br = el('div', 'btn-row'), kay = btn('Kaydet', true), vaz = btn('Vazgeç'), msg = el('p', 'pmeta');
    kay.type = 'submit'; msg.setAttribute('role', 'status');
    vaz.addEventListener('click', render);
    br.append(kay, vaz);
    f.append(el('div', 'bk-inline-bas', 'Kaydı düzelt'), r1, r2, br, msg);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = P(mik.value), c = mal.value.trim() ? P(mal.value) : null, t = tar.value || '';
      if (!m || m <= 0) { msg.textContent = 'Miktarı yaz.'; return; }
      if (mal.value.trim() && (!c || c <= 0)) { msg.textContent = 'Ödediğin birim fiyatı sayı olarak yaz ya da boş bırak.'; return; }
      if (t > bugunStr()) { msg.textContent = 'Alış tarihi ileri bir gün olamaz.'; return; }
      var h = fiyatKontrol(x.tur, c);
      if (h) { msg.textContent = h; return; }
      var l = liste(), y = l.filter(function (z) { return z.id === x.id; })[0];
      if (!y) { render(); return; }
      if ((y.tarih || '') !== t) delete y.piyasa;   // alış anının piyasa fiyatı artık bilinmiyor (bugünse yeniden yazılır)
      y.miktar = yuvarla8(m); y.maliyet = c; y.tarih = t; y.not = not.value.trim();
      kaydet(l); render();
    });
    return f;
  }
  function satisForm(x) {
    var f = el('form', 'frm bk-inline'), P = A().parseTr, dp = dpOf(x.tur), bd = birimDeger(x.tur), r1 = el('div', 'frm-row'), r2 = el('div', 'frm-row');
    var D = DEFTERDE[x.tur] && window.GMIDEFTER && window.GMIDEFTER.oran ? window.GMIDEFTER.oran(x.tur) : null;
    var mik = girdi(sayiGiris(x.miktar)), fy = girdi('', bd ? 'ör. ' + num(bd.v, dp) : ''), tar = girdi(bugunStr(), null, 'date');
    r1.append(alan('Satılan miktar (' + miktarBirimi(x.tur) + ')', mik), alan('Satış birim fiyatı (TL)', fy));
    r2.append(alan('Satış tarihi', tar));
    var br = el('div', 'btn-row'), kay = btn('Satışı kaydet', true), vaz = btn('Vazgeç'), msg = el('p', 'pmeta');
    kay.type = 'submit'; msg.setAttribute('role', 'status');
    vaz.addEventListener('click', render);
    br.append(kay, vaz);
    var ip = 'Eline geçen bir birimin fiyatını yaz (kuyumcunun ya da bankanın ödediği).' + (bd ? ' Şu an ' + (piyasaSimdi(x.tur) ? 'piyasa alışı ' : 'fiyat ') + num(bd.v, dp) + ' TL' +
      (D ? '; fiyat defterine göre kuyumcun yaklaşık ' + num(bd.v * D.oran, dp) + ' TL verir' : '') + '.' : '');
    f.append(el('div', 'bk-inline-bas', 'Satış kaydet'), el('div', 'pmeta', ip), r1, r2, br, msg);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = P(mik.value), p = P(fy.value), t = tar.value || bugunStr();
      if (!m || m <= 0) { msg.textContent = 'Satılan miktarı yaz.'; return; }
      if (m > x.miktar * (1 + 1e-9)) { msg.textContent = 'Elindekinden fazla satamazsın (' + miktarTxt(x.miktar) + ' ' + miktarBirimi(x.tur) + ').'; return; }
      if (!p || p <= 0) { msg.textContent = 'Satış birim fiyatını yaz.'; return; }
      var h = fiyatKontrol(x.tur, p);
      if (h) { msg.textContent = h; return; }
      if (t > bugunStr()) { msg.textContent = 'Satış tarihi ileri bir gün olamaz.'; return; }
      if (x.tarih && t < x.tarih) { msg.textContent = 'Satış tarihi alış tarihinden önce olamaz.'; return; }
      var l = liste(), y = l.filter(function (z) { return z.id === x.id; })[0];
      if (!y) { render(); return; }
      var s = { id: yeniId('s'), kid: y.id, tur: y.tur, miktar: yuvarla8(Math.min(m, y.miktar)), fiyat: p, tarih: t, maliyet: y.maliyet || null, alisTarih: y.tarih || '', not: y.not || '' };
      if (y.piyasa) s.piyasa = y.piyasa;
      var kalan = yuvarla8(y.miktar - s.miktar);
      if (kalan <= 0) l = l.filter(function (z) { return z.id !== y.id; }); else y.miktar = kalan;
      kaydet(l);
      var sl = satislar(); sl.push(s); satisKaydet(sl);
      sonSatis = s.id;
      render();
      var kart = $('bk-satislar');
      if (kart && kart.scrollIntoView) kart.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    return f;
  }
  function kayitButonlari(x) {
    var row = el('div', 'btn-row'), duz = btn('Düzenle'), sat = btn('Sat'), sil = btn('Sil');
    duz.addEventListener('click', function () { var f = duzenForm(x); row.replaceWith(f); f.querySelector('input').focus(); });
    sat.addEventListener('click', function () { var f = satisForm(x); row.replaceWith(f); f.querySelectorAll('input')[1].focus(); });
    sil.addEventListener('click', function () {
      if (sil.dataset.onay !== '1') { sil.dataset.onay = '1'; sil.textContent = 'Silmek için yeniden dokun'; return; }
      kaydet(liste().filter(function (y) { return y.id !== x.id; }));
      render();
    });
    row.append(duz, sat, sil);
    return row;
  }
  var sonSatis = null;
  function gerceklesen() {
    var kz = 0, n = 0, eksik = 0;
    satislar().forEach(function (s) { if (s.maliyet > 0) { kz += (s.fiyat - s.maliyet) * s.miktar; n++; } else eksik++; });
    return { kz: kz, n: n, eksik: eksik };
  }
  function geriAl(s) {
    var l = liste(), y = l.filter(function (z) { return z.id === s.kid; })[0];
    if (y && (y.maliyet || null) === (s.maliyet || null) && (y.tarih || '') === (s.alisTarih || '')) y.miktar = yuvarla8(y.miktar + s.miktar);
    else {
      var z = { id: y ? yeniId('b') : (s.kid || yeniId('b')), tur: s.tur, miktar: s.miktar, maliyet: s.maliyet || null, tarih: s.alisTarih || '', not: s.not || '' };
      if (s.piyasa) z.piyasa = s.piyasa;
      l.push(z);
    }
    kaydet(l);
    satisKaydet(satislar().filter(function (z) { return z.id !== s.id; }));
    render();
  }
  function renderSatislar() {
    var box = $('bk-satislar');
    if (!box) return;
    A().clear(box);
    var l = satislar();
    if (!l.length) return;
    var card = el('div', 'card bk-satis-kart'), G = gerceklesen();
    card.append(el('div', 'pname', 'Satışların'));
    if (G.n) card.append(el('div', 'bk-kz ' + dirCls(G.kz), 'Gerçekleşen ' + (G.kz >= 0 ? 'kâr ' : 'zarar ') + A().sign(G.kz) + tl(Math.abs(G.kz)) + (G.n > 1 ? ' (' + G.n + ' satış)' : '')));
    if (G.eksik) card.append(el('div', 'pmeta', G.eksik + ' satışta alış fiyatı girilmemiş; kâr/zarara katılmadı.'));
    var ol = el('ol', 'list');
    l.slice().sort(function (a, b) { return String(b.tarih).localeCompare(String(a.tarih)) || String(b.id).localeCompare(String(a.id)); }).forEach(function (s) {
      var li = el('li', 'item bk-item' + (s.id === sonSatis ? ' bk-yeni' : '')), dp = dpOf(s.tur), top = el('div', 'bk-top');
      top.append(el('strong', null, adi(s.tur)), el('span', 'pmeta', miktarTxt(s.miktar) + ' ' + miktarBirimi(s.tur) + ' · ' + tarihTxt(s.tarih)));
      li.append(top, el('div', 'item-detail', 'Satış: ' + num(s.fiyat, dp) + ' TL × ' + miktarTxt(s.miktar) + ' = ' + tl(s.fiyat * s.miktar)));
      if (s.maliyet > 0) {
        var kz = (s.fiyat - s.maliyet) * s.miktar;
        li.append(el('div', 'bk-kz ' + dirCls(kz), (kz >= 0 ? 'Kâr ' : 'Zarar ') + A().sign(kz) + tl(Math.abs(kz)) + ' (' + pct(100 * (s.fiyat / s.maliyet - 1)) + ')'));
        li.append(el('div', 'pmeta', 'Ödediğin: ' + num(s.maliyet, dp) + ' TL' + (s.alisTarih ? ' (' + tarihTxt(s.alisTarih) + ', ' + gunFarki(s.alisTarih, s.tarih) + ' gün elinde kaldı)' : '') + '.'));
      } else li.append(el('div', 'pmeta', 'Alış fiyatı girilmemiş kayıttan; kâr/zarar hesaplanmadı.'));
      var row = el('div', 'btn-row'), g = btn('Satışı geri al');
      g.addEventListener('click', function () {
        if (g.dataset.onay !== '1') { g.dataset.onay = '1'; g.textContent = 'Geri almak için yeniden dokun'; return; }
        geriAl(s);
      });
      row.append(g); li.append(row); ol.append(li);
    });
    card.append(ol);
    card.append(el('div', 'pmeta', 'Satış geri alınırsa miktar birikime döner. Gerçekleşen kâr/zarar, satış fiyatı ile ödediğin fiyatın farkıdır; enflasyon dahil değil.'));
    box.append(card);
  }

  /* ---------------- liste ve özet ---------------- */
  function kayitLi(x, S, T, faiz, bugun) {
    var bd = birimDeger(x.tur), li = el('li', 'item bk-item'), dp = dpOf(x.tur);
    var deger = bd ? bd.v * x.miktar : null, mal = x.maliyet ? x.maliyet * x.miktar : null;
    var D = DEFTERDE[x.tur] && window.GMIDEFTER && window.GMIDEFTER.oran ? window.GMIDEFTER.oran(x.tur) : null;
    var head = el('div', 'bk-top');
    head.append(el('strong', null, adi(x.tur)), el('span', 'pmeta', miktarTxt(x.miktar) + ' ' + miktarBirimi(x.tur) + (x.not ? ' · ' + x.not : '')));
    li.append(head);
    if (deger != null) {
      S.top += deger; S.kaynak[bd.kisa] = 1;
      li.append(el('div', 'bk-deger', tl(deger)));
      li.append(el('div', 'pmeta', bd.usd != null ? 'Birim ' + num(bd.usd, kriptoDp(bd.usd)) + ' $ ≈ ' + num(bd.v, 2) + ' TL (' + bd.src + ')' : 'Birim ' + num(bd.v, dp) + ' TL (' + bd.src + ')'));
    } else {
      S.degerYok++;
      li.append(el('div', 'pmeta', dinamik(x.tur) ? 'Fiyat henüz alınmadı; internet bağlantısı olunca gelir.' : 'Bugünkü fiyat alınamadı; değer hesaplanamadı.'));
    }
    if (mal != null) {
      li.append(el('div', 'item-detail', 'Ödediğin: ' + num(x.maliyet, dp) + ' TL × ' + miktarTxt(x.miktar) + ' = ' + tl(mal) + (x.tarih ? ' (' + tarihTxt(x.tarih) + ')' : '')));
      if (deger != null) {
        S.mal += mal; S.malDeger += deger; S.malN++;
        var kz = deger - mal;
        li.append(el('div', 'bk-kz ' + dirCls(kz), (kz >= 0 ? 'Kâr ' : 'Zarar ') + A().sign(kz) + tl(Math.abs(kz)) + ' (' + pct(100 * (deger / mal - 1)) + ')'));
        var now = piyasaSimdi(x.tur), ref = alisAni(x, now);
        if (now && ref) {
          var z = ayrim(x, ref, now);
          S.fark += z.fark; S.har += z.har; S.ayrimN++;
          li.append(ayrimKutu(x, ref, now, z));
        } else if (now && !x.tarih) {
          li.append(el('div', 'pmeta', 'Alış tarihi girilmediği için kâr/zararın ne kadarının alırken ödenen farktan, ne kadarının piyasa hareketinden geldiği ayrılamadı.'));
        }
        li.append(basabasKutu(x, now ? { v: now.alis, ad: 'piyasa alışı', in: 'piyasa alışının' } : { v: bd.v, ad: 'fiyat', in: 'fiyatın' }, D));
        if (!D && DEFTERDE[x.tur] && window.GMIDEFTER && window.GMIDEFTER.hazirla) li.append(defterIpucu(x));
        var K = karsilastir(x, mal, deger, T, faiz, bugun);
        if (K) {
          S.kN++; S.kMal += K.mal; S.kDeger += K.deger; S.kGun = Math.max(S.kGun, K.gun);
          if (K.enf) { S.kEnf += K.enf.deger; if (!K.enf.bos) S.enfSon = K.enf.son; } else S.enfTam = false;
          if (K.dolar) S.kDolar += K.dolar.deger; else S.dolarTam = false;
          if (K.mev != null) S.kMev += K.mev;
          if (K.gun >= 7) li.append(karsiKutu(K, 'Enflasyon, dolar ve mevduatla karşılaştır'));
        }
      }
    } else S.malYok++;
    if (D && deger != null) li.append(el('div', 'pmeta', 'Kuyumcuna satarsan yaklaşık ' + tl(deger * D.oran) + ' (fiyat defteri: ' + D.ad + ', ' + tarihTxt(D.t) + '; piyasa alışının ' + pct(100 * (D.oran - 1)) + ' farkla).'));
    li.append(kayitButonlari(x));
    return li;
  }
  function ozetKart(S, T, faiz) {
    var card = el('div', 'card bk-ozet');
    card.append(el('div', 'pmeta', 'Toplam bugünkü değer'), el('div', 'bk-toplam', tl(S.top)));
    var usd = A().fiyat('USD', 'satis');
    if (usd && usd.v) card.append(el('div', 'pmeta', '≈ ' + num(S.top / (usd.satis || usd.v), 0) + ' $ (dolar satış fiyatıyla)'));
    if (S.mal > 0) {
      var kz = S.malDeger - S.mal;
      card.append(el('div', 'bk-kz ' + dirCls(kz), 'Ödediğin fiyat girilen kayıtlarda: maliyet ' + tl(S.mal) + ' → ' + (kz >= 0 ? 'kâr ' : 'zarar ') + A().sign(kz) + tl(Math.abs(kz)) + ' (' + pct(100 * (S.malDeger / S.mal - 1)) + ')'));
      if (S.ayrimN) {
        var ay = el('div', 'bk-ayrim bk-ayrim-top');
        ay.append(el('p', 'bk-ayrim-bas', S.ayrimN < S.malN ? 'Ayrım (' + S.ayrimN + ' / ' + S.malN + ' kayıt)' : 'Bu kâr/zararın kaynağı'));
        ay.append(satir('Alırken ödenen farklar', S.fark), satir('Alıştan beri piyasa hareketi', S.har));
        card.append(ay);
      }
    }
    var G = gerceklesen();
    if (G.n) card.append(el('div', 'bk-kz ' + dirCls(G.kz), 'Satışlardan gerçekleşen: ' + (G.kz >= 0 ? 'kâr ' : 'zarar ') + A().sign(G.kz) + tl(Math.abs(G.kz))));
    if (S.kN && S.kGun >= 7) {
      var K = { gun: S.kGun, mal: S.kMal, deger: S.kDeger, faiz: faiz, tufeVar: !!T,
        enf: S.enfTam && S.kN ? { deger: S.kEnf, son: S.enfSon || (T && T.son), bos: !S.enfSon } : null,
        dolar: S.dolarTam ? { deger: S.kDolar, yaklasik: true } : null, mev: faiz ? S.kMev : null };
      card.append(karsiKutu(K, 'Alternatiflerle karşılaştırma (alış tarihi ve fiyatı olan ' + S.kN + ' kayıt)', true));
      card.append(faizFormu(faiz));
    }
    var notlar = [];
    if (S.malYok) notlar.push(S.malYok + ' kayıtta ödediğin fiyat yok; kâr/zarara katılmadı');
    if (S.degerYok) notlar.push(S.degerYok + ' kaydın bugünkü fiyatı alınamadı');
    if (Object.keys(S.kaynak).length) notlar.push('fiyatlar: ' + Object.keys(S.kaynak).join('; '));
    if (notlar.length) card.append(el('div', 'pmeta', notlar.join(' · ') + '.'));
    return card;
  }
  function renderListe() {
    var ol = $('bk-list'), ozet = $('bk-ozet'), l = liste();
    A().clear(ol); A().clear(ozet);
    renderSatislar();
    if (!l.length) {
      ozet.append(el('div', 'card bk-bos', satislar().length ? 'Elinde kayıtlı varlık kalmadı; satışların aşağıda.' : 'Henüz kayıt yok. Aşağıdaki "Varlık ekle" ile elindeki altını, dövizi, hisseyi ya da kriptoyu gir.'));
      return;
    }
    tamamla(l);
    var T = tufeOnbellek(), faiz = mevduatFaizi(), bugun = bugunStr();
    var S = { top: 0, mal: 0, malDeger: 0, malYok: 0, degerYok: 0, kaynak: {}, fark: 0, har: 0, ayrimN: 0, malN: 0,
      kN: 0, kMal: 0, kDeger: 0, kEnf: 0, enfTam: true, enfSon: null, kDolar: 0, dolarTam: true, kMev: 0, kGun: 0 };
    l.forEach(function (x) { ol.append(kayitLi(x, S, T, faiz, bugun)); });
    ozet.append(ozetKart(S, T, faiz));
  }

  /* ---------------- ekleme formu ---------------- */
  function turSecenekleri() {
    var sel = $('bk-tur'), once = sel.value, V = window.GMIVARLIK;
    A().clear(sel);
    var opt = function (k, ad) { var o = el('option', null, ad); o.value = k; return o; };
    var grup = function (ad, l) { var g = el('optgroup'); g.label = ad; l.forEach(function (o) { g.append(o); }); sel.append(g); };
    grup('Altın ve gümüş', ALTIN_TUR.map(function (k) { return opt(k, adi(k)); }));
    grup('Döviz', DOVIZ_TUR.map(function (k) { return opt(k, adi(k)); }));
    var hs = V && V.hisseler ? V.hisseler() : [], kr = V && V.kriptolar ? V.kriptolar() : [];
    var ho = hs.map(function (x) { var k = V.anahtar(x.sym); return opt(k, kodu(k) + ' · ' + x.ad); });
    if (!ho.length) { var bos = opt('', 'İzleme listende hisse yok (Piyasalar → BIST hisseleri)'); bos.disabled = true; ho = [bos]; }
    grup('BIST hisseleri', ho);
    if (kr.length) grup('Kripto', kr.map(function (x) { var k = V.anahtar(x.sym); return opt(k, x.ad + ' (' + kodu(k) + ')'); }));
    if (once && sel.querySelector('option[value="' + once.replace(/"/g, '') + '"]:not([disabled])')) sel.value = once;
    $('bk-miktar-lbl').textContent = 'Miktar (' + miktarBirimi(sel.value) + ')';
  }
  function formHazirla() {
    var sel = $('bk-tur');
    turSecenekleri();
    sel.addEventListener('change', function () { $('bk-miktar-lbl').textContent = 'Miktar (' + miktarBirimi(sel.value) + ')'; });
    $('bk-tarih').value = bugunStr();   // çoğu kayıt bugünkü alımdır; eski birikim için tarih değiştirilir
    $('bk-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var P = A().parseTr, tur = sel.value, mik = P($('bk-miktar').value), mal = P($('bk-maliyet').value), msg = $('bk-msg'), tarih = $('bk-tarih').value || '';
      if (!tur) { msg.textContent = 'Türü seç.'; return; }
      if (!mik || mik <= 0) { msg.textContent = 'Miktarı yaz (ör. 10).'; return; }
      if ($('bk-maliyet').value.trim() && (!mal || mal <= 0)) { msg.textContent = 'Ödediğin birim fiyatı sayı olarak yaz ya da boş bırak.'; return; }
      if (tarih > bugunStr()) { msg.textContent = 'Alış tarihi ileri bir gün olamaz.'; return; }
      var h = fiyatKontrol(tur, mal);
      if (h) { msg.textContent = h; return; }
      var l = liste(), x = { id: yeniId('b'), tur: tur, miktar: yuvarla8(mik), maliyet: mal || null, tarih: tarih, not: $('bk-not').value.trim() };
      // Bugünkü alımda o anki piyasa fiyatı saklanır: kâr/zarar, alırken ödenen fark ve piyasa hareketi diye ayrılır
      var pz = mal && tarih === bugunStr() ? anlik(tur, 'kayit') : null;
      if (pz) x.piyasa = pz;
      l.push(x);
      kaydet(l);
      ['bk-miktar', 'bk-maliyet', 'bk-not'].forEach(function (id) { $(id).value = ''; });
      $('bk-tarih').value = bugunStr();
      var dp = dpOf(tur), kp = pz ? 100 * (mal / pz.satis - 1) : null;
      msg.textContent = pz ? 'Eklendi. Şu an piyasa satışı ' + num(pz.satis, dp) + ' TL, sen ' + num(mal, dp) + ' TL ödedin (' + pct(kp) + '). ' +
        (mal > pz.alis ? 'Ödediğin fiyat piyasa alışının üstünde olduğu için kayıt zararla başlar; fiyatın düştüğü anlamına gelmez. Ayrımı kaydın altında.' : '') : 'Eklendi.';
      if (dinamik(tur) && window.GMIVARLIK && window.GMIVARLIK.yenile) window.GMIVARLIK.yenile(false);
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
    // izleme listesi değişince (hisse ya da kripto eklendi/silindi) tür seçenekleri ve adlar yenilenir
    document.addEventListener('gmi:varlik', function () { turSecenekleri(); render(); });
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
  // varliklar.js için: birikimdeki hisse ve kriptoların Yahoo sembolleri (fiyatları izleme listesinde olmasalar da çekilir)
  function semboller() {
    var s = [];
    liste().forEach(function (x) { if (dinamik(x.tur)) { var y = String(x.tur).slice(2); if (s.indexOf(y) < 0) s.push(y); } });
    return s;
  }
  window.GMIBIRIKIM = { render: render, hesap: hesap, tufe: tufe, seri: seri, ozet: ozet, alSatFarki: alSatFarki, semboller: semboller, fiyatB22: fiyatB22 };
})();
