import crypto from "crypto";
import {
  OXPAY_DEFAULT_API_URL,
  OxPayApiResponse,
  OxPayCreateInvoicePayload,
  OxPayInvoice,
  OxPayProviderOptions,
} from "./types";

export class OxPayClient {
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly webhookSecret: string;

  constructor(options: OxPayProviderOptions) {
    this.apiUrl = (options.apiUrl || OXPAY_DEFAULT_API_URL).trim().replace(/\/+$/, "");
    this.apiKey = (options.apiKey || "").trim();
    this.webhookSecret = (options.webhookSecret || "").trim();
  }

  async createInvoice(payload: OxPayCreateInvoicePayload): Promise<OxPayInvoice> {
    const endpoint = `${this.apiUrl}/v1/pay/invoices`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-OxPay-Key": this.apiKey,
      },
      body: JSON.stringify(payload),
    });

    const text = await response.text();
    let parsed: OxPayApiResponse;
    try {
      parsed = JSON.parse(text) as OxPayApiResponse;
    } catch {
      throw new Error(`OxPay createInvoice invalid JSON (HTTP ${response.status}): ${text.slice(0, 300)}`);
    }

    if (!response.ok || !parsed.ok || !parsed.invoice) {
      const reason = parsed.error || parsed.message || `HTTP ${response.status}`;
      throw new Error(`OxPay createInvoice failed: ${reason}`);
    }

    return parsed.invoice;
  }

  async getInvoice(invoiceCode: string): Promise<OxPayInvoice> {
    const cleanCode = encodeURIComponent(invoiceCode.trim());
    const endpoint = `${this.apiUrl}/v1/pay/invoices/${cleanCode}`;

    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-OxPay-Key": this.apiKey,
      },
    });

    const text = await response.text();
    let parsed: OxPayApiResponse;
    try {
      parsed = JSON.parse(text) as OxPayApiResponse;
    } catch {
      throw new Error(`OxPay getInvoice invalid JSON (HTTP ${response.status}): ${text.slice(0, 300)}`);
    }

    if (!response.ok || !parsed.ok || !parsed.invoice) {
      const reason = parsed.error || parsed.message || `HTTP ${response.status}`;
      throw new Error(`OxPay getInvoice failed: ${reason}`);
    }

    return parsed.invoice;
  }

  /**
   * Constant-time HMAC-SHA256 verification of X-OxPay-Signature.
   * Canonical string: `${timestamp}.${rawBody}`
   */
  verifyWebhookSignature(
    timestamp: string | undefined,
    rawBody: string | Buffer,
    signature: string | undefined
  ): boolean {
    if (!this.webhookSecret || !timestamp || !signature) {
      return false;
    }

    const bodyText = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody);
    const expectedHex = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(`${timestamp.trim()}.${bodyText}`, "utf8")
      .digest("hex");

    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "utf8");
    const providedBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");

    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, providedBuf);
  }
}
