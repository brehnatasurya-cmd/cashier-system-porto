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

## Deploy frontend dan backend

Vercel hanya menjalankan frontend Vite pada konfigurasi ini. Backend Laravel dan PostgreSQL disiapkan untuk Render melalui `render.yaml` dan `backend/Dockerfile`. Vercel meneruskan request `/api/*` dan `/sanctum/csrf-cookie` melalui serverless function frontend, sehingga cookie Sanctum tetap berada pada origin website Vercel.

1. Push repository ke GitHub, lalu pada Render pilih **New → Blueprint** dan hubungkan repository ini. Render membaca `render.yaml` untuk membuat layanan Laravel dan PostgreSQL. Blueprint ini meminta layanan web berbayar dan disk persisten 1 GB agar foto yang diunggah tidak hilang setelah deploy; tinjau harga di Render sebelum membuat resource.
2. Saat diminta, isi `FRONTEND_URL` dengan origin Vercel produksi (contoh `https://nama-proyek.vercel.app`), `SESSION_DOMAIN` dengan hostname Vercel itu (contoh `nama-proyek.vercel.app`), dan `SANCTUM_STATEFUL_DOMAINS` dengan hostname yang sama. Jangan tambahkan `https://` pada dua nilai hostname tersebut.
3. Jika URL layanan Render bukan `https://cashier-system-api.onrender.com`, ubah `APP_URL` di Render menjadi URL backend yang sebenarnya. Jalankan deploy dan pastikan `https://<backend>/up` menampilkan status berhasil.
4. Pada Vercel import repository yang sama dan atur **Root Directory** ke `frontend`. Build command: `npm run build`; output directory: `dist`.
5. Di Vercel tambahkan environment variable `BACKEND_URL` berisi URL backend Render tanpa `/api`, misalnya `https://cashier-system-api.onrender.com`. Hapus `VITE_API_URL` lama jika nilainya masih `http://localhost:8000/api`; production menggunakan proxy same-origin.
6. Deploy ulang Vercel. Setelah selesai, buka website Vercel dan login menggunakan akun yang dibuat di backend Render dengan `php artisan cashier:user` melalui Shell layanan Render.

Untuk development Laragon, biarkan `frontend/.env.local` memakai `VITE_API_URL=http://localhost:8000/api`, jalankan Laravel pada port 8000 dan Vite pada port 5173. `.env.local` hanya untuk lokal dan jangan di-commit.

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
