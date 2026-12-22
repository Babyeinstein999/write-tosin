import { getUserFromRequest, getPlanIds, paypalRequest } from "../../lib/paypal.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: "Please sign in before choosing a plan." });
  const planKey = String(req.body?.plan || "");
  const planId = getPlanIds()[planKey];
  if (!["starter_monthly","starter_yearly","plus_monthly","plus_yearly","pro_monthly","pro_yearly"].includes(planKey) || !planId) {
    return res.status(503).json({ error: "PayPal plans are not configured yet." });
  }
  try {
    const host = process.env.VERCEL_URL;
    if (!host || !host.endsWith(".vercel.app")) throw new Error("This checkout environment is not configured. Please contact support.");
    const origin = "https://" + host;
    const subscription = await paypalRequest("/v1/billing/subscriptions", {
      method: "POST",
      headers: { "PayPal-Request-Id": "wt-" + user.id + "-" + planKey + "-" + Date.now() },
      body: {
        plan_id: planId,
        custom_id: user.id,
        application_context: {
          brand_name: "WriteTosin",
          locale: "en-US",
          shipping_preference: "NO_SHIPPING",
          user_action: "SUBSCRIBE_NOW",
          return_url: origin + "/app.html?paypal=success",
          cancel_url: origin + "/app.html?paypal=cancelled"
        }
      }
    });
    const approval = (subscription.links || []).find(link => link.rel === "approve");
    if (!subscription.id || !approval?.href) throw new Error("PayPal did not return an approval link.");
    return res.status(200).json({ subscriptionID: subscription.id, approveUrl: approval.href });
  } catch (error) {
    console.error("PayPal subscription creation failed:", error.message);
    return res.status(502).json({ error: error.message || "Couldn't start PayPal checkout." });
  }
}
