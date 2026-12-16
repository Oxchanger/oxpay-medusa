# @oxlabs/medusa-payment-oxpay

Official native **Medusa.js v2** payment provider package for **OxPay by OxWallet / OxLabs** ([https://oxwallet.app/oxpay](https://oxwallet.app/oxpay)).

Repository: `https://github.com/Oxchanger/oxpay-medusa`

## Features

- Native Medusa v2 `AbstractPaymentProvider` implementation (`identifier = "oxpay"`).
- Creates OxPay hosted crypto invoices via `POST {api_url}/v1/pay/invoices` (`X-OxPay-Key`).
- Fetches live invoice status via `GET {api_url}/v1/pay/invoices/{invoiceCode}`.
- Constant-time HMAC-SHA256 webhook verification (`crypto.createHmac` + `crypto.timingSafeEqual`) over `${timestamp}.${rawBody}`.
- Maps `PAID` / `OVERPAID` -> `CAPTURED` / `SUCCESSFUL` (preserving `txHash`), `PARTIALLY_PAID` -> `PENDING`, `EXPIRED` / `FAILED` -> `CANCELED` / `FAILED`.
- Supports configurable `apiUrl` (default `https://oxwallet.app`) and `custodyMode` (`""`, `"non_custodial"`, `"custodial"`).

## Installation

```bash
npm install @oxlabs/medusa-payment-oxpay
```

## Configuration (`medusa-config.ts`)

```ts
import { defineConfig, Modules } from "@medusajs/framework/utils";

export default defineConfig({
  modules: [
    {
      resolve: "@medusajs/medusa/payment",
      options: {
        providers: [
          {
            resolve: "@oxlabs/medusa-payment-oxpay/providers/oxpay",
            id: "oxpay",
            options: {
              apiUrl: process.env.OXPAY_API_URL || "https://oxwallet.app",
              apiKey: process.env.OXPAY_API_KEY,
              webhookSecret: process.env.OXPAY_WEBHOOK_SECRET,
              custodyMode: process.env.OXPAY_CUSTODY_MODE || "",
              returnUrl: "https://your-storefront.com/checkout/complete",
              cancelUrl: "https://your-storefront.com/checkout/cancel",
              webhookUrl: "https://your-medusa-backend.com/hooks/payment/oxpay_oxpay",
            },
          },
        ],
      },
    },
  ],
});
```

## Webhook Endpoint

Configure your OxPay Dashboard webhook URL to Medusa's native payment hook route:

`https://<your-medusa-backend>/hooks/payment/oxpay_oxpay`

Incoming requests are authenticated using `X-OxPay-Event`, `X-OxPay-Timestamp`, and `X-OxPay-Signature` (`HMAC-SHA256` with `crypto.timingSafeEqual`). For `webhook.test`, the verifier validates the signature and confirms readiness (`{"ok": true, "message": "OxPay Medusa webhook verified"}`).

<!-- oxpay-seo-links-v1 -->
## Merchant Resources & Comparisons

- **Founding 50 Offer (0% up to $10K, then 0.5% flat):** [OxPay Merchant Hub](https://oxwallet.app/oxpay?utm_source=github&utm_campaign=plugin_medusa)
- **Migrating from Custodial Gateways:** [OxPay vs Cryptomus & NOWPayments (No-KYC Comparison)](https://oxwallet.app/cryptomus-alternative?utm_source=github&utm_campaign=plugin_medusa)
- **No-Code Invoices & Telegram Billing:** [Hosted Crypto Payment Links (`/paylink`)](https://oxwallet.app/crypto-payment-links?utm_source=github&utm_campaign=plugin_medusa)
- **Instant Multi-Chain Swaps (USDT, BTC, XMR, TON, SOL):** [No-KYC Crypto Swap](https://oxwallet.app/no-kyc-crypto-swap?utm_source=github&utm_campaign=plugin_medusa)
- **All 25 Official MIT Plugins:** [Oxchanger/oxpay-plugins](https://github.com/Oxchanger/oxpay-plugins)

## License

MIT License. Copyright (c) 2026 OxWallet / OxLabs.
