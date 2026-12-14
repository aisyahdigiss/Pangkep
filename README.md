# ExplorePangkep

**Discover Pangkep, Plan Your Journey.**

Platform digital pariwisata, kuliner khas, UMKM lokal, dan perencanaan perjalanan (*Smart Itinerary Planner*) untuk Kabupaten Pangkajene dan Kepulauan (Pangkep), Sulawesi Selatan.

## Fitur Utama

- **Jelajah Destinasi, Kuliner & UMKM**: Katalog lengkap wisata karst, kepulauan Spermonde, geopark, kuliner lokal, dan produk UMKM Pangkep dengan filter wilayah, kategori, pencarian, dan halaman detail.
- **Peta Interaktif & Navigasi Google Maps**: Peta Leaflet dengan mode Street & Satelit, deteksi lokasi pengguna (GPS), estimasi jarak, serta tombol navigasi langsung ke Google Maps (termasuk rute ke Dermaga Maccini Baji untuk wisata pulau).
- **Smart Itinerary Planner**: Penyusunan rencana perjalanan otomatis multi-hari berdasarkan minat, durasi, budget, dan destinasi wajib beserta rincian estimasi anggaran dan rute peta harian.
- **Budaya & Agenda Event**: Informasi warisan budaya, cerita lokal, dan kalender event/festival Pangkep.
- **Asisten Wisata AI (Gemini)**: Asisten tanya-jawab wisata Pangkep berbasis data katalog lokal (`@google/genai`).
- **Kontribusi Komunitas & Panel Admin**: Pengajuan destinasi/UMKM baru, moderasi ulasan, serta pengelolaan katalog berbasis LibSQL/SQLite.

## Teknologi

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Motion, Leaflet
- **Backend**: Express, TypeScript (`tsx`), LibSQL / SQLite (`@libsql/client`), Gemini API (`@google/genai`)

## Cara Menjalankan Secara Lokal

1. Pastikan Node.js (v20+) sudah terpasang.
2. Instal seluruh dependensi:
   ```bash
   npm install
   ```
3. Salin `.env.example` menjadi `.env` dan isi `GEMINI_API_KEY` (opsional `ADMIN_PASSCODE`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`):
   ```bash
   cp .env.example .env
   ```
4. Jalankan server pengembangan di port `3000`:
   ```bash
   npm run dev
   ```
5. Untuk build produksi:
   ```bash
   npm run build
   npm start
   ```

## Push ke GitHub (`aisyahdigiss/ExplorePangkep`)

Jika Anda mengunduh arsip source code ini dan ingin melakukan push ke repository GitHub:

```bash
git init -b main
git add .
git commit -m "Initial commit: ExplorePangkep"
git remote add origin https://github.com/aisyahdigiss/ExplorePangkep.git
git push -u origin main
```
