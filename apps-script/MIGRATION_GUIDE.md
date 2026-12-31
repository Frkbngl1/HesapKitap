# HesapKitap — Google Sheets & GitHub Pages Kurulum Rehberi

Bu rehberle **5 dakika içinde** kendi Google Sheets tablonuzu veritabanına dönüştürüp uygulamayı telefonunuza (Ana Ekrana Ekle / PWA) kurabilirsiniz.

---

## Adım 1: Google Sheets Tablosunu ve Apps Script API'yi Kurma

1. [Google Drive](https://drive.google.com) üzerinde yeni bir **Google E-Tablolar** dosyası oluşturun ve adını **`HesapKitap`** koyun.
   *(Mevcut `Gelir Gider` tablonuz arşiv olarak güvenle kalır.)*
2. Tabloda üst menüden **Uzantılar → Apps Script** seçeneğine tıklayın.
3. Açılan editörde varsayılan kodu silin ve bu projedeki `apps-script/Code.gs` dosyasının tüm içeriğini yapıştırıp kaydedin (**Ctrl + S**).
4. Üst araç çubuğundan fonksiyon listesinde **`setupSheets`** seçin ve **Çalıştır (Run)** butonuna basın.
   - İlk çalıştırmada Google güvenlik izni ister: **İzinleri incele → Hesabınızı seçin → Gelişmiş → (Güvenli değil) seçeneğine git → İzin ver** adımlarını izleyin *(kendi yazdığınız script olduğu için bu uyarı normaldir)*.
   - Tablonuzda 6 sekme (`Ozet`, `Islemler`, `Sabit_Giderler`, `Etiketler`, `Aylar`, `Ayarlar`) tüm canlı formülleriyle (`GOOGLEFINANCE("CURRENCY:CNYTRY")` dahil) otomatik oluşacaktır!
5. Fonksiyon listesinde **`generateApiToken`** seçip **Çalıştır** deyin (veya Google Sheets sayfasını yenileyip üstteki **`HesapKitap → 2. API Token Göster / Oluştur`** menüsüne tıklayın).
   - Ekranda görünen `hk_...` şeklindeki gizli token'ı kopyalayın.
6. Apps Script ekranında sağ üstteki **Dağıt (Deploy) → Yeni dağıtım (New deployment)** butonuna tıklayın:
   - **Tür seçin (çark ikonu):** `Web uygulaması (Web app)`
   - **Açıklama:** `HesapKitap API v1`
   - **Yürütme kimliği (Execute as):** `Ben (Me)`
   - **Erişimi olanlar (Who has access):** `Herkes (Anyone)` *(Güvenlik kişisel `hk_...` token'ınız ile sağlanır; token olmadan kimse okuma/yazma yapamaz.)*
   - **Dağıt** butonuna tıklayın ve oluşan **`Web uygulaması URL'si`** (`https://script.google.com/macros/s/.../exec`) adresini kopyalayın.

---

## Adım 2: GitHub Pages ile Telefondan Erişime Açma

1. GitHub'da yeni bir repo oluşturun (ör. `HesapKitap`).
2. Proje klasöründe (`c:\Users\PC\Desktop\HesapKitap`) şu komutları çalıştırarak kodu GitHub'a gönderin:
   ```bash
   git init
   git add .
   git commit -m "HesapKitap ilk sürüm"
   git branch -M main
   git remote add origin https://github.com/KULLANICI_ADINIZ/HesapKitap.git
   git push -u origin main
   ```
3. GitHub reponuzda **Settings → Pages** bölümüne gidin:
   - **Source** kısmını **`GitHub Actions`** olarak seçin.
4. `.github/workflows/deploy.yml` otomatik olarak çalışacak ve ~1 dakika içinde uygulamanızı şu adreste yayınlayacaktır:
   `https://KULLANICI_ADINIZ.github.io/HesapKitap/`

---

## Adım 3: Uygulamayı Google Sheets'e Bağlama ve Telefona Yükleme

1. Telefonunuzun tarayıcısından (iOS Safari veya Android Chrome) GitHub Pages adresinizi açın.
2. **Ayarlar → Google Sheets Bağlantısı** bölümüne:
   - **Apps Script Web App URL** (`.../exec`)
   - **Gizli API Token** (`hk_...`)
   bilgilerini yapıştırıp **Bağlan ve Senkronize Et** butonuna dokunun.
3. Uygulamayı telefonunuza yerel uygulama gibi kurun:
   - **iPhone (Safari):** Alt ortadaki **Paylaş** simgesi → **Ana Ekrana Ekle**.
   - **Android (Chrome):** Sağ üst menü (`⋮`) → **Uygulamayı yükle / Ana ekrana ekle**.

Artık hem telefonunuzdan modern arayüzle işlem girebilir hem de istediğiniz zaman doğrudan Google Sheets üzerinden verilerinizi ve formüllerinizi kontrol edebilirsiniz!
