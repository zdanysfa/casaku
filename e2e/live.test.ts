/**
 * E2E test — nembak API Casaku sungguhan. Butuh kredensial nyata.
 *
 * Jalankan:  bun run test:e2e
 * Set env (atau taruh di .env):
 *   CASAKU_LICENSE_KEY=...   license key dashboard
 *   CASAKU_QR_ID=...         ID QRIS merchant (UUID)
 *
 * Tanpa env → seluruh suite di-skip (aman buat CI).
 * Alur yang dites: generate → status pending → list → cancel → status cancel → hapus.
 * Status `paid` TIDAK dites (butuh pembayaran manusia nyata).
 */
import { describe, expect, test } from "bun:test";
import { Casaku } from "../src";

const licenseKey = process.env.CASAKU_LICENSE_KEY;
const qrId = process.env.CASAKU_QR_ID;
const suite = licenseKey && qrId ? describe : describe.skip;

suite("e2e: Casaku live API", () => {
  // Saat di-skip, body describe tetap dieval → pakai placeholder agar konstruktor tak throw.
  const casaku = new Casaku({ licenseKey: licenseKey ?? "skipped", qrId });
  let transactionId: string;

  test("generate QRIS dinamis (DANA)", async () => {
    const res = await casaku.generateQRDana(1000, { expiredInMinutes: 5 });
    expect(res.status).toBe(200);
    expect(res.data.qr_string).toBeTruthy();
    expect(res.data.totalAmount).toBeGreaterThanOrEqual(1000);
    transactionId = res.data.transactionId;
  });

  test("checkStatus → pending", async () => {
    const res = await casaku.checkStatus(transactionId);
    expect(res.data.status).toBe("pending");
  });

  test("listPayments memuat transaksi", async () => {
    const res = await casaku.listPayments({ limit: 50, sort: "newest" });
    expect(res.data.items.some((i) => i.transactionId === transactionId)).toBe(true);
  });

  test("cancelPayment → cancel", async () => {
    const res = await casaku.cancelPayment(transactionId);
    expect(res.data.status).toBe("cancel");
  });

  test("checkStatus setelah cancel → cancel", async () => {
    const res = await casaku.checkStatus(transactionId);
    expect(res.data.status).toBe("cancel");
  });

  test("cleanup: deletePayment", async () => {
    const res = await casaku.deletePayment({ transactionId });
    expect(res.status).toBe(200);
  });
});
