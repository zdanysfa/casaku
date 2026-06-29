/** Casaku transaction lifecycle status. */
export type PaymentStatus = "pending" | "paid" | "success" | "cancel" | "expired";

/** Bagian fetch yang dipakai SDK — global `fetch` kompatibel, mock juga gampang. */
export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface CasakuConfig {
  /** License key merchant dari dashboard Casaku. */
  licenseKey: string;
  /** Override base URL (default https://api.casaku.id). */
  baseUrl?: string;
  /** Default ID QRIS Merchant — dipakai shortcut wallet bila `qr_id` tak diisi. */
  qrId?: string;
  /** Custom fetch impl (default global fetch). */
  fetch?: FetchLike;
  /** Timeout per request dalam ms sebelum abort (default 30000). */
  requestTimeout?: number;
}

/** Standard envelope semua response Casaku. */
export interface CasakuResponse<T> {
  status: number;
  message?: string;
  data: T;
}

// --- Generate QRIS v1 ---------------------------------------------------------

export interface GenerateQRISv1Params {
  /** ID QRIS Merchant (UUID). */
  id: string;
  amount: number;
  packageIds: string[];
  useUniqueCode?: boolean;
  expiredInMinutes?: number;
  /** Prefix ID Transaksi, maks 8 karakter. */
  prefix?: string;
}

export interface QRISv1Data {
  qr_string: string;
  transactionId: string;
  originalAmount: number;
  totalAmount: number;
  uniqueNominal: number;
  useUniqueCode: boolean;
  packageIds: string[];
}

// --- Generate QRIS v2 ---------------------------------------------------------

export type QrType = "dynamic" | "static";
export type PaymentMethod = "qris" | "ewallet";

export interface GenerateQRISv2Params {
  /** ID QRIS Merchant (UUID). */
  qr_id: string;
  amount: number;
  packageIds: string[];
  qrType: QrType;
  paymentMethod: PaymentMethod;
  useQris: boolean;
  useUniqueCode?: boolean;
  expiredInMinutes?: number;
  /** Prefix ID Transaksi, maks 8 karakter. */
  prefix?: string;
}

/** Opsi shortcut wallet — `packageIds` & `amount` sudah di-set, sisanya bebas. */
export type WalletShortcutOptions = Partial<Omit<GenerateQRISv2Params, "amount" | "packageIds">>;

export interface QRISv2Data {
  transactionId: string;
  originalAmount: number;
  totalAmount: number;
  uniqueNominal: number;
  useUniqueCode: boolean;
  packageIds: string[];
  expiredInMinutes: number;
  qrType: QrType;
  paymentMethod: PaymentMethod;
  useQris: boolean;
  /** Hanya ada bila useQris true. */
  qr_string?: string;
  status: PaymentStatus;
}

// --- Status / Cancel ----------------------------------------------------------

export interface CheckStatusData {
  transactionId: string;
  amount: number;
  status: PaymentStatus;
  expiredAt: string;
}

export interface CancelData {
  transactionId: string;
  status: "cancel";
  canceledAt: string;
}

// --- List ---------------------------------------------------------------------

export interface ListParams {
  status?: PaymentStatus;
  page?: number;
  limit?: number;
  search?: string;
  sort?: "newest" | "oldest";
}

export interface ListItem {
  transactionId: string;
  amount: number;
  status: PaymentStatus;
  packageName: string;
  createdAt: string;
  /** Hanya ada bila sudah lunas. */
  paidAt?: string;
  expiredAt: string;
}

export interface ListData {
  page: number;
  limit: number;
  total: number;
  pages: number;
  items: ListItem[];
}

// --- Delete -------------------------------------------------------------------

export interface DeleteParams {
  transactionId?: string;
  transactionIds?: string[];
  clearAll?: boolean;
}

export interface DeleteData {
  transactionId?: string;
}

// --- Watch --------------------------------------------------------------------

export interface WatchOptions {
  /** Interval polling (ms), default 5000. */
  interval?: number;
  /** Auto-stop setelah (ms), default 600000 (10 menit). */
  timeout?: number;
  /** Stop setelah sekian error beruntun, default 5. */
  maxErrors?: number;
  onStatusChange?: (status: PaymentStatus, response: CasakuResponse<CheckStatusData>) => void;
  /** `fatal` true bila ini error terakhir sebelum watcher menyerah (capai `maxErrors`). */
  onError?: (error: Error, fatal: boolean) => void;
  /** Dipanggil saat watcher berhenti karena `timeout`. */
  onTimeout?: () => void;
}

// --- QR image helper ----------------------------------------------------------

export interface QRImageOptions {
  data: string;
  size?: "200x200" | "300x300" | "500x500" | (string & {});
  style?: 1 | 2 | 3;
  /** Hex tanpa `#`. */
  color?: string;
}

// --- Profile ------------------------------------------------------------------

/** Profil lisensi aktif (`GET /api/profile`) — tanpa license/secret key. */
export interface ProfileData {
  id: string;
  name: string;
  email: string;
  vipstatus: boolean;
  vipexpires: string;
  maxgenerateqris: number;
  createdAt: string;
  storeName: string;
}

// --- Webhook ------------------------------------------------------------------

export interface WebhookPayload {
  transactionId: string;
  amount: number;
  packageName: string;
  appName: string;
  status: PaymentStatus;
  paidAt: string;
}
