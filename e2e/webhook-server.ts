/// <reference types="bun" />
/**
 * Server webhook lokal buat test — verify signature Casaku pakai SDK.
 *
 * Jalankan:  bun run e2e/webhook-server.ts
 * Set di .env:  CASAKU_WEBHOOK_SECRET=casaku_sec_...
 *
 * Lalu expose ke internet (ngrok):
 *   ngrok http 8080
 * Salin URL https://xxxx.ngrok.app → Dashboard Casaku → Webhook URL + path /webhook
 * Tekan "Test Webhook" di dashboard, atau bayar transaksi beneran.
 */
import { createServer } from "node:http";
import { parseWebhook } from "../src";

const secret = process.env.CASAKU_WEBHOOK_SECRET;
if (!secret) {
  console.error("Set CASAKU_WEBHOOK_SECRET di .env dulu.");
  process.exit(1);
}
const PORT = Number(process.env.PORT ?? 8080);

createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/webhook") {
    res.writeHead(404).end();
    return;
  }

  // Kumpulin RAW body — jangan JSON.parse dulu, signature dihitung dari byte mentah
  const chunks: Buffer[] = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const rawBody = Buffer.concat(chunks);
    try {
      const event = parseWebhook(rawBody, req.headers["x-casaku-signature"] as string, secret);
      console.log(`✅ valid | ${event.status} | ${event.transactionId} | Rp${event.amount} | ${event.appName}`);
      res.writeHead(200, { "content-type": "application/json" }).end(`{"success":true}`);
    } catch (err) {
      console.warn(`❌ ditolak: ${err instanceof Error ? err.message : String(err)}`);
      res.writeHead(401, { "content-type": "application/json" }).end(`{"error":"invalid signature"}`);
    }
  });
}).listen(PORT, () => console.log(`Webhook listening :${PORT}/webhook — tunggu callback...`));
