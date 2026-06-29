import { createHmac } from "node:crypto";
import { expect, test } from "bun:test";
import { parseWebhook, verifyWebhookSignature } from "./webhook";

const secret = "casaku_sec_test";
const body = JSON.stringify({ transactionId: "txn_1", amount: 10024, appName: "DANA", status: "paid" });
const sign = (b: string, s: string) => createHmac("sha256", s).update(b).digest("hex");

test("accepts a valid signature", () => {
  expect(verifyWebhookSignature(body, sign(body, secret), secret)).toBe(true);
});

test("rejects tampered body, wrong secret, missing sig", () => {
  expect(verifyWebhookSignature(body + " ", sign(body, secret), secret)).toBe(false);
  expect(verifyWebhookSignature(body, sign(body, "other"), secret)).toBe(false);
  expect(verifyWebhookSignature(body, undefined, secret)).toBe(false);
  expect(verifyWebhookSignature(body, "zzzz", secret)).toBe(false); // non-hex
});

test("parseWebhook verifies + decodes", () => {
  expect(parseWebhook(body, sign(body, secret), secret).appName).toBe("DANA");
  expect(() => parseWebhook(body, "bad", secret)).toThrow();
});
