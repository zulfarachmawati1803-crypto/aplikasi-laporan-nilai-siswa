
# Aplikasi Laporan Nilai Siswa — Nahdlatul Ishlahiyah (Web)

Tema: hijau sage, modern, animasi ringan.

## Fitur
- Login admin/guru (demo: admin/123456, guru/guru123)
- Dashboard grafik gender guru & siswa (Chart.js)
- CRUD Data Guru (NIK, Nama, TTL, Alamat, Foto, Gender)
- CRUD Data Siswa (NIS, Kelas, Nama, TTL, Alamat, Foto, Gender)
- Input Nilai & E-Raport (Cetak/Unduh via print -> PDF)
- Header (logo, nama lembaga, nama pengguna), Sidebar, Footer (alamat + jam)
- Kelas: PaudQu A & B, TPQ 1 & 2, MDT 1 2 3 & 4
- Upload foto (multer), SQLite database, EJS + Tailwind

## Cara Menjalankan (VS Code)
1. Pastikan Node.js terpasang (v18+).
2. Buka folder `app` di VS Code.
3. Jalankan:
   ```bash
   npm install
   npm run init-db
   npm run dev
   ```
   Buka `http://localhost:3000`.
4. Login sebagai `admin/123456` atau `guru/guru123`.

## Catatan
- File database berada di `data.db` (akan dibuat otomatis).
- Logo bisa diganti di `public/img/logo.png`.
- Warna/tema dapat disesuaikan di `public/css/styles.css`.
