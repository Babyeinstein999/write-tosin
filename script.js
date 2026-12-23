const $ = id => document.getElementById(id);
const ADMIN_EMAILS = ["tosinaoloko@gmail.com"];
const FREE_LIMIT = 3;
const MAX = 5000;
const SAMPLE = "It is important to note that our team is committed to leveraging innovative solutions in order to enhance the overall customer experience.";

const TONES = [
  ["Student", "Clear and authentic, like strong coursework"],
  ["Standard", "Balanced, natural everyday writing"],
  ["Professional", "Polished and direct, for work"],
  ["Academic", "Formal and measured, never padded"],
  ["Blog", "Warm and conversational"],
  ["Casual", "Relaxed, like a message to a friend"],
  ["Creative", "Vivid and expressive"],
  ["Scientific", "Exact and objective"],
  ["Technical", "Precise and practical"]
];
const STRENGTHS = [
  ["Light", "Light polish", "Fixes grammar, punctuation and awkward phrasing. Keeps your structure."],
  ["Medium", "Medium edit", "Improves clarity, flow and readability. Keeps your meaning and order."],
  ["Strong", "Strong rewrite", "Rebuilds sentences and paragraphs. Keeps your facts, meaning and intent."]
];

function isAdmin() {
  return typeof user !== "undefined" && user && user.email && ADMIN_EMAILS.includes(user.email.toLowerCase());
}
function usedCount() { try { return parseInt(localStorage.getItem("wt_used") || "0", 10) || 0; } catch { return 0; } }
function addUse() { try { localStorage.setItem("wt_used", String(usedCount() + 1)); } catch {} }
const words = t => (t.trim().match(/\S+/g) || []).length;
const val = name => document.querySelector(`input[name="${name}"]:checked`).value;

function buildChoices(el, name, list, checked) {
  list.forEach(item => {
    const [value, label, desc] = item.length === 3 ? item : [item[0], item[0], item[1]];
    const wrap = document.createElement("label");
    wrap.className = "ch";
    const input = document.createElement("input");
    input.type = "radio"; input.name = name; input.value = value;
    if (value === checked) input.checked = true;
    const box = document.createElement("span");
    const b = document.createElement("b"); b.textContent = label;
    const s = document.createElement("small"); s.textContent = desc;
    box.append(b, s);
    wrap.append(input, box);
    el.append(wrap);
  });
}
buildChoices($("tones"), "style", TONES, "Student");
buildChoices($("strs"), "strength", STRENGTHS, "Medium");

function setStatus(text, isError) {
  $("status").textContent = text || "";
  $("status").className = isError ? "err" : "";
}

let serverUsage = null;
function renderUsage() {
  const signedIn = typeof user !== "undefined" && user;
  if (!signedIn) { serverUsage = null; $("freeLeft").textContent = "Sign in to get " + FREE_LIMIT + " free rewrites"; return; }
  if (!serverUsage) { $("freeLeft").textContent = ""; return; }
  if (serverUsage.plan === "admin") { $("freeLeft").textContent = "Admin: unlimited rewrites"; $("outWrap").classList.remove("locked"); return; }
  if (serverUsage.wordUsage) {
    const words = serverUsage.wordUsage;
    const format = value => Number(value || 0).toLocaleString();
    $("freeLeft").textContent = format(words.used) + " / " + format(words.limit) + " words used this month";
    $("outWrap").classList.remove("locked");
    return;
  }
  const left = Math.max(0, serverUsage.limit - serverUsage.used);
  $("freeLeft").textContent = left > 0 ? left + " free " + (left === 1 ? "rewrite" : "rewrites") + " left" : "Free rewrites used";
}
async function refreshUsage() {
  try {
    const { data: sess } = await db.auth.getSession();
    const token = sess.session ? sess.session.access_token : null;
    if (!token) return;
    const r = await fetch("/api/humanize", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ usageOnly: true }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.usage) { serverUsage = d.usage; renderUsage(); }
  } catch {}
}
function updateLeft() {
  renderUsage();
  if (typeof user !== "undefined" && user && !serverUsage) refreshUsage();
}

function updateCount() {
  const t = $("inputText").value;
  $("count").textContent = words(t) + " words · " + t.length + " / " + MAX;
}
function updateOutCount() {
  const t = $("outputText").value;
  $("outCount").textContent = t ? words(t) + " words" : "";
}
$("outputText").addEventListener("input", updateOutCount);

function lockOutput() {
  $("outputText").value = "A clearer version of your text would appear here, with the same meaning and your chosen tone. Choose a plan to keep going.";
  $("outWrap").classList.add("locked");
}
function openPlans() { $("planDialog").showModal(); }
function setPeriod(p) {
  document.querySelectorAll(".price").forEach(el => { el.textContent = "$" + el.dataset[p]; });
  document.querySelectorAll(".seg button").forEach(b => b.classList.toggle("on", b.dataset.period === p));
  $("billNote").textContent = p === "yearly" ? "Billed yearly" : "Billed monthly";
}
function choosePlan() {
  if (typeof user !== "undefined" && !user) { $("planDialog").close(); $("authBtn").click(); return; }
  $("planMsg").textContent = "Paid plans aren't open yet. Thanks for your interest!";
}

async function pasteText() {
  try {
    $("inputText").value = (await navigator.clipboard.readText()).slice(0, MAX);
    updateCount(); setStatus("");
  } catch {
    $("inputText").focus();
    setStatus("Your browser blocked clipboard access. Press Ctrl + V (or paste from the menu) inside the box.", true);
  }
}
function trySample() { $("inputText").value = SAMPLE; updateCount(); setStatus(""); }
function clearAll() {
  $("inputText").value = ""; $("outputText").value = "";
  $("origOut").textContent = "Your original text will appear here after you rewrite it.";
  $("origOut").classList.add("empty"); $("origCount").textContent = "";
  $("outWrap").classList.remove("locked");
  updateCount(); updateOutCount(); setStatus("");
}

function friendly(message) {
  const m = (message || "").toLowerCase();
  if (m.includes("quota") || m.includes("rate") || m.includes("exhausted") || m.includes("429")) return "The AI service is busy right now. Wait a minute and try again.";
  if (m.includes("1 to 5000")) return "Your text must be between 1 and 5,000 characters.";
  return message || "Something went wrong. Please try again.";
}

async function humanizeText() {
  const text = $("inputText").value.trim();
  if (!text) { setStatus("Paste or type some text first.", true); $("inputText").focus(); return; }
  if (text.length > MAX) { setStatus("Your text is over " + MAX + " characters. Please shorten it.", true); return; }

  const { data: sess } = await db.auth.getSession();
  const token = sess.session ? sess.session.access_token : null;
  if (!token) { setStatus("Please sign in to rewrite text. It's free to start.", true); $("authBtn").click(); return; }

  const go = $("go");
  go.disabled = true; go.setAttribute("aria-busy", "true");
  go.innerHTML = '<span class="spin" aria-hidden="true"></span>Humanizing...';
  setStatus("Working on your rewrite. This usually takes a few seconds.");
  $("outWrap").classList.remove("locked");

  try {
    const response = await fetch("/api/humanize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ text, style: val("style"), strength: val("strength") })
    });
    const data = await response.json().catch(() => ({}));
    if (data.usage) { serverUsage = data.usage; renderUsage(); }
    if (response.status === 403 && data.code === "LIMIT") {
      setStatus("You've used your free rewrites.", true); lockOutput(); openPlans();
    } else if (response.status === 403 && data.code === "WORD_LIMIT") {
      setStatus("You've reached your monthly word allowance. Choose a higher plan to continue.", true); openPlans();
    } else if (response.status === 401) {
      setStatus("Your session has expired. Please sign in again.", true);
    } else if (!response.ok || !data.result) {
      setStatus(friendly(data.error), true);
    } else {
      $("origOut").textContent = text; $("origOut").classList.remove("empty");
      $("origCount").textContent = words(text) + " words";
      $("outputText").value = data.result; updateOutCount();
      saveHistory(text, data.result);
      setStatus(data.warning || "Done. Review the result against your original before you use it.", !!data.warning);
      $("result").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  } catch {
    setStatus("Couldn't reach the server. Check your connection and try again.", true);
  }
  go.disabled = false; go.removeAttribute("aria-busy"); go.textContent = "Humanize text";
}

async function copyText(text, btn) {
  const t = typeof text === "string" ? text : $("outputText").value;
  const b = btn || $("copy");
  const label = b.textContent;
  try { await navigator.clipboard.writeText(t); b.textContent = "Copied"; }
  catch { b.textContent = "Press Ctrl + C"; if (!btn) $("outputText").select(); }
  setTimeout(() => { b.textContent = label; }, 2000);
}

/* history */
let historyRows = [];
async function saveHistory(original, rewritten) {
  if (typeof user === "undefined" || !user) return;
  await db.from("rewrites").insert({ original, rewritten, tone: val("style"), strength: val("strength") });
}
async function openHistory() {
  $("histList").textContent = "Loading...";
  $("histSearch").value = "";
  $("histDialog").showModal();
  const { data, error } = await db.from("rewrites")
    .select("id, original, rewritten, tone, strength, created_at")
    .order("created_at", { ascending: false }).limit(100);
  if (error) { $("histList").textContent = "Couldn't load your history. Please try again."; return; }
  historyRows = data;
  renderHistory();
}
function renderHistory() {
  const list = $("histList");
  const q = $("histSearch").value.trim().toLowerCase();
  const rows = historyRows.filter(r => !q || r.original.toLowerCase().includes(q) || r.rewritten.toLowerCase().includes(q));
  list.textContent = "";
  if (!historyRows.length) { list.textContent = "No saved rewrites yet. Humanize some text and it will appear here."; return; }
  if (!rows.length) { list.textContent = "No rewrites match your search."; return; }
  rows.forEach(row => {
    const item = document.createElement("div"); item.className = "hist-item";
    const meta = document.createElement("p"); meta.className = "hist-meta";
    meta.textContent = new Date(row.created_at).toLocaleString() + " · " + (row.tone || "") + " · " + (row.strength || "");
    const snip = document.createElement("p");
    snip.textContent = row.original.length > 140 ? row.original.slice(0, 140) + "…" : row.original;
    const actions = document.createElement("div"); actions.className = "hist-actions";
    const open = document.createElement("button"); open.type = "button"; open.textContent = "Open";
    open.onclick = () => {
      $("inputText").value = row.original; updateCount();
      $("origOut").textContent = row.original; $("origOut").classList.remove("empty");
      $("origCount").textContent = words(row.original) + " words";
      $("outputText").value = row.rewritten; updateOutCount();
      $("outWrap").classList.remove("locked");
      const t = document.querySelector(`input[name="style"][value="${row.tone}"]`); if (t) t.checked = true;
      const s = document.querySelector(`input[name="strength"][value="${row.strength}"]`); if (s) s.checked = true;
      $("histDialog").close(); $("result").scrollIntoView({ block: "start" });
    };
    const copy = document.createElement("button"); copy.type = "button"; copy.textContent = "Copy result";
    copy.onclick = () => copyText(row.rewritten, copy);
    const del = document.createElement("button"); del.type = "button"; del.textContent = "Delete";
    del.onclick = async () => {
      if (!confirm("Delete this rewrite from your history?")) return;
      const { error } = await db.from("rewrites").delete().eq("id", row.id);
      if (!error) { historyRows = historyRows.filter(r => r.id !== row.id); renderHistory(); }
    };
    actions.append(open, copy, del);
    item.append(meta, snip, actions); list.append(item);
  });
}

updateLeft(); updateCount();
