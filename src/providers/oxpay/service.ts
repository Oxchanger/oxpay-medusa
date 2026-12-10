import {
  AbstractPaymentProvider,
  MedusaError,
  PaymentActions,
  PaymentSessionStatus,
} from "@medusajs/framework/utils";
import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  Logger,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from "@medusajs/framework/types";
import { OxPayClient } from "./client";
import {
  OXPAY_PLATFORM_ID,
  OXPAY_PLUGIN_VERSION,
  OxPayCustodyMode,
  OxPayInvoice,
  OxPayProviderOptions,
  OxPaySessionData,
  OxPayWebhookBody,
} from "./types";

type InjectedDependencies = {
  logger?: Logger;
};

export class OxPayPaymentProviderService extends AbstractPaymentProvider<OxPayProviderOptions> {
  static identifier = "oxpay";

  protected readonly logger_?: Logger;
  protected readonly options_: OxPayProviderOptions;
  protected readonly client_: OxPayClient;

  constructor(container: InjectedDependencies, options: OxPayProviderOptions) {
    super(container, options);
    this.logger_ = container.logger;
    this.options_ = options;
    this.client_ = new OxPayClient(options);
  }

  static validateOptions(options: Record<string, unknown>): void {
    if (!options.apiKey || typeof options.apiKey !== "string") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "OxPay payment provider requires an `apiKey` option."
      );
    }
    if (!options.webhookSecret || typeof options.webhookSecret !== "string") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "OxPay payment provider requires a `webhookSecret` option."
      );
    }
  }

  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    const amountStr = String(input.amount);
    const currency = (input.currency_code || "USD").toUpperCase();
    const sessionId =
      (input.context?.session_id as string | undefined) ||
      (input.data?.session_id as string | undefined) ||
      `medusa_${Date.now()}`;

    const customerEmail = input.context?.customer?.email || "";
    const customerName = [
      input.context?.customer?.first_name || "",
      input.context?.customer?.last_name || "",
    ]
      .join(" ")
      .trim();

    const custodyMode: OxPayCustodyMode = this.options_.custodyMode || "";
    const invoice = await this.client_.createInvoice({
      amount: amountStr,
      currency,
      orderId: sessionId,
      title: `Order ${sessionId}`,
      custodyMode,
      returnUrl: this.options_.returnUrl || "",
      cancelUrl: this.options_.cancelUrl || "",
      webhookUrl: this.options_.webhookUrl || "",
      customer: {
        email: customerEmail,
        name: customerName,
      },
      metadata: {
        platform: OXPAY_PLATFORM_ID,
        pluginVersion: OXPAY_PLUGIN_VERSION,
      },
    });

    const data: OxPaySessionData = {
      id: invoice.invoiceCode,
      invoiceCode: invoice.invoiceCode,
      checkoutUrl: invoice.checkoutUrl,
      status: invoice.status,
      amount: amountStr,
      currency,
      orderId: sessionId,
      txHash: invoice.txHash || invoice.transactionHash,
    };

    return {
      id: invoice.invoiceCode,
      data,
    };
  }

  async authorizePayment(input: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    const invoiceCode = existing.invoiceCode || existing.id;

    if (!invoiceCode) {
      return {
        status: PaymentSessionStatus.ERROR,
        data: { ...existing, error: "Missing OxPay invoiceCode" },
      };
    }

    const invoice = await this.client_.getInvoice(String(invoiceCode));
    const status = this.mapInvoiceStatus(invoice.status);
    const txHash = invoice.txHash || invoice.transactionHash || existing.txHash;

    return {
      status,
      data: {
        ...existing,
        id: invoice.invoiceCode,
        invoiceCode: invoice.invoiceCode,
        checkoutUrl: invoice.checkoutUrl || existing.checkoutUrl,
        status: invoice.status,
        txHash,
      },
    };
  }

  async capturePayment(input: CapturePaymentInput): Promise<CapturePaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    const invoiceCode = existing.invoiceCode || existing.id;
    if (!invoiceCode) {
      return { data: existing };
    }

    const invoice = await this.client_.getInvoice(String(invoiceCode));
    const txHash = invoice.txHash || invoice.transactionHash || existing.txHash;

    return {
      data: {
        ...existing,
        invoiceCode: invoice.invoiceCode,
        status: invoice.status,
        txHash,
      },
    };
  }

  async cancelPayment(input: CancelPaymentInput): Promise<CancelPaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    return {
      data: {
        ...existing,
        status: "CANCELLED",
      },
    };
  }

  async deletePayment(input: DeletePaymentInput): Promise<DeletePaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    return {
      data: {
        ...existing,
        deleted: true,
      },
    };
  }

  async getPaymentStatus(input: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    const invoiceCode = existing.invoiceCode || existing.id;
    if (!invoiceCode) {
      return { status: PaymentSessionStatus.PENDING, data: existing };
    }

    const invoice = await this.client_.getInvoice(String(invoiceCode));
    const status = this.mapInvoiceStatus(invoice.status);

    return {
      status,
      data: {
        ...existing,
        status: invoice.status,
        txHash: invoice.txHash || invoice.transactionHash || existing.txHash,
      },
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    this.logger_?.warn(
      `OxPay cryptocurrency payments require manual on-chain refund (invoiceCode=${existing.invoiceCode || "unknown"}, amount=${String(input.amount)}).`
    );
    return {
      data: {
        ...existing,
        refundRequestedAmount: String(input.amount),
        refundMode: "manual_on_chain",
      },
    };
  }

  async retrievePayment(input: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    const invoiceCode = existing.invoiceCode || existing.id;
    if (!invoiceCode) {
      return { data: existing };
    }

    const invoice = await this.client_.getInvoice(String(invoiceCode));
    return {
      data: {
        ...existing,
        ...invoice,
        txHash: invoice.txHash || invoice.transactionHash || existing.txHash,
      },
    };
  }

  async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    const existing = (input.data || {}) as Partial<OxPaySessionData>;
    const nextAmount = String(input.amount);
    const nextCurrency = (input.currency_code || existing.currency || "USD").toUpperCase();

    if (
      existing.invoiceCode &&
      existing.amount === nextAmount &&
      existing.currency === nextCurrency &&
      !["EXPIRED", "FAILED", "CANCELLED"].includes(String(existing.status || "").toUpperCase())
    ) {
      return { data: existing };
    }

    const initiated = await this.initiatePayment({
      amount: input.amount,
      currency_code: nextCurrency,
      context: input.context,
      data: input.data,
    });

    return {
      data: initiated.data,
    };
  }

  async getWebhookActionAndData(
    payload: ProviderWebhookPayload["payload"]
  ): Promise<WebhookActionResult> {
    // Normalize canonical OxPay headers: X-OxPay-Event, X-OxPay-Timestamp, X-OxPay-Signature
    const headers = this.normalizeHeaders(payload.headers || {});
    const eventHeader = headers["x-oxpay-event"] || "";
    const timestamp = headers["x-oxpay-timestamp"] || "";
    const signature = headers["x-oxpay-signature"] || "";

    const rawBody =
      payload.rawData !== undefined
        ? payload.rawData
        : JSON.stringify(payload.data || {});

    const isValid = this.client_.verifyWebhookSignature(timestamp, rawBody, signature);
    if (!isValid) {
      this.logger_?.warn("OxPay webhook rejected: invalid HMAC-SHA256 signature.");
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Invalid OxPay webhook signature"
      );
    }

    const body = (payload.data || {}) as OxPayWebhookBody;
    const eventName = (eventHeader || body.event || "").trim();

    if (eventName === "webhook.test") {
      this.logger_?.info("OxPay Medusa webhook verified (webhook.test).");
      return {
        action: PaymentActions.NOT_SUPPORTED,
        data: {
          session_id: "webhook.test",
          amount: 0,
        },
      };
    }

    const invoice: Partial<OxPayInvoice> = body.invoice || {};
    const status = String(invoice.status || "").toUpperCase();
    const sessionId = String(invoice.orderId || invoice.invoiceCode || "");
    const numericAmount = invoice.amount !== undefined ? Number(invoice.amount) : 0;
    const txHash = invoice.txHash || invoice.transactionHash || body.txHash || "";

    if (status === "PAID" || status === "OVERPAID") {
      this.logger_?.info(
        `OxPay invoice ${invoice.invoiceCode || sessionId} confirmed (${status}, txHash=${txHash || "n/a"}).`
      );
      return {
        action: PaymentActions.SUCCESSFUL,
        data: {
          session_id: sessionId,
          amount: Number.isFinite(numericAmount) ? numericAmount : 0,
        },
      };
    }

    if (status === "PARTIALLY_PAID") {
      this.logger_?.info(
        `OxPay invoice ${invoice.invoiceCode || sessionId} is PARTIALLY_PAID; keeping session pending.`
      );
      return {
        action: PaymentActions.PENDING,
        data: {
          session_id: sessionId,
          amount: Number.isFinite(numericAmount) ? numericAmount : 0,
        },
      };
    }

    if (status === "EXPIRED" || status === "FAILED") {
      return {
        action: PaymentActions.FAILED,
        data: {
          session_id: sessionId,
          amount: Number.isFinite(numericAmount) ? numericAmount : 0,
        },
      };
    }

    return {
      action: PaymentActions.NOT_SUPPORTED,
      data: {
        session_id: sessionId,
        amount: Number.isFinite(numericAmount) ? numericAmount : 0,
      },
    };
  }

  /**
   * Helper for custom Express / Medusa API route wrappers handling `webhook.test` directly.
   */
  handleTestWebhookResponse(): { ok: true; message: string } {
    return {
      ok: true,
      message: "OxPay Medusa webhook verified",
    };
  }

  private mapInvoiceStatus(status?: string): PaymentSessionStatus {
    switch ((status || "").toUpperCase()) {
      case "PAID":
      case "OVERPAID":
        return PaymentSessionStatus.CAPTURED;
      case "PARTIALLY_PAID":
      case "NEW":
      case "PENDING":
      case "CONFIRMING":
        return PaymentSessionStatus.PENDING;
      case "EXPIRED":
      case "CANCELLED":
        return PaymentSessionStatus.CANCELED;
      case "FAILED":
        return PaymentSessionStatus.ERROR;
      default:
        return PaymentSessionStatus.PENDING;
    }
  }

  private normalizeHeaders(headers: Record<string, unknown>): Record<string, string> {
    const normalized: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers)) {
      if (Array.isArray(value)) {
        normalized[key.toLowerCase()] = String(value[0] ?? "");
      } else if (value !== undefined && value !== null) {
        normalized[key.toLowerCase()] = String(value);
      }
    }
    return normalized;
  }
}
