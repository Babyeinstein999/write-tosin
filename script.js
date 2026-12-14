const $ = id => document.getElementById(id);
const ADMIN_EMAILS = ["tosinaoloko@gmail.com"];
function isAdmin() {
  return typeof user !== "undefined" && user && user.email && ADMIN_EMAILS.includes(user.email.toLowerCase());
}
const FREE_LIMIT = 3;

function usedCount() {
  try { return parseInt(localStorage.getItem("wt_used") || "0", 10) || 0; } catch { return 0; }
}
function addUse() {
  try { localStorage.setItem("wt_used", String(usedCount() + 1)); } catch {}
}
function updateLeft() {
  const left = Math.max(0, FREE_LIMIT - usedCount());
if (isAdmin()) { $("freeLeft").textContent = "Admin: unlimited rewrites"; $("outWrap").classList.remove("locked"); return; }
$("freeLeft").textContent = left > 0 ? left + " free " + (left === 1 ? "rewrite" : "rewrites") + " left" : "Free rewrites used";}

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

  if (!isAdmin() && usedCount() >= FREE_LIMIT) {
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
    if (data.result) { addUse(); updateLeft(); saveHistory(text, data.result); }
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
async function saveHistory(original, rewritten) {
  if (typeof user === "undefined" || !user) return;
  await db.from("rewrites").insert({
    original, rewritten,
    tone: $("style").value,
    strength: $("strength").value
  });
}

async function openHistory() {
  const list = $("histList");
  list.textContent = "Loading...";
  $("histDialog").showModal();

  const { data, error } = await db
    .from("rewrites")
    .select("id, original, rewritten, tone, strength, created_at")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) { list.textContent = "Couldn't load your history."; return; }
  if (!data.length) { list.textContent = "No saved rewrites yet. Humanize some text and it will appear here."; return; }

  list.textContent = "";
  data.forEach(row => {
    const item = document.createElement("div");
    item.className = "hist-item";

    const meta = document.createElement("p");
    meta.className = "hist-meta";
    meta.textContent = new Date(row.created_at).toLocaleString() + " · " + (row.tone || "") + " · " + (row.strength || "");

    const snippet = document.createElement("p");
    snippet.textContent = row.original.length > 140 ? row.original.slice(0, 140) + "…" : row.original;

    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "Open";
    open.onclick = () => {
      $("inputText").value = row.original;
      $("outputText").value = row.rewritten;
      $("outWrap").classList.remove("locked");
      updateCount();
      $("histDialog").close();
      $("tool").scrollIntoView({ behavior: "smooth" });
    };

    const del = document.createElement("button");
    del.type = "button";
    del.textContent = "Delete";
    del.onclick = async () => {
      const { error: delError } = await db.from("rewrites").delete().eq("id", row.id);
      if (!delError) item.remove();
    };

    const actions = document.createElement("div");
    actions.className = "hist-actions";
    actions.append(open, del);
    item.append(meta, snippet, actions);
    list.append(item);
  });
}
