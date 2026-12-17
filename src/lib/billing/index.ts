import "server-only";
import type { PlanCode } from "@/lib/domain";

/**
 * Billing provider abstraction.
 *
 * Subscription state changes ONLY through `public.admin_set_subscription`
 * (service_role), called either by an authorized administrator (manual
 * activation, see README) or by a provider webhook handler AFTER it has
 * verified the provider's signature. There is no client-side "success" path.
 */
export interface CheckoutRequest {
  companyId: string;
  plan: PlanCode;
  months: number;
  amount: number; // so'm
}

export interface VerifiedBillingEvent {
  provider: "click" | "payme";
  providerEventId: string; // unique; replays are rejected by a DB unique constraint
  companyId: string;
  plan: PlanCode;
  amount: number;
  paidUntil: Date;
}

export interface BillingProvider {
  readonly id: "click" | "payme";
  isConfigured(): boolean;
  /** URL to redirect the owner to the provider's hosted payment page. */
  createCheckoutUrl(req: CheckoutRequest): Promise<string>;
  /** Verify signature + parse. Must throw on any verification failure. */
  verifyWebhook(request: Request): Promise<VerifiedBillingEvent | null>;
}

class NotImplementedProvider implements BillingProvider {
  constructor(
    readonly id: "click" | "payme",
    private readonly envKeys: string[],
  ) {}
  isConfigured(): boolean {
    return this.envKeys.every((k) => Boolean(process.env[k]));
  }
  async createCheckoutUrl(): Promise<string> {
    throw new Error(`${this.id} integration is not implemented yet`);
  }
  async verifyWebhook(): Promise<VerifiedBillingEvent | null> {
    throw new Error(`${this.id} integration is not implemented yet`);
  }
}

export const billingProviders: Record<"click" | "payme", BillingProvider> = {
  click: new NotImplementedProvider("click", ["CLICK_SERVICE_ID", "CLICK_MERCHANT_ID", "CLICK_SECRET_KEY"]),
  payme: new NotImplementedProvider("payme", ["PAYME_MERCHANT_ID", "PAYME_SECRET_KEY"]),
};

export function onlinePaymentsAvailable(): boolean {
  return false; // flip once a provider above is implemented and verified end-to-end
}
