/// <reference types="bun" />
/**
 * Smoke test REAL — kamu bayar/TF beneran, SDK deteksi lunas.
 *
 * Jalankan:  bun run e2e/smoke.ts [amount]
 *   amount opsional (default 1000).
 *
 * Butuh di .env:
 *   CASAKU_LICENSE_KEY=...   license key dashboard
 *   CASAKU_QR_ID=...         ID QRIS merchant (UUID)
 *
 * Alur: getProfile → generate QRIS DANA → tampilkan QR → tunggu lunas (5 menit).
 * Scan QR-nya pakai DANA, TF nominal PERSIS yang ditampilkan (termasuk kode unik).
 */
import qrcode from "qrcode-terminal";
import { Casaku, CasakuError } from "../src";

const licenseKey = process.env.CASAKU_LICENSE_KEY;
const qrId = process.env.CASAKU_QR_ID;
if (!licenseKey || !qrId) {
  console.error("Set CASAKU_LICENSE_KEY & CASAKU_QR_ID di .env dulu.");
  process.exit(1);
}

const amount = Number(process.argv[2] ?? 1000);
const casaku = new Casaku({ licenseKey, qrId });

// 1. Endpoint baru — getProfile
const me = await casaku.getProfile();
console.log(`Toko: ${me.data.storeName} | VIP: ${me.data.vipstatus} | kuota: ${me.data.maxgenerateqris}`);

// 2. Generate QRIS DANA, expired 5 menit
const trx = await casaku.generateQRDana(amount, { expiredInMinutes: 5 });
const { transactionId, totalAmount, qr_string } = trx.data;
console.log(`\nTrx: ${transactionId}`);
console.log(`BAYAR TEPAT: Rp${totalAmount}  (base ${amount} + kode unik)\n`);
qrcode.generate(qr_string!, { small: true }); // QR langsung di terminal — scan pakai DANA
console.log(`(QR image PNG: ${casaku.getQRImageURL({ data: qr_string!, size: "500x500" })})`);
console.log(`\nScan QR di atas / TF Rp${totalAmount} sekarang. Nunggu lunas...`);
console.log(`(Ctrl+C buat batalin transaksi)\n`);

// Ctrl+C → cancel transaksi pending biar ga nyangkut
process.on("SIGINT", async () => {
  console.log("\nMembatalkan...");
  await casaku.cancelPayment(transactionId).catch(() => {});
  process.exit(0);
});

// 3. Tunggu lunas — polling tiap 3 detik, timeout 5 menit
try {
  const res = await casaku.waitForPayment(transactionId, {
    interval: 1500,
    timeout: 5 * 60_000,
    onStatusChange: (s) => console.log(`  status → ${s}`),
    onError: (e, fatal) => console.warn(`  poll error${fatal ? " (FATAL)" : ""}: ${e.message}`),
  });
  console.log(`\n✅ LUNAS — Rp${res.data.amount}`);
} catch (err) {
  const why = err instanceof CasakuError ? `${err.message} (${err.status})` : String(err);
  console.error(`\n❌ Gagal: ${why}`);
  process.exit(1);
}
