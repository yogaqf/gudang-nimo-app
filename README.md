# Gudang Nimo — Warehouse & Store Request

Aplikasi web multi-property untuk manajemen gudang, Store Request (SR), persetujuan Finance, dan peminjaman barang antar-property.

Stack: **Next.js 16 (App Router, Turbopack, Cache Components) · TypeScript · Tailwind CSS v4 · shadcn/ui (new-york) · lucide-react · sonner · Drizzle ORM · Neon PostgreSQL (`pg`) · Zod · SheetJS (`xlsx`) · jsPDF + jsPDF-AutoTable**.

> **Status saat ini: seluruh fase selesai — Fase 1 (Fondasi), Fase 2 (Produk & Persediaan), Fase 3 (Store Request), Fase 4 (Peminjaman Antar-Property), Fase 5 (Laporan & Export), dan Fase 6 (Hardening & PWA).**
> Autentikasi, manajemen pengguna, katalog produk & persediaan, alur Store Request lengkap (pengajuan Staff → approval/reject/cancel Finance → pemrosesan/penyelesaian Admin), alur Peminjaman antar-property lengkap (pengajuan Admin → approval/reject Finance → pengeluaran barang Admin → pencatatan pengembalian Admin → verifikasi Finance hingga lunas), mutasi stok otomatis, notifikasi dalam aplikasi, 10 laporan operasional & keuangan dengan filter dinamis dan export Excel (XLSX)/PDF, **Audit Trail lengkap dengan filter pengguna/property/jenis tindakan/aksi/periode**, dukungan **PWA & halaman offline**, serta hardening deployment (security headers, halaman error, health check) sudah tersimpan di Neon PostgreSQL.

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
- **Peminjaman Antar-Property** (`/admin/borrowing`, `/finance/borrowing`)
  - **Admin/Storekeeper** membuat transaksi peminjaman dengan nomor unik `BRW-YYYYMMDD-NNN`, memilih property pemberi & property peminjam, lalu menambahkan satu atau lebih barang beserta jumlahnya. Validasi server memastikan property berbeda, produk aktif milik property pemberi, dan jumlah tidak melebihi stok.
  - **Finance** meninjau antrean peminjaman: setujui atau tolak dengan alasan. Penolakan tercatat dan ditampilkan ke Admin/Storekeeper.
  - **Pengeluaran barang** setelah disetujui Finance: Admin/Storekeeper memproses pengeluaran, stok property pemberi berkurang dalam transaksi database dengan row lock, dan setiap item tercatat sebagai mutasi `Transfer`. Status berubah menjadi `Outstanding`.
  - **Pengembalian bertahap**: Admin/Storekeeper mencatat jumlah barang yang diterima kembali dari property peminjam; stok property pemberi bertambah dan tercatat sebagai mutasi `Return`. Status menjadi `Pending Return Verification`.
  - **Verifikasi Finance**: Finance memverifikasi jumlah pengembalian (bisa bertahap). Bila seluruh kewajiban sudah terverifikasi, status menjadi `Settled` (lunas); bila baru sebagian, `Partially Returned`.
  - **Sisa kewajiban & utang antar-property**: ringkasan per pasangan property pemberi → peminjam (transaksi aktif, sisa unit, nilai kewajiban belum lunas) tampil di halaman peminjaman dan dashboard Admin/Finance. Filter status, filter property, pencarian, dan dialog detail transaksi tersedia di kedua halaman.
  - Seluruh aksi tercatat di `audit_logs` dan menghasilkan notifikasi dalam aplikasi untuk Finance/Admin terkait (jenis `borrow` dan `return`).
- **Laporan & Export** (`/admin/reports`, `/finance/reports`)
  - **Sepuluh laporan** dalam tiga kategori, seluruhnya dihitung langsung dari database dan dapat difilter:
    - *Persediaan*: **Stok Tersedia** (posisi stok per produk aktif + ringkasan per property), **Nilai Persediaan** (nilai modal & nilai jual per property), **Stock In**, **Stock Out** (Stock Out, SR Approval, Transfer), **Stock Adjustment**.
    - *Store Request*: **Riwayat SR** per departemen beserta total nilai + rekap per departemen, **Produk Paling Banyak Diminta** (top 25, tanpa Draft/Rejected/Cancelled), **Ringkasan Pemakaian Bulanan**.
    - *Peminjaman*: **Peminjaman & Pengembalian** (progres pengembalian/verifikasi, sisa kewajiban + detail per barang), **Utang Antar-Property** (sisa kewajiban per pasangan property pemberi → peminjam + rincian transaksi aktif).
  - Filter dinamis sesuai jenis laporan: property, kategori, departemen, status/jenis mutasi, serta rentang tanggal (dari–sampai) dengan preset cepat Bulan ini / 30 hari terakhir / Semua waktu. Filter tersimpan di URL sehingga tampilan dapat dibagikan/di-refresh, dan nilai filter yang tidak valid diabaikan dengan aman.
  - Kartu KPI per laporan, tabel utama dengan baris total, tabel pendukung (rekap/detail), serta catatan definisi perhitungan.
  - **Export Excel (XLSX)** dan **Export PDF** (A4 landscape): header laporan (judul, periode, filter, waktu dibuat), ringkasan KPI, tabel utama, baris total, dan tabel pendukung pada sheet/halaman terpisah. File diunduh dengan nama `Laporan-<judul>_<tanggal>.xlsx|pdf`; pustaka export dimuat dinamis di browser.
  - Akses laporan dibatasi di server untuk role Admin/Storekeeper dan Finance.
- **Audit Trail** (`/admin/audit-trail`, `/finance/audit-trail`)
  - Seluruh aktivitas penting tercatat di tabel `audit_logs` lengkap dengan pengguna, role, kode aksi, entitas & ID, property, deskripsi, metadata JSON, dan waktu: autentikasi (login/logout/gagal/diblokir), manajemen pengguna, produk & kategori, Stock In/Out/Adjustment, Store Request (ajukan/setujui/tolak/batalkan/proses/selesai), peminjaman (ajukan/setujui/tolak/keluarkan/catat kembali/verifikasi), pembelian, property, dan supplier.
  - Kolom `audit_logs.property_id` (FK ke `properties`, `ON DELETE SET NULL`) memungkinkan filter per property; entitas global (supplier/kategori) bernilai kosong dan log peminjaman memakai property pemberi. Migrasi `0007` mengisi ulang `property_id` dari metadata log lama.
  - Halaman Audit Trail dengan ringkasan 4 KPI (total aktivitas, aktivitas hari ini, login gagal/diblokir, pengguna unik), daftar berhalaman (25 baris/halaman; kartu di mobile, tabel di desktop), dan dialog detail berisi metadata JSON. Filter lanjutan dapat dilipat di mobile.
  - Filter berbasis URL (`q`, `user`, `property`, `category`, `action`, `from`, `to`, `page`): pencarian kata kunci (deskripsi/pengguna/aksi/ID entitas), pengguna, property, jenis tindakan (10 kategori), aksi spesifik yang mengikuti kategori, rentang tanggal, serta preset cepat Hari ini / 7 hari / 30 hari / Semua waktu. Nilai filter tidak valid diabaikan dengan aman.
  - Akses dibatasi di server untuk role Admin/Storekeeper dan Finance; tombol menuju Audit Trail tersedia di dashboard keduanya.
- **PWA & Dukungan Offline**
  - `src/app/manifest.ts` (nama, ikon 192/512/maskable, tema, mode `standalone`) dan ikon PNG di `public/icons/` (192, 512, maskable 512, apple-touch-icon 180).
  - Service worker `public/sw.js` (terdaftar otomatis hanya di production): navigasi memakai strategi **network-first** dan menampilkan halaman statis `/offline` bila jaringan gagal; aset publik (`/_next/static`, `/icons/`, manifest, favicon) memakai **cache-first**; **HTML, RSC payload, Server Action, dan `/api/` tidak pernah di-cache** agar data per pengguna/role tidak bocor lewat cache.
  - Indikator offline global (banner di atas halaman) dan toast saat koneksi kembali; halaman `/offline` memiliki tombol "Coba lagi" yang memuat ulang saat perangkat kembali online.
- **Aplikasi Android (APK TWA)**
  - Dibangun dengan Bubblewrap sebagai Trusted Web Activity dari proyek `../gudang-nimo-twa` (di luar repo ini): package `com.gudangnimo.app`, nama "Gudang Nimo", versi `1.0.0` (versionCode 1), `minSdk 24`, `targetSdk 36`; APK & AAB dihasilkan di folder tersebut.
  - APK siap pasang tersedia di `public/downloads/gudang-nimo-1.0.0.apk` dan dapat diunduh dari `/downloads/gudang-nimo-1.0.0.apk` untuk dipasang di Android (izinkan "Instal aplikasi dari sumber tidak dikenal").
  - Verifikasi domain agar tampil full-screen tanpa address bar: `public/.well-known/assetlinks.json` berisi package name + SHA-256 fingerprint keystore penandatangan (`../gudang-nimo-twa/android.keystore`, alias `android`). Jika keystore diganti, perbarui fingerprint lalu rilis ulang APK.
  - Untuk merilis versi baru: naikkan `appVersionCode`/`appVersionName` di `twa-manifest.json`, jalankan `bubblewrap build --skipPwaValidation` di folder `gudang-nimo-twa`, lalu salin `app-release-signed.apk` ke `public/downloads/`.
- **Hardening & Deployment**
  - `next.config.ts`: `poweredByHeader: false`, header keamanan global (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, CSP `frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, serta HSTS di production) dan header khusus `/sw.js` (`Cache-Control: no-cache, no-store, must-revalidate`, `Service-Worker-Allowed: /`).
  - Halaman `/offline`, `not-found.tsx` (404), `error.tsx` (error boundary per halaman dengan tombol coba lagi), dan `global-error.tsx` (fallback mandiri).
  - Health check `GET /api/health` memeriksa koneksi database (`SELECT 1`) dan mengembalikan JSON `200 {"status":"ok","database":"connected"}` atau `503` tanpa membocorkan detail error.
  - Migrasi `0007` menambah kolom & indeks `audit_logs.property_id`, dan seed (`npm run db:seed`) kini mengisi riwayat audit historis dari SR, peminjaman, mutasi stok, perubahan produk/property, serta aktivitas login.
- **Katalog Staff dari database** (`/staff`)
  - Layout staff memuat produk aktif milik property staff yang login beserta kategorinya dari database, menampilkan foto produk (fallback emoji + gradien) serta stok terkini (termasuk badge stok menipis/habis).
  - Keranjang, validasi batas stok, dan pengajuan SR lokal tetap memakai data produk asli dari database. Riwayat SR (termasuk SR contoh) masih disimpan di browser sampai Fase 3.
- **UI sebelumnya tetap berfungsi**
  - **Login** (`/login`) — kartu akun demo untuk mengisi otomatis + form manual, tampil/sembunyikan password; pengguna yang sudah login langsung diarahkan ke halaman role-nya.
  - **Staff Departemen** — `/staff` (katalog database, keranjang, submit SR demo di browser), `/staff/requests`, `/staff/profile` (profil memakai data akun asli dari database, termasuk tombol keluar).
  - **Admin / Storekeeper** — `/admin` menampilkan ringkasan persediaan, antrean Store Request, dan peminjaman aktif dari database; `/admin/reports` menampilkan 10 laporan dengan filter dan export; `/admin/audit-trail` menampilkan jejak audit seluruh aktivitas.
  - **Finance** — `/finance` menampilkan antrean persetujuan SR, ringkasan property, utang antar-property dari peminjaman aktif, serta kartu gabungan peminjaman & pengembalian (tombol Setujui/Tolak/Verifikasi langsung di kartu); `/finance/reports` menampilkan 10 laporan keuangan & operasional dengan filter dan export; `/finance/audit-trail` menampilkan jejak audit seluruh property.
  - **Tampilan mobile** — ringkasan angka digabung dalam satu kartu (`StatSummary`), tabel lebar berubah menjadi daftar kartu di layar kecil, filter laporan memakai dropdown, dan tombol shortcut yang sudah ada di sidebar disembunyikan di mobile.
  - Tema terang/gelap, notifikasi (popover lonceng), dan banner status offline.

## Struktur Singkat

```
drizzle/
  0000_*.sql             Migrasi awal (12 tabel + enum)
  0001_*.sql             Tambah kolom products.cost_price (harga modal)
  0002_*.sql – 0005_*.sql Migrasi Store Request, pembelian, dan supplier
  0006_*.sql             Tambah kolom borrowings.dispatched_by_id & dispatched_at
  0007_*.sql             Tambah audit_logs.property_id + indeks + backfill dari metadata
public/
  sw.js                  Service worker (network-first navigasi, cache aset publik, tanpa cache HTML/RSC/API)
  icons/                 Ikon PWA (192, 512, maskable-512, apple-touch-icon)
  .well-known/assetlinks.json  Verifikasi domain TWA Android (package + fingerprint keystore)
  downloads/             APK Android siap pasang (gudang-nimo-1.0.0.apk)
src/
  proxy.ts               Redirect optimistis ke /login bila cookie sesi tidak ada
  db/
    schema.ts            Skema Drizzle: properties, categories, products,
                         users, sessions, store_requests, store_request_items,
                         stock_movements, borrowings, borrowing_items,
                         notifications, audit_logs (termasuk property_id)
    index.ts             Koneksi Pool + Drizzle (singleton)
    seed.ts              Truncate + seed data awal + riwayat audit historis
  app/
    layout.tsx           Root layout, font, metadata PWA, ThemeProvider, PwaProvider, Toaster
    manifest.ts          Web App Manifest (nama, ikon, tema, standalone)
    offline/page.tsx     Halaman cadangan saat offline + tombol coba lagi
    not-found.tsx        Halaman 404
    error.tsx            Error boundary halaman (client)
    global-error.tsx     Fallback error global mandiri
    api/health/route.ts  Health check database (GET /api/health)
    login/               Halaman login (+ redirect jika sudah login)
    admin/…              Layout (requireRole admin) + halaman;
                         /admin/users, /admin/products, /admin/inventory,
                         /admin/reports, /admin/audit-trail nyata
    finance/…            Layout (requireRole finance) + halaman;
                         /finance/reports, /finance/audit-trail nyata
    staff/…              Layout (requireRole staff, memuat katalog DB) + halaman;
                         /staff/profile nyata
  components/
    app-shell.tsx        Sidebar + header + notifikasi + menu user (logout asli)
    pwa/                 pwa-provider.tsx (registrasi SW + banner offline), offline-retry.tsx
    audit/audit-trail-manager.tsx  Filter, KPI, tabel, paginasi, dialog detail audit
    product-thumb.tsx    Thumbnail foto produk (fallback emoji + gradien)
    auth/login-form.tsx
    admin/user-manager.tsx
    admin/product-manager.tsx   CRUD produk, foto, kategori
    admin/inventory-manager.tsx Stock In/Out/Adjustment + riwayat + alert
    staff/               cart-provider, cart-sheet, catalog, requests-list
    borrowing/borrowing-manager.tsx  Peminjaman admin & finance
    reports/reports-manager.tsx      Daftar laporan, filter, tabel, KPI, export
    store-requests/store-request-manager.tsx  Persetujuan/pemrosesan SR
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
    borrowing/
      actions.ts         Server action peminjaman, pengeluaran, pengembalian, verifikasi (transaksi)
      queries.ts         Query peminjaman lintas property + data form
      types.ts           Tipe & konstanta status peminjaman
    reports/
      catalog.ts         Katalog 10 laporan, filter, opsi status
      queries.ts         Query & agregasi 10 laporan + opsi filter (server-only)
      export.ts          Export XLSX (SheetJS) & PDF (jsPDF + AutoTable)
      format.ts          Format sel/nama file/teks aman PDF
      types.ts           Tipe bersama laporan (server & client)
    audit/
      catalog.ts         Katalog kategori, kode aksi, label entitas
      queries.ts         Query audit trail + validasi filter + KPI + paginasi (server-only)
      types.ts           Tipe bersama audit trail (server & client)
    pwa/
      connectivity.ts    Helper online/offline untuk useSyncExternalStore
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

> `db:seed` menolak berjalan bila `NODE_ENV=production` kecuali `SEED_FORCE=1`. Seed mengosongkan semua tabel lalu mengisi ulang data contoh (termasuk riwayat audit) dan mereset semua sesi login.

## Deploy & Checklist Produksi

1. **Environment**: set `DATABASE_URL`, `AUTH_SECRET` (≥ 32 karakter acak), dan `NEXT_PUBLIC_APP_URL` (URL HTTPS produksi) di platform hosting.
2. **Migrasi**: jalankan `npm run db:migrate` ke database produksi. Untuk data demo, jalankan `npm run db:seed` satu kali (jangan dijalankan di atas data produksi nyata karena mengosongkan tabel).
3. **Build & jalankan**: `npm run build` lalu `npm run start` (atau deploy ke Vercel/Node server). Node.js 20+.
4. **HTTPS**: service worker, install PWA, cookie `Secure`, dan HSTS hanya aktif pada origin HTTPS.
5. **Verifikasi pasca-deploy**:
   - `GET /api/health` → `200 {"status":"ok","database":"connected"}`.
   - Respons halaman memuat header `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Content-Security-Policy: frame-ancestors 'none'; …`, HSTS, tanpa `X-Powered-By`.
   - `GET /manifest.webmanifest` valid dan ikon `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/icon-maskable-512.png` dapat diakses.
   - `GET /sw.js` memuat `Cache-Control: no-cache, no-store, must-revalidate`.
   - DevTools → Application → Service Workers terdaftar di production; coba mode offline untuk melihat halaman `/offline` dan banner offline.
   - `GET /.well-known/assetlinks.json` → `200` JSON valid (cek juga di Google Digital Asset Links API) dan `GET /downloads/gudang-nimo-1.0.0.apk` dapat diunduh; setelah pasang di Android, buka aplikasi dan pastikan tidak ada address bar (domain terverifikasi).
6. **Monitoring**: arahkan uptime probe ke `/api/health`; log server error dipantau (error boundary menampilkan kode referensi `digest`).
7. **Keystore Android**: simpan `../gudang-nimo-twa/android.keystore` beserta `keystore-password.txt` di tempat aman (jangan di-commit/dibagikan). Keystore yang hilang berarti APK update dengan package yang sama tidak bisa ditandatangani ulang.

## Rencana Berikutnya

1. ~~**Fase 1 — Fondasi**: skema Drizzle + migrasi ke Neon, autentikasi asli, role-based access di server, manajemen pengguna.~~ ✅
2. ~~**Fase 2 — Produk & Persediaan**: CRUD produk, upload foto, Stock In/Out/Adjustment, Stock Movement, alert minimum stok.~~ ✅
3. ~~**Fase 3 — Store Request**: persetujuan/penolakan/pembatalan SR dengan transaksi stok dan audit trail.~~ ✅
4. ~~**Fase 4 — Peminjaman antar-property**: peminjaman, pengembalian, verifikasi, sisa kewajiban.~~ ✅
5. ~~**Fase 5 — Laporan & Export**: 10 laporan dengan filter, export XLSX/PDF.~~ ✅
6. ~~**Fase 6 — Hardening & PWA**: audit trail lengkap, offline/PWA, deployment.~~ ✅
