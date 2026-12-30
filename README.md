# Cashier System

Web kasir untuk outlet restoran, mengikuti alur dan visual Figma yang terhubung: login, dashboard, POS, pembayaran, dan transaksi selesai.

## Teknologi

- `frontend/`: React, TypeScript, Vite
- `backend/`: Laravel API, Sanctum, PostgreSQL
- `docker-compose.yml`: PostgreSQL lokal

Belum ada akun, outlet, kategori, produk, atau transaksi bawaan. Data pertama harus dibuat melalui proses administrasi yang sah; aplikasi tidak mengisi data contoh.

## Menjalankan aplikasi

1. Salin `.env.example` ke `.env` di root, lalu atur `POSTGRES_PASSWORD`.
2. Salin `backend/.env.example` ke `backend/.env`, samakan `DB_PASSWORD`, dan isi `APP_KEY` melalui perintah Laravel.
3. Jalankan PostgreSQL dengan `docker compose up -d postgres` atau gunakan server PostgreSQL yang sudah tersedia.
4. Pada `backend/`, jalankan `composer install`, `php artisan key:generate`, `php artisan migrate`, dan `php artisan storage:link`, lalu `php artisan cashier:user` untuk membuat outlet dan akun administrator Anda sendiri. Perintah ini meminta password secara tersembunyi. `storage:link` diperlukan agar foto menu yang diunggah dapat ditampilkan.
5. Pada `frontend/`, jalankan `npm install` dan `npm run dev`.

Migrasi hanya membuat skema; tidak ada seeder data dummy. Login aplikasi menggunakan sesi Sanctum dan cookie CSRF untuk SPA pihak pertama.

Akun administrator dapat membuka **Pengaturan** dari sidebar untuk mengunggah atau menghapus foto sisi kiri halaman login. Foto menerima format JPG, PNG, atau WebP hingga 5 MB.

## Skema database

- `outlets` menyimpan pengaturan outlet dan tarif pajak.
- `users` menyimpan akun admin/kasir, terikat ke satu outlet.
- `categories` dan `products` menyimpan katalog per outlet. Database menolak produk yang memakai kategori milik outlet lain.
- `orders`, `order_items`, dan `payments` menyimpan transaksi. Harga item disimpan sebagai snapshot rupiah agar perubahan harga produk tidak mengubah transaksi lama.
- `sessions`, `cache`, dan tabel token mendukung Laravel/Sanctum.

Migrasi `2026_12_24_000001_harden_cashier_schema` menambahkan batasan database untuk tipe status/metode pembayaran, jumlah transaksi, dan satu baris produk per pesanan. Untuk database yang sudah berjalan, jalankan `php artisan migrate`; migrasi ini tidak menghapus tabel atau transaksi.

## API utama

- `POST /api/login`, `POST /api/logout`, `GET /api/me`
- `GET /api/dashboard`
- `GET /api/products`, `GET /api/categories`
- `POST /api/orders`, `PATCH /api/orders/{order}`
- `POST /api/orders/{order}/items`, `PATCH /api/orders/{order}/items/{item}`, `DELETE /api/orders/{order}/items/{item}`
- `POST /api/orders/{order}/payments`

Semua data transaksi dibatasi ke outlet milik akun aktif. Checkout dan pengurangan stok dilakukan dalam transaksi database.
