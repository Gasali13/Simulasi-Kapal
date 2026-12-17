# KM Arunika

Setiap sesi dimulai di tengah badai pukul 06.00 WITA. Waktu dan cuaca berjalan otomatis tanpa koneksi internet. Tidak ada skor atau tujuan akhir.

Satu jam dalam game berlangsung 30 detik. Setiap 60 detik simulasi, cuaca beralih bertahap dari badai ke hujan, mendung, lalu cerah dan kembali melalui urutan sebaliknya. Tekan **T** atau ketuk ikon matahari untuk memilih jam atau cuaca secara manual. Keduanya bisa diatur terpisah. Tekan **Otomatis** di bagian yang sesuai untuk melanjutkan dari kondisi saat ini. Membuka ulang game mengaktifkan kembali kedua mode otomatis.

## Membuka game

- Klik ganda **Arunika.html** untuk membuka versi mandiri. Hanya berkas ini yang perlu disalin ke perangkat lain. Buka dengan browser yang mendukung WebGL 2 dan menjalankan JavaScript dari berkas lokal. Beberapa aplikasi pratinjau berkas HP tidak menjalankan JavaScript.
- **index.html** juga bisa diklik ganda di folder proyek selama style.css dan offline.js ada di sebelahnya.
- Untuk pratinjau pengembangan, jalankan `node server.mjs` dari folder proyek lalu kunjungi http://127.0.0.1:5174/ di komputer yang sama. Server hanya mendengarkan koneksi lokal. Tidak perlu npm atau CDN.

## Mengemudi

Tombol **?** atau H membuka panduan dan menjeda simulasi. Klik pemandangan atau tekan M untuk suara. Ada kilatan petir dan gerakan kamera saat kapal oleng.

| Masukan | Fungsi |
|---|---|
| W / S | Tambah atau kurangi gas, hingga maju atau mundur. Posisi gas dipertahankan. |
| Spasi | Netralkan gas. Kapal masih bergerak karena momentum. |
| A / D | Kemudi kiri atau kanan. Kemudi paling efektif saat bergerak. |
| Seret / klik dua kali | Menoleh / kembali lurus |
| C | Beralih antara kursi kemudi dan kamera luar |
| V atau 1 sampai 4 | Buka atau tutup CCTV, atau pilih depan, belakang, kiri, kanan. Monitor di kabin juga bisa diklik. |
| M | Aktifkan atau matikan suara |

Di HP gunakan layar mendatar. Geser kontrol kiri untuk berbelok dan tuas kanan untuk mengatur gas. Geser pemandangan untuk menoleh. Ketuk tombol kamera atau CCTV di kanan atas.

## Gamepad

Tekan salah satu tombol gamepad, lalu lepas stik dan pemicu agar netral. Gunakan gamepad yang dikenali browser dengan pemetaan standar. Nama tombol mengikuti tata letak Xbox.

- Stik kiri horizontal untuk kemudi. Stik kanan untuk menoleh, tekan stik kanan untuk kembali lurus.
- Tahan RT untuk maju atau LT untuk mundur. Keduanya analog dan gas kembali netral saat pemicu dilepas.
- A mengganti kamera. B membuka atau menutup CCTV. X dan Y memilih CCTV sebelumnya dan berikutnya. D-pad memilih arah langsung.
- Saat sambungan atau fokus terputus, gas dari gamepad kembali netral. Lepas stik dan pemicu sebelum melanjutkan.

## Pengembangan

Jalankan `node test.mjs` untuk memeriksa respons ombak depan dan samping, kapal terbalik dan tegak kembali, momentum, serta stabilitas. Jalankan `node build.mjs` setelah mengubah sumber untuk membuat ulang offline.js dan Arunika.html. Three.js r170 disimpan di vendor bersama lisensi MIT.

Simulasi menggunakan sepuluh titik apung dengan langkah fisika 1/120 detik, hambatan, gravitasi dan permukaan gelombang prosedural. Putaran saat terbalik dibantu agar kapal kembali tegak. Radar hanya visual. Model ini untuk permainan dan belum dikalibrasi terhadap kapal nyata.
## Pengukuran ombak

Jalankan `node ukur.mjs` untuk mengukur permukaan laut selama 600 detik, 60 sampel per detik. Satu siklus dihitung dari saat air melintasi ketinggian nol ke atas hingga lintasan naik berikutnya. Tinggi per siklus adalah selisih permukaan tertinggi dan terendah. Sampel kedua mengikuti lintasan lurus 5 m/s melawan arah utama ombak. Hasil ini mengukur air, bukan gerakan kursi kemudi.

| Ukuran | Sebelumnya | Sesudah |
|---|---:|---:|
| Panjang tiga gelombang utama | 66 / 42 / 31 m | 116 / 78 / 54 m |
| Periode komponen utama | 6,50 dtk | 8,62 dtk |
| Rata-rata periode di titik tetap | 6,04 dtk | 7,62 dtk |
| Rata-rata periode saat maju | 3,75 dtk | 4,75 dtk |
| Rata-rata tinggi saat maju | 6,93 m | 4,93 m |
| Tinggi maksimum saat maju | 16,80 m | 10,44 m |

Komponen riak pendek tetap ada. Penjumlahan tiga alun panjang memakai pembatas puncak halus yang sama di physics.mjs dan world.js. Buih muncul sesuai kemiringan, bentuk puncak, dan interaksi lambung. Pecahan ombak dan percikan adalah efek visual tanpa simulasi fluida volumetrik.

## Jejak kapal

Tekan **C** untuk melihat kapal dari luar atau **2** untuk melihat buritan lewat CCTV. Coba berbelok saat melaju, lalu tekan **Spasi** untuk menetralkan gas. Jejak tetap mengikuti lintasan sebelumnya dan berangsur hilang. Contoh rekaman ada di [jejak-arunika.webm](pratinjau/jejak-arunika.webm).

`wake.js` menyimpan hingga 12 detik riwayat kontak kapal dengan air di sekitar kapal. Gelombang yang merambat ke samping, buih permukaan, dan gelembung baling-baling memudar dengan laju berbeda. Pengaturan **Deformasi Buih** mengatur perubahan tinggi permukaan dan detail riak. Buih permukaan tetap terlihat ketika deformasi dimatikan. Simulasi ini memakai pendekatan visual dan tidak mengubah gaya apung kapal.

Tekan 1 atau 2 untuk melihat percikan dan riak di dek depan atau belakang. Efek benturan dek mengikuti geometri kapal dan dijadwalkan terpisah dari guratan hujan di udara. Pembiasan kaca dengan salinan layar hanya aktif di komputer.

