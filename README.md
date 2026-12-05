# DOXTRA PDF — Cloudflare Workers v1.2.0

Paket ini memindahkan pemrosesan PDF dari Express/Multer ke Cloudflare Workers. Tampilan merah-putih dan JavaScript antarmuka dipertahankan.

## Isi
- `src/index.js`: backend Cloudflare Worker
- `public/`: website DOXTRA PDF
- `wrangler.toml`: konfigurasi Worker dan static assets
- `package.json`: dependensi dan perintah deploy

## Deploy melalui GitHub (disarankan)
1. Upload isi folder proyek ini ke repository GitHub, menggantikan file lama. Pastikan `src/index.js` dan `wrangler.toml` ada di root/struktur yang benar.
2. Di Cloudflare Dashboard, buka Workers & Pages lalu buat Worker/aktifkan deployment dari GitHub (Builds / Connect to Git).
3. Build command: `npm install`
4. Deploy command: `npx wrangler deploy`
5. Pastikan Root directory adalah `/` (root repository).
6. Setelah deploy selesai, buka alamat `*.workers.dev` dan uji fitur.

## Deploy dari komputer dengan Wrangler
Persyaratan: Node.js 18+.
```bash
npm install
npx wrangler login
npm run deploy
```

## Catatan penting untuk Android
Cloudflare Dashboard pada ponsel dapat memiliki tampilan berbeda. Bila pilihan koneksi GitHub tidak muncul, gunakan tampilan Desktop site di Chrome atau lakukan deploy dari komputer.

## API
`/api/health` dan endpoint POST `/api/merge`, `/api/split`, `/api/extract`, `/api/rotate`, `/api/delete-pages`, `/api/reorder`, `/api/watermark`, `/api/page-numbers`, `/api/images-to-pdf`, `/api/optimize`.

## Batasan
- Batas aplikasi: 50 MB per file, maksimal 20 file per permintaan; split maksimal 100 halaman.
- Batas request/CPU/memori Cloudflare dapat berbeda menurut paket dan dapat membatasi file besar atau PDF kompleks. Uji dengan dokumen kecil dahulu.
- PDF yang terenkripsi/password tidak didukung.
- Fitur optimasi menyimpan ulang PDF dengan object streams; tidak menjamin ukuran lebih kecil.
- File diproses di memori Worker; tidak ada database atau login.
- Sebelum penggunaan publik, uji semua endpoint dan tambahkan mitigasi penyalahgunaan sesuai kebutuhan.

## Penting
Ini paket source code yang perlu di-deploy sebagai Worker baru atau menggantikan Worker yang ada. Upload ke GitHub saja tidak otomatis memperbarui Worker yang sedang aktif kecuali repository sudah dihubungkan ke deployment Cloudflare.
