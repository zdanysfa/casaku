import { createHmac, timingSafeEqual } from "node:crypto";
import type { WebhookPayload } from "./types";

/**
 * Verify signature webhook Casaku (HMAC-SHA256, constant-time).
 *
 * @param rawBody  Raw request body persis seperti diterima (string/Buffer) — JANGAN re-serialize JSON.
 * @param signature  Nilai header `x-casaku-signature` (hex).
 * @param secret  Webhook secret dari dashboard (prefix `casaku_sec_`).
 */
export function verifyWebhookSignature(
  rawBody: string | Buffer,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature || !secret) return false;

  const computed = createHmac("sha256", secret).update(rawBody).digest("hex");

  let a: Buffer, b: Buffer;
  try {
    a = Buffer.from(signature, "hex");
    b = Buffer.from(computed, "hex");
  } catch {
    return false;
  }
  // timingSafeEqual lempar bila panjang beda — cek dulu agar tetap constant-time pada path valid.
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Verify lalu parse payload webhook. Throw bila signature invalid.
 * Field string yang URL-encoded (mis. appName) otomatis di-decode.
 */
export function parseWebhook(
  rawBody: string | Buffer,
  signature: string | undefined,
  secret: string,
): WebhookPayload {
  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    throw new Error("Invalid Casaku webhook signature.");
  }
  const data = JSON.parse(rawBody.toString()) as WebhookPayload;
  const decode = (v: string) => {
    try {
      return decodeURIComponent(v);
    } catch {
      return v; // bukan string ter-encode valid → biarkan apa adanya
    }
  };
  return {
    ...data,
    transactionId: decode(data.transactionId),
    packageName: decode(data.packageName),
    appName: decode(data.appName),
    paidAt: decode(data.paidAt),
  };
}
