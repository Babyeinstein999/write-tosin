import { getUserFromRequest, getPlanIds, syncPaypalSubscription } from "../../lib/paypal.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: "Please sign in again." });
  const { subscriptionID, plan } = req.body || {};
  const planId = getPlanIds()[String(plan || "")];
  if (typeof subscriptionID !== "string" || !planId) return res.status(400).json({ error: "Invalid subscription details." });
  try {
    const result = await syncPaypalSubscription(subscriptionID, user.id);
    if (result.plan !== String(plan).split("_")[0]) return res.status(400).json({ error: "The selected plan does not match the PayPal subscription." });
    if (result.status === "active") return res.status(200).json({ active: true, plan: result.plan });
    return res.status(202).json({ active: false, message: "PayPal is still confirming your subscription. Access will update automatically." });
  } catch (error) {
    console.error("PayPal subscription verification failed:", error.message);
    return res.status(502).json({ error: error.message || "We couldn't verify your PayPal subscription yet." });
  }
}
