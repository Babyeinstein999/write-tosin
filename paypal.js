/* PayPal subscription checkout for WriteTosin. Loaded after script.js and workspace.js. */
(function () {
  const $ = id => document.getElementById(id);

  function selectedPeriod() {
    return document.querySelector(".seg button.on")?.dataset.period || "monthly";
  }

  window.choosePlan = async function (plan) {
    if (typeof user === "undefined" || !user) {
      $("planDialog").close();
      $("authBtn").click();
      return;
    }
    const planKey = plan + "_" + selectedPeriod();
    const message = $("planMsg");
    const container = $("paypalCheckout");
    container.hidden = false;
    container.textContent = "";
    message.textContent = "Preparing secure PayPal checkout…";
    try {
      const { data } = await db.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const response = await fetch("/api/paypal/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ plan: planKey })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.approveUrl) throw new Error(result.error || "PayPal checkout is not ready yet.");
      message.textContent = "Opening PayPal securely. Complete the subscription approval there.";
      window.location.assign(result.approveUrl);
    } catch (error) {
      message.textContent = error.message || "PayPal checkout couldn't be started.";
    }
  };

  async function handlePayPalReturn() {
    const params = new URLSearchParams(window.location.search);
    const subscriptionID = params.get("subscription_id");
    const resultType = params.get("paypal");
    if (!subscriptionID && !resultType) return;
    window.history.replaceState({}, document.title, window.location.pathname);
    $("planDialog").showModal();
    if (resultType === "cancelled") {
      $("planMsg").textContent = "Checkout cancelled. No subscription was activated.";
      return;
    }
    if (!subscriptionID) {
      $("planMsg").textContent = "PayPal returned without a subscription reference. Please contact support before trying again.";
      return;
    }
    $("planMsg").textContent = "PayPal returned your subscription. Verifying it securely…";
    try {
      const { data } = await db.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Please sign in again to verify your subscription.");
      const response = await fetch("/api/paypal/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ subscriptionID })
      });
      const verification = await response.json().catch(() => ({}));
      if (response.ok && verification.active) {
        $("planMsg").textContent = "Your " + verification.plan + " subscription is active. Your account access has been updated.";
        if (typeof refreshUsage === "function") await refreshUsage();
      } else if (response.status === 202) {
        $("planMsg").textContent = verification.message || "PayPal is still confirming your subscription. Access will update automatically.";
      } else {
        $("planMsg").textContent = verification.error || "We couldn't verify the subscription. Please contact support before paying again.";
      }
    } catch (error) {
      $("planMsg").textContent = error.message || "We couldn't verify your PayPal subscription yet.";
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", handlePayPalReturn);
  else handlePayPalReturn();
})();
