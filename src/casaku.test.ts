import { expect, test } from "bun:test";
import { Casaku } from "./casaku";
import type { FetchLike, GenerateQRISv2Params } from "./types";

// Mock fetch: tangkap body request, balikin envelope sukses.
function mockCasaku(qrId?: string) {
  let lastBody: GenerateQRISv2Params;
  const fetch: FetchLike = async (_url, init) => {
    lastBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ status: 200, data: { transactionId: "txn_1" } }));
  };
  return { casaku: new Casaku({ licenseKey: "k", qrId, fetch }), body: () => lastBody };
}

test("generateQRDana set packageIds + default qris/dynamic dari config.qrId", async () => {
  const { casaku, body } = mockCasaku("qr-123");
  await casaku.generateQRDana(10000);
  expect(body()).toMatchObject({
    qr_id: "qr-123",
    amount: 10000,
    packageIds: ["id.dana"],
    qrType: "dynamic",
    paymentMethod: "qris",
    useQris: true,
    useUniqueCode: true,
  });
});

test("opsi per-call override default", async () => {
  const { casaku, body } = mockCasaku("qr-123");
  await casaku.generateQRShopee(5000, { paymentMethod: "ewallet", useQris: false });
  expect(body()).toMatchObject({ packageIds: ["com.shopee.id"], paymentMethod: "ewallet", useQris: false });
});

test("throw bila qr_id tak ada di config maupun opsi", () => {
  const { casaku } = mockCasaku();
  expect(() => casaku.generateQRGopay(1000)).toThrow("qr_id");
});

// --- polling -----------------------------------------------------------------

function casakuWithStatuses(statuses: string[]) {
  let i = 0;
  let calls = 0;
  const fetch: FetchLike = async () => {
    calls++;
    const status = statuses[Math.min(i++, statuses.length - 1)];
    return new Response(JSON.stringify({ status: 200, data: { transactionId: "txn_1", status } }));
  };
  return { casaku: new Casaku({ licenseKey: "k", fetch }), calls: () => calls };
}

test("waitForPayment resolve saat paid, stop polling", async () => {
  const { casaku, calls } = casakuWithStatuses(["pending", "pending", "paid"]);
  const seen: string[] = [];
  const res = await casaku.waitForPayment("txn_1", { interval: 5, onStatusChange: (s) => seen.push(s) });
  expect(res.data.status).toBe("paid");
  expect(seen).toEqual(["pending", "paid"]); // dedup: pending sekali
  const after = calls();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls()).toBe(after); // sudah berhenti, tak ada tick lagi
});

test("waitForPayment reject saat expired", async () => {
  const { casaku } = casakuWithStatuses(["pending", "expired"]);
  await expect(casaku.waitForPayment("txn_1", { interval: 5 })).rejects.toThrow("expired");
});

test("waitForPayment reject saat timeout, polling berhenti", async () => {
  const { casaku, calls } = casakuWithStatuses(["pending"]);
  await expect(casaku.waitForPayment("txn_1", { interval: 5, timeout: 15 })).rejects.toThrow("timeout");
  const after = calls();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls()).toBe(after); // tak ada tick lagi setelah timeout
});

test("watchPayment stop setelah maxErrors beruntun, fatal di error terakhir", async () => {
  const fetch: FetchLike = async () => {
    throw new Error("network down");
  };
  const casaku = new Casaku({ licenseKey: "k", fetch });
  const fatals: boolean[] = [];
  casaku.watchPayment("txn_1", { interval: 2, maxErrors: 3, onError: (_e, fatal) => fatals.push(fatal) });
  await new Promise((r) => setTimeout(r, 40));
  expect(fatals).toEqual([false, false, true]); // retry 2x, fatal di ke-3
});

test("waitForPayment tahan transient error, baru reject saat fatal", async () => {
  // Gagal 2x lalu paid → waitForPayment harus resolve, bukan reject.
  let i = 0;
  const fetch: FetchLike = async () => {
    if (i++ < 2) throw new Error("blip");
    return new Response(JSON.stringify({ status: 200, data: { transactionId: "txn_1", status: "paid" } }));
  };
  const casaku = new Casaku({ licenseKey: "k", fetch });
  const errs: boolean[] = [];
  const res = await casaku.waitForPayment("txn_1", { interval: 3, maxErrors: 5, onError: (_e, f) => errs.push(f) });
  expect(res.data.status).toBe("paid");
  expect(errs).toEqual([false, false]); // 2 transient, tak ada yang fatal
});
