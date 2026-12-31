# HesapKitap — Google Sheets Tabanlı Modern Kişisel Bütçe & Gelir-Gider PWA

Google Sheets tablonuzu canlı veritabanı olarak kullanan, telefonunuzdan yerel uygulama (PWA) gibi kullanabileceğiniz modern kişisel finans ve bütçe takip uygulaması.

## Özellikler

- **Tahmini Kalan (Serbest Bakiye):** Banka + Nakit toplam bakiyenizden o ayın henüz ödenmemiş sabit/mecburi ödemelerini otomatik düşerek gerçekte harcayabileceğiniz tutarı anlık gösterir.
- **Banka & Nakit Cüzdanı Ayrı Takip:** Banka ve Nakit bakiyeleri ayrı takip edilir; Banka ⇄ Nakit transferleri harcama istatistiklerini şişirmeden iki cüzdan arasında aktarılır.
- **Dinamik Sabit / Tahmini Giderler + Canlı CNY/TRY Kuru:** Sabit giderler ödendikçe kalan tutar otomatik düşer; CNY cinsinden giderler Google Sheets `GOOGLEFINANCE("CURRENCY:CNYTRY")` ile canlı TL'ye çevrilir.
- **Esnek Etiket (Tag) Sistemi:** Harcama eklerken tek dokunuşla ana etiket ve ek etiket seçme, anında yeni etiket oluşturma, renk ve ikon düzenleme.
- **Grafikler ve Analiz:** Etiket dağılımı (Donut), ay içi bakiye & tahmini kalan gidişatı (Area) ve aylık gelir/gider karşılaştırması (Bar).
- **Gizli Maaşlı Mesai Hesaplayıcı:** Pazar, Cumartesi ve Resmi Tatil mesailerini baz maaşınıza göre hesaplar; baz maaş uygulama açıldığında gizli kalır ve istediğiniz zaman değiştirilebilir.
- **Tam Google Sheets Kontrolü:** Tüm veriler kendi Google Sheets dosyanızdaki canlı formüllü sekmelerde tutulur (`Ozet`, `Islemler`, `Sabit_Giderler`, `Etiketler`, `Aylar`, `Ayarlar`).

## Kurulum

Google Sheets + Apps Script API + GitHub Pages kurulum adımları için bkz: [`apps-script/MIGRATION_GUIDE.md`](apps-script/MIGRATION_GUIDE.md).

### Yerel Geliştirme

```bash
npm install
npm run dev
```

### Test & Build

```bash
npm test
npm run build
```
