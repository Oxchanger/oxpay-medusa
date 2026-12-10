export type OxPayCustodyMode = "" | "non_custodial" | "custodial";

export interface OxPayProviderOptions {
  /** Base URL of the OxPay API (default: https://oxwallet.app) */
  apiUrl?: string;
  /** Secret merchant API key sent in X-OxPay-Key header */
  apiKey: string;
  /** Shared HMAC-SHA256 secret used to verify X-OxPay-Signature */
  webhookSecret: string;
  /** Optional custody mode: "", "non_custodial", or "custodial" */
  custodyMode?: OxPayCustodyMode;
  /** Storefront return URL after checkout completion */
  returnUrl?: string;
  /** Storefront cancel URL if checkout is cancelled */
  cancelUrl?: string;
  /** Public Medusa webhook URL for OxPay callbacks */
  webhookUrl?: string;
}

export interface OxPayCreateInvoicePayload {
  amount: string;
  currency: string;
  orderId: string;
  title: string;
  custodyMode: OxPayCustodyMode;
  returnUrl: string;
  cancelUrl: string;
  webhookUrl: string;
  customer: {
    email: string;
    name: string;
  };
  metadata: {
    platform: string;
    pluginVersion: string;
    [key: string]: unknown;
  };
}

export type OxPayInvoiceStatus =
  | "NEW"
  | "PENDING"
  | "CONFIRMING"
  | "PAID"
  | "OVERPAID"
  | "PARTIALLY_PAID"
  | "EXPIRED"
  | "FAILED"
  | "CANCELLED"
  | string;

export interface OxPayInvoice {
  invoiceCode: string;
  checkoutUrl: string;
  status: OxPayInvoiceStatus;
  orderId?: string;
  amount?: string;
  currency?: string;
  txHash?: string;
  transactionHash?: string;
  [key: string]: unknown;
}

export interface OxPayApiResponse<T = OxPayInvoice> {
  ok: boolean;
  invoice?: T;
  error?: string;
  message?: string;
}

export interface OxPayWebhookBody {
  event?: string;
  txHash?: string;
  invoice?: OxPayInvoice;
}

export interface OxPaySessionData extends Record<string, unknown> {
  id: string;
  invoiceCode: string;
  checkoutUrl: string;
  status: OxPayInvoiceStatus;
  amount: string;
  currency: string;
  orderId: string;
  txHash?: string;
  note?: string;
}

export const OXPAY_DEFAULT_API_URL = "https://oxwallet.app";
export const OXPAY_PLATFORM_ID = "medusa";
export const OXPAY_PLUGIN_VERSION = "1.0.0";
