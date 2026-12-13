# Hesapça

[English](README.md)

Aboneliklerini ve harcamalarını tek yerde gör: neye ne kadar ödediğini, sıradaki ödemenin ne zaman
geleceğini bil. Hesapça, kendi bilgisayarında çalışan, Türkçe ve İngilizce bir web uygulaması.

![Gelir, gider, kategorilere göre harcama ve bütçelerin olduğu ana sayfa](docs/images/dashboard-tr.png)

## Neler yapar

- **Abonelikler:** Bilinen bir servisi seç ya da kendin ekle. Aylık ve yıllık tutarı gör; yenilenmeden
  önce ve listedeki fiyat değişince haber al.
- **İşlemler:** Giderler, gelirler ve hesapların arasındaki aktarmalar. Kategori, etiket, filtre, fiş
  fotoğrafı ve CSV olarak indirme.
- **Düzenli ödemeler:** Kira, fatura ya da maaş. Günü gelince uygulama ekler ya da sana hatırlatır.
- **Bütçeler ve birikim hedefleri:** Kategorilere aylık sınır ve uyarılar, para biriktirmek için hedefler.
- **Ev:** Birlikte yaşadığın kişilerle masrafları böl, kimin kime borçlu olduğunu gör.
- **Raporlar:** Grafikler ve toplamlar, istersen tek para biriminde (Merkez Bankası kurlarıyla).
- **Yapay zekâ, yalnızca sen açarsan:** Paranla ilgili soru sor, fiş okut, tek cümleyle gider ekle, kendi
  cümlenle ara ve aylık özet al.

| Abonelikler | İşlemler |
|---|---|
| ![Aylık ve yıllık tutarlarıyla abonelikler](docs/images/subscriptions-tr.png) | ![Filtreleriyle işlem listesi](docs/images/transactions-tr.png) |

Resimlerdeki bütün isimler ve tutarlar uydurmadır.

## Bilgisayarına kurma

### 1. Gerekenleri kur

- [Git](https://git-scm.com/)
- Veritabanı için [PostgreSQL](https://www.postgresql.org/download/). Kurarken `postgres` kullanıcısı için
  seçtiğin şifreyi unutma.
- [uv](https://docs.astral.sh/uv/getting-started/installation/). Python 3.12'yi de kendisi kurar.
- [Node.js](https://nodejs.org/) 22 ya da daha yenisi, ardından pnpm: `npm install -g pnpm`

### 2. Kodu indir ve veritabanını hazırla

```bash
git clone https://github.com/muhammetalialtnts/expense-tracker.git
cd expense-tracker/backend
uv sync
```

`backend/.env.example` dosyasını `backend/.env` adıyla kopyala. Kopyada `POSTGRES_ADMIN_URL` satırındaki
`CHANGE_ME` yerine `postgres` şifreni yaz. Sonra yine `backend` klasöründe:

```bash
uv run python scripts/create_dbs.py
uv run alembic upgrade head
```

### 3. Başlat

İki terminal gerekiyor.

```bash
# 1. terminal, backend/ klasöründe
uv run uvicorn app.main:app --reload
```

```bash
# 2. terminal, frontend/ klasöründe
pnpm install
pnpm dev
```

http://localhost:5173 adresini aç ve hesap oluştur.

### 4. Kodun yeni halini aldıktan sonra

```bash
git pull
cd backend && uv sync && uv run alembic upgrade head
cd ../frontend && pnpm install
```

Deneme sürümünü internete koymak için: [docs/ONLINE_SETUP.md](docs/ONLINE_SETUP.md) (İngilizce).

## Ayarlar

Hepsi `backend/.env` dosyasında. `backend/.env.example` her satırı açıklıyor (İngilizce). `backend/.env`
dosyasını kimseyle paylaşma ve GitHub'a gönderme. Değiştirmek isteyebileceklerin:

| Ayar | Ne işe yarar | Gerekli mi? |
|---|---|---|
| `POSTGRES_ADMIN_URL` | Veritabanlarını oluşturmak için bir kez kullanılır | Evet |
| `DATABASE_URL` | Uygulamanın kullandığı veritabanı | Evet, örnekteki çalışır |
| `TEST_DATABASE_URL` | Testler için ayrı bir veritabanı; içine kendi verini koyma | Evet, örnekteki çalışır |
| `RECURRING_JOB_ENABLED` | Günü gelen düzenli ödemeleri kendiliğinden ekler | Hayır, örnekte açık |
| `EVDS_API_KEY` | Döviz kurları. [EVDS](https://evds3.tcmb.gov.tr) sitesinden ücretsiz alınır | Hayır |
| `GEMINI_API_KEY` | Yapay zekâ. [Google AI Studio](https://aistudio.google.com) sitesinden alınır | Hayır |
| `AI_DAILY_LIMIT` | Kişi başına günlük yapay zekâ hakkı | Hayır, 50 |
| `RECEIPTS_DIR` | Fiş dosyalarının klasörü. Veritabanıyla birlikte yedekle | Hayır |

**Yapay zekâ ve gizlilik:** Her kullanıcı Ayarlar'dan açana kadar bu özellikler kapalıdır. Açılınca gereken
bilgiler Google'a gönderilir. Gemini'nin ücretsiz planında Google bunları ürünlerini geliştirmek için
kullanabilir ve insanlar okuyabilir.

## Kod nasıl düzenlendi

| Klasör | İçinde ne var |
|---|---|
| `backend/app/modules/` | Her özellik için bir klasör: adresler, kurallar, veritabanı sorguları |
| `backend/app/domain/` | Para, tarih ve takvim hesapları |
| `backend/alembic/` | Veritabanı yapısındaki değişiklikler |
| `frontend/src/features/` | Her özellik için bir klasör: sayfalar, parçalar ve sunucu istekleri |
| `frontend/e2e/` | Bütün uygulamayı tarayıcıda deneyen testler |
| `docs/` | Ayrıntılar [ARCHITECTURE.md](docs/ARCHITECTURE.md) dosyasında (İngilizce) |

Geliştirme ve testlerle ilgili bölümler [İngilizce sayfada](README.md#checks).
