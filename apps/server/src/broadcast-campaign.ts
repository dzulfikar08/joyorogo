import type { Campaign } from "./broadcast-render";

/**
 * From address of announcement mail. The root joyorogo.com is the owner's
 * personal-looking address; `replyTo` is only set when From is a sending
 * subdomain whose inbox does not exist.
 */
export const BROADCAST_SENDER: { email: string; name: string; replyTo?: string } = {
  email: "dzulfikar@joyorogo.com",
  name: "Dzulfikar",
};

/** JoyoRogo on Google Play, `referrer` campaign token per docs/utm.md. */
const JOYOROGO_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.joyodigitama.joyorogo&referrer=utm_source%3Demail%26utm_medium%3Dbroadcast%26utm_campaign%3D2026-10-broadcast";
/** JoyoRogo on the App Store, `ct` campaign token per docs/utm.md. */
const JOYOROGO_APP_STORE_URL = "https://apps.apple.com/id/app/id6823222101?ct=email-2026-10-broadcast";

/** October 2026 announcement to every user (sent); kept for reference and its test. */
export const KOREKSI_SUARA_CAMPAIGN: Campaign = {
  id: "2026-10-koreksi-suara",
  subject: "Sekarang bisa koreksi hasil scan pakai suara, dan JoyoRogo sudah di Google Play",
  body: `Halo {nama},

Ada beberapa kabar dari JoyoRogo dan JoyoFit:

**1. Hasil scan salah? Tinggal bilang.**
Sekarang kamu bisa koreksi hasil foto makanan dengan mengetik atau bicara, misalnya "itu rolade bukan perkedel" atau "nasinya setengah aja". Hanya bagian yang kamu sebut yang berubah, kalorinya dihitung ulang, dan tidak mengurangi jatah scan. Hasil scan juga sekarang muncul bertahap, jadi lebih cepat terlihat.

**2. JoyoRogo sudah di App Store dan Google Play, JoyoFit masih beta**
- JoyoRogo iPhone (App Store): ${JOYOROGO_APP_STORE_URL}
- JoyoRogo Android (Google Play): ${JOYOROGO_PLAY_URL}
- JoyoFit iPhone (beta TestFlight, untuk jam Huawei): https://testflight.apple.com/join/GXzrQ8GJ

**3. Strava: slot penuh, daftar antre**
Sinkron Strava gratis, tapi slot dari Strava untuk aplikasi baru (10 orang) sudah terisi semua. Kami sudah mengajukan penambahan kuota. Daftar di https://fit.joyorogo.com/strava, nanti kami kabari.

Terima kasih sudah pakai JoyoRogo. Balas email ini kalau ada masukan, saya baca sendiri.

Salam,
Dzulfikar, JoyoRogo`,
};

/** JoyoArto landing, tagged per docs/utm.md (email, broadcast, month + topic). */
export const JOYOARTO_EMAIL_URL =
  "https://arto.joyorogo.com/?utm_source=email&utm_medium=broadcast&utm_campaign=2026-12-joyoarto";

/**
 * December 2026: Joyo Pro members learn that their subscription also covers JoyoArto. Pro-only audience. Claims come
 * from JoyoArto's README and its landing copy (apps/web/src/lib/seo.ts in the joyoarto repo); do not add others.
 */
export const JOYOARTO_CAMPAIGN: Campaign = {
  id: "2026-12-joyoarto",
  audience: "pro",
  subject: "Joyo Pro-mu juga berlaku di JoyoArto",
  body: `Halo {nama},

Terima kasih sudah berlangganan Joyo Pro. Ada satu hal yang mungkin belum kamu tahu: Joyo Pro-mu juga berlaku di **JoyoArto**, aplikasi catatan keuangan pribadi dan keluarga dari kami. Tidak ada biaya tambahan. Cukup masuk pakai akun Google yang sama dengan JoyoRogo, Pro-mu langsung terbaca.

Beberapa hal yang bisa kamu lakukan di JoyoArto:

- **Baca e-statement Bank Jago dan GoPay tanpa login bank.** Unduh PDF-nya dari aplikasi bank, lalu unggah. Saldonya dicek sampai cocok, dan kalau e-statement GoPay ikut diunggah, pembayaran "Gopay - Generic" di Jago kelihatan merchant aslinya. Dengan Joyo Pro, import-nya tanpa batas.
- **Cek dulu sebelum ambil cicilan mobil.** Masukkan harga, DP, tenor dan bunga dari dealer. JoyoArto menghitungnya dari pemasukan dan pengeluaranmu sendiri, termasuk apakah dana darurat tetap aman dan cicilannya masih wajar dibanding pemasukan.
- **Catat pengeluaran yang diganti kantor.** Tandai transaksinya "Diganti kantor", lalu buat laporan klaim PDF lengkap dengan foto struknya.

Ada juga Joyo AI untuk tanya soal pengeluaranmu.

Coba di sini: ${JOYOARTO_EMAIL_URL}

JoyoArto masih baru, jadi masukanmu sangat berarti. Balas email ini kalau ada yang kurang atau membingungkan, saya baca sendiri.

Salam,
Dzulfikar, JoyoRogo`,
};

/** The announcement the admin console opens with (editable there before a test or the full send). */
export const DEFAULT_CAMPAIGN: Campaign = JOYOARTO_CAMPAIGN;
