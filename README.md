# Rute Jepang 2026

Web statis untuk itinerary, transport, kamus kanji, checklist, dan estimasi biaya. Semua data ada di `data.js`; tidak ada API atau layanan backend. Budget mulai dengan 2 orang dan snapshot kurs Google Finance per 2 Desember 2026. Checklist, jumlah orang, dan kurs disimpan di browser yang dipakai.

## Jalankan lokal

Buka `index.html`, atau jalankan server statis dari folder ini:

```sh
python3 -m http.server 4173
```

Lalu buka `http://localhost:4173`.

## Deploy ke Vercel

Untuk deploy lewat Vercel CLI, jalankan `vercel` dari folder ini. Untuk Git integration, simpan folder ini di repository terpisah lalu pilih **Other** sebagai framework, kosongkan build command, dan gunakan output directory `.`.

## Offline & tab SOS

`sw.js` menyimpan semua file app di HP setelah dibuka sekali saat online, jadi app tetap bisa dibuka tanpa internet. Versi terbaru diambil di belakang layar; kalau isinya berubah, muncul tombol "Versi baru tersedia" untuk memuat ulang. Versi data yang sedang tampil tertulis di bagian bawah tiap halaman (`updated` di `data.js`). Checklist tersimpan berdasarkan urutan, jadi item baru selalu ditambahkan di akhir daftar. Tab **SOS** berisi nomor darurat, frasa darurat, dan Kartu Penginapan yang diisi sendiri (tersimpan per browser). Di iPhone, pasang dulu ke Home Screen lalu isi Kartu Penginapan dari app Home Screen, karena datanya terpisah dari Safari.

Jam buka, tarif, dan kurs disalin dari workbook dan dapat berubah. Checklist serta pengaturan budget tersimpan per browser dan tidak tersinkron antar perangkat.
