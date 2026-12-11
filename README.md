# VEXORYN — All-in-One Discord Bot

VEXORYN; güvenlik, moderasyon, eğlence, seviye/XP ve isteğe bağlı müzik altyapısını tek bir Node.js projesinde birleştiren modüler Discord botudur.

## İçindekiler

- Slash komutlarını otomatik yükleme ve Discord'a kaydetme
- Sunucu bazında ayrı ayarlar
- SQLite veritabanı (SQL.js / WASM; yerel `data/elix.sqlite` dosyası)
- Moderasyon: ban, kick, timeout, warn, warnings, clear, lock, unlock, slowmode
- Güvenlik: spam algılama, Discord davet bağlantısı filtresi, katılım dalgası uyarısı
- Log ve karşılama kanalı ayarları
- XP, seviye, sıralama, trivia ve butonlu anket
- Discord OAuth2 ile owner doğrulamalı web kontrol paneli
- Panelden güvenlik ayarları, sunuculara mesaj gönderimi, çekiliş ve denetim kayıtları
- Doğrudan Discord ses motoru ile müzik modülü
- Groq destekli RAT görsel doğrulama koruması

## Gereksinimler

- Node.js **24.17.0 veya üzeri**
- npm
- Discord Developer Portal'da oluşturulmuş bir bot uygulaması
Güncel discord.js ana dokümantasyonu Node.js 24.17.0 veya üzerini belirtir.

## Kurulum — Windows

1. ZIP'i bir klasöre çıkar.
2. `install.bat` dosyasını çalıştır.
3. `.env` dosyasını aç ve `DISCORD_TOKEN`, `CLIENT_ID`, `OWNER_ID` alanlarını doldur.
4. `deploy-commands.bat` dosyasını çalıştır.
5. `start.bat` dosyasını çalıştır.
6. Discord sunucunda `/help` komutunu dene.

Komut satırından kurulum:

```bat
npm.cmd install
copy .env.example .env
npm.cmd run deploy
npm.cmd start
```

## Discord Developer Portal ayarları

Bot sayfasında aşağıdaki Privileged Gateway Intents seçeneklerini aç:

- **SERVER MEMBERS INTENT** — katılan üyeleri ve karşılama sistemini algılamak için.
- **MESSAGE CONTENT INTENT** — spam ve davet bağlantısı filtresinin mesaj metnini incelemesi için.
- Prefix `!` komutları ve spam filtresi için **MESSAGE CONTENT INTENT** açık olmalıdır.

OAuth2 URL Generator bölümünde `bot` ve `applications.commands` kapsamlarını seç. Bot izinleri için ihtiyaç duyduğun özelliklere göre en az şu izinleri ver:

- View Channels, Send Messages, Read Message History, Embed Links
- Manage Messages (clear ve davet filtresi için)
- Moderate Members (timeout ve otomatik spam zaman aşımı için)
- Ban Members ve Kick Members (ilgili komutlar için)
- Manage Channels (lock, unlock ve slowmode için)
- Connect ve Speak (müzik için)

Bot rolünü moderasyon işlemlerini uygulayacağı rollerin üzerine yerleştir. Botu gereksiz yere Administrator izniyle davet etme.

## `.env` ayarları

`.env.example` dosyasını `.env` olarak kopyala. Token'ı kimseyle paylaşma ve GitHub'a yükleme.

| Değişken | Açıklama |
|---|---|
| `DISCORD_TOKEN` | Bot tokenı |
| `CLIENT_ID` | Discord uygulama ID'si |
| `DEV_GUILD_ID` | İsteğe bağlı test sunucusu ID'si; boşsa global komutlar kaydedilir |
| `DASHBOARD_ENABLED` | Yerel paneli aç/kapat |
| `DASHBOARD_HOST` | Varsayılan `127.0.0.1` |
| `DASHBOARD_PORT` | Varsayılan `3030` |
| `DISCORD_CLIENT_SECRET` | Discord Developer Portal OAuth2 client secret; Railway'de gizli değişken olarak ekle |
| `DASHBOARD_SESSION_SECRET` | En az 32 karakterli imzalı oturum anahtarı |
| `DASHBOARD_REDIRECT_URI` | İsteğe bağlı OAuth callback; varsayılan yerel URL veya Railway public domain |
| `COMMAND_PREFIX` | Prefix komutları; varsayılan `!` |
| `GROQ_API_KEY` | RAT görsel karşılaştırması için Groq API anahtarı |
| `GROQ_MODEL` | Groq görsel model adı; varsayılan `qwen/qwen3.8-27b` |
| `OWNER_ID` | Bot sahibinin Discord kullanıcı ID'si |

## Komutlar

### Genel

- `/help`
- `/ping`
- `/botinfo`
- `/serverinfo`
- `/userinfo`

### Güvenlik ve sunucu kurulumu

- `/security status`
- `/security antispam enabled:true|false`
- `/security links enabled:true|false`
- `/security raid enabled:true|false`
- `/security log kanal:#log`
- `/setup log_kanali:#log hosgeldin_kanali:#welcome`

Güvenlik korumaları ilk kurulumda kapalıdır. Sunucunun ihtiyaçlarına göre `/security` üzerinden etkinleştir. Anti-Spam açıldığında kısa bir pencerede çok sayıda mesaj gönderen üyeye botun yetkileri uygunsa 2 dakikalık timeout uygulanır. Katılım dalgası koruması otomatik toplu ceza vermez; log kanalına uyarı gönderir.

### Moderasyon

- `/ban uye sebep`
- `/kick uye sebep`
- `/timeout uye dakika sebep`
- `/warn uye sebep`
- `/warnings uye`
- `/clear adet`
- `/lock`
- `/unlock`
- `/slowmode saniye`

Discord, toplu mesaj silmede 14 günden eski mesajların silinmesini desteklemez. Bot rolü hedef üyeden aşağıdaysa ban/kick/timeout işlemleri başarısız olabilir.

### Eğlence

- `/rank uye`
- `/leaderboard`
- `/trivia`
- `/poll soru secenek1 secenek2`
- `/giveaway start kanal odul sure_dakika kazanan`
- `/giveaway end id`

### Duyuru

- `/announce kanal mesaj`
- Prefix örneği: `!announce #duyurular "Sunucu etkinliği bu akşam başlıyor!"`

XP kazanımı mesaj başına değil, kullanıcı başına ayarlanan bekleme süresinde bir kez verilir. Varsayılan bekleme süresi 60 saniyedir.
Komutlar `/` slash komutlarıyla veya `!` prefix'iyle çalışır. Prefix komutlarında çok kelimeli seçenekleri tırnak içine al (ör. `!play "şarkı adı"` veya `!giveaway start #genel "Nitro 1 ay" 60 1`). Prefix komutlarında Discord ephemeral mesaj desteği olmadığından yanıtlar ilgili kanalda görünür.

### RAT görsel doğrulaması

- `/rat setup kanal:#kanal enabled:true|false` - doğrulama kanalını ayarlar
- `/rat baseline gorsel1:<dosya> [gorsel2] [gorsel3] [gorsel4]` - en fazla dört referans görsel ekler
- `/rat status` - koruma, kanal, referans ve Groq durumunu gösterir
- `/rat clear` - tüm referans görsellerini siler
- `/rat reset uye:@uye` - üyenin ihlal sayısını sıfırlar

Referans görseller Groq vision modeliyle ikişerli karşılaştırılır. Eşleşen görselde üye hemen atılır ve tek kullanımlık, süresiz davet DM ile gönderilir. Eşleşmeyen veya gereksiz mesajlarda 1. ihlal uyarı, 2. ihlal kick ve tek kullanımlık davet, 3. ihlal kalıcı ban verir. RAT komutları bot sahibi veya sunucu yönetme yetkisi olanlara açıktır.

### Müzik

- `/play arama`
- `/pause`
- `/resume`
- `/skip`
- `/stop`
- `/queue`
- `/nowplaying`
- `/volume seviye`
- `/loop mod`

Müzik `/play`, `/pause`, `/resume`, `/skip`, `/stop`, `/queue`, `/nowplaying`, `/volume` ve `/loop` komutlarıyla çalışır. YouTube arama ve akışı `@distube/ytdl-core` ile yapılır. Railway üzerinde FFmpeg `nixpacks.toml` ile kurulur.

## Web kontrol paneli

Bot çalışırken `http://127.0.0.1:3030` adresini aç. Panelde sunucu seçimi, güvenlik modları, mesaj gönderme, çekiliş yönetimi, müzik geçmişi ve denetim kayıtları bulunur. Giriş Discord OAuth2 ile yapılır; yalnızca `OWNER_ID` ve ana sahibin yetkilendirdiği Discord hesapları erişebilir. Müzik geçmişi, parçayı isteyen Discord hesabını gösterir (ses kanalındaki tüm dinleyicileri ölçmez) ve 90 gün saklanır.

Ek panel yöneticileri yalnızca doğrulanmış ana owner tarafından panelden yetkilendirilir. Ana `OWNER_ID` değeri panelden değiştirilemez. Panel oturumları imzalı, HTTP-only ve Railway HTTPS üzerinde Secure cookie kullanır. `DASHBOARD_SESSION_SECRET` değerini her ortamda güçlü ve benzersiz tut.
Oturum anahtarı üretmek için `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` komutunu çalıştır.

## Railway dağıtımı

1. Railway'de bu GitHub deposundan yeni bir proje oluştur.
2. Service Variables bölümüne `DISCORD_TOKEN`, `CLIENT_ID`, `OWNER_ID`, `DISCORD_CLIENT_SECRET`, en az 32 karakterli `DASHBOARD_SESSION_SECRET` ve isteğe bağlı `GROQ_API_KEY` değerlerini ekle. Eski görsel modeli ayarlıysa `GROQ_MODEL=qwen/qwen3.8-27b` yap.
3. Discord Developer Portal → OAuth2 → Redirects bölümüne tam callback adresini ekle: `https://<Railway-domain>/auth/callback`. Varsayılan adres `RAILWAY_PUBLIC_DOMAIN` üzerinden üretilir; farklı domain kullanıyorsan `DASHBOARD_REDIRECT_URI` olarak aynı adresi tanımla.
4. Kalıcı veriler için `/data` mount path'li bir Volume ekle ve `RAILWAY_VOLUME_MOUNT_PATH=/data` tanımla.
5. Bot servisi için public networking aç; Railway `PORT` değişkenini otomatik kullanır ve container `0.0.0.0` adresine bağlanır. Siteyi `https://<Railway-domain>` şeklinde aç; port numarasını URL'ye ekleme.
6. Sağlık kontrolü: `/health`.

## Veriler

Sunucu ayarları, XP ve uyarılar `data/elix.sqlite` içinde saklanır. Botu durdurmadan bu dosyayı silme veya düzenleme. Yedek almak için botu kapatıp `data` klasörünü kopyala.

## Sorun giderme

- **Komutlar görünmüyor:** `.env` içindeki token ve ID'leri kontrol et; `deploy-commands.bat` dosyasını tekrar çalıştır. `DEV_GUILD_ID` doluysa komutlar yalnızca o sunucuya yazılır.
- **Mesaj filtresi çalışmıyor:** Developer Portal'da Message Content Intent'i aç ve botu yeniden başlat.
- **Katılan üye olayı çalışmıyor:** Server Members Intent'i aç.
- **Timeout veya ban çalışmıyor:** Bot izinlerini ve rol sırasını kontrol et.
- **Müzik başlamıyor:** FFmpeg'in kurulu olduğunu, ses kanalında bulunulduğunu ve YouTube kaynağının erişilebilir olduğunu kontrol et. VEXORYN konsolundaki `[VEXORYN MUSIC]` satırlarına bak.
- **Node sürümü hatası:** `node -v` çıktısının en az `v24.17.0` olduğundan emin ol.

## Proje yapısı

```text
VEXORYN/
├── assets/logo/              # VEXORYN logo SVG
├── dashboard/public/         # Yerel kontrol paneli
├── data/                     # İlk çalıştırmada SQLite dosyası oluşur
├── src/
│   ├── commands/              # Slash komutları (kategori bazlı)
│   ├── config/                # Ortam değişkenleri
│   ├── dashboard/             # Express panel sunucusu
│   ├── database/              # SQL.js veritabanı
│   ├── events/                # Discord olayları
│   ├── systems/               # Güvenlik, XP ve müzik
│   └── utils/                 # Yükleyici, embed ve log yardımcıları
├── .env.example
├── install.bat
├── start.bat
└── deploy-commands.bat
```
