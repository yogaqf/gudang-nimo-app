# Gudang Nimo — Warehouse & Store Request

Aplikasi web multi-property untuk manajemen gudang, Store Request (SR), persetujuan Finance, dan peminjaman barang antar-property.

Stack: **Next.js 16 (App Router, Turbopack, Cache Components) · TypeScript · Tailwind CSS v4 · shadcn/ui (new-york) · lucide-react · sonner · Drizzle ORM · Neon PostgreSQL (`pg`) · Zod**.

> **Status saat ini: Fase 1 (Fondasi), Fase 2 (Produk & Persediaan), dan Fase 3 (Store Request) selesai.**
> Autentikasi, manajemen pengguna, katalog produk & persediaan, alur Store Request lengkap (pengajuan Staff → approval/reject/cancel Finance → pemrosesan/penyelesaian Admin), mutasi stok otomatis, notifikasi dalam aplikasi, dan audit trail sudah tersimpan di Neon PostgreSQL. Peminjaman antar-property dan laporan masih pratinjau untuk fase berikutnya.

## Menjalankan

```bash
npm install
# isi DATABASE_URL dan AUTH_SECRET di .env.local (lihat bagian Environment)
npm run db:migrate   # terapkan migrasi skema ke Neon
npm run db:seed      # isi data awal + akun demo
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) — halaman `/` otomatis diarahkan ke `/login`.

## Akun Demo

Password di database disimpan sebagai hash **scrypt** (bukan plain text), dan login divalidasi di server.

| Role | Username | Password | Halaman awal |
| --- | --- | --- | --- |
| Admin / Storekeeper | `admin` | `admin123` | `/admin` |
| Finance | `finance` | `finance123` | `/finance` |
| Staff Departemen (Housekeeping, Nimo Resort Ubud) | `staff` | `staff123` | `/staff` |
| Staff Departemen (`made`, `agus`, `putu`, `kadek`) | lihat username | `staff123` | `/staff` |

## Yang Sudah Berjalan

- **Autentikasi & sesi (Fase 1)**
  - Login via server action dengan validasi Zod. Password diverifikasi terhadap hash scrypt di database.
  - Sesi opaque disimpan di tabel `sessions`: cookie `nimo_session` (HttpOnly, SameSite=Lax, Secure di production, berlaku 7 hari); token di-hash HMAC-SHA256 dengan `AUTH_SECRET` sebelum disimpan.
  - Rate limit login di memori (5 percobaan gagal per username+IP per 10 menit), pesan error tidak membocorkan akun mana yang salah, dan waktu respons disamakan untuk username tak dikenal.
  - Akun nonaktif ditolak saat login dan sesi yang masih aktif langsung tidak berlaku.
  - `proxy.ts` melakukan redirect optimistis ke `/login` bila cookie sesi tidak ada untuk `/admin`, `/finance`, `/staff`; validasi sesi dan role yang sebenarnya dilakukan di server (layout, page, dan setiap server action).
  - Setiap halaman role memanggil `requireRole`; pengguna yang membuka area role lain diarahkan ke halaman utamanya sendiri (mis. staff membuka `/admin/users` → `/staff`).
  - Logout menghapus sesi dari database dan cookie, lalu redirect ke `/login`.
  - Aktivitas login/logout/gagal login dan seluruh perubahan pengguna tercatat di `audit_logs`.
- **Manajemen Pengguna** (`/admin/users`, khusus Admin/Storekeeper)
  - Daftar pengguna dengan pencarian, filter role, dan filter status aktif.
  - Tambah pengguna (role Staff Departemen wajib punya departemen, kode departemen, dan satu property; Finance/Admin akses semua property).
  - Edit pengguna, reset password (mencabut semua sesi pengguna tersebut), aktifkan/nonaktifkan akun (mencabut semua sesi).
  - Validasi server dengan Zod, penanganan ramah untuk username/email duplikat, larangan mengubah role/menonaktifkan akun sendiri, dan jaminan minimal satu Admin aktif.
- **Katalog Produk** (`/admin/products`, khusus Admin/Storekeeper)
  - Daftar seluruh produk per property dengan pencarian serta filter property, kategori, dan status (aktif/nonaktif/stok menipis/stok habis); kartu ringkasan total produk, stok menipis/habis, nilai persediaan modal, dan jumlah kategori.
  - Tambah/edit produk: nama, SKU (huruf besar, unik per property), kategori, satuan tetap, harga modal (`costPrice`) & harga jual, minimum stok, emoji, deskripsi, foto, status aktif. Property tidak dapat diubah setelah produk dibuat agar mutasi stok tidak sinkron.
  - Foto produk diunggah di browser, dikompres otomatis ke WebP/JPEG maksimal 640 px, lalu disimpan sebagai data URL di kolom `products.image_url` (validasi tipe & ukuran di server). Tanpa foto, katalog memakai emoji + gradien kategori.
  - Stok awal > 0 saat membuat produk otomatis tercatat sebagai Stock In. Stok produk tidak bisa diubah dari form edit (hanya lewat Persediaan).
  - Nonaktifkan/aktifkan produk tanpa menghapus riwayat; produk nonaktif hilang dari katalog staff dan ditolak untuk mutasi stok baru.
  - Kelola kategori di dialog terpisah (tambah/edit nama, emoji, preset warna gradien) dengan nama unik; kategori yang dipakai produk tidak dapat dihapus.
- **Persediaan & Stock Movement** (`/admin/inventory`, khusus Admin/Storekeeper)
  - Kartu ringkasan produk aktif, total unit & nilai persediaan, stok menipis, dan stok habis; panel peringatan stok minimum dengan tombol Restock yang langsung membuka form Stock In untuk produk tersebut.
  - **Stock In** (supplier & catatan opsional), **Stock Out** (alasan wajib, jumlah tidak boleh melebihi stok), dan **Penyesuaian/Adjustment** (masukkan stok fisik; sistem menghitung selisih otomatis dan menolak selisih 0).
  - Setiap mutasi berjalan dalam transaksi database dengan row lock (`FOR UPDATE`), mencatat stok sebelum → sesudah, jumlah bertanda, tipe, petugas, waktu, catatan, dan audit log.
  - Riwayat Stock Movement lengkap dengan pencarian dan filter tipe/property.
- **Katalog Staff dari database** (`/staff`)
  - Layout staff memuat produk aktif milik property staff yang login beserta kategorinya dari database, menampilkan foto produk (fallback emoji + gradien) serta stok terkini (termasuk badge stok menipis/habis).
  - Keranjang, validasi batas stok, dan pengajuan SR lokal tetap memakai data produk asli dari database. Riwayat SR (termasuk SR contoh) masih disimpan di browser sampai Fase 3.
- **UI sebelumnya tetap berfungsi**
  - **Login** (`/login`) — kartu akun demo untuk mengisi otomatis + form manual, tampil/sembunyikan password; pengguna yang sudah login langsung diarahkan ke halaman role-nya.
  - **Staff Departemen** — `/staff` (katalog database, keranjang, submit SR demo di browser), `/staff/requests`, `/staff/profile` (profil memakai data akun asli dari database, termasuk tombol keluar).
  - **Admin / Storekeeper** — `/admin` (dashboard contoh) dan halaman operasional lain (masih mock).
  - **Finance** — `/finance` (antrean persetujuan contoh) dan halaman lain (masih mock).
  - Tema terang/gelap, notifikasi (popover lonceng, masih data contoh), dan badge footer "Fase 2 · Produk & Persediaan" di sidebar.

## Struktur Singkat

```
drizzle/
  0000_*.sql             Migrasi awal (12 tabel + enum)
  0001_*.sql             Tambah kolom products.cost_price (harga modal)
src/
  proxy.ts               Redirect optimistis ke /login bila cookie sesi tidak ada
  db/
    schema.ts            Skema Drizzle: properties, categories, products,
                         users, sessions, store_requests, store_request_items,
                         stock_movements, borrowings, borrowing_items,
                         notifications, audit_logs
    index.ts             Koneksi Pool + Drizzle (singleton)
    seed.ts              Truncate + seed data awal (npm run db:seed)
  app/
    layout.tsx           Root layout, font, ThemeProvider, Toaster
    login/               Halaman login (+ redirect jika sudah login)
    admin/…              Layout (requireRole admin) + halaman;
                         /admin/users, /admin/products, /admin/inventory nyata
    finance/…            Layout (requireRole finance) + halaman (mock)
    staff/…              Layout (requireRole staff, memuat katalog DB) + halaman;
                         /staff/profile nyata
  components/
    app-shell.tsx        Sidebar + header + notifikasi + menu user (logout asli)
    product-thumb.tsx    Thumbnail foto produk (fallback emoji + gradien)
    auth/login-form.tsx
    admin/user-manager.tsx
    admin/product-manager.tsx   CRUD produk, foto, kategori
    admin/inventory-manager.tsx Stock In/Out/Adjustment + riwayat + alert
    staff/               cart-provider, cart-sheet, catalog, requests-list
    admin/admin-dashboard.tsx
    finance/finance-dashboard.tsx
    preview/page-placeholder.tsx
    ui/                  Komponen shadcn/ui
  lib/
    auth/
      password.ts        Hash & verifikasi scrypt (crypto bawaan Node)
      session.ts         createSession, getCurrentUser, deleteCurrentSession
      dal.ts             requireUser, requireRole
      actions.ts         loginAction, logoutAction
      audit.ts           recordAuditLog
      rate-limit.ts      Rate limit login di memori
      roles.ts           ROLE_HOME, ROLE_LABEL, ROLE_OPTIONS, getInitials
      constants.ts       Nama cookie & TTL sesi
    products/
      actions.ts         Server action produk & kategori + Zod + audit
      queries.ts         Katalog staff, produk/kategori/property admin
      types.ts           Tipe, satuan produk, preset gradien kategori
    inventory/
      actions.ts         Server action Stock In/Out/Adjustment (transaksi)
      queries.ts         Ringkasan persediaan, produk, riwayat mutasi
      types.ts           Tipe persediaan
      style.ts           Warna badge tipe pergerakan
    users/
      actions.ts         Server action CRUD pengguna + Zod + audit
      queries.ts         Query daftar pengguna & property (khusus Admin)
    types.ts             Tipe domain
    format.ts            Format Rupiah, tanggal, nomor SR
    mock-data.ts         Data contoh operasional + akun demo
    staff-store.ts       Store keranjang & SR demo (localStorage)
    status.ts            Kelas warna badge status
```

## Environment

Salin `.env.example` ke `.env.local` lalu isi:

- `DATABASE_URL` — connection string Neon PostgreSQL (contoh: `postgresql://user:pass@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).
- `AUTH_SECRET` — minimal 32 karakter acak (disarankan 64 hex char).
  Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- `NEXT_PUBLIC_APP_URL` — URL aplikasi (default `http://localhost:3000`).

Catatan: `pg` menampilkan peringatan SSL saat `sslmode=require` di connection string (diperlakukan sebagai `verify-full`). Koneksi tetap aman; peringatan bisa dihilangkan dengan menambahkan `uselibpqcompat=true` di connection string.

## Script

```bash
npm run dev          # development server (Turbopack)
npm run build        # production build
npm run start        # jalankan hasil build
npm run lint         # ESLint
npm run db:generate  # generate SQL migrasi dari src/db/schema.ts
npm run db:migrate   # terapkan migrasi ke Neon
npm run db:seed      # truncate + isi ulang data awal & akun demo
npm run db:studio    # buka Drizzle Studio
```

> `db:seed` menolak berjalan bila `NODE_ENV=production` kecuali `SEED_FORCE=1`. Seed mengosongkan semua tabel lalu mengisi ulang data contoh.

## Rencana Berikutnya

1. ~~**Fase 1 — Fondasi**: skema Drizzle + migrasi ke Neon, autentikasi asli, role-based access di server, manajemen pengguna.~~ ✅
2. ~~**Fase 2 — Produk & Persediaan**: CRUD produk, upload foto, Stock In/Out/Adjustment, Stock Movement, alert minimum stok.~~ ✅
3. ~~**Fase 3 — Store Request**: persetujuan/penolakan/pembatalan SR dengan transaksi stok dan audit trail.~~ ✅
4. **Fase 4 — Peminjaman antar-property**: peminjaman, pengembalian, verifikasi, sisa kewajiban.
5. **Fase 5 — Laporan & Export**: 10 laporan dengan filter, export XLSX/PDF.
6. **Fase 6 — Hardening & PWA**: audit trail lengkap, offline/PWA, deployment.
