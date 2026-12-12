const $ = id => document.getElementById(id);
const FREE_LIMIT = 3;

function usedCount() {
  try { return parseInt(localStorage.getItem("wt_used") || "0", 10) || 0; } catch { return 0; }
}
function addUse() {
  try { localStorage.setItem("wt_used", String(usedCount() + 1)); } catch {}
}
function updateLeft() {
  const left = Math.max(0, FREE_LIMIT - usedCount());
  $("freeLeft").textContent = left > 0 ? left + " free " + (left === 1 ? "rewrite" : "rewrites") + " left" : "Free rewrites used"; left + " free " + (left === 1 ? "rewrite" : "rewrites") + " left";
}

function lockOutput() {
  $("outputText").value = "A clearer version of your text would appear here, with the same meaning and a natural tone. Choose a plan to keep humanizing your writing and see the full result.";
  $("outWrap").classList.add("locked");
}

function openPlans() { $("planDialog").showModal(); }

function setPeriod(p) {
  document.querySelectorAll(".price").forEach(el => { el.textContent = "$" + el.dataset[p]; });
  document.querySelectorAll(".seg button").forEach(b => b.classList.toggle("on", b.dataset.period === p));
  $("billNote").textContent = p === "yearly" ? "Billed yearly" : "Billed monthly";
}

function choosePlan() {
  if (typeof user !== "undefined" && !user) {
    $("planDialog").close();
    $("authBtn").click();
    return;
  }
  $("planMsg").textContent = "Paid plans aren't open yet. Thanks for your interest!";
}

function updateCount() {
  $("count").textContent = `${$("inputText").value.length} / 5000`;
}

async function pasteText() {
  try {
    $("inputText").value = (await navigator.clipboard.readText()).slice(0, 5000);
    updateCount();
  } catch {
    $("inputText").focus();
    $("inputText").placeholder = "Press Ctrl + V to paste";
  }
}

function trySample() {
  $("inputText").value = "It is important to note that our team is committed to leveraging innovative solutions in order to enhance the overall customer experience.";
  updateCount();
}

async function humanizeText() {
  const text = $("inputText").value.trim();
  const output = $("outputText");
  if (!text) { output.value = "Paste some text first."; return; }

  if (usedCount() >= FREE_LIMIT) {
    lockOutput();
    openPlans();
    return;
  }

  $("go").disabled = true;
  output.value = "Humanizing your text...";
  try {
    const response = await fetch("/api/humanize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, style: $("style").value, strength: $("strength").value })
    });
    const data = await response.json();
    output.value = data.result || data.error;
    if (data.result) { addUse(); updateLeft(); }
  } catch {
    output.value = "Couldn't reach the server. Try again.";
  }
  $("go").disabled = false;
}

async function copyText() {
  try {
    await navigator.clipboard.writeText($("outputText").value);
    $("copy").textContent = "Copied";
  } catch {
    $("outputText").select();
    $("copy").textContent = "Press Ctrl + C";
  }
  setTimeout(() => $("copy").textContent = "Copy result", 2000);
}

updateLeft();
