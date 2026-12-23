import { paypalRequest, syncPaypalSubscription } from "../../lib/paypal.js";

export const config = { api: { bodyParser: { sizeLimit: "1mb" } } };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!process.env.PAYPAL_WEBHOOK_ID) return res.status(503).json({ error: "Webhook is not configured." });
  const headers = req.headers || {};
  const verification = {
    auth_algo: headers["paypal-auth-algo"],
    cert_url: headers["paypal-cert-url"],
    transmission_id: headers["paypal-transmission-id"],
    transmission_sig: headers["paypal-transmission-sig"],
    transmission_time: headers["paypal-transmission-time"],
    webhook_id: process.env.PAYPAL_WEBHOOK_ID,
    webhook_event: req.body
  };
  try {
    const result = await paypalRequest("/v1/notifications/verify-webhook-signature", { method: "POST", body: verification });
    if (result.verification_status !== "SUCCESS") return res.status(400).json({ error: "Invalid webhook signature." });

    const event = req.body || {};
    const subscriptionId = event.resource?.id || event.resource?.billing_agreement_id;
    if (subscriptionId && (event.event_type || "").startsWith("BILLING.SUBSCRIPTION.")) {
      await syncPaypalSubscription(subscriptionId);
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("PayPal webhook processing failed:", error.message);
    return res.status(500).json({ error: "Webhook processing failed." });
  }
}
