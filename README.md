# GMI Piyasa

Kişisel piyasa takip uygulaması: altın, döviz, emtia, borsalar ve faiz. Araştırma ve takip amaçlıdır; yatırım tavsiyesi değildir.

## Android uygulaması (asıl sürüm)

İndirme: [gmi-piyasa.apk](https://github.com/emreby/pysa_rmtcntrl/releases/download/uygulama/gmi-piyasa.apk) (her değişiklikte GitHub'da otomatik derlenir; sürüm sayfası: Releases → "uygulama"). `yeni-tasarim` dalındaki deneme derlemeleri ayrı yayımlanır: Releases → "uygulama-deneme" (aynı imza; eski sürümün üstüne kurulur).

### 3.0: yeni tasarım
- **Beş bölüm:** Özet, Piyasalar, Altın (Fiyatlar, Seviyeler, Kuyumcular), Portföy (Birikimim, Alarmlar, Düzenli alım), Analiz (Eğilimler, Gündem, Karne). 2.x adresleri (`#birikim`, `#karne` …) yeni yerlerine gider.
- **Özet:** kuyumcu panosu biçiminde gram, çeyrek, dolar ve euro alış-satış (Truncgil; yoksa teorik gram ve Yahoo kuru, "teorik" / "Yahoo kuru" diye yazılır), izlediklerin (yıldızla eklenir), birikim, alarm, eğilim ve sıradaki veri kartları, uyarılar, gündem.
- **Piyasalar:** gruplu fiyat listesi; her satırda kaynak, saat, gecikme, son 30 günün mini grafiği ve değişim. **BIST hisseleri** (arama: Yahoo Finance; izleme listesi; sık izlenen hisselerden ekleme) ve **kripto paralar** (12 büyük kripto, TL karşılığı; aramayla ekleme). Fiyatlar Yahoo Finance'ten: BIST ≈15 dk gecikmeli, kripto anlık. Liste yalnız telefonda.
- **Varlık sayfası:** büyük fiyat, değişim, eğilim etiketi, kaynak ve saat; grafik (zaman dilimi ve aralık tek satırda, katmanlar grafiğin altında); yön şeridi (kısa, orta, uzun vade), günlük ortalama hareket, RSI, destek/direnç, 52 hafta aralığı; yıldız (izlediklerin) ve zil (fiyat alarmı; hisse ve kriptoda da, arka planda `Y:SEMBOL` olarak kontrol edilir). Hisse ve kriptonun grafik ve analizi sayfa açılınca telefonda hesaplanır.
- **Görünüm:** Lora (başlıklar), Inter ve Inter Display (arayüz ve rakamlar, tablo rakamı) uygulamaya gömülü (`fonts/`, SIL OFL 1.1); İznik kobaltı, kuyumcu kadifesi ve eski altın; açık, koyu ve otomatik tema (Ayarlar → Görünüm). Yeni simge: EB damgası (halka içinde Lora harfleri; kuyumcu damgası gibi), Android 12+ açılış ekranı, tek renkli simge, bildirimde EB harfleri; durum ve gezinme çubukları temaya uyar (kenardan kenara; klavye açılınca sayfa klavyenin üstünde kalır).
- **Gelecek görünümü (sade anlatım):** 5 ve 20 işlem günü için en olası değer (ortanca), %50 ve %80 aralığı çubuğu, bugünkünden yüksek/düşük olma olasılığı; bugünkü fiyatın ±%0,25–±%10 çevresinden varlığın oynaklığına uyan dar ve geniş bantlar kendi olasılıklarıyla; yazılan bir fiyatın üstünde/altında olma olasılığı; seviyelere 20 gün içinde değme olasılığı; yöntemin geçmişte tutma oranı. Olasılıklar koninin kullandığı aynı dağılımdan (geçmiş getiriler, oynaklık ölçeği, ayar katsayıları) hesaplanır; %80 ve %50 aralıklarının olasılığı birebir tutarlıdır. Teknik ayrıntılar "Nasıl hesaplanır?" altında.
- **Çeyrek, yarım, tam ve Ata altını kendi sayfasında (3.0.17):** gram altın gibi: Truncgil satış ve alış fiyatı, değişim, grafik (günlük, 4 saat, 1 saat), destek ve direnç, yön şeridi, grafiksel yorum, gelecek görünümü (satış ya da alış fiyatıyla), uygulamanın yorumu (içerik, işçilik payı, alış-satış farkı), alarm ve izleme yıldızı. Sayfanın üstünde Gram / Çeyrek / Yarım / Tam / Ata geçişi. Sikkelerin uygulamada kendi geçmiş fiyatı yok: seri, gram altının (teorik) serisi sikkenin bugünkü Truncgil satış fiyatının son gram kapanışına oranıyla ölçeklenerek kurulur (`analysis.js`, `SIKKELER`, `turev`); bu, sayfada ve Altın sekmesinde açıkça yazar. Koni ayarı ve geçmiş testi gram altınınki (yüzde cinsinden, ölçekten bağımsız). Panodaki çeyrek satırı, Altın → Fiyatlar'daki sikke satırları ve primler tablosu, Piyasalar → Altın ve emtia satırları bu sayfayı açar. Bugünün özetinde altın satırı gram, çeyrek ya da tam gösterilebilir (seçim telefonda, `gmi-ozet-altin`). Eski "Çeyrek ve tam altın: olasılıklar" bölümü kaldırıldı.
- **Bugünün özeti (Özet):** panonun altında gram altın, dolar, BIST 100 ve Bitcoin için birer satır: bugünkü değişim, kısa / orta / uzun vade yönü (▲ ▬ ▼), son 2 haftanın değişimi, 5 işlem günü sonra bugünkünden yüksek olma olasılığı (Gelecek görünümüyle aynı hesap), altında orta ya da uzun vadeyi değiştirecek eşik; en altta son 24 saatin uyarıları, çalan alarmlar ve sıradaki önemli veri. Olasılıklar ilk açılışta arka planda, her adımda tek varlık olmak üzere hesaplanır. Uzun piyasa yorumu Analiz → Eğilimler'e taşındı.
- **Yön şeridi (varlık sayfası):** tek "Trend" etiketi yerine üç vade: kısa (son 10 işlem günü ve 20 günlük ortalama; oynaklığa göre küçük hareketler "yatay"), orta (fiyat ve 20 günlük ortalama, 50 günlüğe göre), uzun (fiyat ve 50 günlük ortalama, 200 günlüğe göre). Kısa vade daha uzun bir vadeye ters düşünce bunu tek cümleyle söyler ("uzun vadeli düşüş sürerken kısa vadede toparlanma var") ve yönü değiştirecek ortalamayı yazar. Eski etiket artık hangi vadeyi anlattığını söyler ("Uzun vadede güçlü düşüş"); 4 saatlik ve 1 saatlik skor "gün içi" diye adlandırıldı.
- **İlk açılış tanıtımı** (Ayarlar → Hakkında'dan yeniden açılır). Yedek dosyası izlediklerini, hisse listesini ve temayı da içerir.

- **Veri ve analiz telefonda:** Uygulama açılınca fiyatları ve grafik verisini doğrudan telefondan çeker (Yahoo Finance, Truncgil, Google Haberler başlıkları, Forex Factory takvimi). Göstergeler, destek/direnç ve sinyaller telefonda hesaplanır. Bilgisayar gerekmez.
- **Teknik grafikler:** Mum grafiği, SMA 20/50/200, Bollinger bandı, destek/direnç çizgileri, RSI ve MACD; günlük, 4 saatlik ve 1 saatlik. Açılıp kapanabilen katmanlar: destek/direnç bölgeleri, trend çizgileri, formasyonlar (ikili tepe/dip, OBO/TOBO, üçgenler, takozlar, dikdörtgen, kanallar, bayraklar; hedef ve bozulma seviyesiyle), mum formasyonları, Fibonacci ve RSI/MACD uyumsuzlukları. İki parmakla büyütülüp küçültülür, tek parmakla sağa-sola kaydırılır (geçmişe gidilir); −/+ düğmeleri, çift dokunma ya da ⟲ ile sıfırlanır; dokununca o mumun değerleri, basılı tutup gezdirince sırayla değerler görünür. Tam ekran düğmesi grafiği yatay ve tam ekranda açar; Android geri tuşu önce tam ekrandan, sonra açık pencerelerden çıkar.
- **Grafiksel yorum:** Bulunan çizgi ve formasyonların sade Türkçe açıklaması; her formasyonun bu varlığın kendi geçmişinde kaç kez onaylandığı, önce hedefe mi bozulma seviyesine mi gittiği ve aynı mesafelerle rastgele günlerin sonucuyla karşılaştırması. 20 göstergenin tablosu (trend, momentum, oynaklık, hacim).
- **Gelecek görünümü (olasılık konisi):** Günlük grafikte sağda 20 işlem günlük %50 ve %80 olasılık aralığı. Son 2 yılın hareket dağılımından ve bugünkü oynaklıktan hesaplanır; varlığın geçmiş testinde aralık söylediği oranda tutmadıysa o varlık için genişletilir/daraltılır. Seviyelere 20 gün içinde değme olasılıkları. Yön tahmini değildir: orta değerin yön isabeti "hep yükselir/düşer" demekle karşılaştırılarak gösterilir.
- **Koni karnesi:** Uygulama her gün 8 ana varlık için 5 ve 20 günlük aralıkları kaydeder, vadesi gelince tutup tutmadığını sayar (Karne sekmesi).
- **Eğilim etiketleri:** Göstergelerin oylamasından kurala göre güçlü yükseliş / yükseliş / yön belirsiz / düşüş / güçlü düşüş eğilimi. Etiketler tahmin ya da al-sat emri değildir.
- **Geçmiş testi:** Günlük kural son 10 yılın her gününe uygulanır (haftada bir, telefonda); her etiketten 1 hafta ve 1 ay sonra fiyatın ne sıklıkla yükseldiği ve etikete göre girip çıkmanın maliyetli sonucu gösterilir. 13 Kasım 2026 testinde etiketler yönü rastgele bir günden daha iyi göstermedi.
- **Spot ons ve alış-satış farkı:** Vadeli onsun yanında spot ons (gold-api.com); bankanın ya da kuyumcunun gram fiyatlarıyla başa baş hesabı.
- **Otomatik yorum:** Her varlık için grafik altında sade Türkçe yorum (eğilim, RSI, MACD, ADX, Bollinger, ATR, seviyeler; gram altında ons ve kur payı) ve seçili zaman dilimine göre grafik okuması; Piyasa sekmesinde "Günün yorumu". Yorumlar göstergelerden sabit kurallarla yazılır; tahmin ya da tavsiye değildir.
- **Yakınımdaki kuyumcular (İller sekmesi):** "Konumumu göster" ile konum Google Haritalar'da (anahtarsız "Haritayı yerleştir" biçimi) gösterilir ve "kuyumcu" araması yapılır; "Google Haritalar'da aç" uygulamayı açar. İl ve ilçe telefonun adres servisinden (Android Geocoder) bulunur ve ilin kuyumcular odası eşlenir. Konum yalnız düğmeye basınca alınır, saklanmaz; Google'a ~100 m'ye yuvarlanmış konum gider.
- **Kuyumcu fiyat defteri (İller):** Kuyumcunun alış/satış fiyatı, kayıt anındaki piyasa fiyatıyla birlikte saklanır; kuyumcuların farkı karşılaştırılır, gram kaydı alış-satış farkı hesabına aktarılabilir.
- **Birikim sekmesi:** Birikim takibi (bugünkü değer piyasa alışıyla, kâr/zarar, fiyat defterine göre kuyumcuya satış tahmini), fiyat alarmları (arka planda ≈15 dk, uygulama açıkken anında; her alarm bir kez çalar) ve düzenli alım hesabı (Yahoo aylık verisi; TÜFE karşılaştırması TCMB'nin yayımladığı tablodan).
- **Bildirim kontrol listesi ve yedekleme (Ayarlar):** izin, bildirim türü, pil kısıtlaması ve son arka plan kontrolü; telefon markasına göre ipucu; elle kontrol sonucu bildirim olarak gelir; günlük özet (isteğe bağlı). Yedek dosyası Android'in kaydetme ekranıyla alınır, geri yüklenir.
- **Yedek veri kaynakları:** Dolar ve euro için serbest piyasa (Truncgil) satırları; Yahoo ve Truncgil alınamazsa TCMB gösterge kuru. Gram altın için vadeli ons ya da kur yoksa spot ons ve yedek kurla teorik gram. Arka plan alarmları aynı sırayı kullanır.
- **Fiyatın alındığı site (2.7.1):** Piyasa sekmesindeki her kartta "Kaynak: …" yazar (Yahoo Finance, Truncgil, gold-api.com, TCMB; hesaplanan teorik gramda "hesap"; yedek kaynaksa "(yedek)").
- **Kaynaklara göre fiyatlar (2.7.0, Altın sekmesi):** Gram, has, çeyrek, yarım, tam, Ata/Cumhuriyet, dolar ve euro; her satırda alındığı sitenin adı ve saati. Truncgil (serbest piyasa) ve Altınkaynak'ın kendi sitesinde herkese açık yayımladığı JSON fiyat servisi (`static.altinkaynak.com/public/Gold`, `/Currency`); Altınkaynak satırında satışın Truncgil'den farkı. Altınkaynak'ın tüm altın ürünleri ayrıca listelenir. Altınkaynak değerleri başka kaynakla %25'ten fazla uyuşmazsa (biçim değişirse) gösterilmez. Harem Altın'ın herkese açık bir veri servisi yok; canlı fiyat sayfası verisini yalnız kendi sitesine açık bir bağlantıdan alıyor, bu yüzden uygulamaya otomatik alınmaz, sitesini açan düğme var.
- **İller sekmesi:** Kuyumcular odalarının fiyat yayını. Yayımlayan odaların siteleri otomatik veri çekmeyi yasakladığı ya da giriş istediği için fiyatlar uygulamaya alınmaz; resmî sayfa tarayıcıda açılır. Liste `iller.js` içinde.
- **Arka plan kontrolü:** Uygulama kapalıyken telefon yaklaşık 15 dakikada bir (Android izin verdikçe) fiyatları kontrol eder; eşik aşılırsa ya da son analizin destek/direnç seviyesi kırılırsa bildirim gösterir. İki zamanlayıcı: WorkManager'ın periyodik işi ve yedek alarm (gündüz 15, gece 60 dakikada bir; Doze'da da çalar, öncelikli işle kontrol başlatır). Telefon açılınca ve uygulama güncellenince yeniden kurulur. Art arda gelen ikinci kontrol atlanır.
- **Neden bildirim gelmiyor? (2.6.2):** Uygulama her arka plan kontrolünü kaydeder (son 200; kaynağı ve internete erişilip erişilemediği). Ayarlar'daki liste son saatlerde kaç kontrol yapıldığını beklenenle karşılaştırır; pil kullanımının "Kısıtlı" olduğunu, veri tasarrufunun arka plan verisini engellediğini, Android'in uygulamayı "az kullanılan" sınıfına aldığını ve yedek alarmın çalmadığını (zorla kapatma) gösterir. Xiaomi, Huawei/Honor, Oppo/Realme/OnePlus, Vivo, Samsung ve Asus'ta otomatik başlatma / arka plan ayarı ekranı tek düğmeyle açılır. Sorun varsa ana ekranda nedeni ve "Düzelt" düğmesi çıkar.

### Kurulum
1. Telefonda APK bağlantısını açıp dosyayı indirin.
2. Açın; "bilinmeyen kaynaklardan yükleme" izni istenirse bu kez için izin verin ve **Yükle**'ye dokunun.
3. Uygulama bildirim izni ister; izin verin.
4. Ayarlar (sağ üstteki çark) → **Pil kısıtlamasını kaldır** → GMI Piyasa için "Kısıtlama yok" (bazı telefonlarda arka plan kontrolü için gerekir).

## Web sürümü

https://emreby.github.io/pysa_rmtcntrl/ — `data/app_data.json` dosyasını okur; artık otomatik güncellenmez.

## Dosyalar

- `index.html`, `app.js`, `app.css`: arayüz
- `analysis.js`: telefonda veri toplama, teknik analiz ve sinyaller
- `chart.js`: teknik grafikler
- `yorum.js`: kural tabanlı yorum motoru
- `formasyon.js`: destek/direnç bölgeleri, trend çizgileri, formasyonlar, mum formasyonları, Fibonacci, uyumsuzluk, gösterge tablosu ve formasyonların geçmiş sonuçları
- `tahmin.js`: olasılık konisi, ayarı ve geçmiş testi, değme olasılıkları, tahmin defteri
- `iller.js`: kuyumcular odaları listesi (elle doğrulanır)
- `yakin.js`: konum, gömülü Google haritası, il/oda eşleşmesi
- `birikim.js`: birikim takibi ve düzenli alım hesabı
- `alarm.js`: fiyat alarmları
- `defter.js`: kuyumcu fiyat defteri
- `yedek.js`: yedek alma ve geri yükleme
- `varliklar.js`: BIST hisseleri ve kripto paralar (izleme listesi, arama, fiyat, varlık sayfası)
- `fonts/`: gömülü yazı tipleri ve lisansı (OFL.txt)
- `engine/ta_engine.js`: gösterge motoru
- `android/`: Android kabuğu ve arka plan kontrolü (WorkManager)
- `.github/workflows/android.yml`: APK derleme ve yayınlama
- `engine/pipeline.py`, `.github/workflows/gmi.yml`: sunucu tarafı akış (zamanlaması kapalı; Yahoo, GitHub sunucularını engelliyor)
