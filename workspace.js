/* WriteTosin workspace extras. Loads after script.js and adds features without changing it. */
(function () {
  const $ = id => document.getElementById(id);
  const KEY = "wt_draft";

  /* word / character / reading-time stats */
  updateCount = function () {
    const t = $("inputText").value, w = words(t);
    const min = Math.max(1, Math.ceil(w / 200));
    $("count").textContent = w + " words · " + t.length + " / " + MAX + (w ? " · " + min + " min read" : "");
  };

  /* autosave (this device only) */
  const state = document.createElement("span");
  state.id = "saveState";
  $("count").before(state);
  let timer;
  function saveDraft() {
    try { localStorage.setItem(KEY, $("inputText").value); state.textContent = "Draft saved on this device"; }
    catch { state.textContent = "Autosave unavailable"; }
  }
  $("inputText").addEventListener("input", () => {
    state.textContent = "Saving…";
    clearTimeout(timer); timer = setTimeout(saveDraft, 600);
  });
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && !$("inputText").value) { $("inputText").value = saved; updateCount(); state.textContent = "Draft restored"; }
  } catch {}
  const baseClear = clearAll;
  clearAll = function () { baseClear(); try { localStorage.removeItem(KEY); } catch {} state.textContent = ""; hideDiff(); };

  /* word-level comparison */
  // DIFF-START
  function diffWords(a, b) {
    const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean);
    const key = w => w.toLowerCase().replace(/[^\p{L}\p{N}%]/gu, "");
    const n = A.length, m = B.length, W = m + 1;
    const dp = new Uint16Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      dp[i * W + j] = key(A[i]) === key(B[j]) ? dp[(i + 1) * W + j + 1] + 1 : Math.max(dp[(i + 1) * W + j], dp[i * W + j + 1]);
    const ops = []; let i = 0, j = 0;
    while (i < n && j < m) {
      if (key(A[i]) === key(B[j])) { ops.push(["=", B[j]]); i++; j++; }
      else if (dp[(i + 1) * W + j] >= dp[i * W + j + 1]) { ops.push(["-", A[i++]]); }
      else { ops.push(["+", B[j++]]); }
    }
    while (i < n) ops.push(["-", A[i++]]);
    while (j < m) ops.push(["+", B[j++]]);
    return ops;
  }
  // DIFF-END

  const box = document.createElement("div");
  box.id = "diffBox"; box.hidden = true;
  const h = document.createElement("h3"); h.textContent = "Changes";
  const hint = document.createElement("p"); hint.className = "note";
  hint.textContent = "Bold underlined words were added. Struck-through words were removed.";
  const out = document.createElement("div"); out.id = "diffOut";
  box.append(h, hint, out);
  $("result").querySelector(".cmp").after(box);

  function hideDiff() { box.hidden = true; if (showBtn) showBtn.textContent = "Show changes"; }
  function refreshDiff() {
    if (box.hidden) return;
    const a = $("origOut").classList.contains("empty") ? "" : $("origOut").textContent, b = $("outputText").value;
    out.textContent = "";
    if (!a || !b || $("outWrap").classList.contains("locked")) { out.textContent = "Rewrite some text first, then compare."; return; }
    diffWords(a, b).forEach(([t, w], idx) => {
      const el = t === "+" ? document.createElement("ins") : t === "-" ? document.createElement("del") : document.createElement("span");
      el.textContent = w; out.append(el, " ");
    });
  }
  $("outputText").addEventListener("input", refreshDiff);
  const baseHumanize = humanizeText;
  humanizeText = async function () { await baseHumanize(); refreshDiff(); };

  /* extra buttons */
  const mk = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.addEventListener("click", fn); return b; };
  const ready = () => $("outputText").value.trim() && !$("outWrap").classList.contains("locked");
  const showBtn = mk("Show changes", () => {
    box.hidden = !box.hidden; showBtn.textContent = box.hidden ? "Show changes" : "Hide changes"; refreshDiff();
  });
  const tools = document.createElement("div"); tools.className = "row tools";
  tools.append(
    showBtn,
    mk("Replace original", () => {
      if (!ready()) { setStatus("Rewrite some text first.", true); return; }
      $("inputText").value = $("outputText").value; updateCount(); saveDraft();
      setStatus("Your draft now holds the rewritten text. Signed-in rewrites stay in History.");
    }),
    mk("Regenerate", () => {
      if (!$("inputText").value.trim()) { setStatus("Paste or type some text first.", true); return; }
      humanizeText();
    }),
    mk("Download .txt", () => {
      if (!ready()) { setStatus("Rewrite some text first.", true); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([$("outputText").value], { type: "text/plain" }));
      a.download = "writetosin-rewrite.txt"; a.click(); URL.revokeObjectURL(a.href);
    })
  );
  $("copy").parentElement.after(tools);
  $("origCount").after(mk("Copy original", function () { const t = $("origOut").classList.contains("empty") ? "" : $("origOut").textContent; if (t) copyText(t, this); }));

  /* focus mode and shortcuts */
  const focusBtn = mk("Focus mode", () => {
    document.body.classList.toggle("focus");
    focusBtn.textContent = document.body.classList.contains("focus") ? "Exit focus (Esc)" : "Focus mode";
  });
  $("count").before(focusBtn);
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); if (!$("go").disabled) humanizeText(); }
    if (e.key === "Escape" && document.body.classList.contains("focus")) focusBtn.click();
  });
  $("go").title = "Shortcut: Ctrl + Enter";
  updateCount();
})();
