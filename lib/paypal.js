const SB = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
export const PAYPAL_BASE = process.env.PAYPAL_MODE === "live"
  ? "https://api-m.paypal.com"
  : "https://api-m.sandbox.paypal.com";

export async function getPaypalToken() {
  const id = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PayPal credentials are not configured.");
  const auth = Buffer.from(id + ":" + secret).toString("base64");
  const response = await fetch(PAYPAL_BASE + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + auth, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("PayPal authentication failed.");
  return data.access_token;
}

export async function paypalRequest(path, options = {}) {
  const token = await getPaypalToken();
  const headers = { Authorization: "Bearer " + token, Accept: "application/json", ...(options.headers || {}) };
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(PAYPAL_BASE + path, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("PayPal API request failed:", response.status, data.name || data.error || "unknown error");
    throw new Error("PayPal could not complete the request. Check the Sandbox app and try again.");
  }
  return data;
}

export async function getUserFromRequest(req) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token || !SB || !process.env.SUPABASE_PUBLISHABLE_KEY) return null;
  const response = await fetch(SB + "/auth/v1/user", {
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + token }
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return user && user.id ? user : null;
}

export function getPlanIds() {
  try {
    const ids = JSON.parse(process.env.PAYPAL_PLAN_IDS || "{}");
    return ids && typeof ids === "object" ? ids : {};
  } catch { return {}; }
}

export function getPlanKey(planId) {
  return Object.entries(getPlanIds()).find(([, id]) => id === planId)?.[0] || "";
}

export async function saveSubscription(details, userId, planKey) {
  if (!SB || !process.env.SUPABASE_SECRET_KEY) throw new Error("Subscription storage is not configured.");
  const statusMap = {
    ACTIVE: "active",
    APPROVAL_PENDING: "pending",
    APPROVED: "pending",
    SUSPENDED: "suspended",
    CANCELLED: "cancelled",
    EXPIRED: "expired"
  };
  const status = statusMap[details.status] || "inactive";
  const row = {
    user_id: userId,
    provider: "paypal",
    provider_subscription_id: details.id,
    plan: planKey.split("_")[0],
    status,
    current_period_end: details.billing_info?.next_billing_time || null,
    updated_at: new Date().toISOString()
  };
  const response = await fetch(SB + "/rest/v1/subscriptions?on_conflict=provider_subscription_id", {
    method: "POST",
    headers: {
      apikey: process.env.SUPABASE_SECRET_KEY,
      Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify(row)
  });
  if (!response.ok) {
    console.error("Subscription save failed:", response.status);
    throw new Error("The subscription was confirmed by PayPal but could not be saved. Please contact support.");
  }
  return status;
}

export async function syncPaypalSubscription(subscriptionId, expectedUserId = "") {
  const details = await paypalRequest("/v1/billing/subscriptions/" + encodeURIComponent(subscriptionId));
  const ownerId = details.custom_id || "";
  const planKey = getPlanKey(details.plan_id);
  if (!ownerId || !planKey || (expectedUserId && ownerId !== expectedUserId)) {
    throw new Error("The PayPal subscription could not be matched to this account and plan.");
  }
  const status = await saveSubscription(details, ownerId, planKey);
  return { status, plan: planKey.split("_")[0], planKey };
}

export function isAdmin(user) {
  const admins = (process.env.ADMIN_EMAILS || "").toLowerCase().split(",").map(x => x.trim()).filter(Boolean);
  return !!user?.email && admins.includes(user.email.toLowerCase());
}
