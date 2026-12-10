import { ModuleProvider, Modules } from "@medusajs/framework/utils";
import { OxPayPaymentProviderService } from "./service";

export default ModuleProvider(Modules.PAYMENT, {
  services: [OxPayPaymentProviderService],
});

export { OxPayPaymentProviderService } from "./service";
export { OxPayClient } from "./client";
export * from "./types";
