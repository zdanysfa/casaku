import type {
  CancelData,
  CasakuConfig,
  CasakuResponse,
  CheckStatusData,
  DeleteData,
  DeleteParams,
  FetchLike,
  GenerateQRISv1Params,
  GenerateQRISv2Params,
  ListData,
  ListParams,
  PaymentStatus,
  ProfileData,
  QRImageOptions,
  QRISv1Data,
  QRISv2Data,
  WalletShortcutOptions,
  WatchOptions,
} from "./types";

const DEFAULT_BASE_URL = "https://api.casaku.id";
const QR_GENERATOR_URL = "https://larabert-qrgen.hf.space/v1/create-qr-code";
const TERMINAL_STATUSES: PaymentStatus[] = ["paid", "success", "cancel", "expired"];

/** Package ID e-wallet/merchant yang didukung Casaku (untuk shortcut). */
export const CASAKU_PACKAGES = {
  dana: "id.dana", // DANA Bisnis
  orderkuota: "com.orderkuota.app", // Order Kuota
  gopay: "com.gojek.gopaymerchant", // GoPay Merchant
  bca: "com.bca.msb", // BCA Merchant
  shopeepay: "com.shopee.id", // ShopeePay
  shopeepartner: "com.shopeepay.merchant.id", // Shopee Partner
  mandiri: "id.bmri.livinmerchant", // Livin Merchant by Mandiri
  bri: "id.co.bri.merchant", // BRI Merchant
  cimb: "com.cimbedc", // OCTO Merchant
  bni: "id.co.bni.merchant", // BNI Merchant
  bsi: "id.co.bankbsi.byond", // BYOND Merchant by BSI
  jakone: "com.bankdki.jakone.merchant", // JakOne Merchant
  bukalapak: "com.bukalapak.android", // Bukalapak
} as const;

export type CasakuPackage = (typeof CASAKU_PACKAGES)[keyof typeof CASAKU_PACKAGES];

type Timer = ReturnType<typeof setTimeout>;
type Watch = { stopped: boolean; next?: Timer; deadline?: Timer };

export class CasakuError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "CasakuError";
  }
}

export class Casaku {
  private readonly licenseKey: string;
  private readonly baseUrl: string;
  private readonly fetch: FetchLike;
  private readonly requestTimeout: number;
  private readonly qrId?: string;

  private readonly watches = new Map<string, Watch>();

  constructor(config: CasakuConfig) {
    if (!config?.licenseKey) {
      throw new Error("Casaku config invalid: `licenseKey` is required.");
    }
    this.licenseKey = config.licenseKey;
    this.baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.fetch = config.fetch ?? globalThis.fetch;
    this.requestTimeout = config.requestTimeout ?? 30_000;
    this.qrId = config.qrId;
  }

  private async request<T>(endpoint: string, init?: RequestInit): Promise<CasakuResponse<T>> {
    const res = await this.fetch(`${this.baseUrl}${endpoint}`, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(this.requestTimeout),
      headers: {
        "Content-Type": "application/json",
        "x-license-key": this.licenseKey,
        ...init?.headers,
      },
    });

    const json = (await res.json().catch(() => null)) as CasakuResponse<T> | null;
    if (!res.ok || !json || json.status !== 200) {
      throw new CasakuError(json?.message ?? `Casaku request failed (HTTP ${res.status})`, res.status);
    }
    return json;
  }

  /** Generate QRIS dinamis v1 (`POST /api/generate/qris`). */
  generateQRISv1(params: GenerateQRISv1Params) {
    return this.request<QRISv1Data>("/api/generate/qris", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  /** Generate QRIS v2 — dynamic/static QRIS atau ewallet (`POST /api/generate/v2/qris`). */
  generateQRISv2(params: GenerateQRISv2Params) {
    return this.request<QRISv2Data>("/api/generate/v2/qris", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  /**
   * Shortcut generate QRIS untuk satu e-wallet. Default: dynamic + qris + useQris + useUniqueCode.
   * `qr_id` diambil dari opsi atau `config.qrId`.
   */
  generateQRWallet(packageId: CasakuPackage | (string & {}), amount: number, options: WalletShortcutOptions = {}) {
    const qr_id = options.qr_id ?? this.qrId;
    if (!qr_id) throw new Error("`qr_id` required: set it in options or `qrId` di config.");
    return this.generateQRISv2({
      qrType: "dynamic",
      paymentMethod: "qris",
      useQris: true,
      useUniqueCode: true,
      ...options,
      qr_id,
      amount,
      packageIds: [packageId],
    });
  }

  /** Shortcut: DANA Bisnis. */
  generateQRDana = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.dana, amount, options);
  /** Shortcut: Order Kuota. */
  generateQROrderKuota = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.orderkuota, amount, options);
  /** Shortcut: GoPay Merchant. */
  generateQRGopay = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.gopay, amount, options);
  /** Shortcut: BCA Merchant. */
  generateQRBca = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.bca, amount, options);
  /** Shortcut: ShopeePay. */
  generateQRShopee = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.shopeepay, amount, options);
  /** Shortcut: Shopee Partner. */
  generateQRShopeePartner = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.shopeepartner, amount, options);
  /** Shortcut: Livin Merchant by Mandiri. */
  generateQRMandiri = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.mandiri, amount, options);
  /** Shortcut: BRI Merchant. */
  generateQRBri = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.bri, amount, options);
  /** Shortcut: OCTO Merchant (CIMB). */
  generateQRCimb = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.cimb, amount, options);
  /** Shortcut: BNI Merchant. */
  generateQRBni = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.bni, amount, options);
  /** Shortcut: BYOND Merchant by BSI. */
  generateQRBsi = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.bsi, amount, options);
  /** Shortcut: JakOne Merchant. */
  generateQRJakOne = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.jakone, amount, options);
  /** Shortcut: Bukalapak. */
  generateQRBukalapak = (amount: number, options?: WalletShortcutOptions) => this.generateQRWallet(CASAKU_PACKAGES.bukalapak, amount, options);

  /** Profil lisensi aktif (`GET /api/profile`). */
  getProfile() {
    return this.request<ProfileData>("/api/profile", { method: "GET" });
  }

  /** Cek status pembayaran (`POST /api/generate/check-status`). */
  checkStatus(transactionId: string) {
    return this.request<CheckStatusData>("/api/generate/check-status", {
      method: "POST",
      body: JSON.stringify({ transactionId }),
    });
  }

  /** Batalkan transaksi pending (`POST /api/generate/cancel-status`). */
  cancelPayment(transactionId: string) {
    return this.request<CancelData>("/api/generate/cancel-status", {
      method: "POST",
      body: JSON.stringify({ transactionId }),
    });
  }

  /** List transaksi dengan filter & pagination (`GET /api/generate/list`). */
  listPayments(params: ListParams = {}) {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value != null) qs.append(key, String(value));
    }
    const query = qs.toString();
    return this.request<ListData>(`/api/generate/list${query ? `?${query}` : ""}`, { method: "GET" });
  }

  /** Hapus log transaksi — tunggal, massal, atau clearAll (`POST /api/generate/list-delete`). */
  deletePayment(params: DeleteParams) {
    return this.request<DeleteData>("/api/generate/list-delete", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  /**
   * Polling status secara real-time. Callback `onStatusChange` dipanggil tiap
   * status berubah; watcher auto-stop saat status terminal, timeout, atau
   * gagal `maxErrors` kali beruntun. Tick berikutnya dijadwalkan setelah tick
   * sebelumnya selesai (tidak menumpuk saat API lambat).
   */
  watchPayment(transactionId: string, options: WatchOptions = {}) {
    const interval = options.interval ?? 5000;
    const timeout = options.timeout ?? 600_000;
    const maxErrors = options.maxErrors ?? 5;

    this.stopWatch(transactionId);
    const onDeadline = () => {
      this.stopWatch(transactionId);
      options.onTimeout?.();
    };
    const watch: Watch = { stopped: false, deadline: setTimeout(onDeadline, timeout) };
    this.watches.set(transactionId, watch);

    let lastStatus: PaymentStatus | undefined;
    let errors = 0;
    const tick = async () => {
      if (watch.stopped) return;
      try {
        const res = await this.checkStatus(transactionId);
        errors = 0;
        if (watch.stopped) return;
        const status = res.data.status;
        if (status !== lastStatus) {
          lastStatus = status;
          options.onStatusChange?.(status, res);
        }
        if (TERMINAL_STATUSES.includes(status)) return this.stopWatch(transactionId);
      } catch (error) {
        const fatal = ++errors >= maxErrors;
        options.onError?.(error instanceof Error ? error : new Error(String(error)), fatal);
        if (fatal) return this.stopWatch(transactionId);
      }
      if (!watch.stopped) watch.next = setTimeout(tick, interval);
    };

    tick();
  }

  /** Hentikan watcher untuk satu transaksi. */
  stopWatch(transactionId: string) {
    const watch = this.watches.get(transactionId);
    if (!watch) return;
    watch.stopped = true;
    clearTimeout(watch.next);
    clearTimeout(watch.deadline);
    this.watches.delete(transactionId);
  }

  /** Versi Promise dari `watchPayment` — resolve saat lunas, reject saat gagal/timeout. */
  waitForPayment(transactionId: string, options: WatchOptions = {}) {
    return new Promise<CasakuResponse<CheckStatusData>>((resolve, reject) => {
      const settle = (fn: () => void) => {
        this.stopWatch(transactionId);
        fn();
      };
      this.watchPayment(transactionId, {
        ...options,
        onStatusChange: (status, res) => {
          options.onStatusChange?.(status, res);
          if (status === "paid" || status === "success") settle(() => resolve(res));
          else if (status === "cancel" || status === "expired") settle(() => reject(new CasakuError(`Payment ${status}`, 200)));
        },
        onError: (error, fatal) => {
          options.onError?.(error, fatal);
          // Transient error di-retry oleh watchPayment; reject hanya saat watcher menyerah.
          if (fatal) settle(() => reject(error));
        },
        // Timeout ditangani satu sumber: deadline-nya watchPayment.
        onTimeout: () => {
          options.onTimeout?.();
          reject(new CasakuError("Payment wait timeout", 408));
        },
      });
    });
  }

  /** Build URL gambar QR code dari string QRIS. */
  getQRImageURL(options: QRImageOptions): string {
    const qs = new URLSearchParams({
      size: options.size ?? "300x300",
      style: String(options.style ?? 1),
      color: options.color ?? "000000",
      data: options.data,
    });
    return `${QR_GENERATOR_URL}?${qs}`;
  }
}
