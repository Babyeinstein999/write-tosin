import { getUserFromRequest, isAdmin, paypalRequest, getPlanIds } from "../../lib/paypal.js";

export const config = { maxDuration: 60 };

const specs = {
  starter_monthly: { name: "Starter Monthly", interval: "MONTH", amount: "6.00" },
  starter_yearly: { name: "Starter Yearly", interval: "YEAR", amount: "60.00" },
  plus_monthly: { name: "Plus Monthly", interval: "MONTH", amount: "12.00" },
  plus_yearly: { name: "Plus Yearly", interval: "YEAR", amount: "120.00" },
  pro_monthly: { name: "Pro Monthly", interval: "MONTH", amount: "24.00" },
  pro_yearly: { name: "Pro Yearly", interval: "YEAR", amount: "228.00" }
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  const user = await getUserFromRequest(req);
  if (!user || !isAdmin(user)) return res.status(403).json({ error: "Admin access required." });
  const action = req.body?.action;

  try {
    if (action === "create-plans") {
      if (Object.keys(getPlanIds()).length === 6) return res.status(409).json({ error: "PayPal plans are already configured. No duplicates were created." });
      const product = await paypalRequest("/v1/catalogs/products", {
        method: "POST",
        headers: { "PayPal-Request-Id": "writetosin-product-" + Date.now() },
        body: {
          name: "WriteTosin Subscription",
          description: "Writing and study tools subscription for WriteTosin",
          type: "SERVICE",
          category: "SOFTWARE",
          home_url: "https://write-tosin.vercel.app/"
        }
      });
      const planIds = {};
      for (const [key, spec] of Object.entries(specs)) {
        const plan = await paypalRequest("/v1/billing/plans", {
          method: "POST",
          headers: { "PayPal-Request-Id": "writetosin-" + key + "-" + Date.now() },
          body: {
            product_id: product.id,
            name: spec.name,
            description: "WriteTosin " + spec.name + " subscription",
            status: "ACTIVE",
            billing_cycles: [{
              frequency: { interval_unit: spec.interval, interval_count: 1 },
              tenure_type: "REGULAR",
              sequence: 1,
              total_cycles: 0,
              pricing_scheme: { fixed_price: { value: spec.amount, currency_code: "USD" } }
            }],
            payment_preferences: {
              auto_bill_outstanding: true,
              setup_fee_failure_action: "CONTINUE",
              payment_failure_threshold: 3
            }
          }
        });
        planIds[key] = plan.id;
      }
      return res.status(200).json({ productId: product.id, planIds, currency: "USD" });
    }

    if (action === "create-webhook") {
      if (process.env.PAYPAL_WEBHOOK_ID) return res.status(409).json({ error: "A webhook ID is already configured." });
      const host = process.env.VERCEL_URL;
      if (!host || !host.endsWith(".vercel.app")) return res.status(400).json({ error: "Open this setup page from your Vercel Preview deployment first." });
      const url = "https://" + host + "/api/paypal/webhook";
      const existing = await paypalRequest("/v1/notifications/webhooks");
      const found = (existing.webhooks || []).find(item => item.url === url);
      if (found) return res.status(200).json({ webhookId: found.id, url, reused: true });
      const created = await paypalRequest("/v1/notifications/webhooks", {
        method: "POST",
        headers: { "PayPal-Request-Id": "writetosin-webhook-" + Date.now() },
        body: {
          url,
          event_types: [
            "BILLING.SUBSCRIPTION.ACTIVATED",
            "BILLING.SUBSCRIPTION.UPDATED",
            "BILLING.SUBSCRIPTION.CANCELLED",
            "BILLING.SUBSCRIPTION.SUSPENDED",
            "BILLING.SUBSCRIPTION.EXPIRED",
            "BILLING.SUBSCRIPTION.PAYMENT.FAILED"
          ].map(name => ({ name }))
        }
      });
      return res.status(200).json({ webhookId: created.id, url });
    }
    return res.status(400).json({ error: "Choose a valid setup action." });
  } catch (error) {
    console.error("PayPal setup failed:", error.message);
    return res.status(502).json({ error: error.message || "PayPal setup failed." });
  }
}
