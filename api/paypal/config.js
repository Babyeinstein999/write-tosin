import { getUserFromRequest, getPlanIds } from "../../lib/paypal.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Use GET." });
  const user = await getUserFromRequest(req);
  if (!user) return res.status(401).json({ error: "Please sign in before choosing a plan." });
  const planKey = String(req.query?.plan || "");
  const planId = getPlanIds()[planKey];
  if (!["starter_monthly","starter_yearly","plus_monthly","plus_yearly","pro_monthly","pro_yearly"].includes(planKey) || !planId) {
    return res.status(503).json({ error: "PayPal plans are not configured yet." });
  }
  if (!process.env.PAYPAL_CLIENT_ID) return res.status(503).json({ error: "PayPal is not configured yet." });
  return res.status(200).json({ clientId: process.env.PAYPAL_CLIENT_ID, planId, userId: user.id });
}
