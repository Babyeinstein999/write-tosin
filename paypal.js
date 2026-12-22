/* PayPal subscription checkout for WriteTosin. Loaded after script.js and workspace.js. */
(function () {
  const $ = id => document.getElementById(id);
  let sdkPromise;

  function selectedPeriod() {
    return document.querySelector(".seg button.on")?.dataset.period || "monthly";
  }

  function loadSdk(clientId) {
    if (window.paypal) return Promise.resolve();
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(clientId) + "&vault=true&intent=subscription&components=buttons";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("Couldn't load PayPal checkout. Please try again."));
      document.head.appendChild(script);
    });
    return sdkPromise;
  }

  window.choosePlan = async function (plan) {
    if (typeof user === "undefined" || !user) {
      $("planDialog").close();
      $("authBtn").click();
      return;
    }
    const planKey = plan + "_" + selectedPeriod();
    const container = $("paypalCheckout");
    const message = $("planMsg");
    container.hidden = false;
    container.textContent = "Preparing secure PayPal checkout…";
    message.textContent = "";
    try {
      const { data: sessionData } = await db.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const configResponse = await fetch("/api/paypal/config?plan=" + encodeURIComponent(planKey), {
        headers: { Authorization: "Bearer " + token }
      });
      const checkout = await configResponse.json().catch(() => ({}));
      if (!configResponse.ok) throw new Error(checkout.error || "PayPal checkout is not ready yet.");
      await loadSdk(checkout.clientId);
      container.textContent = "";
      await window.paypal.Buttons({
        style: { layout: "vertical", shape: "rect", label: "subscribe" },
        createSubscription: (_data, actions) => actions.subscription.create({
          plan_id: checkout.planId,
          custom_id: checkout.userId
        }),
        onApprove: async data => {
          message.textContent = "PayPal approved the subscription. Verifying it securely…";
          const response = await fetch("/api/paypal/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
            body: JSON.stringify({ subscriptionID: data.subscriptionID, plan: planKey })
          });
          const result = await response.json().catch(() => ({}));
          if (response.ok && result.active) {
            message.textContent = "Your " + result.plan + " subscription is active. Refresh the page to use your plan.";
          } else if (response.status === 202) {
            message.textContent = result.message || "PayPal is confirming your subscription. Your access will update automatically.";
          } else {
            message.textContent = result.error || "We couldn't verify the subscription yet. Please contact support before trying again.";
          }
        },
        onCancel: () => { message.textContent = "Checkout cancelled. No subscription was activated."; },
        onError: error => {
          console.error("PayPal checkout error:", error);
          message.textContent = "PayPal checkout couldn't be completed. Please try again.";
        }
      }).render(container);
    } catch (error) {
      container.textContent = "";
      message.textContent = error.message || "PayPal checkout is not ready yet.";
    }
  };
})();
