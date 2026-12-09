/* GMI Piyasa — mobil uygulama. Android'de veriyi telefon çeker ve analizi telefonda yapar (analysis.js);
   web sürümü data/app_data.json dosyasını okur. */
(function () {
  'use strict';
  var CFG = window.GMI_CONFIG || {};
  var VERSION = '3.0.0';
  var NATIVE = window.GMI_NATIVE || null;
  var GA = window.GMIA || null;
  var USE_PHONE = !!(NATIVE && GA);
  var SIG_CLS = { GAL: 'sg-gal', AL: 'sg-al', NOTR: 'sg-notr', SAT: 'sg-sat', GSAT: 'sg-gsat', VERI: 'sg-veri' };
  var KATMAN_VARS = { sr: true, trend: true, form: true, koni: true, mum: true, fib: false };
  var chartState = { key: null, tf: 'G', span: 1, katman: (function () { try { return Object.assign({}, KATMAN_VARS, JSON.parse(localStorage.getItem('gmi-katman') || '{}')); } catch (e) { return Object.assign({}, KATMAN_VARS); } })() };
  var MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  var VIEWS = ['ozet', 'piyasalar', 'altin', 'portfoy', 'analiz'];
  var ALT = { piyasalar: ['tumu', 'emtia', 'doviz', 'borsa', 'hisse', 'kripto'], altin: ['fiyatlar', 'seviyeler', 'kuyumcu'], portfoy: ['birikim', 'alarm', 'duzenli'], analiz: ['egilim', 'gundem', 'karne'] };
  var BASLIK = { ozet: 'Özet', piyasalar: 'Piyasalar', altin: 'Altın', portfoy: 'Portföy', analiz: 'Analiz' };
  // 2.x adresleri (bildirimler, eski kısayollar) yeni bölümlere
  var ESKI = { piyasa: 'piyasalar', birikim: 'portfoy/birikim', iller: 'altin/kuyumcu', teknik: 'analiz/egilim', gundem: 'analiz/gundem', karne: 'analiz/karne' };
  var PZ_GRUP = { emtia: ['Altın ve metaller', 'Enerji ve emtia'], doviz: ['Döviz'], borsa: ['Borsalar', 'Faiz ve risk'] };
  var sonAlt = {};
  var YZ = window.GMIYORUM || null;
  var state = { data: null, fetchedAt: 0, offline: false, loading: false, error: null };
  var installEvt = null;

  /* ---------- yardımcılar ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var nfCache = {};
  function num(v, dp) {
    if (v == null || !isFinite(v)) return '—';
    dp = dp == null ? 2 : dp;
    var f = nfCache[dp] || (nfCache[dp] = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
    return f.format(v).replace('-', '−');
  }
  function sign(v) { return v > 0 ? '+' : (v < 0 ? '−' : ''); }
  // İşaret, % ve rakam satır sonunda ayrılmasın (U+2060 kelime birleştirici)
  function pct(v, dp) { return (v == null || !isFinite(v)) ? '—' : sign(v) + '\u2060%\u2060' + num(Math.abs(v), dp == null ? 2 : dp); }
  function bp(v) { return (v == null || !isFinite(v)) ? '—' : sign(v) + num(Math.abs(v), 1) + ' bp'; }
  function dir(v) { return (v == null || !isFinite(v) || Math.abs(v) < 0.005) ? 'flat' : (v > 0 ? 'up' : 'down'); }
  function when(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s || '');
    if (!m) return s || '—';
    return (+m[3]) + ' ' + MON[+m[2] - 1] + (m[4] ? ' ' + m[4] + ':' + m[5] : '');
  }
  function rows(sec) { return (state.data && Array.isArray(state.data[sec])) ? state.data[sec] : []; }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); return node; }
  function td(text, cls) { return el('td', cls || null, text); }

  /* ---------- veri ---------- */
  function load() {
    if (state.loading) return;
    state.loading = true;
    $('btn-refresh').classList.add('spin');
    if (USE_PHONE) {
      if (!state.data) { var c = GA.cached(); if (c) { state.data = c; render(); } }
      $('m-updated').textContent = 'Veriler telefona çekiliyor…';
      GA.run(function (done, total) { $('m-updated').textContent = 'Veriler telefona çekiliyor… ' + done + '/' + total; })
        .then(function (d) { state.data = d; state.error = null; })
        .catch(function (e) { state.error = (e && e.message) || String(e); })
        .then(function () {
          state.loading = false; state.fetchedAt = Date.now();
          $('btn-refresh').classList.remove('spin');
          render();
          if (chartState.key && !$('chart-sheet').hidden) drawChart();
          runBacktest(false);
        });
      return;
    }
    fetch(CFG.dataUrl + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        state.data = d; state.offline = false;
        if ('caches' in window) {
          caches.open('gmi-veri').then(function (c) {
            return c.put(new URL(CFG.dataUrl, location.href).href, new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } }));
          }).catch(function () {});
        }
      })
      .catch(function () {
        if (!('caches' in window)) return null;
        return caches.match(new URL(CFG.dataUrl, location.href).href)
          .then(function (c) { return c ? c.json() : null; })
          .then(function (d) { if (d) { state.data = d; state.offline = true; } });
      })
      .then(function () {
        state.loading = false;
        state.fetchedAt = Date.now();
        $('btn-refresh').classList.remove('spin');
        render();
      });
  }

  /* ---------- çizim ---------- */
  function render() {
    if (!state.data) {
      $('m-updated').textContent = 'Veri alınamadı. İnternet bağlantınızı kontrol edip yenileyin.';
      return;
    }
    // tahmin defteri: ekran çizildikten sonra (günde bir kez kayıt; ayar yoksa varlık başına kısa bir hesap gerekir)
    if (USE_PHONE && window.GMITAHMIN) {
      clearTimeout(render.tk);
      render.tk = setTimeout(function () {
        try {
          var btd = GA.backtestData ? GA.backtestData() : null;
          GMITAHMIN.gunluk(['GRAM', 'GOLD_FUT', 'SILVER_FUT', 'USDTRY', 'EURTRY', 'XU100', 'BTC', 'BRENT'].map(function (k) {
            var ser = GA.seriesFor ? GA.seriesFor(k) : null, bk = btd && btd.assets && btd.assets[k];
            return { key: k, ad: (GA.assets[k] || {}).name || k, bars: ser && ser.d, kal: bk && bk.koni && bk.koni.h20 && bk.koni.h20.k80 != null ? bk.koni : null };
          }));
          renderTahminKarne();
        } catch (e) { /* yok say */ }
      }, 1200);
    }
    if (GA && GA.yerel) GA.yerel(state.data.local);
    renderHeader(); renderPano(); renderGunOzet(); renderIzlenen(); renderMarketYorum(); renderAlerts(); renderOzetKartlar(); renderOzetGundem(); renderPrices(); renderGold();
    renderKaynaklar(); renderSpot(); renderMakas(); renderIller(); renderSignals(); renderTech(); renderAgenda(); renderPerf(); renderBt(); renderTahminKarne(); renderBanner();
    try { document.dispatchEvent(new CustomEvent('gmi:data')); } catch (e) { /* yok say */ }
  }

  function status() { return rows('status')[0] || {}; }

  // Son güncellemeden bu yana geçen dakika (TSİ zaman damgasından)
  function dakikaOnce(s) {
    var t = Date.parse(String(s || '').slice(0, 16).replace(' ', 'T') + ':00+03:00');
    return isFinite(t) ? (Date.now() - t) / 6e4 : null;
  }
  function renderHeader() {
    var s = status(), mu = $('m-updated'), dk = dakikaOnce(s.updated_trt);
    mu.textContent = 'Son güncelleme ' + when(s.updated_trt);
    mu.classList.toggle('taze', dk != null && dk < 20); mu.classList.toggle('eski', dk != null && dk >= 60);
    $('m-session').textContent = USE_PHONE ? '' : (s.session || '');
    $('summary').textContent = s.summary || '';
    var note = $('note');
    note.textContent = s.note || '';
    note.hidden = !s.note;
    $('tech-asof').textContent = s.tech_asof || '—';
  }

  function renderBanner() {
    var b = $('banner'); clear(b);
    var msgs = [];
    if (state.offline || navigator.onLine === false) msgs.push('Çevrimdışısınız; son kaydedilen veriler gösteriliyor.');
    if (state.error) msgs.push('Analiz tamamlanamadı: ' + state.error + '. Son kaydedilen veriler gösteriliyor.');
    var gen = Date.parse((state.data && state.data.generated_at) || '');
    if (isFinite(gen)) {
      var h = (Date.now() - gen) / 36e5;
      if (USE_PHONE && h > 3 && !state.loading) msgs.push('Veriler ' + Math.round(h) + ' saat önce hesaplandı. Yenilemek için ↻ düğmesine dokunun.');
      if (!USE_PHONE && h > (CFG.staleHours || 12)) msgs.push('Bu web sayfası artık otomatik güncellenmiyor (veriler ' + Math.round(h) + ' saatlik). Güncel veri için Android uygulamasını kurun.');
    }
    if (!USE_PHONE && CFG.apkUrl) {
      var a = el('a', 'btn', 'Android uygulamasını indir'); a.href = CFG.apkUrl; a.rel = 'noopener';
      b.append(a);
    }
    if (installEvt && !isStandalone()) {
      var span = el('span', null, 'Uygulamayı telefona yükleyebilirsiniz.');
      var btn = el('button', 'btn', 'Yükle'); btn.addEventListener('click', doInstall);
      b.append(span, btn);
    }
    msgs.forEach(function (m) { b.append(el('div', null, m)); });
    var ns = ntSorun();
    if (ns) {
      var row = el('div', 'banner-nt');
      row.append(el('span', null, ns.text));
      var fix = el('button', 'btn btn-sm', ns.btn);
      fix.addEventListener('click', ns.act);
      row.append(fix);
      if (ns.kapat) {
        var later = el('button', 'btn btn-sm btn-ghost', 'Şimdi değil');
        later.addEventListener('click', function () { lsSetJ(ns.kapat, Date.now()); renderBanner(); });
        row.append(later);
      }
      b.append(row);
    }
    b.hidden = !b.firstChild;
  }
  /* ---------- bildirimler gelebiliyor mu? ---------- */
  function ntDurum() {
    if (!NATIVE || typeof NATIVE.notifStatus !== 'function') return null;
    try { return JSON.parse(NATIVE.notifStatus() || '{}'); } catch (e) { return null; }
  }
  function sureTxt(ms, ek) {
    var dk = Math.round(ms / 6e4);
    if (dk < 60) return dk + ' dakika' + (ek ? 'dır' : '');
    var sa = Math.round(dk / 60);
    return sa < 48 ? sa + ' saat' + (ek ? 'tir' : '') : Math.round(sa / 24) + ' gün' + (ek ? 'dür' : '');
  }
  // Arka plan kontrollerinin son 24 saati (ya da güncellemeden beri geçen süre): kaç kez çalıştı, kaç kez beklenirdi,
  // kaçında internete erişilemedi. Beklenen: 07–24 TSİ arası 15, gece 60 dakikada bir (yedek alarmın aralığı).
  function calismaOzet(d) {
    var a = (d && d.calisma) || [], simdi = d.simdi, bas = Math.max(simdi - 864e5, d.guncelleme || d.kurulum || 0);
    var r = a.filter(function (x) { return x[0] >= bas && x[0] <= simdi && x[1] !== 'e'; });
    var beklenen = 0;
    for (var t = bas; t < simdi; t += 36e5) {
      var saat = new Date(t + 3 * 36e5).getUTCHours(), dilim = Math.min(36e5, simdi - t) / 36e5;
      beklenen += (saat < 7 ? 1 : 4) * dilim;
    }
    var bosluk = 0, onceki = bas;
    r.map(function (x) { return x[0]; }).sort(function (x, y) { return x - y; }).concat([simdi]).forEach(function (x) { bosluk = Math.max(bosluk, x - onceki); onceki = x; });
    return { n: r.length, alarm: r.filter(function (x) { return x[1] === 'a'; }).length, veriYok: r.filter(function (x) { return x[2] === 0; }).length,
      beklenen: Math.max(1, Math.round(beklenen)), sure: simdi - bas, bosluk: bosluk };
  }
  function ayarlaraGit() { openSheet(); setTimeout(function () { var x = $('nt-list'); if (x) x.scrollIntoView({ block: 'start' }); }, 60); }
  // Ana ekrandaki uyarı: yalnız bildirimlerin gelmesini engelleyen ya da geciktiren bir durum varsa (en önemlisi).
  function ntSorun() {
    var d = ntDurum();
    if (!d) return null;
    if (d.izin === false) return { text: 'Bildirimler kapalı: uyarılar ve fiyat alarmları gelmez.', btn: 'Aç', act: function () { NATIVE.requestNotifications(); setTimeout(renderBanner, 2500); } };
    if (d.kanal === 0) return { text: '"Piyasa uyarıları" bildirimleri kapatılmış.', btn: 'Aç', act: function () { NATIVE.openNotificationSettings(); } };
    if (d.arka === false) return null;
    if (d.kisitli === true) return { text: 'Pil kullanımı "Kısıtlı" seçilmiş: uygulama kapalıyken hiç kontrol yapılamaz, bildirim gelmez.', btn: 'Düzelt', act: function () { NATIVE.openAppSettings(); } };
    if (d.veri === 3) return { text: 'Veri tasarrufu açık: uygulama kapalıyken mobil veriyle fiyat alınamıyor, bildirim gelmez.', btn: 'Düzelt', act: function () { NATIVE.openDataSettings ? NATIVE.openDataSettings() : NATIVE.openAppSettings(); } };
    if (d.calisma) {
      var o = calismaOzet(d), saat = Math.max(1, Math.round(o.sure / 36e5));
      if (o.sure >= 2 * 36e5 && o.n < o.beklenen * 0.25)
        return { text: 'Telefon, uygulama kapalıyken kontrolleri durduruyor: son ' + saat + ' saatte ' + o.n + ' kontrol yapıldı (beklenen ≈' + o.beklenen + '). Bildirimler bu yüzden uygulamayı açınca geliyor.', btn: 'Düzelt', act: ayarlaraGit };
      if (o.n >= 4 && o.veriYok >= o.n / 2)
        return { text: 'Arka plan kontrolleri internete erişemiyor (son ' + saat + ' saatte ' + o.veriYok + '/' + o.n + ').', btn: 'Düzelt', act: ayarlaraGit };
    } else {
      var gec = d.simdi - (d.son || d.guncelleme || d.kurulum || d.simdi);
      if (gec > 3 * 36e5) return { text: 'Arka plan kontrolü ' + sureTxt(gec, true) + ' çalışmadı; uyarılar gecikebilir.', btn: 'Nasıl düzeltilir', act: ayarlaraGit };
    }
    var kapatildi = lsGetJ('gmi-pil-sor', 0);
    if (!d.pil && Date.now() - kapatildi > 7 * 864e5)
      return { text: 'Uygulama kapalıyken bildirimlerin zamanında gelmesi için arka planda çalışma izni verin.', btn: 'İzin ver', act: function () { NATIVE.openBatterySettings(); setTimeout(renderBanner, 4000); }, kapat: 'gmi-pil-sor' };
    return null;
  }
  // Üreticinin otomatik başlatma / arka plan izni: durumu okunamadığı için düğmeyle ayar ekranı açılır
  var OTO = [
    [/xiaomi|redmi|poco/i, 'Xiaomi: "Otomatik başlatma" açık olmalı; ayrıca son uygulamalar ekranında GMI Piyasa\'yı aşağı çekip kilitleyin.'],
    [/huawei|honor/i, 'Huawei / Honor: "Uygulama başlatma"da GMI Piyasa elle yönetilmeli, üç seçenek de açık olmalı.'],
    [/oppo|realme|oneplus/i, 'Oppo / Realme / OnePlus: "Otomatik başlatma" ve "Arka plan etkinliği" açık olmalı.'],
    [/vivo|iqoo/i, 'Vivo: "Arka planda başlatma" ve "Arka planda yüksek güç tüketimi" izinli olmalı.'],
    [/samsung/i, 'Samsung: Pil → Arka plan kullanım sınırları: GMI Piyasa "Uyuyan" ya da "Derin uyuyan" uygulamalarda olmamalı.'],
    [/asus/i, 'Asus: "Otomatik başlatma yöneticisi"nde GMI Piyasa izinli olmalı.']
  ];
  var MARKA = [
    [/xiaomi|redmi|poco/i, 'Xiaomi / Redmi / POCO: Ayarlar → Uygulamalar → GMI Piyasa → Otomatik başlatma açık; Pil tasarrufu → Kısıtlama yok.'],
    [/samsung/i, 'Samsung: Ayarlar → Pil → Arka plan kullanım sınırları → GMI Piyasa "Uyuyan uygulamalar"da olmasın; "Hiç uyumayan uygulamalar"a ekleyin.'],
    [/huawei|honor/i, 'Huawei / Honor: Ayarlar → Pil → Uygulama başlatma → GMI Piyasa → Elle yönet; üç seçeneği de açın.'],
    [/oppo|realme|oneplus/i, 'Oppo / Realme / OnePlus: Ayarlar → Pil → GMI Piyasa → Arka plan etkinliğine izin ver; Otomatik başlatma açık.'],
    [/vivo|iqoo/i, 'Vivo: Ayarlar → Pil → Arka planda yüksek güç tüketimi → GMI Piyasa\'ya izin verin.']
  ];
  function renderNtList() {
    var box = $('nt-list'), d = ntDurum();
    if (!box) return;
    clear(box);
    if (!d) { box.append(el('li', 'nt-item', 'Durum okunamadı (eski uygulama sürümü).')); return; }
    function item(ok, text, btn, act) {
      var li = el('li', 'nt-item ' + (ok === true ? 'ok' : (ok === false ? 'bad' : 'warn')));
      li.append(el('span', 'nt-ico', ok === true ? '✓' : (ok === false ? '✗' : '!')), el('span', 'nt-txt', text));
      if (btn) { var b = el('button', 'btn btn-sm btn-ghost', btn); b.type = 'button'; b.addEventListener('click', act); li.append(b); }
      box.append(li);
    }
    item(d.izin, d.izin ? 'Bildirim izni açık.' : 'Bildirim izni kapalı.', d.izin ? null : 'İzin ver', function () { NATIVE.requestNotifications(); setTimeout(renderNtList, 2500); });
    if (d.kanal === 0) item(false, '"Piyasa uyarıları" bildirim türü kapatılmış.', 'Aç', function () { NATIVE.openNotificationSettings(); });
    item(d.arka, d.arka ? 'Arka plan kontrolü açık.' : 'Arka plan kontrolü kapalı.', d.arka ? null : 'Aç', function () { NATIVE.setBackground(true); $('bg-toggle').checked = true; renderNtList(); });
    item(d.pil ? true : null, d.pil ? 'Pil kısıtlaması yok.' : 'Pil tasarrufu arka plan kontrolünü geciktirebilir.', d.pil ? null : 'Kısıtlamayı kaldır', function () { NATIVE.openBatterySettings(); setTimeout(renderNtList, 4000); });
    if (d.kisitli === true) item(false, 'Pil kullanımı "Kısıtlı" seçilmiş: uygulama kapalıyken hiç çalışamaz. Uygulama bilgisi → Pil → "Kısıtlamasız" seçin.', 'Ayarları aç', function () { NATIVE.openAppSettings(); });
    if (d.veri === 3) item(false, 'Veri tasarrufu açık: uygulama kapalıyken mobil veri kullanamıyor.', 'İzin ver', function () { NATIVE.openDataSettings ? NATIVE.openDataSettings() : NATIVE.openAppSettings(); });
    if (d.kova >= 40) item(null, 'Android bu uygulamayı "az kullanılan" sınıfına almış; arka plan kontrolleri saatlerce ertelenebilir. Pil kısıtlamasını kaldırmak bunu çözer.');
    // Arka plan kontrollerinin gerçekten çalışıp çalışmadığı (kayıtlardan)
    var basla = d.guncelleme || d.kurulum || d.simdi, sorun = false, ozetVar = false;
    // yedek alarm gece (00–07 TSİ) 60 dakikada bir ve Doze'da daha geç çalabilir
    var tetikGece = d.tetik && new Date(d.tetik + 3 * 36e5).getUTCHours() < 7;
    var tetikDurdu = d.tetik && d.arka && d.simdi - d.tetik > (tetikGece ? 120 : 45) * 6e4;
    if (d.calisma && d.simdi - basla >= 45 * 6e4) {
      var o = calismaOzet(d), saat = Math.max(1, Math.round(o.sure / 36e5)), oran = o.n / o.beklenen, netYok = o.n > 0 && o.veriYok >= o.n / 2;
      var gecSon = d.son ? d.simdi - d.son : null;
      ozetVar = true; sorun = oran < 0.6 || netYok;
      item(oran < 0.25 || netYok ? false : (oran < 0.6 ? null : true),
        'Son ' + saat + ' saatte ' + o.n + ' arka plan kontrolü yapıldı (beklenen ≈' + o.beklenen + (o.alarm ? '; ' + o.alarm + ' tanesini yedek zamanlayıcı başlattı' : '') + ')' +
        (gecSon != null ? '; sonuncusu ' + sureTxt(Math.max(gecSon, 6e4)) + ' önce' : '') + '. En uzun ara ' + sureTxt(Math.max(o.bosluk, 6e4)) + '.' +
        (oran < 0.25 ? ' Telefon arka plan işini durduruyor; bildirimler bu yüzden uygulamayı açınca geliyor.' : (oran < 0.6 ? ' Kontroller gecikiyor.' : '')) +
        (o.veriYok ? ' ' + o.veriYok + ' kontrolde internete erişilemedi' + (netYok ? ' (veri tasarrufu, arka plan veri kısıtlaması ya da zayıf bağlantı).' : '.') : ''));
    } else if (d.son) {
      var gec = d.simdi - d.son;
      sorun = gec >= 45 * 6e4;
      item(gec < 45 * 6e4 ? true : (gec < 3 * 36e5 ? null : false), 'Son arka plan kontrolü ' + sureTxt(Math.max(gec, 6e4)) + ' önce.' + (gec >= 3 * 36e5 ? ' Telefon arka plan işini durduruyor olabilir.' : ''));
    } else if (d.simdi - basla < 40 * 6e4) {
      item(null, 'Arka plan kontrolü henüz çalışmadı; ilk kontrol kurulumdan ya da güncellemeden sonraki 15–30 dakika içinde yapılır.');
    } else {
      sorun = true;
      item(false, 'Arka plan kontrolü bu sürüm kurulduğundan beri hiç çalışmadı. Telefon arka plan işini durduruyor olabilir.');
    }
    if (tetikDurdu) { sorun = true; item(false, 'Yedek zamanlayıcı ' + sureTxt(d.simdi - d.tetik) + ' önce çalmalıydı ama çalmadı: telefon uygulamayı tamamen kapatıyor (otomatik başlatma kapalı ya da uygulama son uygulamalardan kaydırılınca kapanıyor).'); }
    // Üretici ayarı: durumu okunamıyor; sorun varsa ya da henüz kayıt yoksa gösterilir
    var oto = OTO.filter(function (m) { return m[0].test(d.marka || ''); })[0], otoGoster = oto && (sorun || !ozetVar || !d.pil);
    if (otoGoster && NATIVE.openAutostart) item(null, oto[1], 'Ayarı aç', function () { NATIVE.openAutostart(); });
    var tip = MARKA.filter(function (m) { return m[0].test(d.marka || ''); })[0];
    $('nt-marka').textContent = tip && otoGoster ? 'Düğmeler doğru ekranı açmazsa elle: ' + tip[1] + ' (Menü adları sürüme göre değişebilir.)' : '';
    $('nt-marka').hidden = !(tip && otoGoster);
    try { $('ozet-toggle').checked = !!d.ozet; } catch (e) { /* yok say */ }
  }

  function renderAlerts() {
    var ul = clear($('alerts'));
    var a = rows('alerts').slice(0, 5);
    $('alerts-empty').hidden = a.length > 0;
    a.forEach(function (x) {
      var li = el('li', 'item' + (x.level === 'uyarı' ? ' warn' : ''));
      var top = el('div', 'item-top');
      top.append(el('span', null, when(x.time)), el('span', null, x.asset || ''), el('span', 'badge' + (x.level === 'uyarı' ? ' hi' : ''), x.level || ''));
      li.append(top, el('div', 'item-title', x.title || ''));
      if (x.detail) li.append(el('p', 'item-detail', x.detail));
      ul.append(li);
    });
  }

  // Kartta kısa kaynak adı: "Yahoo Finance (NY kapanışına göre)" → "Yahoo Finance"; yedek kaynaksa "(yedek)"
  function kisaKaynak(s) {
    if (!s) return '';
    var t = String(s), yedek = /yedek/i.test(t);
    if (/^hesap/i.test(t)) return yedek ? 'hesap (yedek kaynaklarla)' : 'hesap (Yahoo verisi)';
    return t.split(/[;(]/)[0].trim() + (yedek ? ' (yedek)' : '');
  }

  // Fiyat satırının grafiği: yerel (Truncgil, TCMB) ve spot satırları en yakın seriye bağlanır
  var GRAFIK = { GRAM_ALTIN_TEORIK: 'GRAM', GRAM_ALTIN_YEREL: 'GRAM', HAS_ALTIN_YEREL: 'GRAM', ONS_SPOT: 'GOLD_FUT', GUMUS_SPOT: 'SILVER_FUT',
    USDTRY_YEREL: 'USDTRY', EURTRY_YEREL: 'EURTRY', USDTRY_TCMB: 'USDTRY', EURTRY_TCMB: 'EURTRY' };
  function grafikAnahtar(k) { return GRAFIK[k] || k; }
  function kapanislar(key) {
    if (window.GMIVARLIK && GMIVARLIK.dinamik(key)) return GMIVARLIK.kapanislar(key);
    var ser = GA && GA.seriesFor ? GA.seriesFor(key) : null, d = ser && ser.d;
    return d && d.length > 2 ? d.slice(-30).map(function (b) { return b.c; }) : null;
  }
  // Son 30 günün kapanışı; yön renkle değil değişim etiketiyle gösterilir (iki ayrı ölçü karışmasın)
  function spark(c) {
    var w = 64, h = 26, n = c.length, mn = Math.min.apply(null, c), mx = Math.max.apply(null, c), r = (mx - mn) || 1;
    var pts = c.map(function (v, i) { return (1 + i * (w - 2) / (n - 1)).toFixed(1) + ',' + (h - 2 - (v - mn) / r * (h - 4)).toFixed(1); }).join(' ');
    var sv = svgEl('svg', { viewBox: '0 0 ' + w + ' ' + h, 'class': 'q-spark', 'aria-hidden': 'true' });
    sv.append(svgEl('polyline', { points: pts, 'class': 'n' }));
    return sv;
  }
  // Ortak fiyat satırı: ad, kaynak/saat, mini grafik, fiyat ve değişim
  function qrow(o) {
    var tik = !!o.onClick || !!o.duzen, b = el(tik ? 'button' : 'div', 'qrow' + (tik ? '' : ' yok'));
    if (tik) b.type = 'button';
    var sol = el('div'); sol.append(el('div', 'q-ad', o.ad));
    [].concat(o.meta || []).forEach(function (m) { if (m) sol.append(el('div', 'q-meta', m)); });
    b.append(sol);
    if (o.duzen) { b.classList.add('duzen'); b.append(el('span', 'q-sil', 'Kaldır')); b.addEventListener('click', o.sil); return b; }
    var yon = o.yon || 'flat';
    if (o.closes && o.closes.length > 2) b.append(spark(o.closes)); else b.classList.add('spark-yok');
    var sag = el('div', 'q-sag'), f = el('div', 'q-fiyat', o.fiyatTxt);
    if (o.birim) f.append(el('small', null, o.birim));
    sag.append(f);
    if (o.chgTxt) sag.append(el('span', 'chgpill ' + yon, o.chgTxt));
    b.append(sag);
    if (o.onClick) b.addEventListener('click', o.onClick);
    return b;
  }
  // Kısa kaynak adı: "Yahoo Finance (NY kapanışına göre)" → "Yahoo Finance"; yedek kaynaksa "(yedek)"
  function kisaKaynak(s) {
    if (!s) return '';
    var t = String(s), yedek = /yedek/i.test(t);
    if (/^hesap/i.test(t)) return yedek ? 'hesap (yedek kaynaklarla)' : 'hesap (Yahoo verisi)';
    return t.split(/[;(]/)[0].trim() + (yedek ? ' (yedek)' : '');
  }
  function satirVerisi(r) {
    var ikili = r.bid != null || r.ask != null, ch = r.key === 'US10Y' ? r.chg_bp : r.chg_pct, gk = grafikAnahtar(r.key);
    var meta = [kisaKaynak(r.source), r.time, r.kind === 'hesap' ? '' : r.kind].filter(Boolean).join(', ');
    if (ikili) meta += '; alış ' + num(r.bid, r.dp);
    if (GA && GA.assets && GA.assets[gk] && GA.assets[gk].turev) meta += '; mini grafik gram altından';
    return { key: r.key, ad: r.name, meta: meta, fiyatTxt: num(ikili ? r.ask : r.value, r.dp), birim: ikili ? 'satış' : r.unit,
      chgTxt: ch == null ? '' : (r.key === 'US10Y' ? bp(ch) : pct(ch)), yon: dir(ch), closes: kapanislar(gk),
      onClick: GA && GA.assets && (GA.assets[gk] || gk === 'GRAM') ? function () { openChart(gk); } : null };
  }
  function renderPrices() {
    var box = clear($('prices')), sub = sonAlt.piyasalar || 'tumu', izin = PZ_GRUP[sub];
    var groups = {}, order = [];
    rows('prices').slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (r) {
      if (izin && izin.indexOf(r.group) < 0) return;
      if (!groups[r.group]) { groups[r.group] = []; order.push(r.group); }
      groups[r.group].push(r);
    });
    if (!order.length) { box.append(el('p', 'sub', state.data ? 'Bu grupta gösterilecek fiyat yok.' : 'Fiyatlar yükleniyor…')); return; }
    order.forEach(function (g) {
      box.append(el('div', 'qgrp', g));
      var l = el('div', 'qlist');
      groups[g].forEach(function (r) { l.append(qrow(satirVerisi(r))); });
      box.append(l);
    });
  }

  /* ---------- Özet: bugünün özeti ----------
     Altın, döviz, borsa ve kripto için birer satır: bugünkü ve iki haftalık değişim, üç vade, (altında) 5 işlem günü
     sonra yükselme olasılığı ve etiketin eşiği; son 24 saatin uyarısı ve sıradaki önemli veri. Kurallarla yazılır. */
  var YO_ON = {}, ALTIN_OZ = 'gmi-ozet-altin', ALTIN_URUN = [['GRAM', 'Gram', 'gram', 'Gram altın'], ['CEYREK', 'Çeyrek', 'ceyrek', 'Çeyrek altın'], ['TAM', 'Tam', 'tam', 'Tam altın']];
  function yukselmeOlasiligi(key, hesapla) {
    var ta = GA && GA.assets && GA.assets[key];
    if (ta && ta.turev) key = ta.turev;
    if (!window.GMITAHMIN || !GMITAHMIN.dagilim) return null;
    var ser = GA && GA.seriesFor ? GA.seriesFor(key) : null, bars = ser && ser.d;
    if (!bars || bars.length < 160) return null;
    var id = bars.length + ':' + bars[bars.length - 1].t + ':' + bars[bars.length - 1].c;
    if (YO_ON[key] && YO_ON[key].id === id) return YO_ON[key].o;
    if (!hesapla) return undefined;
    var D = GMITAHMIN.dagilim(bars, 5, { kal: koniAyar(key, bars) }), o = D ? GMITAHMIN.olasilik(D, D.px, null) : null;
    YO_ON[key] = { id: id, o: o };
    return o;
  }
  // Fiyatın h işlem günü sonra bugünkünün 'oran' katının üstünde olma (ust) ve h gün içinde en az bir kez o seviyeye değme (deg)
  // olasılığı. yukselmeOlasiligi ile aynı seri ve ayar (sikkede gram altının serisi). Birikim (başa baş) ve Bugünün özeti (al-sat farkı).
  var EO_ON = {};
  function esikOlasilik(key, oran, h) {
    var ta = GA && GA.assets && GA.assets[key];
    if (ta && ta.turev) key = ta.turev;
    if (!window.GMITAHMIN || !GMITAHMIN.dagilim || !(oran > 0) || !(h > 0)) return null;
    var ser = GA && GA.seriesFor ? GA.seriesFor(key) : null, bars = ser && ser.d;
    if (!bars || bars.length < 160) return null;
    var son = bars[bars.length - 1], id = [key, bars.length, son.t, son.c, h, oran.toFixed(5)].join(':');
    if (EO_ON[id] !== undefined) return EO_ON[id];
    var D = GMITAHMIN.dagilim(bars, h, { kal: koniAyar(key, bars) }), r = null;
    if (D) r = { ust: GMITAHMIN.olasilik(D, D.px * oran, null), deg: oran > 1 ? GMITAHMIN.degme(bars, D.px * oran, h) : 1, h: h, yil: Math.round(Math.min(504, bars.length - 1) / 252 * 10) / 10 };
    EO_ON[id] = r;
    return r;
  }
  var goBekle = null;
  function renderGunOzet() {
    var box = $('gun-ozet');
    if (!state.data) { box.hidden = true; return; }
    clear(box);
    var bas = el('div', 'go-bas'), st = status().updated_trt; bas.append(el('h2', 'h2', 'Bugünün özeti'));
    if (st) bas.append(el('span', 'pmeta', when(st) + ' verileriyle'));
    box.append(bas);
    var TG = state.data.local, eksik = false;
    var bugun = function (key, tgKey) { var v = TG && tgKey && TG[tgKey] ? TG[tgKey][2] : null; if (v == null) { var t = GA && GA.techFor ? GA.techFor(key) : null; v = t ? t.chg : null; } return v; };
    // her satır: ad ve bugünkü değişim; kısa, orta, uzun vade; ileriye dönük tek iki cümle. ustEk: satırın üstünde seçim (altın türü)
    var satir = function (key, ad, chg, V, metin, ustEk) {
      var b = el('button', 'go-satir'); b.type = 'button';
      b.addEventListener('click', function () { openChart(key); });
      var ust = el('div', 'go-ust'), sag = el('span', 'go-gun');
      sag.append(document.createTextNode('bugün'), el('span', 'chgpill ' + dir(chg), pct(chg, Math.abs(chg) < 0.1 ? 2 : 1)));
      ust.append(el('span', 'go-ad', ad), sag);
      var vd = el('div', 'go-vade');
      [['Kısa', V.kisa, true], ['Orta', V.orta], ['Uzun', V.uzun]].forEach(function (x) {
        var k = vadeKelime(x[1], x[2]); if (!k) return;
        var s = el('span', dir(x[1]), x[0] + ' ' + (x[1] === 1 ? '▲' : (x[1] === -1 ? '▼' : '▬')));
        s.setAttribute('aria-label', x[0] + ' vade: ' + k); vd.append(s);
      });
      b.append(ust, vd, el('div', 'go-metin', metin));
      if (!ustEk) { box.append(b); return; }
      var kap = el('div', 'go-kap'); kap.append(ustEk, b); box.append(kap);
    };
    var gunAd = function (key) { return key === 'BTC' ? '5\u00a0gün' : '5\u00a0işlem günü'; };
    // Altında: kuyumcuda alıp satmanın farkı bilinirse (fiyat defteri ya da son alım) bu farkı kapatarak kârda olma olasılığı
    var alSatCumle = function (key) {
      var F = window.GMIBIRIKIM && GMIBIRIKIM.alSatFarki ? GMIBIRIKIM.alSatFarki(key) : null;
      if (!F) return ' Bu olasılığa kuyumcunun alış-satış farkı dahil değil.';
      var E = esikOlasilik(key, 1 + F.g, 5);
      if (!E || E.ust == null) return '';
      return ' Kuyumcu farkıyla (' + F.kaynak + ' %' + num(100 * F.g, 1) + ') bugün alıp ' + gunAd(key) + ' sonra satınca kârda olma olasılığı ' + oranTxt(E.ust) + '.';
    };
    var ileri = function (key, V, esikF, altin) {
      var m = (key === 'BTC' ? '10 günde ' : '2 haftada ') + pct(V.ch10, 1) + '.', o = yukselmeOlasiligi(key, false);
      if (o === undefined) eksik = true;
      else if (o != null) m += ' ' + gunAd(key) + ' sonra bugünkünden yüksek olma olasılığı ' + oranTxt(o) + '.' + (altin ? alSatCumle(key) : '');
      var es = esikF ? vadeEsik(V, esikF, true)[0] : null;
      return es ? m + ' ' + es : m;
    };
    // Altın: gram, çeyrek ya da tam (seçim telefonda saklanır); yön ve olasılık aynı, fiyatlar ve eşik seçilen altının TL'siyle
    var tlF = function (v) { return num(v, 0) + '\u00a0TL'; }, urunler = ALTIN_URUN.filter(function (u) { return u[0] === 'GRAM' || priceRow(u[0]); });
    var U = urunler.filter(function (u) { return u[0] === lsGetJ(ALTIN_OZ, 'GRAM'); })[0] || ALTIN_URUN[0], Vg = vadeler(U[0]);
    if (!Vg && U[0] !== 'GRAM') { U = ALTIN_URUN[0]; Vg = vadeler('GRAM'); }
    if (Vg) {
      var sw = null;
      if (urunler.length > 1) {
        sw = el('div', 'segbar go-urun'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Özette gösterilecek altın');
        urunler.forEach(function (u) {
          var b = el('button', null, u[1]); b.type = 'button'; b.setAttribute('aria-pressed', u[0] === U[0] ? 'true' : 'false');
          b.addEventListener('click', function () { lsSetJ(ALTIN_OZ, u[0]); renderGunOzet(); });
          sw.append(b);
        });
      }
      var pr = U[0] === 'GRAM' ? null : priceRow(U[0]);
      satir(U[0], U[3], bugun(U[0], U[2]), Vg, (pr ? 'Satış ' + tlF(pr.ask) + ', alış ' + tlF(pr.bid) + '. ' : '') + ileri(U[0], Vg, tlF, true), sw);
    }
    [['USDTRY', 'Dolar', 'usd'], ['XU100', 'BIST 100', null], ['BTC', 'Bitcoin', null]].forEach(function (g) {
      var V = vadeler(g[0]); if (!V) return;
      satir(g[0], g[1], bugun(g[0], g[2]), V, ileri(g[0], V, null));
    });
    // Al-sat uyarısı: oklar ve olasılıklar ileriyi bilmez; kuyumcunun alış-satış farkı kısa vadeli küçük yükselişleri siler
    if (box.querySelector('.go-satir')) {
      var F0 = Vg && window.GMIBIRIKIM && GMIBIRIKIM.alSatFarki ? GMIBIRIKIM.alSatFarki(U[0]) : null, uy0 = el('div', 'go-uyari');
      uy0.append(el('strong', null, 'Al-sat uyarısı. '), document.createTextNode('Oklar ve olasılıklar geçmiş fiyat hareketlerinden hesaplanır, ileriyi bilmez; ' +
        'Analiz\'deki geçmiş testine göre eğilim etiketlerinin çoğu yönü rastgele bir günden daha iyi göstermiyor. Kuyumcuda alıp satarken ödenen fark' +
        (F0 ? ' (' + U[1].toLocaleLowerCase('tr-TR') + ', ' + F0.kaynak + ' %' + num(100 * F0.g, 1) + ')' : '') +
        ' kısa vadeli küçük yükselişleri siler; kısa vadede alıp satmayı düşünüyorsan bunu hesaba kat.'));
      box.append(uy0);
    }
    // Dikkat: son 24 saatin uyarıları, çalan alarmlar, sıradaki önemli veri
    var dikkat = [], uy = [], simdi = Date.now();
    rows('alerts').forEach(function (a) {
      var tt = Date.parse(String(a.time_trt || a.time || '').slice(0, 16).replace(' ', 'T') + ':00+03:00'), bs = String(a.title || '');
      if (!isFinite(tt) || simdi - tt >= 864e5 || uy.length >= 2 || !bs) return;
      uy.push((a.asset ? a.asset + ' ' + bs.charAt(0).toLocaleLowerCase('tr-TR') : bs.charAt(0)) + bs.slice(1));
    });
    if (uy.length) dikkat.push('Son 24 saatin ' + (uy.length > 1 ? 'uyarıları: ' : 'uyarısı: ') + uy.join('; ') + '.');
    var ao = window.GMIALARM && GMIALARM.ozet ? GMIALARM.ozet() : null;
    if (ao && ao.calan) dikkat.push(ao.calan + ' fiyat alarmın çaldı.');
    var sira = rows('agenda').filter(function (a) { return a.kind === 'takvim' && a.sort && Date.parse(a.sort + ':00+03:00') >= simdi - 36e5 && /yüksek/i.test(String(a.importance || '')); })
      .sort(function (a, b) { return String(a.sort).localeCompare(String(b.sort)); })[0];
    if (sira) dikkat.push('Sıradaki önemli veri: ' + sira.title + ', ' + sira.when + '.');
    if (dikkat.length) {
      var d = el('button', 'go-satir go-dikkat'); d.type = 'button';
      d.addEventListener('click', function () { go(sira && !uy.length ? 'analiz/gundem' : 'ozet'); if (uy.length) { var al = $('alerts'); if (al) al.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
      d.append(el('div', 'go-ust', null), el('div', 'go-metin', dikkat.join(' ')));
      d.firstChild.append(el('span', 'go-ad', 'Dikkat'));
      box.append(d);
    }
    box.append(el('p', 'pmeta go-not', 'Kısa vade 1–2 hafta, orta 2–3 ay, uzun yaklaşık 1 yıl. ' + (Vg && U[0] !== 'GRAM' ? U[3] + ' için hesap gram altının hareketinden yapılır. ' : '') +
      'Geçmiş fiyatlardan kurallarla yazılır; kesin tahmin değildir. Satıra dokununca ayrıntı açılır.'));
    box.hidden = box.querySelectorAll('.go-satir').length === 0;
    // Olasılıklar ilk kez hesaplanacaksa ekranı bekletmeden, her adımda bir varlık olmak üzere arkada hesapla
    if (eksik && !goBekle) goBekle = setTimeout(function adim() {
      var k = ['GRAM', 'USDTRY', 'XU100', 'BTC'].filter(function (z) { return yukselmeOlasiligi(z, false) === undefined; })[0];
      if (!k) { goBekle = null; return; }
      yukselmeOlasiligi(k, true); renderGunOzet();
      goBekle = setTimeout(adim, 40);
    }, 120);
  }

  /* ---------- Özet: kuyumcu panosu ---------- */
  var PANO = [['gram', 'Gram altın', 'GRAM', 2, 'GRAM_ALTIN_TEORIK'], ['ceyrek', 'Çeyrek altın', 'CEYREK', 2, null], ['usd', 'Dolar', 'USDTRY', 4, 'USDTRY'], ['eur', 'Euro', 'EURTRY', 4, 'EURTRY']];
  var panoOnce = {};
  function renderPano() {
    var box = clear($('pano')), TG = state.data && state.data.local;
    var p = el('section', 'pano'); p.setAttribute('aria-label', 'Altın ve döviz alış-satış fiyatları');
    var bas = el('div', 'pano-bas');
    bas.append(el('strong', null, 'Altın ve döviz'), el('span', null, TG ? 'Truncgil, ' + (TG.time || '') : 'Serbest piyasa alınamadı'));
    var t = el('table', 'pano-tbl'), th = el('thead'), hr = el('tr');
    ['', 'Alış', 'Satış', 'Değişim'].forEach(function (x) { hr.append(el('th', null, x)); });
    th.append(hr); t.append(th);
    var tb = el('tbody'), yeni = {};
    PANO.forEach(function (x) {
      var v = TG && TG[x[0]], tr = el('tr', 'tik'), ad = el('td', 'pano-ad', x[1]), alis, satis, chg;
      if (v) { alis = v[0]; satis = v[1]; chg = v[2]; }
      else if (x[4]) {
        var r = priceRow(x[4]);
        if (!r || r.value == null) return;
        satis = r.value; chg = r.chg_pct; ad.append(el('small', null, x[4] === 'GRAM_ALTIN_TEORIK' ? 'teorik, Yahoo verisiyle' : 'Yahoo kuru'));
      } else return;
      var once = panoOnce[x[0]];
      if (once != null && satis != null && Math.abs(once - satis) > 1e-9) tr.classList.add('yanip');
      yeni[x[0]] = satis;
      tr.append(ad, el('td', 'pano-v', alis != null ? num(alis, x[3]) : '—'), el('td', 'pano-v', num(satis, x[3])),
        el('td', 'pano-chg ' + dir(chg), chg == null ? '' : pct(chg)));
      tr.addEventListener('click', function () { openChart(x[2]); });
      tb.append(tr);
    });
    panoOnce = yeni;
    if (!tb.children.length) { box.append(el('p', 'sub', state.data ? 'Alış-satış fiyatları alınamadı.' : 'Fiyatlar yükleniyor…')); return; }
    t.append(tb); p.append(bas, t);
    var alt = el('div', 'pano-alt'), lnk = el('button', 'link-btn', 'Tüm altın fiyatları'); lnk.type = 'button';
    lnk.addEventListener('click', function () { go('altin/fiyatlar'); });
    alt.append(el('span', null, 'Serbest piyasa; kuyumcuda fark daha geniştir.'), lnk);
    p.append(alt);
    box.append(p);
  }

  /* ---------- izledikleri (Özet) ---------- */
  var FAV = 'gmi-izlenen', favDuzen = false;
  function favoriler() { var l = lsGetJ(FAV, null); return Array.isArray(l) ? l : ['GOLD_FUT', 'XU100', 'BTC', 'BRENT']; }
  function favMi(k) { return favoriler().indexOf(k) >= 0; }
  function favDegis(k) { var l = favoriler(), i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else l.push(k); lsSetJ(FAV, l); renderIzlenen(); }
  function renderIzlenen() {
    var box = clear($('izlenen')), l = favoriler();
    $('izl-duzenle').hidden = !l.length;
    $('izl-duzenle').textContent = favDuzen ? 'Bitti' : 'Düzenle';
    if (!l.length) {
      var b = el('div', 'bos'); b.append(el('strong', null, 'İzlediğin varlık yok'));
      b.append(document.createTextNode('Bir varlığın sayfasında yıldıza dokununca burada görünür.'));
      box.append(b); return;
    }
    var ql = el('div', 'qlist');
    l.forEach(function (k) {
      var row;
      if (favDuzen) {
        var V = (GA && GA.assets && GA.assets[k]) || {};
        row = qrow({ ad: V.name || (window.GMIVARLIK && GMIVARLIK.dinamik(k) ? GMIVARLIK.bilgi(k).ad : k), duzen: true, sil: function () { favDegis(k); } });
      } else if (window.GMIVARLIK && GMIVARLIK.dinamik(k)) row = GMIVARLIK.satir(k);
      else {
        var r = priceRow(k === 'GRAM' ? 'GRAM_ALTIN_TEORIK' : k);
        if (r) row = qrow(satirVerisi(r));
        else { var a = (GA && GA.assets && GA.assets[k]) || {}; row = qrow({ ad: a.name || k, meta: state.data ? 'Fiyat alınamadı' : 'Yükleniyor…', fiyatTxt: '—', onClick: function () { openChart(k); } }); }
      }
      if (row) ql.append(row);
    });
    box.append(ql);
  }

  /* ---------- Özet: kısa kartlar ve gündem ---------- */
  function ozKart(etiket, deger, alt, hedef, yon) {
    var b = el('button', 'ozet-kart'); b.type = 'button';
    b.append(el('span', 'pname', etiket), el('span', 'ok-deger', deger));
    if (alt) b.append(el('span', 'pmeta' + (yon ? ' ' + yon : ''), alt));
    b.addEventListener('click', function () { go(hedef); });
    return b;
  }
  function renderOzetKartlar() {
    var box = clear($('oz-kartlar'));
    var bo = window.GMIBIRIKIM && GMIBIRIKIM.ozet ? GMIBIRIKIM.ozet() : null;
    box.append(ozKart('Birikimin', bo ? num(bo.top, 0) + ' TL' : 'Kayıt yok', bo ? (bo.kz != null ? (bo.kz >= 0 ? 'Kâr ' : 'Zarar ') + pct(bo.kzPct) : bo.adet + ' kayıt') : 'Altın ve döviz ekle', 'portfoy/birikim', bo && bo.kz != null ? dir(bo.kz) : null));
    var ao = window.GMIALARM && GMIALARM.ozet ? GMIALARM.ozet() : null;
    box.append(ozKart('Fiyat alarmları', ao && ao.bekleyen ? ao.bekleyen + ' bekliyor' : (ao && ao.calan ? 'Bekleyen yok' : 'Kurulu alarm yok'),
      ao && ao.calan ? ao.calan + ' alarm çaldı' : (ao && ao.bekleyen ? 'Arka planda kontrol edilir' : 'Seviye seçip bildirim al'), 'portfoy/alarm'));
    var sg = rows('signals'), nY = sg.filter(function (x) { return x.code === 'AL' || x.code === 'GAL'; }).length, nD = sg.filter(function (x) { return x.code === 'SAT' || x.code === 'GSAT'; }).length;
    box.append(ozKart('Eğilimler', sg.length ? nY + ' yükseliş' : '—', sg.length ? nD + ' düşüş, ' + (sg.length - nY - nD) + ' belirsiz' : 'Veriler yüklenince', 'analiz/egilim'));
    var cut = Date.now() - 36e5, sira = rows('agenda').filter(function (a) { return a.kind === 'takvim' && a.sort && Date.parse(a.sort + ':00+03:00') >= cut; })
      .sort(function (a, b) { return String(a.sort).localeCompare(String(b.sort)); })[0];
    box.append(ozKart('Sıradaki veri', sira ? (sira.when || '') : 'Yok', sira ? sira.title : 'Takvimde yaklaşan veri yok', 'analiz/gundem'));
  }
  function renderOzetGundem() {
    var box = clear($('oz-gundem')), cut = Date.now() - 36e5, ag = rows('agenda');
    var takvim = ag.filter(function (a) { return a.kind === 'takvim' && a.sort && Date.parse(a.sort + ':00+03:00') >= cut; }).sort(function (a, b) { return String(a.sort).localeCompare(String(b.sort)); }).slice(0, 3);
    var haber = ag.filter(function (a) { return a.kind === 'haber'; }).sort(function (a, b) { return String(b.sort || '').localeCompare(String(a.sort || '')); }).slice(0, 3);
    takvim.concat(haber).forEach(function (a) {
      var r = el('div', 'gnd-satir'), m = /(\d{1,2}:\d{2})/.exec(a.when || ''), sag = el('div');
      r.append(el('span', 'gnd-saat', m ? m[1] : (a.when || '')));
      sag.append(el('div', null, a.title || ''));
      var alt = [a.kind === 'takvim' ? 'Takvim' : 'Haber', a.importance, a.source].filter(Boolean).join(', ');
      if (alt) sag.append(el('div', 'pmeta', alt));
      r.append(sag); box.append(r);
    });
    box.hidden = !box.children.length;
  }

  var GRAM_AD = { THEO: 'Teorik gram (vadeli ons ile)', THEO_SPOT: 'Teorik gram (spot ons ile)', HAS: 'Has altın', RETAIL: 'Gram altın' };
  function renderGold() {
    var gold = rows('gold');
    var cards = clear($('gram-cards'));
    gold.filter(function (r) { return (r.order || 0) < 10; }).sort(function (a, b) { return a.order - b.order; }).forEach(function (r) {
      var ikili = r.bid != null, kay = r.source ? String(r.source).split(';')[0] : '', meta = [];
      if (r.metric === 'THEO') meta.push('Hesap: Yahoo verisiyle, ' + (r.time || ''));
      else if (r.metric === 'THEO_SPOT') meta.push('Hesap: ' + kay + ' spot onsuyla, ' + (r.time || ''), 'Vadeli onsla hesaplanandan fark ' + pct(r.diff_ask_pct));
      else {
        meta.push(kay + ', ' + (r.time || '') + '; alış ' + num(r.bid, 2));
        meta.push('Teorikten fark: alış ' + pct(r.diff_bid_pct) + ', satış ' + pct(r.diff_ask_pct) + (r.spread_pct != null ? '; alış-satış farkı %' + num(r.spread_pct, 2) : ''));
        if (r.metric === 'RETAIL' && r.spread_pct != null && r.spread_pct < 0.2) meta.push('Serbest piyasa (toptan) fiyatı; banka ve kuyumcu farkı daha geniştir.');
      }
      cards.append(qrow({ ad: GRAM_AD[r.metric] || r.label, meta: meta, fiyatTxt: num(ikili ? r.ask : r.value, 2), birim: ikili ? 'satış' : 'TL', onClick: function () { openChart('GRAM'); } }));
    });
    var sk = clear($('sikke-cards'));
    SIKKE_LISTE.forEach(function (k) { var r = priceRow(k); if (r) sk.append(qrow(satirVerisi(r))); });
    if (!sk.children.length) sk.append(el('p', 'sub', state.data ? 'Sikke fiyatları (Truncgil) alınamadı.' : 'Fiyatlar yükleniyor…'));
    var tb = clear($('coins').tBodies[0]);
    gold.filter(function (r) { return (r.order || 0) >= 10; }).sort(function (a, b) { return a.order - b.order; }).forEach(function (r) {
      var tr = el('tr', SIKKE_AD[r.metric] ? 'tap' : null);
      tr.append(td(r.label), td(num(r.bid, 0)), td(num(r.ask, 0)), td(num(r.theo, 0)), td(pct(r.diff_bid_pct)), td(pct(r.diff_ask_pct)), td(r.time || ''));
      if (SIKKE_AD[r.metric]) tr.addEventListener('click', function () { openChart(r.metric); });
      tb.append(tr);
    });
    renderLadder();
    var gl = clear($('gram-levels').tBodies[0]);
    var g = rows('tech').filter(function (r) { return r.key === 'GOLD_FUT'; })[0];
    var fx = rows('prices').filter(function (r) { return r.key === 'USDTRY'; })[0];
    if (g && fx && fx.value != null) {
      ['r3', 'r2', 'r1', 's1', 's2', 's3'].forEach(function (k) {
        if (g[k] == null) return;
        var tr = el('tr');
        tr.append(td(k.toUpperCase()), td(num(g[k], 1)), td(num(g[k] * fx.value / 31.1034768, 2)), td(g[k + '_note'] || ''));
        gl.append(tr);
      });
    }
  }

  /* ---------- Kaynaklara göre fiyatlar: her satırda alındığı sitenin adı ----------
     Truncgil: serbest piyasa (finans.truncgil.com). Altınkaynak: kendi yayımladığı herkese açık fiyat servisi.
     Harem Altın'ın herkese açık bir veri servisi yok; canlı fiyat sayfası verisini yalnız kendi sitesine açık bir bağlantıdan alıyor. */
  var KAYNAK_URUN = [
    // [ürün, Truncgil anahtarı, Altınkaynak kodu, Altınkaynak ürün adı kalıbı, liste]
    ['Gram altın', 'gram', 'GA', /^gram alt[ıi]n$/i, 'altin'],
    ['Has altın (toptan)', 'has', 'HH_T', /has/i, 'altin'],
    ['Çeyrek', 'ceyrek', 'PC', /^çeyrek/i, 'altin'],
    ['Yarım', 'yarim', 'PY', /^yarım/i, 'altin'],
    ['Tam', 'tam', 'PT', /^tam/i, 'altin'],
    ['Ata / Cumhuriyet', 'ata', 'PA', /^(ata|cumhuriyet)(?!.*(beşli|5'li|5 li))/i, 'altin'],
    ['Dolar', 'usd', 'USD', /dolar/i, 'doviz'],
    ['Euro', 'eur', 'EUR', /^euro/i, 'doviz']
  ];
  function akBul(liste, kod, re) {
    if (!liste || !liste.length) return null;
    var k = liste.filter(function (x) { return x.kod === kod; })[0];
    if (k && (!k.ad || k.ad === k.kod || re.test(k.ad))) return k;      // kod tutuyor; ürün adı varsa o da tutmalı
    return liste.filter(function (x) { return re.test(x.ad) && !/eski/i.test(x.ad); })[0] || null;
  }
  // Altınkaynak listesinin ölçeği doğru mu: gram altın ve dolar/euro, elimizdeki başka bir kaynakla (%25 içinde) uyuşmalı.
  // Servis biçimini değiştirirse (ör. sayılar başka biçimde gelirse) yanlış fiyat göstermek yerine liste gizlenir.
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function akDogrula(AK, TG) {
    var fiyat = function (k) { var r = rows('prices').filter(function (x) { return x.key === k; })[0]; return r && isNum(r.value) ? r.value : null; };
    var theo = (rows('gold').filter(function (r) { return r.metric === 'THEO'; })[0] || {}).value;
    function oran(liste, kod, re, ref) { var x = akBul(liste, kod, re); return x && isNum(ref) && ref > 0 ? x.satis / ref : null; }
    var a = oran(AK.altin, 'GA', /^gram alt[ıi]n$/i, TG && TG.gram ? TG.gram[1] : theo);
    var d = [oran(AK.doviz, 'USD', /dolar/i, TG && TG.usd ? TG.usd[1] : fiyat('USDTRY')), oran(AK.doviz, 'EUR', /^euro/i, TG && TG.eur ? TG.eur[1] : fiyat('EURTRY'))]
      .filter(function (x) { return x != null; });
    var tut = function (r) { return Math.abs(r - 1) <= 0.25; };
    return { altin: a == null ? null : tut(a), doviz: d.length ? d.every(tut) : null };
  }
  function renderKaynaklar() {
    var box = $('kaynaklar');
    if (!box) return;
    clear(box);
    var D = state.data || {}, TG = D.local, AK0 = D.ak, telefonda = !!NATIVE, AK = null, gecersiz = [];
    if (AK0) {
      var dg = akDogrula(AK0, TG);
      AK = { altin: dg.altin === false ? [] : AK0.altin, doviz: dg.doviz === false ? [] : AK0.doviz, altinHata: AK0.altinHata, dovizHata: AK0.dovizHata, dogrulanamadi: dg.altin === null && dg.doviz === null };
      if (dg.altin === false) gecersiz.push('altın');
      if (dg.doviz === false) gecersiz.push('döviz');
    }
    if (!TG && !AK) { box.append(el('p', 'sub', telefonda ? 'Kaynaklardan fiyat alınamadı.' : 'Kuyumcu ve döviz bürosu fiyatları Android uygulamasında, veriler telefona çekilince görünür.')); return; }
    var tbl = el('table', 'tbl kaynak-tbl'), th = el('thead'), hr = el('tr'), tb = el('tbody'), supheli = [], farkVar = false;
    ['Ürün', 'Kaynak', 'Alış', 'Satış'].forEach(function (x) { hr.append(el('th', null, x)); });
    th.append(hr); tbl.append(th, tb);
    KAYNAK_URUN.forEach(function (u) {
      var dp = u[4] === 'doviz' ? 4 : 2, satirlar = [], tg = TG && TG[u[1]], ak = AK && akBul(AK[u[4]], u[2], u[3]);
      if (tg) satirlar.push({ kaynak: 'Truncgil', alis: tg[0], satis: tg[1], saat: TG.time });
      if (ak) {
        // biçim değişirse yanlış sayı göstermemek için: serbest piyasadan çok uzaksa gösterilmez
        if (tg && Math.abs(ak.satis / tg[1] - 1) > 0.25) supheli.push(ak.ad || u[0]);
        else satirlar.push({ kaynak: 'Altınkaynak', alis: ak.alis, satis: ak.satis, saat: ak.saat, ad: ak.ad && ak.ad !== ak.kod ? ak.ad : '', fark: tg ? 100 * (ak.satis / tg[1] - 1) : null });
      }
      satirlar.forEach(function (r, i) {
        var tr = el('tr', i === 0 ? 'kaynak-ilk' : null);
        var c0 = el('td', 'kaynak-urun', i === 0 ? u[0] : '');
        var c1 = el('td', 'kaynak-ad'); c1.append(el('span', null, r.kaynak));
        var alt = [r.ad, r.saat].filter(Boolean).join(' · ');
        if (alt) c1.append(el('span', 'kaynak-not', alt));
        var c3 = el('td', null, num(r.satis, dp));
        if (r.fark != null) { farkVar = true; c3.append(el('span', 'kaynak-not', (r.fark >= 0 ? '+' : '−') + '%' + num(Math.abs(r.fark), 1))); }
        tr.append(c0, c1, td(num(r.alis, dp)), c3);
        tb.append(tr);
      });
    });
    if (tb.children.length) { var tw = el('div', 'tw'); tw.append(tbl); box.append(tw); }
    var notlar = [];
    if (farkVar) notlar.push('Altınkaynak satırındaki yüzde, satış fiyatının Truncgil (serbest piyasa) satışından farkıdır.');
    if (supheli.length) notlar.push('Altınkaynak verisinde beklenmedik değer (' + supheli.join(', ') + '): serbest piyasadan %25\'ten fazla farklı olduğu için gösterilmedi; servis biçimini değiştirmiş olabilir.');
    if (gecersiz.length) notlar.push('Altınkaynak ' + gecersiz.join(' ve ') + ' fiyatları gösterilmedi: değerler diğer kaynaklarla uyuşmuyor (%25\'ten fazla fark); servis biçimini değiştirmiş olabilir.');
    if (notlar.length) box.append(el('p', 'sub', notlar.join(' ')));
    // Altınkaynak: durum ve tüm ürünler
    var akKart = el('div', 'card kaynak-kart');
    akKart.append(el('div', 'pname', 'Altınkaynak (altinkaynak.com)'));
    if (!AK) akKart.append(el('p', 'sub', telefonda ? 'Altınkaynak fiyatları bu yenilemede alınamadı.' : 'Android uygulamasında alınır.'));
    else {
      var durum = [];
      if (AK.altin && AK.altin.length) durum.push(AK.altin.length + ' altın ürünü');
      if (AK.doviz && AK.doviz.length) durum.push(AK.doviz.length + ' döviz');
      if (gecersiz.length) durum.push(gecersiz.join(' ve ') + ' fiyatları diğer kaynaklarla uyuşmadığı için gizlendi');
      if (AK.altinHata) durum.push('altın fiyatları alınamadı (' + AK.altinHata + ')');
      if (AK.dovizHata) durum.push('döviz fiyatları alınamadı (' + AK.dovizHata + ')');
      akKart.append(el('p', 'sub', 'Altınkaynak\'ın kendi sitesinde herkese açık yayımladığı fiyat servisinden: ' + durum.join(', ') + '.' +
        (AK.dogrulanamadi && ((AK.altin && AK.altin.length) || (AK.doviz && AK.doviz.length)) ? ' Karşılaştırılacak başka kaynak olmadığı için değerlerin doğruluğu denetlenemedi.' : '')));
      if (AK.altin && AK.altin.length) {
        var det = el('details', 'kaynak-tum'), sm = el('summary', null, 'Altınkaynak\'ın tüm altın fiyatları');
        var t2 = el('table', 'tbl'), b2 = el('tbody');
        var h2 = el('tr'); ['Ürün', 'Alış', 'Satış'].forEach(function (x) { h2.append(el('th', null, x)); }); var th2 = el('thead'); th2.append(h2); t2.append(th2);
        AK.altin.forEach(function (x) {
          var tr = el('tr'), c = el('td', 'kaynak-ad'); c.append(el('span', null, x.ad || x.kod));
          if (x.saat) c.append(el('span', 'kaynak-not', x.saat));
          tr.append(c, td(num(x.alis, 2)), td(num(x.satis, 2))); b2.append(tr);
        });
        t2.append(b2); var tw2 = el('div', 'tw'); tw2.append(t2); det.append(sm, tw2); akKart.append(det);
      }
    }
    var r1 = el('div', 'btn-row'); r1.append(extLink('https://www.altinkaynak.com/canli-kurlar/altin', 'Altınkaynak\'ta aç')); akKart.append(r1);
    box.append(akKart);
    // Harem Altın: herkese açık veri servisi yok
    var hk = el('div', 'card kaynak-kart');
    hk.append(el('div', 'pname', 'Harem Altın (haremaltin.com)'));
    hk.append(el('p', 'sub', 'Fiyatları uygulamaya otomatik alınamıyor: Harem Altın\'ın herkese açık bir veri servisi yok, canlı fiyat sayfası verisini yalnız kendi sitesine açık bir bağlantıdan alıyor. Harem\'in fiyatlarına düğmeyle sitesinden bakabilirsin.'));
    var r2 = el('div', 'btn-row'); r2.append(extLink('https://canlipiyasalar.haremaltin.com/', 'Harem Altın\'da aç')); hk.append(r2);
    box.append(hk);
  }

  function svgEl(tag, attrs) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  function renderLadder() {
    var box = clear($('ladder'));
    var g = rows('tech').filter(function (r) { return r.key === 'GOLD_FUT'; })[0];
    var px = rows('prices').filter(function (r) { return r.key === 'GOLD_FUT'; })[0];
    if (!g) { box.textContent = '—'; return; }
    var lv = [];
    ['r3', 'r2', 'r1', 's1', 's2', 's3'].forEach(function (k) { if (g[k] != null) lv.push({ k: k.toUpperCase(), v: g[k], note: g[k + '_note'] || '', res: k.charAt(0) === 'r' }); });
    var price = px && px.value != null ? px.value : null;
    var W = Math.max(260, (box.clientWidth || 340) - 12), H = 300, padR = 4, padL = 4;
    var vals = lv.map(function (d) { return d.v; }); if (price != null) vals.push(price);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), span = (hi - lo) || 1;
    lo -= span * 0.08; hi += span * 0.08;
    function y(v) { return 12 + (hi - v) / (hi - lo) * (H - 24); }
    var midX = Math.round(W * 0.46);
    var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', height: H, role: 'img', 'aria-label': 'Ons altın son fiyatı ' + num(price, 1) + ' dolar; destek ve direnç seviyeleri' });
    var tip = el('div', 'tip'); tip.hidden = true;
    lv.sort(function (a, b) { return b.v - a.v; });
    var lastY = -Infinity;
    lv.forEach(function (d) {
      var yy = y(d.v), ly = Math.max(yy - 4, lastY + 14); lastY = ly;
      var gr = svgEl('g', {}); gr.style.cursor = 'pointer';
      var line = svgEl('line', { x1: midX, x2: W - padR, y1: yy, y2: yy, 'stroke-width': 1.6, 'stroke-dasharray': '5 3' });
      line.style.stroke = d.res ? 'var(--bad)' : 'var(--ok)';
      var t = svgEl('text', { x: W - padR, y: ly, 'text-anchor': 'end', 'font-size': 12 }); t.style.fill = 'var(--fg)';
      t.textContent = d.k + ' · ' + num(d.v, 1);
      var hit = svgEl('rect', { x: midX, y: yy - 14, width: W - padR - midX, height: 22, fill: 'transparent' });
      gr.append(line, t, hit);
      gr.addEventListener('click', function () {
        tip.textContent = d.k + ' ' + num(d.v, 1) + ' $ — ' + (d.note || 'seviye');
        tip.hidden = false;
        tip.style.left = Math.max(0, Math.min(midX - 40, W - 230)) + 'px';
        tip.style.top = Math.min(H - 30, yy + 14) + 'px';
      });
      svg.append(gr);
    });
    if (price != null) {
      var py = y(price);
      var pl = svgEl('line', { x1: padL, x2: W - padR, y1: py, y2: py, 'stroke-width': 1.3 }); pl.style.stroke = 'var(--fg)';
      var dot = svgEl('circle', { cx: midX - 8, cy: py, r: 5 }); dot.style.fill = 'var(--gold)';
      var t1 = svgEl('text', { x: padL, y: py - 7, 'font-size': 13, 'font-weight': 700 }); t1.style.fill = 'var(--fg)'; t1.textContent = 'Son ' + num(price, 1) + ' $';
      var t2 = svgEl('text', { x: padL, y: py + 16, 'font-size': 11 }); t2.style.fill = 'var(--muted)'; t2.textContent = (px.time || '') + ' · ' + (px.kind || '');
      svg.append(pl, dot, t1, t2);
    }
    box.addEventListener('click', function (e) { if (e.target === box || e.target === svg) tip.hidden = true; });
    box.append(svg, tip);
  }

  function scoreTxt(v) { return v == null ? '—' : sign(v) + Math.abs(v); }
  function sigBadge(code, label, short) {
    var map = GA && (short ? GA.SIG_SHORT : GA.SIG_LABEL);
    return el('span', 'sig ' + (SIG_CLS[code] || 'sg-veri'), (map && map[code]) || label || code || '—');
  }
  // Geçmiş testi; sikkelerde gram altınınki kullanılır (sonuçlar yüzde cinsinden, ölçekten bağımsız)
  function btFor(key) {
    var ta = GA && GA.assets && GA.assets[key];
    if (ta && ta.turev) key = ta.turev;
    var d = GA && GA.backtestData ? GA.backtestData() : null; return d && d.assets ? d.assets[key] || null : null;
  }
  function spotLine(x) {
    var s = x && x.spot;
    if (!s || s.price == null) return '';
    return 'Spot ' + num(s.price, x.dp) + ' $ (' + (s.time || '—') + ') · vadeli farkı ' + (s.diff >= 0 ? '+' : '−') + num(Math.abs(s.diff), x.dp) + ' $ (' + pct(s.diffPct) + ')';
  }
  function statFor(code) {
    if (!GA || !GA.signalStats) return null;
    var b = GA.signalStats().by[code];
    if (!b) return null;
    var n = (b.isabet || 0) + (b['ıska'] || 0);
    return n ? { rate: 100 * b.isabet / n, n: n, flat: b.yatay || 0 } : null;
  }

  function renderSignals() {
    var box = clear($('signals')), list = rows('signals');
    $('signals-empty').hidden = list.length > 0;
    list.forEach(function (x) {
      var c = el('button', 'card sig-card'); c.type = 'button';
      var top = el('div', 'sig-top'); top.append(el('span', 'pname', x.name), sigBadge(x.code, x.label));
      var line = el('div', 'sig-line');
      line.append(el('span', 'pval pval-sm', num(x.price, x.dp) + (x.unit ? ' ' + x.unit : '')), el('span', 'pchg ' + dir(x.chg), pct(x.chg)));
      var sy = YZ ? YZ.short(x) : '';
      var V = vadeler(x.key);
      c.append(top, line, el('div', 'pmeta', V ? vadeCumle(V) : 'Günlük skor ' + scoreTxt(x.ds) + '/' + x.dn + ', gün içi ' + (x.ss == null ? '—' : scoreTxt(x.ss) + '/' + x.sn)));
      if (sy) c.append(el('div', 'sig-yorum', sy));
      var spl = spotLine(x);
      if (spl) c.append(el('div', 'pmeta', spl));
      var hi = YZ && YZ.history ? YZ.history(x, btFor(x.key)) : null;
      if (hi) c.append(el('div', 'sig-hist ' + hi.ton, hi.kart));
      if (x.invalid) c.append(el('div', 'pmeta', (x.code === 'NOTR' ? 'Yön için: ' : 'Bu görünümü bozan: ') + x.invalid));
      if (x.notes && x.notes.length) c.append(el('div', 'sig-note', x.notes[0]));
      if (x.stale) c.append(el('div', 'sig-note', 'Güncel veri alınamadı; önbellekteki veriyle hesaplandı.'));
      c.addEventListener('click', function () { openChart(x.key); });
      box.append(c);
    });
  }

  // Tam sayfalar (varlık, ayarlar): sağdan kayarak açılır; kapanınca gizlenir
  function sayfaAc(id, bg) {
    var p = $(id), b = $(bg);
    p.hidden = false; b.hidden = false;
    void p.offsetWidth;
    p.classList.add('acik'); b.classList.add('acik');
    document.body.classList.add('noscroll');
  }
  function sayfaKapat(id, bg) {
    var p = $(id), b = $(bg), bitti = false;
    p.classList.remove('acik'); b.classList.remove('acik');
    var son = function () {
      if (bitti) return; bitti = true;
      if (!p.classList.contains('acik')) { p.hidden = true; b.hidden = true; }
      if (!acikMi('chart-sheet') && !acikMi('sheet')) document.body.classList.remove('noscroll');
    };
    p.addEventListener('transitionend', son, { once: true });
    setTimeout(son, 380);
  }
  function acikMi(id) { return $(id).classList.contains('acik'); }
  function openChart(key, opt) {
    var ayni = chartState.key === key && acikMi('chart-sheet');
    chartState.key = key; chartState.view = null; chartState.bekle = !!(opt && opt.bekle);
    var a = GA && GA.assets && GA.assets[key];
    if (chartState.tf !== 'G' && !(a && a.intra)) chartState.tf = 'G';
    if (!ayni) { sayfaAc('chart-sheet', 'chart-bg'); $('chart-sheet').scrollTop = 0; }
    drawChart();
  }
  // Dinamik varlığın analizi bitince sayfa açıksa yeniden çiz
  function chartYenile(key) { if (chartState.key === key && acikMi('chart-sheet')) { chartState.bekle = false; drawChart(); } }
  function closeChart() {
    if (chartState.tam) tamEkran(false, true);
    sayfaKapat('chart-sheet', 'chart-bg'); chartState.key = null;
  }
  // Tam ekran: yalnız grafik; Android'de ekran yataya döner ve durum çubuğu gizlenir (geri tuşu ya da düğmeyle çıkılır)
  function tamEkran(ac, cizme) {
    chartState.tam = ac == null ? !chartState.tam : !!ac;
    $('chart-sheet').classList.toggle('tam', chartState.tam);
    if (NATIVE && typeof NATIVE.tamEkran === 'function') { try { NATIVE.tamEkran(chartState.tam); } catch (e) { /* yok say */ } }
    $('chart-sheet').scrollTop = 0;
    if (!cizme) drawChart();
  }
  // Android geri tuşu: önce tam ekran, sonra açık pencereler, sonra ana sekme; uygulamadan ancak ana sekmede çıkılır
  window.__gmiGeri = function () {
    if (!$('tanitim').hidden) { tanitimKapat(); return true; }
    if (chartState.tam) { tamEkran(false); return true; }
    if (acikMi('chart-sheet')) { closeChart(); return true; }
    if (acikMi('sheet')) { closeSheet(); return true; }
    if (cozHash(location.hash).v !== 'ozet') { go('ozet'); return true; }
    return false;
  };
  /* ---------- üç vade: kısa (1–2 hafta), orta (2–3 ay), uzun (yaklaşık 1 yıl) ----------
     Kısa: 4 saatlik ve 1 saatlik göstergelerin skoru (±2 ve ötesi), yoksa son 10 gün ve 20 günlük ortalama.
     Orta: fiyat ve 20 günlük ortalama, 50 günlük ortalamaya göre. Uzun: fiyat ve 50 günlük ortalama, 200 günlüğe göre.
     Tek etiket ("Güçlü düşüş") uzun ortalamalara baktığı için kısa vadeli toparlanmayı göstermiyordu. */
  function dpSec(key, t, x) {
    if (t && isNum(t.dp)) return t.dp;
    if (x && isNum(x.dp)) return x.dp;
    var a = GA && GA.assets && GA.assets[key];
    return a && isNum(a.dp) ? a.dp : 2;
  }
  function vadeler(key) {
    var va = GA && GA.assets && GA.assets[key], ser = GA && GA.seriesFor ? GA.seriesFor(key) : null, d = ser && ser.d;
    var t = va && va.turev ? null : (GA && GA.techFor ? GA.techFor(key) : null);
    if (!d || d.length < 60) return null;
    var c = d.map(function (b) { return b.c; }).filter(function (v) { return isNum(v) && v > 0; }), n = c.length, p = c[n - 1];
    if (n < 60) return null;
    var sma = function (k) { if (n < k) return null; var s = 0; for (var i = n - k; i < n; i++) s += c[i]; return s / k; };
    var s20 = sma(20), s50 = sma(50), s200 = sma(200), ch10 = 100 * (p / c[n - 11] - 1);
    // gürültü eşiği: son 60 günün oynaklığıyla 10 günde olağan hareketin dörtte biri (küçük kıpırtılar "yatay" sayılır)
    var lr = []; for (var i = Math.max(1, n - 60); i < n; i++) lr.push(Math.log(c[i] / c[i - 1]));
    var ort = lr.reduce(function (a, b) { return a + b; }, 0) / lr.length;
    var sd = Math.sqrt(lr.reduce(function (a, b) { return a + (b - ort) * (b - ort); }, 0) / (lr.length - 1)), esik = 100 * sd * Math.sqrt(10) / 4;
    var kisa = ch10 > esik && p > s20 ? 1 : (ch10 < -esik && p < s20 ? -1 : 0);
    var orta = s50 == null ? null : (p > s50 && s20 > s50 ? 1 : (p < s50 && s20 < s50 ? -1 : 0));
    var uzun = s200 == null ? null : (p > s200 && s50 > s200 ? 1 : (p < s200 && s50 < s200 ? -1 : 0));
    return { p: p, s20: s20, s50: s50, s200: s200, ch10: ch10, kisa: kisa, orta: orta, uzun: uzun, dp: dpSec(key, t, null) };
  }
  function vadeKelime(v, kisaMi) { return v === 1 ? 'yükseliş' : (v === -1 ? 'düşüş' : (v === 0 ? (kisaMi ? 'yatay' : 'kararsız') : null)); }
  // "Kısa vadede yükseliş; orta ve uzun vadede düşüş."
  function vadeCumle(V) {
    var parca = [], yer = {};
    [['kısa', V.kisa, true], ['orta', V.orta], ['uzun', V.uzun]].forEach(function (x) {
      var k = vadeKelime(x[1], x[2]); if (!k) return;
      if (yer[k] == null) { yer[k] = parca.length; parca.push({ k: k, v: [] }); }
      parca[yer[k]].v.push(x[0]);
    });
    if (!parca.length) return '';
    var s = parca.map(function (g) {
      var v = g.v.length === 3 ? 'kısa, orta ve uzun' : g.v.join(' ve ');
      return v + ' vadede ' + g.k;
    }).join('; ');
    return s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) + '.';
  }
  // Kısa vade daha uzun bir vadeye ters düştüğünde ne olduğunu tek cümleyle söyler (şeridi tekrarlamaz)
  function vadeYorum(V) {
    var ters = function (y) { return V.uzun === y ? 'Uzun' : (V.orta === y ? 'Orta' : null); };
    if (V.kisa === 1 && ters(-1)) return ters(-1) + ' vadeli düşüş sürerken kısa vadede toparlanma var; bu, düşüşün bittiği anlamına gelmez.';
    if (V.kisa === -1 && ters(1)) return ters(1) + ' vadeli yükseliş sürerken kısa vadede geri çekilme var; bu, yükselişin bittiği anlamına gelmez.';
    return '';
  }
  // Etiketin hangi fiyatta değişeceği: kesinlik değil, kuralın eşiği. kisaMi: özet için kısa cümle
  function vadeEsik(V, f, kisaMi) {
    var c = [];
    if (V.orta === -1) c.push(kisaMi ? 'Orta vadeli düşüşün bitmesi için ' + f(V.s50) + ' üstüne çıkılmalı.' : 'Orta vadeli düşüşün bitmesi için fiyatın 50 günlük ortalamanın (' + f(V.s50) + ') üstüne çıkması gerekir.');
    else if (V.orta === 1) c.push(kisaMi ? f(V.s50) + ' altına inilirse orta vadeli yükseliş zayıflar.' : 'Fiyat 50 günlük ortalamanın (' + f(V.s50) + ') altına inerse orta vadeli yükseliş zayıflar.');
    if (V.s200 != null && V.uzun === -1) c.push(kisaMi ? 'Uzun vadeli düşüşün bitmesi için ' + f(V.s200) + ' üstüne çıkılmalı.' : 'Uzun vadeli düşüşün bitmesi için ' + (V.orta === -1 ? 'ayrıca ' : '') + '200 günlük ortalamanın (' + f(V.s200) + ') aşılması gerekir.');
    else if (V.s200 != null && V.uzun === 1) c.push(kisaMi ? f(V.s200) + ' altına inilirse uzun vadeli yükseliş bozulur.' : 'Fiyat 200 günlük ortalamanın (' + f(V.s200) + ') altına inerse uzun vadeli yükseliş bozulur.');
    return c;
  }
  // Varlık sayfası: üç vade şeridi ve kısa açıklama
  function renderVade(key, x) {
    var box = clear($('ch-vade')), V = vadeler(key), t = GA && GA.techFor ? GA.techFor(key) : null;
    if (!V) { box.hidden = true; return; }
    var dp = dpSec(key, t, x), un = (x && x.unit) ? '\u00a0' + x.unit : '', g = el('div', 'vv-grid');
    var gun = key === 'BTC' || /-USD$/.test(String(key)) ? 'son 10 gün ' : 'son 10 işlem günü ';
    [['Kısa vade', '1–2 hafta', V.kisa, gun + pct(V.ch10, 1), true], ['Orta vade', '2–3 ay', V.orta, '50 günlük ort. ' + num(V.s50, dp)],
     ['Uzun vade', 'yaklaşık 1 yıl', V.uzun, V.s200 != null ? '200 günlük ort. ' + num(V.s200, dp) : '']].forEach(function (r) {
      var k = vadeKelime(r[2], r[4]); if (!k) return;
      var c = el('div', 'vv'), d = el('div', 'vv-yon ' + dir(r[2]));
      d.append(el('span', 'vv-ok', r[2] === 1 ? '▲' : (r[2] === -1 ? '▼' : '▬')), document.createTextNode(k.charAt(0).toLocaleUpperCase('tr-TR') + k.slice(1)));
      d.firstChild.setAttribute('aria-hidden', 'true');
      c.append(el('div', 'vv-ad', r[0]), el('div', 'vv-sure', r[1]), d, el('div', 'vv-alt', r[3]));
      g.append(c);
    });
    var not = [vadeYorum(V)].concat(vadeEsik(V, function (v) { return num(v, dp) + un; })).filter(Boolean).join(' ');
    box.append(g);
    if (not) box.append(el('p', 'vv-not', not));
    box.hidden = false;
  }

  // Varlık sayfasının fiyat başlığı: ad, son fiyat, değişim, kaynak ve saat
  function vkBilgi(key) {
    if (window.GMIVARLIK && GMIVARLIK.dinamik(key)) return GMIVARLIK.bilgi(key);
    var a = (GA && GA.assets && GA.assets[key]) || {}, r = priceRow(key === 'GRAM' ? 'GRAM_ALTIN_TEORIK' : key);
    if (r) return { ad: r.name, fiyat: r.value != null ? r.value : r.ask, alis: r.value == null ? r.bid : null, chg: r.chg_pct, chgBp: r.key === 'US10Y' ? r.chg_bp : null, saat: r.time, tur: r.kind,
      kaynak: kisaKaynak(r.source), birim: r.unit, dp: r.dp, grup: r.group || a.group };
    var t = GA && GA.techFor ? GA.techFor(key) : null;
    if (!t) return a.name ? { ad: a.name, grup: a.group } : null;
    return { ad: t.name, fiyat: t.price, chg: t.chg, saat: (t.time || '').slice(11), tur: a.lat || '', kaynak: 'Yahoo Finance', birim: a.unit || '', dp: t.dp, grup: a.group };
  }
  function renderVkFiyat(key, b, sig) {
    var box = clear($('ch-fiyat'));
    if (!b || b.fiyat == null) { box.hidden = true; return; }
    box.hidden = false;
    var px = el('div', 'vk-px', num(b.fiyat, b.dp));
    if (b.birim) px.append(el('small', null, b.birim));
    var satir = el('div', 'vk-satir'), ch = b.chgBp != null ? b.chgBp : b.chg;
    if (ch != null) satir.append(el('span', 'chgpill ' + dir(ch), b.chgBp != null ? bp(ch) : pct(ch)));
    var t = GA && GA.techFor ? GA.techFor(key) : null, kod = sig ? sig.code : (t && t.sig ? t.sig.code : null);
    if (kod) satir.append(sigBadge(kod, sig ? sig.label : t.sig.label));
    box.append(px, satir);
    if (b.alis != null) box.append(el('div', 'vk-meta', 'Satış fiyatı; alış ' + num(b.alis, b.dp) + (b.birim ? ' ' + b.birim : '')));
    if (sig && sig.spot && sig.spot.price != null) box.append(el('div', 'vk-meta', 'Spot ons ' + num(sig.spot.price, b.dp) + ' $ (gold-api.com)'));
    box.append(el('div', 'vk-meta', [b.kaynak, b.saat, b.tur].filter(Boolean).join(', ')));
  }
  function renderVkStats(key, x) {
    var box = clear($('ch-stats')), t = GA && GA.techFor ? GA.techFor(key) : null;
    if (!t && !x) { box.hidden = true; return; }
    var dp = dpSec(key, t, x), o = t || {}, h = [];
    var ekle = function (ad, v) { if (v != null && v !== '') h.push([ad, v]); };
    renderVade(key, x);
    var px = o.price != null ? o.price : (x && x.price);
    ekle('Günlük ortalama hareket', o.atr != null && px ? '±' + num(o.atr, dp) + ' (' + pct(100 * o.atr / px, 1).replace(/^[+−-]/, '') + ')' : null);
    ekle('RSI (14)', (x && x.rsi != null) ? num(x.rsi, 0) + (x.rsiState ? ', ' + x.rsiState : '') : null);
    ekle('Destek 1', x && x.s1 && x.s1.v != null ? num(x.s1.v, dp) : null);
    ekle('Direnç 1', x && x.r1 && x.r1.v != null ? num(x.r1.v, dp) : null);
    ekle('52 hafta en düşük', o.l52 != null ? num(o.l52, dp) : null);
    ekle('52 hafta en yüksek', o.h52 != null ? num(o.h52, dp) : null);
    if (!h.length) { box.hidden = true; return; }
    h.slice(0, 8).forEach(function (r) { var c = el('div', 'vk-stat'); c.append(el('span', null, r[0]), el('b', null, r[1])); box.append(c); });
    box.hidden = false;
  }
  var ALARM_KEY = { CEYREK: 'CEYREK', YARIM: 'YARIM', TAM: 'TAM', ATA: 'ATA', GRAM: 'GRAM', GOLD_FUT: 'ONS', SILVER_FUT: 'GUMUS_ONS', USDTRY: 'USD', EURTRY: 'EUR', XU100: 'BIST', BTC: 'BTC', BRENT: 'BRENT' };
  function alarmAnahtar(key) { return ALARM_KEY[key] || (/^Y:/.test(String(key)) && VARLIK[key] ? key : null); }
  function alarmKur(key) {
    var k = alarmAnahtar(key); if (!k) return;
    closeChart(); go('portfoy/alarm');
    setTimeout(function () { if (window.GMIALARM && GMIALARM.sec) GMIALARM.sec(k); }, 60);
  }
  function lvl(o, lbl, kind) { return o && o.v != null ? { v: o.v, label: lbl, kind: kind, note: (o.labels || []).join(', ') } : null; }
  function drawChart() {
    var key = chartState.key; if (!key) return;
    var sig = rows('signals').filter(function (x) { return x.key === key; })[0];
    var t = rows('tech').filter(function (x) { return x.key === key; })[0];
    var a = (GA && GA.assets && GA.assets[key]) || {};
    var name = (sig && sig.name) || (t && t.name) || a.name || key, dp = sig ? sig.dp : (t ? t.dp : (a.dp != null ? a.dp : 2)), unit = sig ? sig.unit : (a.unit || '');
    var vb = vkBilgi(key);
    renderUrunSec(key); renderTurevNot(key, name);
    $('ch-name').textContent = vb && vb.baslik ? vb.baslik : name;
    $('ch-sub').textContent = vb && vb.grup ? vb.grup : (a.group || '');
    renderVkFiyat(key, vb, sig);
    var fv = favMi(key), fb = $('ch-fav');
    fb.classList.toggle('aktif', fv); fb.setAttribute('aria-pressed', fv ? 'true' : 'false');
    fb.setAttribute('aria-label', fv ? 'İzlediklerinden çıkar' : 'İzlediklerine ekle'); fb.title = fb.getAttribute('aria-label');
    $('ch-alarm').hidden = !alarmAnahtar(key);
    document.querySelectorAll('#ch-tf button').forEach(function (b) {
      var tf = b.getAttribute('data-tf'); b.setAttribute('aria-pressed', tf === chartState.tf ? 'true' : 'false');
      b.disabled = tf !== 'G' && !a.intra;
    });
    var labels = (window.GMICHART && GMICHART.SPAN_LABEL[chartState.tf]) || ['kısa', 'orta', 'uzun'];
    function spanBas() {
      document.querySelectorAll('#ch-span button').forEach(function (b) {
        var i = +b.getAttribute('data-span'); b.textContent = labels[i]; b.setAttribute('aria-pressed', i === chartState.span && !chartState.view ? 'true' : 'false');
      });
    }
    spanBas();
    var levels = [], sl = sig || (t ? null : sigLike(key));
    if (sl) levels = [lvl(sl.s1, 'S1', 's'), lvl(sl.s2, 'S2', 's'), lvl(sl.r1, 'R1', 'r'), lvl(sl.r2, 'R2', 'r')].filter(Boolean);
    else if (t) levels = [['s1', 'S1', 's'], ['s2', 'S2', 's'], ['r1', 'R1', 'r'], ['r2', 'R2', 'r']].map(function (x) { return t[x[0]] != null ? { v: t[x[0]], label: x[1], kind: x[2] } : null; }).filter(Boolean);
    var ser = GA && GA.seriesFor ? GA.seriesFor(key) : null;
    var box = $('ch-box'), st = null, kal = chartState.tf === 'G' && ser && ser.d ? koniAyar(key, ser.d) : null;
    var x = sig || sigLike(key), xo = x || { dp: dp, unit: unit };
    var opt = { daily: ser && ser.d, hourly: ser && ser.h, tf: chartState.tf, span: chartState.span, dp: dp, unit: unit, name: name, levels: levels, katman: chartState.katman, kalib: kal,
      gorunum: chartState.view, tamMi: !!chartState.tam, tamEkran: function () { tamEkran(); }, araclar: $('ch-tools'),
      onView: function (v, st2) { chartState.view = v; spanBas(); renderChartRead(st2, xo); } };
    if (!window.GMICHART || !ser || !ser.d || !ser.d.length) {
      clear($('ch-tools'));
      var dh = window.GMIVARLIK && GMIVARLIK.dinamik(key) ? GMIVARLIK.hata(key) : null;
      clear(box).append(el('p', chartState.bekle ? 'vk-bekle' : 'sub', dh ? 'Grafik çizilemedi: ' + dh + '.' : (chartState.bekle || (window.GMIVARLIK && GMIVARLIK.dinamik(key)) ? 'Grafik ve teknik görünüm hazırlanıyor…' : 'Grafikler Android uygulamasında, veriler telefona çekildikten sonra görünür.')));
    }
    else if (chartState.tam) {
      // tam ekran: önce tahmini yükseklikle çiz, sonra kalan boşluğa göre bir kez düzelt
      opt.yukseklik = window.innerHeight - box.getBoundingClientRect().top - 60;
      st = GMICHART.render(box, opt);
      var sv = box.querySelector('svg');
      if (sv) {
        var fark = window.innerHeight - sv.getBoundingClientRect().bottom - 6;
        if (Math.abs(fark) > 3) { opt.yukseklik += fark; st = GMICHART.render(box, opt); }
      }
    }
    else st = GMICHART.render(box, opt);
    document.querySelectorAll('#ch-katman button').forEach(function (b) {
      var k = b.getAttribute('data-k'); b.setAttribute('aria-pressed', chartState.katman[k] ? 'true' : 'false');
      b.hidden = k === 'koni' && chartState.tf !== 'G';
    });
    renderVkStats(key, x);
    renderForm(st, xo, key);
    renderTahmin(st, xo, kal);
    renderInd(st);
    renderChartRead(st, xo);
    renderAssetYorum(x);
    renderSigDetail(sig);
  }
  // sinyal listesinde olmayan varlıklar için (ör. S&P 500, Nikkei) bellekteki analizden yorum nesnesi
  function sigLike(key) {
    var t = GA && GA.techFor ? GA.techFor(key) : null;
    if (!t) return null;
    var a = (GA.assets && GA.assets[key]) || {}, pr = a.turev ? priceRow(key) : null;
    return { key: key, name: t.name, dp: t.dp, unit: a.unit || '', price: pr && pr.ask != null ? pr.ask : t.price, chg: pr && pr.chg_pct != null ? pr.chg_pct : t.chg, ds: t.ds, dn: t.dn, ss: t.ss, sn: t.sn, rsi: t.rsi, adx: t.adx,
      trend: t.trend, votes: [], s1: t.msup[0] || null, s2: t.msup[1] || null, r1: t.mres[0] || null, r2: t.mres[1] || null, stale: t.stale, atr: t.atr, ind: t.ind };
  }
  function yorumCtx() {
    var list = rows('signals');
    return { gold: rows('gold'), find: function (k) { return list.filter(function (r) { return r.key === k; })[0] || null; } };
  }
  var TF_AD = { G: 'günlük', '4S': '4 saatlik', '1S': '1 saatlik' };
  // Koninin bu varlıktaki ayarı: haftalık 10 yıllık testten, yoksa grafikteki 2 yıllık veriden (önbellekli)
  var KONI_AYAR = {};
  function koniAyar(key, bars) {
    var ta = GA && GA.assets && GA.assets[key];
    if (ta && ta.turev) { var ts = GA.seriesFor(ta.turev); return koniAyar(ta.turev, ts && ts.d); }
    var bt = btFor(key);
    if (bt && bt.koni && bt.koni.h20 && bt.koni.h20.k80 != null) return bt.koni;
    if (!window.GMITAHMIN || !bars || bars.length < 300) return null;
    var id = key + ':' + bars.length + ':' + bars[bars.length - 1].t;
    if (!KONI_AYAR[id]) {
      // her varlık için en son ayar saklanır (özet ve varlık sayfası aynı ayarı yeniden hesaplamadan kullanır)
      Object.keys(KONI_AYAR).forEach(function (k) { if (k.indexOf(key + ':') === 0) delete KONI_AYAR[k]; });
      try { KONI_AYAR[id] = GMITAHMIN.test(bars); } catch (e) { return null; }
    }
    return KONI_AYAR[id];
  }
  // Grafiksel yorum: çizgiler, formasyonlar, bölgeler, Fibonacci, uyumsuzluk, mumlar + formasyonların bu varlıktaki geçmişi
  function renderForm(st, x, key) {
    var box = clear($('ch-form'));
    if (!st || !st.form || !window.GMIFORM) { box.hidden = true; return; }
    var bt = btFor(key), G = chartState.tf === 'G' && bt && bt.form ? bt.form : null;
    if (!G) {
      try { G = GMIFORM.gecmis(st.seri); } catch (e) { G = null; }
      if (G && chartState.tf !== 'G') { G.etiket = 'bu grafiğin verisinde (' + TF_AD[chartState.tf] + ', son ≈3 ay)'; G.birim = 'mum'; }
    }
    var lines = GMIFORM.yorum(st.form, { dp: x.dp, unit: x.unit, gecmis: G, numara: chartState.katman.form });
    box.hidden = !lines.length;
    if (!lines.length) return;
    box.append(el('h3', 'yorum-h', 'Grafiksel yorum (' + TF_AD[chartState.tf] + ' grafik)'));
    var ul = el('ul', 'yorum-list');
    lines.forEach(function (t) { ul.append(el('li', null, t)); });
    box.append(ul);
    box.append(el('p', 'sub', 'Çizgiler ve formasyonlar sabit kurallarla otomatik bulunur. Formasyon hedefi klasik ölçüm kuralıdır (formasyonun yüksekliği kırılım noktasına eklenir); gerçekleşeceği anlamına gelmez. "Kez onaylandı" sayıları bu varlığın kendi geçmiş verisinden hesaplanır.'));
  }
  /* ---------- Gelecek görünümü: sade olasılıklar ----------
     En olası değer, yükselme/düşme olasılığı, dar ve geniş aralıkların olasılıkları, kullanıcının yazdığı fiyatın
     üstünde/altında olma olasılığı, seviyelere değme ve yöntemin geçmişte tutma oranı. Teknik ayrıntı kapalı bölümde. */
  var tgUfuk = 5, tgSor = {};
  var AY_TAM = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var GUN_AD = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  // Son verinin gününden h işlem günü sonrası (hafta sonu atlanır; kriptoda her gün işlem var). Tatiller hesaba katılmaz.
  function hedefGun(t, h, herGun) {
    var d = new Date((t + 10800) * 1000), n = 0;
    while (n < h) { d.setUTCDate(d.getUTCDate() + 1); var g = d.getUTCDay(); if (herGun || (g !== 0 && g !== 6)) n++; }
    return d.getUTCDate() + ' ' + AY_TAM[d.getUTCMonth()] + ' ' + GUN_AD[d.getUTCDay()];
  }
  // "6.100", "6100", "6.100,5", "42,35" → sayı
  function sayiCoz(v) {
    var t = String(v == null ? '' : v).replace(/\s/g, '').replace(/TL|\$/gi, '');
    if (!t) return NaN;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return parseFloat(t);
  }
  function oranTxt(p) { return p == null ? '—' : (p < 0.01 ? '%1\'den az' : (p > 0.99 ? '%99\'dan fazla' : '%' + Math.round(p * 100))); }
  function tgCubuk(z, px, f) {
    var lo = Math.min(z.q10, px), hi = Math.max(z.q90, px), pad = (hi - lo) * 0.06 || px * 0.01, a = lo - pad, b = hi + pad, W = 320;
    var X = function (v) { return 8 + (v - a) / (b - a) * (W - 16); };
    var sv = svgEl('svg', { viewBox: '0 0 ' + W + ' 58', 'class': 'tg-bar', role: 'img', 'aria-label': '%80 olasılıkla ' + f(z.q10) + ' ile ' + f(z.q90) + ' arası, %50 olasılıkla ' + f(z.q25) + ' ile ' + f(z.q75) + ' arası' });
    sv.append(svgEl('rect', { x: 8, y: 18, width: W - 16, height: 10, rx: 5, 'class': 'tg-iz' }));
    sv.append(svgEl('rect', { x: X(z.q10), y: 18, width: Math.max(2, X(z.q90) - X(z.q10)), height: 10, rx: 5, 'class': 'tg-b80' }));
    sv.append(svgEl('rect', { x: X(z.q25), y: 18, width: Math.max(2, X(z.q75) - X(z.q25)), height: 10, rx: 3, 'class': 'tg-b50' }));
    sv.append(svgEl('rect', { x: X(z.q50) - 1.25, y: 14, width: 2.5, height: 18, rx: 1, 'class': 'tg-med' }));
    var bx = X(px);
    sv.append(svgEl('path', { d: 'M' + (bx - 5) + ' 4 L' + (bx + 5) + ' 4 L' + bx + ' 12 Z', 'class': 'tg-bugun' }));
    var yaz = function (x0, y0, s, an, cls) { var t = svgEl('text', { x: x0, y: y0, 'text-anchor': an, 'class': cls || 'tg-t' }); t.textContent = s; sv.append(t); };
    yaz(X(z.q10), 46, f(z.q10), 'start'); yaz(X(z.q90), 46, f(z.q90), 'end');
    if (X(z.q75) - X(z.q25) > 110) { yaz(X(z.q25), 57, f(z.q25), 'start', 'tg-t2'); yaz(X(z.q75), 57, f(z.q75), 'end', 'tg-t2'); }
    return sv;
  }
  function renderTahmin(st, x, test) {
    var box = clear($('ch-tahmin')), key = chartState.key;
    if (!st || !st.seri || chartState.tf !== 'G' || !window.GMITAHMIN || !GMITAHMIN.ozet) { box.hidden = true; return; }
    var sv = [];
    [['Direnç 1', x.r1], ['Destek 1', x.s1], ['Direnç 2', x.r2], ['Destek 2', x.s2]].forEach(function (z) { if (z[1] && z[1].v != null) sv.push({ ad: z[0], v: z[1].v }); });
    if (st.form) st.form.formasyonlar.forEach(function (pt) { if (pt.durum === 'onaylandı' || pt.durum === 'oluşuyor') sv.push({ ad: pt.ad + ' hedefi', v: pt.hedef }); });
    var O = GMITAHMIN.ozet(st.seri, { dp: x.dp, unit: x.unit, seviyeler: sv, test: test });
    box.hidden = !O;
    if (!O) return;
    var a = (GA && GA.assets && GA.assets[key]) || {}, sk = a.turev ? priceRow(key) : null, alis = !!(sk && sk.bid != null && sikkeSec.taraf === 'alis');
    var yenile = function () { renderTahmin(st, x, test); };
    box.append(el('h3', 'yorum-h', 'Gelecek görünümü'));
    box.append(el('p', 'pmeta', 'Geçmiş fiyat hareketlerine ve bugünkü oynaklığa göre hesaplanan olasılıklar. Kesin tahmin değildir.'));
    if (sk && sk.bid != null) {
      var taraf = el('div', 'chips');
      [['satis', 'Satış fiyatıyla'], ['alis', 'Alış fiyatıyla']].forEach(function (tr) {
        var b = el('button', null, tr[1]); b.type = 'button'; b.setAttribute('aria-pressed', sikkeSec.taraf === tr[0] ? 'true' : 'false');
        b.addEventListener('click', function () { sikkeSec.taraf = tr[0]; yenile(); });
        taraf.append(b);
      });
      box.append(taraf, el('p', 'pmeta', alis ? 'Hesap alış fiyatıyla (' + num(sk.bid, 0) + ' TL): kuyumcunun senden alacağı fiyat.' : 'Hesap satış fiyatıyla (' + num(sk.ask, 0) + ' TL): kuyumcudan alırken ödenen fiyat.'));
    }
    var ok = tahminBolum(box, O, { taban: alis ? sk.bid : O.px, dp: x.dp, unit: x.unit, herGun: key === 'BTC' || a.group === 'Kripto', sorKey: key + (sk ? ':' + sikkeSec.taraf : ''),
      seviye: !alis, etiket: sk ? 'En olası ' + (alis ? 'alış' : 'satış') + ' fiyatı' : null, guvenOn: sk ? 'Gram altın için: ' : '',
      nasilOn: sk ? 'Hesap gram altının hareketinden yapılır ve bu altının bugünkü fiyatına uygulanır. ' : '', yenile: yenile });
    if (!ok) box.hidden = true;
  }
  /* Ortak gelecek görünümü gövdesi. O: GMITAHMIN.ozet sonucu (kendi serisinin fiyatına göre).
     o.taban: gösterilecek bugünkü fiyat; başka bir ürüne (çeyrek, tam) uygulanınca tüm fiyatlar taban/O.px oranında ölçeklenir,
     olasılıklar aynı kalır (aynı oranda hareket varsayımı). o.seviye: destek/direnç değme olasılıkları yazılsın mı. */
  function tahminBolum(box, O, o) {
    var s = o.taban / O.px, px = o.taban, dpT = px >= 1000 ? 0 : (px >= 10 ? 2 : (o.dp == null ? 2 : o.dp)), u = o.unit ? ' ' + o.unit : '';
    var f = function (v) { return num(v, dpT) + u; };
    if (!O.ufuk[tgUfuk]) tgUfuk = O.ufuk[5] ? 5 : 20;
    var U = O.ufuk[tgUfuk];
    if (!U || !(s > 0)) return false;
    var z0 = U.z, z = { q10: z0.q10 * s, q25: z0.q25 * s, q50: z0.q50 * s, q75: z0.q75 * s, q90: z0.q90 * s }, gunTxt = hedefGun(O.t, tgUfuk, o.herGun);

    var seg = el('div', 'segbar tg-seg');
    [5, 20].forEach(function (h) {
      if (!O.ufuk[h]) return;
      var b = el('button', null, h + ' işlem günü'); b.type = 'button'; b.setAttribute('aria-selected', h === tgUfuk ? 'true' : 'false');
      b.addEventListener('click', function () { tgUfuk = h; o.yenile(); });
      seg.append(b);
    });
    box.append(seg);

    var kart = el('div', 'card tg-kart');
    kart.append(el('div', 'pmeta', tgUfuk + ' işlem günü sonra, yaklaşık ' + gunTxt));
    kart.append(el('div', 'tg-etiket', o.etiket || 'En olası değer'));
    var dg = el('div', 'tg-deger', num(z.q50, dpT)); if (o.unit) dg.append(el('small', null, o.unit));
    kart.append(dg, el('div', 'pmeta', 'Bugün ' + f(px) + ', fark ' + pct(100 * (z.q50 / px - 1), 1)));
    kart.append(tgCubuk(z, px, f));
    kart.append(el('div', 'tg-lejant', 'Koyu bölge %50, açık bölge %80 olasılık; çizgi en olası değer, üçgen bugünkü fiyat.'));
    var ik = el('div', 'tg-ikili');
    [['Bugünkünden yüksek olma olasılığı', U.yukari, 'up'], ['Bugünkünden düşük olma olasılığı', 1 - U.yukari, 'down']].forEach(function (r) {
      var c = el('div', 'tg-oran'); c.append(el('span', 'pmeta', r[0]), el('b', r[2], oranTxt(r[1]))); ik.append(c);
    });
    kart.append(ik);
    box.append(kart);

    // Aralıklar: dar olandan genişe, her birinin kendi olasılığı. Bantlar bugünkü fiyata göre yüzde olduğu için ölçekten bağımsız.
    box.append(el('h4', 'yorum-sh', 'Hangi aralıkta olur?'));
    var bant = U.bantlar.filter(function (bt) { return bt.o != null && bt.o >= 0.08 && bt.o < 0.97 && Math.abs(bt.o - 0.5) >= 0.05 && Math.abs(bt.o - 0.8) >= 0.05; });
    var dar = bant.filter(function (bt) { return bt.o < 0.5; }).slice(-2), genis = bant.filter(function (bt) { return bt.o > 0.5; }).slice(0, 2);
    var satirlar = dar.concat(genis).map(function (bt) {
      var ep = bt.e * 100;
      return { a: px * (1 - bt.e), z: px * (1 + bt.e), o: bt.o, not: 'bugünkü fiyatın ±%' + num(ep, ep >= 1 ? 0 : (Math.round(ep * 10) === ep * 10 ? 1 : 2)) + ' çevresi' };
    });
    satirlar.push({ a: z.q25, z: z.q75, o: 0.5, not: 'en olası aralık' }, { a: z.q10, z: z.q90, o: 0.8, not: 'geniş aralık' });
    satirlar.sort(function (p, r) { return p.o - r.o; });
    var tw = el('div', 'tw'), tbl = el('table', 'tbl tg-tbl'), th = el('thead'), hr = el('tr'), tb = el('tbody');
    ['Fiyat aralığı', 'Olasılık'].forEach(function (t) { hr.append(el('th', null, t)); });
    th.append(hr); tbl.append(th);
    satirlar.forEach(function (r) {
      var tr = el('tr'), c = el('td', 'wrap'); c.append(el('span', null, num(r.a, dpT) + ' – ' + f(r.z)), el('span', 'kaynak-not', r.not));
      tr.append(c, el('td', 'tg-o', oranTxt(r.o))); tb.append(tr);
    });
    tbl.append(tb); tw.append(tbl); box.append(tw);
    box.append(el('p', 'pmeta', 'Aralık daraldıkça olasılık düşer. Dar bir aralığa yüksek olasılık vermek yanıltıcı olur; bu yüzden her aralık kendi olasılığıyla yazılır.'));

    // Kullanıcının fiyatı (ölçekli üründe gram karşılığına çevrilerek)
    box.append(el('h4', 'yorum-sh', 'Bir fiyatın olasılığı'));
    var sor = el('div', 'tg-sor'), inp = el('input'), cevap = el('p', 'tg-cevap');
    inp.type = 'text'; inp.setAttribute('inputmode', 'decimal'); inp.setAttribute('aria-label', 'Fiyat (' + (o.unit || '') + ')');
    var raw = px * 0.015, mag = Math.pow(10, Math.floor(Math.log10(raw))), adim = raw / mag < 2 ? mag : (raw / mag < 5 ? 2 * mag : 5 * mag), taban = Math.round(px / adim) * adim;
    var adimDp = adim >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(adim)));
    inp.placeholder = 'Örn. ' + num(taban + adim, adimDp);
    if (tgSor[o.sorKey]) inp.value = tgSor[o.sorKey];
    var hesapla = function () {
      var v = sayiCoz(inp.value); tgSor[o.sorKey] = inp.value; clear(cevap);
      if (!(v > 0)) { cevap.textContent = 'Bir fiyat yaz ya da aşağıdakilerden birine dokun.'; return; }
      var ust = GMITAHMIN.olasilik(U.D, v / s, null);
      cevap.append(document.createTextNode(gunTxt + ' civarında ' + num(v, v >= 1000 ? 0 : dpT) + u + ' üstünde olma olasılığı '), el('b', null, oranTxt(ust)),
        document.createTextNode(', altında olma olasılığı '), el('b', null, oranTxt(1 - ust)), document.createTextNode('.'));
    };
    inp.addEventListener('input', hesapla);
    sor.append(inp);
    [taban - adim, taban, taban + adim].forEach(function (v) {
      var c = el('button', 'btn btn-ghost btn-sm', num(v, adimDp)); c.type = 'button';
      c.addEventListener('click', function () { inp.value = num(v, adimDp); hesapla(); });
      sor.append(c);
    });
    box.append(sor, cevap);
    hesapla();

    if (o.seviye && O.degme.length) {
      box.append(el('h4', 'yorum-sh', '20 işlem günü içinde seviyeye en az bir kez değme olasılığı'));
      var ul2 = el('ul', 'yorum-list');
      O.degme.forEach(function (d) { ul2.append(el('li', null, d.ad + ', ' + f(d.v) + ': ' + oranTxt(d.o))); });
      box.append(ul2);
    }

    var G2 = O.guven && O.guven['h' + tgUfuk];
    if (G2 && G2.b80 != null) {
      box.append(el('h4', 'yorum-sh', 'Bu hesap geçmişte ne kadar tuttu?'));
      var yuz = function (v) { return Math.round(v * 100); };
      var t2 = (o.guvenOn || '') + 'Son ' + num(O.yil, 1) + ' yılda bu yöntemle kurulan %80\'lik aralıklar, ' + tgUfuk + ' işlem günü sonrasında fiyatı her 100 tahminden ' + yuz(G2.b80) + ' tanesinde yakaladı' +
        (G2.b50 != null ? '; %50\'lik aralıklar ' + yuz(G2.b50) + ' tanesinde' : '') + ' (' + num(G2.n, 0) + ' gün' + (G2.ham ? ', ayarsız' : ', her gün yalnız o güne kadarki sonuçlarla') + ').';
      box.append(el('p', 'tg-guven', t2));
      if (G2.b80 < 0.7) box.append(el('p', 'note', 'Bu varlıkta fiyat geçmişte aralığın dışına sık çıktı; olasılıkları temkinli oku.'));
      box.append(el('p', 'pmeta', 'Uygulama ana varlıklar için her günün aralığını kaydeder ve vadesi gelince tutup tutmadığına bakar (Analiz → Karne).'));
    }

    var det = el('details', 'tg-nasil'), sm = el('summary', null, 'Nasıl hesaplanır?');
    det.append(sm);
    det.append(el('p', 'sub', (o.nasilOn || '') + 'Son ' + num(O.yil, 1) + ' yılın ' + tgUfuk + ' günlük fiyat değişimleri sıralanır ve bugünkü oynaklığa göre ölçeklenir (bugün oynaklık geçmiş ortalamanın ' + num(O.vr, 2) + ' katı). Olasılık, geçmişte bu büyüklükte hareketlerin ne sıklıkla görüldüğüdür. Aralıklar, geçmişte söylendiği oranda tutacak biçimde ayarlanır; grafikteki mavi koni aynı hesaptır. Ani haber ve şoklarda fiyat aralıkların dışına çıkabilir.'));
    var ul3 = el('ul', 'yorum-list');
    O.teknik.forEach(function (t) { ul3.append(el('li', null, t)); });
    det.append(ul3);
    box.append(det);
    return true;
  }

  /* ---------- çeyrek, yarım, tam ve Ata altını ----------
     Her birinin gram altın gibi kendi sayfası var (grafik, üç vade, gelecek görünümü, alarm). Kendi geçmiş fiyatları olmadığı için
     seri gram altından ölçeklenir (analysis.js, SIKKELER). Gelecek görünümünde satış ya da alış fiyatı seçilir. */
  var sikkeSec = { taraf: 'satis' };
  var SIKKE_AD = { CEYREK: 'Çeyrek', YARIM: 'Yarım', TAM: 'Tam', ATA: 'Ata' }, SIKKE_LISTE = ['CEYREK', 'YARIM', 'TAM', 'ATA'];
  function sikkeAc(k) { openChart(k || 'CEYREK'); }
  // Altın ürünleri arasında geçiş: gram, çeyrek, yarım, tam, Ata (varlık sayfasının üstünde)
  var URUN_AD = [['GRAM', 'Gram'], ['CEYREK', 'Çeyrek'], ['YARIM', 'Yarım'], ['TAM', 'Tam'], ['ATA', 'Ata']];
  function renderUrunSec(key) {
    var box = clear($('ch-urun')), liste = URUN_AD.filter(function (u) { return u[0] === 'GRAM' || priceRow(u[0]); });
    if (!URUN_AD.some(function (u) { return u[0] === key; }) || liste.length < 2) { box.hidden = true; return; }
    liste.forEach(function (u) {
      var b = el('button', null, u[1]); b.type = 'button'; b.setAttribute('aria-pressed', u[0] === key ? 'true' : 'false');
      b.addEventListener('click', function () { if (u[0] !== chartState.key) { openChart(u[0]); $('chart-sheet').scrollTop = 0; } });
      box.append(b);
    });
    box.hidden = false;
  }
  // Sikkenin kendi geçmiş fiyatı yok: grafiğin neyden çizildiği açıkça yazılır
  function renderTurevNot(key, name) {
    var box = $('ch-turev'), o = GA && GA.turev ? GA.turev(key) : null;
    if (!o) { box.hidden = true; return; }
    var ad = String(name || key), tam = ad + (/ı$/.test(ad) ? 'nın' : 'ın');
    box.textContent = tam + ' uygulamada kendi geçmiş fiyatı yok. Grafik, yön ve olasılıklar gram altının (teorik) geçmişinden hesaplandı: bugünkü satış fiyatı (Truncgil) ' +
      'son gram fiyatının ' + num(o.oran, 3) + ' katı ve geçmişte de bu oran varsayıldı. İşçilik ve kuyumcu farkı değiştiyse gerçek geçmiş fiyatlar biraz farklıdır.';
    box.hidden = false;
  }

  // Tüm göstergeler tablosu
  function renderInd(st) {
    var det = $('ch-ind'), body = clear($('ch-ind-body')), T = st && st.form && st.form.gostergeler;
    det.hidden = !T;
    if (!T) return;
    det.querySelector('summary').textContent = 'Tüm göstergeler (' + T.rows.length + '): ' + T.yukari + ' yükseliş, ' + T.asagi + ' düşüş, ' + T.notr + ' nötr';
    var grp = null, tbl = el('table', 'tbl ind-tbl'), tb = el('tbody');
    T.rows.forEach(function (r) {
      if (r.grp !== grp) { grp = r.grp; var h = el('tr', 'ind-grp'); var th = el('th', null, grp); th.colSpan = 2; h.append(th); tb.append(h); }
      var tr = el('tr'), c1 = el('td');
      c1.append(el('div', 'ind-ad', r.ad), el('div', 'ind-deg', r.deger));
      tr.append(c1, td(r.okuma, r.yon > 0 ? 'up' : (r.yon < 0 ? 'down' : 'flat'))); tb.append(tr);
    });
    tbl.append(tb);
    var tw = el('div', 'tw'); tw.append(tbl);
    body.append(tw);
    body.append(el('p', 'sub', 'Bu göstergelerin çoğu aynı fiyat verisinden türediği için birbirini tekrarlar: çoğunluğun aynı yönü göstermesi isabeti artırmaz. Geçmiş testi (Karne) gösterge oylarının bu varlıklarda yönü rastgele bir günden belirgin biçimde iyi bilmediğini gösterdi.' + (T.hacim ? '' : ' Bu varlıkta hacim verisi olmadığı için hacim göstergeleri yok.')));
  }
  function renderChartRead(st, x) {
    var box = clear($('ch-read'));
    if (!YZ || !st) { box.hidden = true; return; }
    var lines = YZ.chart(st, x);
    box.hidden = !lines.length;
    if (!lines.length) return;
    box.append(el('h3', 'yorum-h', 'Bu grafikte ne görünüyor?'));
    var ul = el('ul', 'yorum-list');
    lines.forEach(function (t) { ul.append(el('li', null, t)); });
    box.append(ul);
  }
  function renderAssetYorum(x) {
    var box = clear($('ch-yorum')), ctx = yorumCtx();
    if (x) { ctx.bt = btFor(x.key); ctx.makas = makasGet(); ctx.turev = GA && GA.turev ? GA.turev(x.key) : null; }
    var y = YZ && x ? YZ.asset(x, ctx) : null;
    box.hidden = !y;
    if (!y) return;
    box.append(el('h3', 'yorum-h', 'Uygulamanın yorumu (günlük görünüm)'));
    box.append(el('p', 'yorum-lead', y.lead.join(' ')));
    y.sections.forEach(function (sec) {
      box.append(el('h4', 'yorum-sh', sec.h));
      var ul = el('ul', 'yorum-list');
      sec.items.forEach(function (t) { ul.append(el('li', null, t)); });
      box.append(ul);
    });
    box.append(el('p', 'sub', 'Bu yorum göstergelerden sabit kurallarla otomatik yazılır; tahmin, kesin yön ya da yatırım tavsiyesi değildir.'));
  }
  function renderMarketYorum() {
    var card = $('market-yorum'), body = clear($('market-yorum-body'));
    var lines = YZ ? YZ.market(state.data) : [];
    card.hidden = !lines.length;
    lines.forEach(function (t) { body.append(el('p', null, t)); });
  }
  function openTerms() {
    closeChart(); openSheet();
    var d = document.querySelector('#sheet .terms');
    if (d) { d.open = true; setTimeout(function () { d.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); }
  }
  function renderSigDetail(x) {
    var box = clear($('ch-sig'));
    if (!x) return;
    var h = el('div', 'sig-top'); h.append(el('strong', null, 'Eğilim etiketi'), sigBadge(x.code, x.label)); box.append(h);
    box.append(el('p', 'sub', 'Etiket, göstergelerin bugünkü durumunu özetler. Fiyatın bundan sonra o yöne gideceği anlamına gelmez; al-sat emri değildir.'));
    box.append(el('p', 'sub', 'Günlük skor ' + scoreTxt(x.ds) + '/' + x.dn + ' (yedi göstergenin oyu), gün içi skor ' + (x.ss == null ? 'hesaplanamadı' : scoreTxt(x.ss) + '/' + x.sn + ' (4 saatlik ve 1 saatlik grafik)') +
      (x.trend ? '; ' + x.trend.charAt(0).toLocaleLowerCase('tr-TR') + x.trend.slice(1) : '') + '. Göstergelerin oyu:'));
    var ul = el('ul', 'votes');
    (x.votes || []).forEach(function (v) { ul.append(el('li', v.ok ? 'up' : 'down', (v.ok ? '▲ ' : '▼ ') + v.txt)); });
    box.append(ul);
    (x.notes || []).forEach(function (n) { box.append(el('p', 'sig-note', n)); });
    var st = statFor(x.code);
    box.append(el('p', 'sub', st ? 'Bu etiketin bu telefondaki karnesi: %' + num(st.rate, 0) + ' isabet (' + st.n + ' değerlendirme, ' + st.flat + ' yatay).'
      : 'Bu etiket için bu telefonda henüz değerlendirilmiş kayıt yok.'));
    renderBtDetail(box, x);
    box.append(el('p', 'sub', 'Etiketler göstergelerden kurala göre üretilir; kesin yön ya da fiyat hedefi değildir, yatırım tavsiyesi değildir. Karar sizindir.'));
  }
  var BT_ROWS = [['GAL', 'Güçlü yükseliş'], ['AL', 'Yükseliş'], ['NOTR', 'Belirsiz'], ['SAT', 'Düşüş'], ['GSAT', 'Güçlü düşüş'], ['ALL', 'Herhangi bir gün']];
  function renderBtDetail(box, x) {
    box.append(el('h4', 'yorum-sh', 'Geçmiş testi'));
    var bt = btFor(x.key);
    if (!bt) {
      box.append(el('p', 'sub', USE_PHONE ? 'Geçmiş testi henüz hazır değil. Uygulama açıkken arka planda 10 yıllık veriyle hesaplanır; birkaç dakika sürebilir.' : 'Geçmiş testi Android uygulamasında hesaplanır.'));
      return;
    }
    var dc = GA.btCode(x.ds);
    box.append(el('p', 'sub', 'Uygulamanın günlük kuralı ' + bt.bas + ' ile ' + bt.son + ' arasındaki her güne uygulandı. Geçmiş 4 saatlik ve 1 saatlik veri olmadığı için yalnız günlük göstergeler kullanıldı. Tablo, her etiketten sonra fiyatın ne sıklıkla yükseldiğini gösterir.'));
    var tbl = el('table', 'tbl bt-tbl'), th = el('thead'), hr = el('tr');
    ['Etiket (günlük)', '1 hafta sonra yükseldi', '1 ay sonra yükseldi', 'Ayrı dönem'].forEach(function (t) { hr.append(el('th', null, t)); });
    th.append(hr); tbl.append(th);
    var tb = el('tbody');
    BT_ROWS.forEach(function (r) {
      var a = bt.h5[r[0]], b = bt.h20[r[0]];
      if (!a) return;
      var tr = el('tr', r[0] === dc ? 'bt-now' : (r[0] === 'ALL' ? 'bt-base' : ''));
      tr.append(td(r[1] + (r[0] === dc ? ' (bugün)' : '')), td('%' + num(a.up, 0)), td(b ? '%' + num(b.up, 0) : '—'), td(a.ep == null ? '—' : String(a.ep)));
      tb.append(tr);
    });
    tbl.append(tb);
    var w = el('div', 'tw'); w.append(tbl); box.append(w);
    var hi = YZ && YZ.history ? YZ.history(x, bt) : null;
    if (hi) box.append(el('p', 'item-detail', hi.verdict));
    if (bt.st) {
      var a1 = GA.btNet(bt.st, 0.0025), a2 = GA.btNet(bt.st, 0.01), mk = makasGet(), ul = el('ul', 'yorum-list');
      ul.append(el('li', null, 'İşlem başına %0,25 maliyetle: etikete göre girip çıkmak ' + pct(a1.sinyal, 0) + ', hiç satmadan tutmak ' + pct(a1.alTut, 0) + '.'));
      ul.append(el('li', null, 'İşlem başına %1 maliyetle: etikete göre girip çıkmak ' + pct(a2.sinyal, 0) + ', hiç satmadan tutmak ' + pct(a2.alTut, 0) + '.'));
      if (mk && x.key === 'GRAM') {
        var a3 = GA.btNet(bt.st, mk.kayip / 200);
        ul.append(el('li', null, 'Senin girdiğin alış-satış farkıyla (işlem başına %' + num(mk.kayip / 2, 2) + '): etikete göre ' + pct(a3.sinyal, 0) + ', tutmak ' + pct(a3.alTut, 0) + '.'));
      }
      if (bt.st2y) { var b1 = GA.btNet(bt.st2y, 0.0025); ul.append(el('li', null, 'Son 2 yıl, %0,25 maliyetle: etikete göre ' + pct(b1.sinyal, 0) + ', tutmak ' + pct(b1.alTut, 0) + '.')); }
      ul.append(el('li', null, a1.islem + ' alım ya da satım; günlerin %' + num(bt.st.gun, 0) + ' kadarında elde tutuluyor.'));
      box.append(el('p', 'sub', 'Etikete göre girip çıkmak: yükseliş eğiliminde al, düşüş eğiliminde sat, belirsizde bekle (başlangıç ' + bt.st.bas + ').'));
      box.append(ul);
    }
    box.append(el('p', 'sub', 'Geçmiş sonuçlar geleceği garanti etmez. Nakitte beklerken faiz geliri hesaba katılmadı. Son hesaplama: ' + ((GA.backtestData() || {}).asof_trt || '—') + '.'));
  }

  /* ---------- geçmiş testi: arka planda haftada bir ---------- */
  var btState = { running: false, done: 0, total: 0 };
  function runBacktest(force) {
    if (!USE_PHONE || !GA.backtest || btState.running) return;
    var cur = GA.backtestData();
    if (!force && cur && (Date.now() / 1000 - cur.asof) < 7 * 86400) { renderBt(); return; }
    btState.running = true; btState.done = 0; renderBt();
    GA.backtest(true, function (d, t) { btState.done = d; btState.total = t; renderBt(); })
      .catch(function () { /* yok say */ })
      .then(function () {
        btState.running = false;
        renderBt(); renderSignals();
        if (chartState.key && !$('chart-sheet').hidden) drawChart();
      });
  }
  function renderTahminKarne() {
    var box = clear($('tk-sum'));
    if (!window.GMITAHMIN) return;
    var K = GMITAHMIN.karne();
    if (!K.h5.n && !K.h20.n) {
      box.append(el('p', 'sub', K.bekleyen ? K.bekleyen + ' aralık kaydedildi; ilk sonuçlar 5 işlem günü sonra görünür (kayıt başlangıcı ' + when(K.ilk) + ').' : 'Henüz kayıt yok; uygulama veri çektikçe kayıt başlar.'));
      return;
    }
    var tiles = el('div', 'tiles');
    [['5 gün', K.h5], ['20 gün', K.h20]].forEach(function (z) {
      var c = el('div', 'card');
      c.append(el('div', 'pname', z[0] + ' sonra: %80\'lik aralık tuttu'), el('div', 'pval', z[1].n ? '%' + num(100 * z[1].b80 / z[1].n, 0) : '—'),
        el('div', 'pmeta', z[1].n ? z[1].n + ' değerlendirme · %50\'lik aralık %' + num(100 * z[1].b50 / z[1].n, 0) + ' tuttu' : 'henüz vadesi gelmedi'));
      tiles.append(c);
    });
    box.append(tiles);
    var vl = Object.keys(K.varlik).filter(function (k) { return K.varlik[k].n >= 5; }).map(function (k) { var v = K.varlik[k]; return k + ' %' + num(100 * v.b80 / v.n, 0) + ' (' + v.n + ')'; });
    if (vl.length) box.append(el('p', 'sub', 'Varlık bazında %80\'lik aralığın tutma oranı (değerlendirme sayısı): ' + vl.join(' · ') + '.'));
    var az = K.h5.n + K.h20.n < 40;
    box.append(el('p', 'sub', (az ? 'Değerlendirme sayısı henüz az; oranlar zamanla oturur. ' : '') + 'Bekleyen kayıt: ' + K.bekleyen + '. Kayıt başlangıcı: ' + when(K.ilk) + '.'));
  }
  function renderBt() {
    var meta = $('bt-meta'), tb = clear($('bt-table').tBodies[0]), sum = $('bt-sum'), btn = $('btn-bt');
    var d = GA && GA.backtestData ? GA.backtestData() : null;
    btn.hidden = !USE_PHONE; btn.disabled = btState.running;
    btn.textContent = btState.running ? 'Hesaplanıyor… ' + btState.done + '/' + (btState.total || '…') : 'Geçmiş testini şimdi yenile';
    if (!d || !d.assets) {
      meta.textContent = USE_PHONE ? (btState.running ? '10 yıllık günlük veri indiriliyor ve test ediliyor.' : 'Geçmiş testi henüz yapılmadı.') : 'Geçmiş testi Android uygulamasında hesaplanır.';
      sum.textContent = ''; $('bt-wrap').hidden = true; return;
    }
    $('bt-wrap').hidden = false;
    meta.textContent = 'Son hesaplama: ' + (d.asof_trt || '—') + ' · 10 yıllık günlük veri · haftada bir kendiliğinden yenilenir.' + (d.missing && d.missing.length ? ' Alınamayan: ' + d.missing.join(', ') + '.' : '');
    var better = 0, notBetter = 0, opposite = 0;
    rows('signals').forEach(function (x) {
      var bt = d.assets[x.key], hi = YZ && YZ.history ? YZ.history(x, bt) : null;
      if (!bt) return;
      if (hi) { if (hi.ton === 'up') better++; else if (hi.ton === 'down') opposite++; else if (hi.edge != null && hi.kisa !== 'örnek az') notBetter++; }
      var tr = el('tr'), sc = el('td'); sc.append(sigBadge(GA.btCode(x.ds), null, true));
      tr.append(td(x.name.replace(/ \(.*\)$/, '')), sc, td(hi ? '%' + num(hi.up, 0) : '—'), td(hi ? '%' + num(hi.base, 0) : '—'), td(hi ? hi.kisa : '—', hi ? hi.ton : ''));
      tb.append(tr);
    });
    sum.textContent = 'Bugün yön gösteren günlük görünümlerden ' + better + ' tanesi geçmişte yönü rastgele bir günden daha sık doğru göstermiş; ' + notBetter + ' tanesi göstermemiş' +
      (opposite ? ', ' + opposite + ' tanesinden sonra fiyat daha sık ters yöne gitmiş' : '') + '.';
  }

  /* ---------- alış-satış farkı (kullanıcının kendi bankası ya da kuyumcusu) ---------- */
  var MK = 'gmi-makas';
  function makasGet() { try { return JSON.parse(localStorage.getItem(MK) || 'null'); } catch (e) { return null; } }
  function parseTr(v) {
    v = String(v || '').trim().replace(/\s/g, '').replace(/[₺TL]/gi, '');
    if (!v) return null;
    if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.');
    else if (/\.\d{3}$/.test(v)) v = v.replace(/\./g, '');
    var x = parseFloat(v);
    return isFinite(x) ? x : null;
  }
  function makasHesapla() {
    var a = parseTr($('mk-alis').value), b = parseTr($('mk-satis').value), out = $('mk-sonuc');
    if (!a || !b || a <= 0 || b <= 0) { out.textContent = 'İki fiyatı da yaz (ör. 6.250 ve 6.400).'; return; }
    if (b < a) { out.textContent = 'Satış fiyatı alış fiyatından düşük olamaz; yerlerini kontrol et.'; return; }
    if ((b - a) / b > 0.2) { out.textContent = 'Fark %20\'den büyük çıktı; fiyatları kontrol et.'; return; }
    makasKaydet(a, b);
  }
  function makasKaydet(a, b, kaynak) {
    var d = new Date(), m = { alis: a, satis: b, kayip: 100 * (b - a) / b, esik: 100 * (b / a - 1), tarih: d.getDate() + ' ' + MON[d.getMonth()], kaynak: kaynak || null };
    try { localStorage.setItem(MK, JSON.stringify(m)); } catch (e) { /* yok say */ }
    $('mk-alis').value = num(a, 2); $('mk-satis').value = num(b, 2);
    renderMakas();
    try { document.dispatchEvent(new CustomEvent('gmi:makas')); } catch (e) { /* yok say */ }
  }
  function renderMakas() {
    var m = makasGet(), out = $('mk-sonuc');
    if (!m) { out.textContent = ''; return; }
    if (!$('mk-alis').value) $('mk-alis').value = num(m.alis, 2);
    if (!$('mk-satis').value) $('mk-satis').value = num(m.satis, 2);
    var g = rows('signals').filter(function (x) { return x.key === 'GRAM'; })[0], atr = g && g.atr && g.price ? 100 * g.atr / g.price : null;
    out.textContent = 'Fark %' + num(m.kayip, 2) + ' (' + m.tarih + '). Bu fiyatlarla gram altını alıp hemen satarsan %' + num(m.kayip, 2) + ' kaybedersin; başa baş için fiyatın en az %' +
      num(m.esik, 2) + ' yükselmesi gerekir.' + (atr ? ' Gram altının ortalama günlük hareketi %' + num(atr, 1) + '.' : '') + ' Bu bilgi gram altın yorumunda ve geçmiş testinde kullanılır.';
  }
  function renderSpot() {
    var box = clear($('spot-card')), x = rows('signals').filter(function (r) { return r.key === 'GOLD_FUT'; })[0];
    box.hidden = !(x && x.spot);
    if (!x || !x.spot) return;
    box.append(el('div', 'pname', 'Ons altın: vadeli ve spot'));
    box.append(el('div', 'pval pval-sm', 'Spot ' + num(x.spot.price, 1) + ' $ · Vadeli ' + num(x.price, 1) + ' $'));
    box.append(el('div', 'pmeta', 'Fark ' + (x.spot.diff >= 0 ? '+' : '−') + num(Math.abs(x.spot.diff), 1) + ' $ (' + pct(x.spot.diffPct) + ') · spot: ' + x.spot.source + ', ' + (x.spot.time || '—')));
    box.append(el('p', 'sub', 'Kuyumcu ve döviz sitelerindeki ons fiyatı spot fiyattır. Grafikler ve teorik gram, geçmiş verisi olan COMEX vadeli kontratından hesaplanır; vadeli genelde spotun biraz üstündedir ve Yahoo\'dan yaklaşık 10 dakika gecikmeli gelebilir.'));
  }
  function scoreCls(v) { return v == null ? '' : (v >= 3 ? 'up' : (v <= -3 ? 'down' : 'flat')); }

  /* ---------- iller (kuyumcular odaları) ---------- */
  function extLink(url, text, cls) { var a = el('a', cls || 'btn btn-sm', text + ' ↗'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; }
  function odaItem(o) {
    var li = el('li', 'item');
    var top = el('div', 'item-top'); top.append(el('span', 'badge', o.il)); li.append(top);
    li.append(el('div', 'item-title', o.oda));
    if (o.ne) li.append(el('p', 'item-detail', o.ne));
    if (o.neden) li.append(el('p', 'item-detail iller-neden', 'Uygulamada neden yok: ' + o.neden));
    if (o.not) li.append(el('p', 'item-detail', o.not));
    var row = el('div', 'btn-row');
    if (o.url) row.append(extLink(o.url, o.urlTxt || 'Siteyi aç'));
    (o.ek || []).forEach(function (e) { row.append(extLink(e.url, e.t, 'btn btn-sm btn-ghost')); });
    if (row.firstChild) li.append(row);
    return li;
  }
  function renderIller() {
    var L = window.GMIILLER;
    if (!L) return;
    var y = clear($('iller-yayin')); (L.yayinlayan || []).forEach(function (o) { y.append(odaItem(o)); });
    var a = clear($('iller-app')); (L.uygulama || []).forEach(function (o) { a.append(odaItem(o)); });
    var k = clear($('iller-yok'));
    (L.bulunamayan || []).forEach(function (o) {
      var li = el('li', 'item iller-mini'); li.append(el('strong', null, o.il + ' '), el('span', 'pmeta', o.oda));
      if (o.not) li.append(el('div', 'pmeta', o.not));
      k.append(li);
    });
    if (L.ikoEkran) $('iller-iko').textContent = L.ikoEkran.iller.join(', ') + '. Bu illerdeki bazı kuyumcular İKO\'nun fiyat ekranını kullanıyor; bölge fiyatları İKO\'nun uygulamalarında görülebilir. Kaynak: ' + L.ikoEkran.kaynak + ' (güncel olmayabilir).';
    $('iller-not').textContent = 'Son kontrol: ' + L.kontrol + '. Bazı sitelerdeki "il il altın fiyatları" sayfaları her il için aynı ulusal fiyatı gösteriyor; bunlar il fiyatı olmadığı için burada kullanılmıyor. Bir oda verisinin uygulamada kullanılmasına yazılı izin verirse fiyatlar doğrudan bu sekmeye eklenebilir.';
    // karşılaştırma için ulusal serbest piyasa (Truncgil)
    var ref = clear($('iller-ref')), g = rows('gold'), gram = g.filter(function (r) { return r.metric === 'RETAIL'; })[0], cy = g.filter(function (r) { return r.metric === 'CEYREK'; })[0];
    if (gram || cy) {
      var c = el('div', 'card iller-refcard');
      c.append(el('div', 'pname', 'Karşılaştırma için: ulusal serbest piyasa (Truncgil)'));
      var parts = [];
      if (gram) parts.push('Gram altın alış ' + num(gram.bid, 2) + ' / satış ' + num(gram.ask, 2) + ' TL');
      if (cy) parts.push('Çeyrek alış ' + num(cy.bid, 0) + ' / satış ' + num(cy.ask, 0) + ' TL');
      c.append(el('div', 'item-detail', parts.join(' · ')));
      c.append(el('div', 'pmeta', 'Saat ' + ((gram || cy).time || '—') + '. Odaların tavsiye fiyatları genelde bunun üstündedir (işçilik ve kâr payı). Tüm türler Altın sekmesinde.'));
      ref.append(c);
    }
  }

  function renderTech() {
    var tb = clear($('tech').tBodies[0]);
    rows('tech').slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (r) {
      var tr = el('tr');
      var sc = el('td'); if (r.signal) sc.append(sigBadge(r.signal_code, r.signal, true)); else sc.textContent = '—';
      tr.append(td(r.name), sc, td(scoreTxt(r.daily_score), scoreCls(r.daily_score)), td(scoreTxt(r.short_score), scoreCls(r.short_score)),
        td(num(r.rsi, 1)), td(num(r.s1, r.dp)), td(num(r.r1, r.dp)), td(r.trend || '—', 'wrap'));
      tr.className = 'tap'; tr.addEventListener('click', function () { openChart(r.key); });
      tb.append(tr);
    });
    var sb = clear($('scen').tBodies[0]);
    var prices = rows('prices');
    rows('scenarios').forEach(function (s) {
      var p = prices.filter(function (x) { return x.key === s.key; })[0];
      var price = p ? p.value : null, state_ = 'fiyat yok', cls = 'flat';
      if (price != null) {
        if (s.up_level != null && price > s.up_level) { state_ = 'yükseliş eşiğinin üstünde'; cls = 'up'; }
        else if (s.down_level != null && price < s.down_level) { state_ = 'düşüş eşiğinin altında'; cls = 'down'; }
        else state_ = 'eşikler arasında';
      }
      var tr = el('tr');
      tr.append(td(s.name), td(state_, cls + ' wrap'), td(num(price, s.dp)), td(num(s.down_level, s.dp)), td(num(s.up_level, s.dp)));
      sb.append(tr);
    });
  }

  function agendaItem(a) {
    var li = el('li', 'item');
    var top = el('div', 'item-top');
    top.append(el('span', null, a.when || ''));
    if (a.importance) top.append(el('span', 'badge' + (/yüksek/i.test(a.importance) ? ' hi' : ''), a.importance));
    li.append(top, el('div', 'item-title', a.title || ''));
    if (a.detail) li.append(el('p', 'item-detail', a.detail));
    var parts = [a.assets, a.impact, a.source].filter(function (x) { return x; });
    if (parts.length) li.append(el('div', 'pmeta', parts.join(' · ')));
    return li;
  }

  function renderAgenda() {
    var cutoff = Date.now() - 36e5;
    var cal = clear($('calendar'));
    rows('agenda').filter(function (a) { return a.kind === 'takvim' && (!a.sort || Date.parse(a.sort + ':00+03:00') >= cutoff); })
      .sort(function (a, b) { return String(a.sort || '').localeCompare(String(b.sort || '')); }).slice(0, 12)
      .forEach(function (a) { cal.append(agendaItem(a)); });
    var news = clear($('news'));
    rows('agenda').filter(function (a) { return a.kind === 'haber'; })
      .sort(function (a, b) { return String(b.sort || '').localeCompare(String(a.sort || '')); }).slice(0, 14)
      .forEach(function (a) { news.append(agendaItem(a)); });
  }

  function renderPerf() {
    var ss = clear($('sig-stats'));
    if (GA && GA.signalStats) {
      var by = GA.signalStats().by, codes = ['GAL', 'AL', 'SAT', 'GSAT'].filter(function (c) { return by[c]; });
      if (codes.length) {
        var tbl = el('table', 'tbl'), th = el('thead'), hr = el('tr');
        ['Etiket', 'İsabet', 'Iska', 'Yatay', 'İsabet oranı'].forEach(function (h) { hr.append(el('th', null, h)); });
        th.append(hr); tbl.append(th);
        var tb2 = el('tbody');
        codes.forEach(function (c) {
          var b = by[c], n = (b.isabet || 0) + (b['ıska'] || 0), tr = el('tr'), sc = el('td');
          sc.append(sigBadge(c, GA.SIG_LABEL[c]));
          tr.append(sc, td(String(b.isabet || 0)), td(String(b['ıska'] || 0)), td(String(b.yatay || 0)), td(n ? '%' + num(100 * b.isabet / n, 0) : '—'));
          tb2.append(tr);
        });
        tbl.append(tb2);
        var w = el('div', 'tw'); w.append(tbl); ss.append(w);
      }
    }
    var p = rows('perf');
    $('perf-empty').hidden = p.length > 0;
    $('perf-body').hidden = p.length === 0;
    if (!p.length) return;
    function count(k) { return p.filter(function (r) { return (r.direction_hit || '') === k; }).length; }
    var hit = count('isabet'), miss = count('ıska'), flat = count('yatay');
    $('p-rate').textContent = (hit + miss) ? '%' + num(hit / (hit + miss) * 100, 1) : '—';
    $('p-n').textContent = String(p.length);
    $('p-split').textContent = hit + ' / ' + miss + ' / ' + flat;
    var tb = clear($('perf').tBodies[0]);
    p.slice(0, 40).forEach(function (r) {
      var cls = r.direction_hit === 'isabet' ? 'up' : (r.direction_hit === 'ıska' ? 'down' : 'flat');
      var tr = el('tr');
      tr.append(td(r.name || r.key), td(when(r.issued)), td(r.daily_bias || '—'), td(num(r.ref_price, r.dp)), td(num(r.actual_price, r.dp)),
        td(pct(r.chg_pct), dir(r.chg_pct)), td(r.direction_hit || '—', cls));
      tb.append(tr);
    });
  }

  /* ---------- sekmeler ---------- */
  // Adres: #bölüm ya da #bölüm/alt (ör. #analiz/karne). Eski 2.x adresleri yeni yerlerine gider.
  function cozHash(h) {
    h = String(h || '').replace(/^#/, '');
    if (ESKI[h]) h = ESKI[h];
    var p = h.split('/'), v = p[0], sb = p[1] || null;
    if (VIEWS.indexOf(v) < 0) { v = 'ozet'; sb = null; }
    var subs = ALT[v];
    if (subs && subs.indexOf(sb) < 0) sb = sonAlt[v] || subs[0];
    return { v: v, s: subs ? sb : null };
  }
  function show(h) {
    var r = cozHash(h), v = r.v, sb = r.s;
    if (sb) sonAlt[v] = sb;
    document.querySelectorAll('.view').forEach(function (x) { x.hidden = x.getAttribute('data-view') !== v; });
    document.querySelectorAll('.tab').forEach(function (t) { t.setAttribute('aria-selected', t.getAttribute('data-tab') === v ? 'true' : 'false'); });
    $('bolum-ad').textContent = BASLIK[v];
    $('btn-ara').hidden = v !== 'piyasalar';
    if (sb) {
      var sec = $('v-' + v), alt = v === 'piyasalar' ? (sb === 'hisse' || sb === 'kripto' ? sb : 'liste') : sb;
      sec.querySelectorAll('[role="tablist"] [data-sub]').forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-sub') === sb ? 'true' : 'false'); });
      Array.prototype.forEach.call(sec.children, function (c) { if (c.classList.contains('alt')) c.hidden = c.getAttribute('data-alt') !== alt; });
    }
    if (v === 'piyasalar') {
      if (sb === 'hisse' || sb === 'kripto') { if (window.GMIVARLIK) GMIVARLIK.goster(sb); }
      else renderPrices();
      var aktifCip = $('pz-seg').querySelector('[aria-selected="true"]');
      if (aktifCip && aktifCip.scrollIntoView) aktifCip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (v === 'altin' && sb === 'seviyeler') renderLadder();
    if (v === 'ozet' && state.data) { renderGunOzet(); renderOzetKartlar(); renderIzlenen(); }   // birikim değiştiyse al-sat farkı da güncellenir
    return r;
  }
  function go(h) {
    var r = cozHash(h), yeni = '#' + r.v + (r.s ? '/' + r.s : '');
    if (location.hash !== yeni) history.replaceState(null, '', yeni);
    show(yeni);
    window.scrollTo(0, 0);
  }

  /* ---------- ayarlar, yükleme, bildirimler ---------- */
  function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
  function openSheet() {
    sayfaAc('sheet', 'sheet-bg'); $('sheet').scrollTop = 0;
    if (NATIVE) { renderBgLog(); renderNt(); } else refreshPushStatus();
  }
  function renderBgLog() {
    if (!NATIVE) return;
    var j = {};
    try { j = JSON.parse(NATIVE.backgroundLog() || '{}'); } catch (e) { j = {}; }
    if (!j.time) { $('bg-log').textContent = 'Henüz arka plan kontrolü yapılmadı.'; return; }
    var px = j.prices || {}, parts = [];
    if (px.ons) parts.push('ons ' + px.ons);
    if (px.gram) parts.push('gram ' + px.gram);
    if (px.usdtry) parts.push('USD/TRY ' + px.usdtry);
    var txt = 'Son kontrol: ' + when(j.time) + (j.manual ? ' (elle)' : '') + (j.note ? ' · ' + j.note : '') + (parts.length ? ' · ' + parts.join(' · ') : '') + (j.new_alerts != null ? ' · yeni uyarı: ' + j.new_alerts : '') + (j.alarms ? ' · çalan alarm: ' + j.alarms : '');
    if (j.errors && j.errors.length) txt += ' · alınamayan veri: ' + j.errors.length;
    $('bg-log').textContent = txt;
  }
  function renderNt() { if (NATIVE) renderNtList(); }
  function setupNative() {
    if (!NATIVE) { if ($('apk-link') && CFG.apkUrl) $('apk-link').href = CFG.apkUrl; return; }
    $('native-only').hidden = false; $('web-only').hidden = true;
    try { $('bg-toggle').checked = NATIVE.backgroundOn(); } catch (e) { /* yok say */ }
    $('bg-toggle').addEventListener('change', function () { NATIVE.setBackground(this.checked); renderBgLog(); });
    $('btn-check-now').addEventListener('click', function () {
      NATIVE.checkNow(); $('bg-log').textContent = 'Kontrol başlatıldı; sonuç birkaç saniye içinde bildirim olarak gelir ve burada görünür.';
      setTimeout(function () { renderBgLog(); renderNtList(); }, 12000); setTimeout(function () { renderBgLog(); renderNtList(); }, 30000);
    });
    $('btn-battery').addEventListener('click', function () { NATIVE.openBatterySettings(); });
    $('btn-nt-test').addEventListener('click', function () { NATIVE.testNotification(); $('nt-test-msg').textContent = 'Deneme bildirimi gönderildi. Gelmediyse yukarıdaki listede ✗ olan maddeyi düzeltin.'; });
    if ($('ozet-toggle')) $('ozet-toggle').addEventListener('change', function () { try { NATIVE.setDailySummary(this.checked); } catch (e) { /* eski sürüm */ } });
    try { $('ver').textContent = 'Sürüm ' + VERSION + ' · Android ' + NATIVE.version(); } catch (e) { /* yok say */ }
  }
  function closeSheet() { sayfaKapat('sheet', 'sheet-bg'); }

  /* ---------- görünüm (tema) ---------- */
  var TEMA = 'gmi-tema';
  function temaUygula() {
    var t = null, kok = document.documentElement;
    try { t = localStorage.getItem(TEMA); } catch (e) { t = null; }
    t = t === 'acik' || t === 'koyu' ? t : 'sistem';
    if (t === 'sistem') kok.removeAttribute('data-tema'); else kok.setAttribute('data-tema', t);
    document.querySelectorAll('#tema-seg [data-sub]').forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-sub') === t ? 'true' : 'false'); });
    var koyu = t === 'koyu' || (t === 'sistem' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var bg = getComputedStyle(kok).getPropertyValue('--bg').trim() || (koyu ? '#0e1513' : '#f2f4f3');
    var pn = getComputedStyle(kok).getPropertyValue('--panel').trim() || bg;
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', bg);
    if (NATIVE && typeof NATIVE.temaRenk === 'function') { try { NATIVE.temaRenk(bg, pn, !koyu); } catch (e) { /* eski sürüm */ } }
    if (chartState.key && acikMi('chart-sheet')) drawChart();
  }

  /* ---------- ilk açılış tanıtımı ---------- */
  var TANITIM = 'gmi-tanitim';
  function tanitimGoster() { $('tanitim').hidden = false; document.body.classList.add('noscroll'); }
  function tanitimKapat() {
    $('tanitim').hidden = true; lsSetJ(TANITIM, 1);
    if (!acikMi('chart-sheet') && !acikMi('sheet')) document.body.classList.remove('noscroll');
  }
  function doInstall() {
    if (!installEvt) return;
    installEvt.prompt();
    installEvt.userChoice.then(function () { installEvt = null; $('btn-install').hidden = true; renderBanner(); });
  }
  function b64uToU8(s) {
    var pad = '='.repeat((4 - s.length % 4) % 4);
    var raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushSupported() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
  function refreshPushStatus() {
    var st = $('push-status');
    if (!pushSupported()) { st.textContent = 'Bu tarayıcı bildirimleri desteklemiyor. Android\'de Chrome ile açıp uygulamayı yükleyin.'; return; }
    if (Notification.permission === 'denied') { st.textContent = 'Bildirim izni kapalı. Telefonun Ayarlar → Uygulamalar bölümünden bu uygulamaya bildirim izni verin.'; return; }
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (sub) {
        st.textContent = 'Bildirimler bu telefonda açık. Kodu GitHub\'a kaydettiyseniz uyarılar gelir.';
        var v = null;
        try { v = JSON.parse(localStorage.getItem('gmi-vapid') || 'null'); } catch (_) { v = null; }
        if (v) showCode(v, sub);
      } else {
        st.textContent = 'Bildirimler kapalı. Açmak için düğmeye dokunun.';
      }
    }).catch(function () { st.textContent = 'Bildirim durumu okunamadı.'; });
  }
  function u8ToB64u(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  // Bildirim anahtarları bu telefonda üretilir; özel anahtar yalnız sizin kopyaladığınız kodda ve GitHub'daki gizli değerde bulunur.
  function getVapid() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem('gmi-vapid') || 'null'); } catch (_) { v = null; }
    if (v && v.publicKey && v.privateKey) return Promise.resolve(v);
    return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']).then(function (kp) {
      return Promise.all([crypto.subtle.exportKey('raw', kp.publicKey), crypto.subtle.exportKey('jwk', kp.privateKey)]);
    }).then(function (res) {
      v = { publicKey: u8ToB64u(new Uint8Array(res[0])), privateKey: res[1].d };
      try { localStorage.setItem('gmi-vapid', JSON.stringify(v)); } catch (_) {}
      return v;
    });
  }
  function showCode(v, sub) {
    $('push-code').value = JSON.stringify({ v: 1, vapidPublicKey: v.publicKey, vapidPrivateKey: v.privateKey, subscription: sub.toJSON ? sub.toJSON() : sub });
    $('push-box').hidden = false;
  }
  function enablePush() {
    if (!pushSupported() || !(window.crypto && crypto.subtle)) { refreshPushStatus(); return; }
    var vapid = null;
    Notification.requestPermission().then(function (perm) {
      if (perm !== 'granted') { refreshPushStatus(); return null; }
      return getVapid().then(function (v) {
        vapid = v;
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
          var key = b64uToU8(vapid.publicKey);
          if (sub) {
            var cur = sub.options && sub.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
            var same = cur && cur.length === key.length && cur.every(function (b, i) { return b === key[i]; });
            if (same) return sub;
            return sub.unsubscribe().then(function () { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); });
          }
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        });
      });
    }).then(function (sub) {
      if (!sub) return;
      showCode(vapid, sub);
      refreshPushStatus();
    }).catch(function (e) { $('push-status').textContent = 'Bildirim açılamadı: ' + (e && e.message ? e.message : e); });
  }
  function testPush() {
    if (!pushSupported() || Notification.permission !== 'granted') { enablePush(); return; }
    navigator.serviceWorker.ready.then(function (reg) {
      reg.showNotification('GMI Piyasa', { body: 'Deneme: bildirimler bu telefonda görünüyor.', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'gmi-test' });
    });
  }
  function copyCode() {
    var t = $('push-code').value;
    if (!t) return;
    var done = function () { $('btn-copy').textContent = 'Kopyalandı'; setTimeout(function () { $('btn-copy').textContent = 'Kodu kopyala'; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { $('push-code').select(); });
    else { $('push-code').select(); }
  }

  /* ---------- yeni bölümler için ortak yardımcılar (birikim, alarm, defter, yedek, yakın) ---------- */
  // Varlıklar: ad, birim, ondalık, yerel (Truncgil) anahtarı
  var VARLIK = {
    GRAM: { ad: 'Gram altın', birim: 'TL', dp: 2, tg: 'gram', miktar: 'gram' },
    CEYREK: { ad: 'Çeyrek altın', birim: 'TL', dp: 2, tg: 'ceyrek', miktar: 'adet' },
    YARIM: { ad: 'Yarım altın', birim: 'TL', dp: 2, tg: 'yarim', miktar: 'adet' },
    TAM: { ad: 'Tam altın', birim: 'TL', dp: 2, tg: 'tam', miktar: 'adet' },
    ATA: { ad: 'Cumhuriyet (Ata) altını', birim: 'TL', dp: 2, tg: 'ata', miktar: 'adet' },
    GUMUS_TL: { ad: 'Gümüş (gram)', birim: 'TL', dp: 2, tg: 'gumus', miktar: 'gram' },
    USD: { ad: 'Dolar', birim: 'TL', dp: 4, tg: 'usd', yahoo: 'USDTRY', miktar: '$' },
    EUR: { ad: 'Euro', birim: 'TL', dp: 4, tg: 'eur', yahoo: 'EURTRY', miktar: '€' },
    ONS: { ad: 'Ons altın', birim: '$', dp: 2, spot: 'ONS_SPOT', yahoo: 'GOLD_FUT' },
    GUMUS_ONS: { ad: 'Gümüş (ons)', birim: '$', dp: 3, spot: 'GUMUS_SPOT', yahoo: 'SILVER_FUT' },
    BIST: { ad: 'BIST 100', birim: '', dp: 0, yahoo: 'XU100' },
    BTC: { ad: 'Bitcoin', birim: '$', dp: 0, yahoo: 'BTC' },
    BRENT: { ad: 'Brent petrol', birim: '$', dp: 2, yahoo: 'BRENT' }
  };
  function priceRow(key) { return rows('prices').filter(function (r) { return r.key === key; })[0] || null; }
  // Bir varlığın şu anki fiyatı. alan: 'satis' (alırken ödenen), 'alis' (satarken alınan) ya da boş.
  // Sıra arka plan kontrolüyle aynıdır: yerel altında Truncgil; onsta spot, yoksa vadeli; dövizde Yahoo, yoksa serbest piyasa, yoksa TCMB.
  function fiyat(key, alan) {
    if (/^Y:/.test(String(key))) return window.GMIVARLIK ? GMIVARLIK.fiyat(key) : null;
    var v = VARLIK[key], d = state.data;
    if (!v || !d) return null;
    var tg = d.local || null, p;
    if (v.tg && !v.yahoo) {
      p = tg && tg[v.tg];
      if (!p) {
        if (key === 'GRAM') { var t = priceRow('GRAM_ALTIN_TEORIK'); if (t && t.value) return { v: t.value, src: 'teorik gram (Truncgil alınamadı)', time: t.time }; }
        return null;
      }
      return { v: alan === 'alis' ? p[0] : p[1], alis: p[0], satis: p[1], src: (alan === 'alis' ? 'alış' : 'satış') + ' · Truncgil', time: tg.time };
    }
    if (v.spot) { var sp = priceRow(v.spot); if (sp && sp.value) return { v: sp.value, src: 'spot · gold-api.com', time: sp.time }; }
    if (v.yahoo) {
      var y = priceRow(v.yahoo);
      if (v.tg && alan) { p = tg && tg[v.tg]; if (p) return { v: alan === 'alis' ? p[0] : p[1], alis: p[0], satis: p[1], src: (alan === 'alis' ? 'alış' : 'satış') + ' · serbest piyasa (Truncgil)', time: tg.time }; }
      if (y && y.value) return { v: y.value, src: 'Yahoo Finance', time: y.time };
      if (v.tg) {
        p = tg && tg[v.tg];
        if (p) return { v: p[1], alis: p[0], satis: p[1], src: 'satış · serbest piyasa (Truncgil)', time: tg.time };
        var tc = priceRow(v.yahoo + '_TCMB');
        if (tc) return { v: tc.ask, alis: tc.bid, satis: tc.ask, src: 'TCMB gösterge kuru', time: tc.time };
      }
    }
    return null;
  }
  function lsGetJ(k, def) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? def : v; } catch (e) { return def; } }
  function lsSetJ(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  window.GMIAPP = {
    data: function () { return state.data; }, native: NATIVE, VARLIK: VARLIK, fiyat: fiyat, priceRow: priceRow,
    num: num, pct: pct, when: when, sign: sign, parseTr: parseTr, el: el, clear: clear, extLink: extLink, MON: MON,
    lsGet: lsGetJ, lsSet: lsSetJ, makasGet: makasGet, makasKaydet: makasKaydet, openSheet: openSheet, go: go,
    openChart: openChart, chartYenile: chartYenile, qrow: qrow, dir: dir, favoriler: favoriler, izlenenCiz: function () { if (state.data && !favDuzen) renderIzlenen(); },
    refreshBanner: function () { if (state.data) renderBanner(); }, esikOlasilik: esikOlasilik
  };

  /* ---------- başlat ---------- */
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      var v = t.getAttribute('data-tab');
      if (cozHash(location.hash).v === v) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      go(v);
    });
  });
  ['pz-seg', 'altin-seg', 'portfoy-seg', 'analiz-seg'].forEach(function (id) {
    var bar = $(id), v = bar.closest('.view').getAttribute('data-view');
    bar.querySelectorAll('[data-sub]').forEach(function (b) { b.addEventListener('click', function () { go(v + '/' + b.getAttribute('data-sub')); }); });
  });
  document.querySelectorAll('[data-git]').forEach(function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-git')); }); });
  $('btn-ara').addEventListener('click', function () { go('piyasalar/hisse'); setTimeout(function () { if (window.GMIVARLIK) GMIVARLIK.aramaOdak(); }, 60); });
  $('izl-duzenle').addEventListener('click', function () { favDuzen = !favDuzen; renderIzlenen(); });
  $('ch-fav').addEventListener('click', function () { if (chartState.key) { favDegis(chartState.key); drawChart(); } });
  $('ch-alarm').addEventListener('click', function () { if (chartState.key) alarmKur(chartState.key); });
  document.querySelectorAll('#tema-seg [data-sub]').forEach(function (b) { b.addEventListener('click', function () { try { localStorage.setItem(TEMA, b.getAttribute('data-sub')); } catch (e) { /* yok say */ } temaUygula(); }); });
  if (window.matchMedia) { try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', temaUygula); } catch (e) { /* eski WebView */ } }
  $('tanitim-basla').addEventListener('click', tanitimKapat);
  $('tanitim-tekrar').addEventListener('click', function () { closeSheet(); setTimeout(tanitimGoster, 300); });
  window.addEventListener('scroll', function () { $('ust').classList.toggle('kaydi', window.scrollY > 4); }, { passive: true });
  window.addEventListener('hashchange', function () { show(location.hash.slice(1)); });
  window.addEventListener('online', function () { load(); });
  window.addEventListener('offline', function () { if (state.data) renderBanner(); });
  $('btn-refresh').addEventListener('click', function () { load(); try { document.dispatchEvent(new CustomEvent('gmi:yenile')); } catch (e) { /* yok say */ } });
  $('btn-menu').addEventListener('click', openSheet);
  $('btn-close').addEventListener('click', closeSheet);
  $('sheet-bg').addEventListener('click', closeSheet);
  $('btn-install').addEventListener('click', doInstall);
  $('btn-push').addEventListener('click', enablePush);
  $('btn-test').addEventListener('click', testPush);
  $('btn-copy').addEventListener('click', copyCode);
  $('ch-close').addEventListener('click', closeChart);
  $('chart-bg').addEventListener('click', closeChart);
  $('ch-terms').addEventListener('click', openTerms);
  $('btn-bt').addEventListener('click', function () { runBacktest(true); });
  $('mk-hesapla').addEventListener('click', makasHesapla);
  document.querySelectorAll('#ch-tf button').forEach(function (b) { b.addEventListener('click', function () { if (b.disabled) return; chartState.tf = b.getAttribute('data-tf'); chartState.view = null; drawChart(); }); });
  document.querySelectorAll('#ch-span button').forEach(function (b) { b.addEventListener('click', function () { chartState.span = +b.getAttribute('data-span'); chartState.view = null; drawChart(); }); });
  document.querySelectorAll('#ch-katman button').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-k'); chartState.katman[k] = !chartState.katman[k];
      try { localStorage.setItem('gmi-katman', JSON.stringify(chartState.katman)); } catch (e) { /* yok say */ }
      drawChart();
    });
  });
  $('ver').textContent = 'Sürüm ' + VERSION;
  setupNative();
  window.gmiOnResume = function () {
    if (!state.loading && Date.now() - state.fetchedAt > (CFG.autoRefreshMinutes || 5) * 6e4) load();
    else if (!$('sheet').hidden) { renderBgLog(); renderNtList(); }
    if (state.data) renderBanner();
    try { document.dispatchEvent(new CustomEvent('gmi:resume')); } catch (e) { /* yok say */ }
  };
  if (isStandalone()) $('install-text').textContent = 'Uygulama bu telefonda yüklü.';

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); installEvt = e; $('btn-install').hidden = false; renderBanner();
  });
  window.addEventListener('appinstalled', function () { installEvt = null; $('btn-install').hidden = true; renderBanner(); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - state.fetchedAt > (CFG.autoRefreshMinutes || 5) * 6e4) load();
  });
  var resizeT = null;
  window.addEventListener('resize', function () { clearTimeout(resizeT); resizeT = setTimeout(function () { if (!$('v-altin').hidden && sonAlt.altin === 'seviyeler') renderLadder(); if (chartState.key) drawChart(); }, 200); });

  if (!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  renderIller();
  temaUygula();
  show(location.hash.slice(1));
  if (!lsGetJ(TANITIM, null)) tanitimGoster();
  load();
})();
