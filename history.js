/* History upgrades: groups by date, sort, tone filter, rename, export. Loads after script.js. */
(function () {
  const $ = id => document.getElementById(id);
  let hasTitle = true;

  const bar = document.createElement("div");
  bar.className = "hbar";
  const sort = document.createElement("select"); sort.id = "histSort"; sort.setAttribute("aria-label", "Sort order");
  [["new", "Newest first"], ["old", "Oldest first"]].forEach(([v, t]) => sort.add(new Option(t, v)));
  const tone = document.createElement("select"); tone.id = "histTone"; tone.setAttribute("aria-label", "Filter by tone");
  tone.add(new Option("All tones", ""));
  TONES.forEach(t => tone.add(new Option(t[0], t[0])));
  const exp = document.createElement("button"); exp.type = "button"; exp.textContent = "Export (.txt)";
  const count = document.createElement("span"); count.id = "histCount";
  sort.addEventListener("change", () => renderHistory());
  tone.addEventListener("change", () => renderHistory());
  exp.addEventListener("click", () => {
    if (!historyRows.length) return;
    const text = historyRows.map(r => [
      (r.title || "Untitled") + " | " + new Date(r.created_at).toLocaleString() + " | " + (r.tone || "") + " | " + (r.strength || ""),
      "ORIGINAL:", r.original, "", "REWRITTEN:", r.rewritten
    ].join("\n")).join("\n\n----------------------------------------\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "writetosin-history.txt"; a.click(); URL.revokeObjectURL(a.href);
  });
  bar.append(sort, tone, exp, count);
  $("histSearch").parentElement.after(bar);

  const dayLabel = iso => {
    const d = new Date(iso), now = new Date();
    const start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(now) - start(d)) / 864e5);
    return diff === 0 ? "Today" : diff === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  };

  openHistory = async function () {
    $("histList").textContent = "Loading...";
    $("histSearch").value = "";
    $("histDialog").showModal();
    const cols = "id, original, rewritten, tone, strength, created_at";
    let r = await db.from("rewrites").select(cols + ", title").order("created_at", { ascending: false }).limit(200);
    if (r.error) { hasTitle = false; r = await db.from("rewrites").select(cols).order("created_at", { ascending: false }).limit(200); }
    if (r.error) { $("histList").textContent = "Couldn't load your history. Please try again."; return; }
    historyRows = r.data;
    renderHistory();
  };

  function openRow(row) {
    $("inputText").value = row.original; updateCount();
    $("origOut").textContent = row.original; $("origOut").classList.remove("empty");
    $("origCount").textContent = words(row.original) + " words";
    $("outputText").value = row.rewritten; updateOutCount();
    $("outWrap").classList.remove("locked");
    const t = document.querySelector(`input[name="style"][value="${row.tone}"]`); if (t) t.checked = true;
    const s = document.querySelector(`input[name="strength"][value="${row.strength}"]`); if (s) s.checked = true;
    $("histDialog").close(); $("result").scrollIntoView({ block: "start" });
  }

  renderHistory = function () {
    const list = $("histList");
    const q = $("histSearch").value.trim().toLowerCase(), tf = tone.value;
    let rows = historyRows.filter(r => (!tf || r.tone === tf) && (!q || r.original.toLowerCase().includes(q) || r.rewritten.toLowerCase().includes(q) || (r.title || "").toLowerCase().includes(q)));
    if (sort.value === "old") rows = rows.slice().reverse();
    list.textContent = "";
    count.textContent = rows.length + " of " + historyRows.length;
    if (!historyRows.length) { list.textContent = "No saved rewrites yet. Humanize some text and it will appear here."; return; }
    if (!rows.length) { list.textContent = "No rewrites match your search or filter."; return; }
    let last = "";
    rows.forEach(row => {
      const lab = dayLabel(row.created_at);
      if (lab !== last) { const h = document.createElement("h3"); h.className = "hday"; h.textContent = lab; list.append(h); last = lab; }
      const item = document.createElement("div"); item.className = "hist-item";
      const title = document.createElement("p"); title.className = "hist-title";
      const nameOf = () => row.title || (row.original.length > 50 ? row.original.slice(0, 50) + "…" : row.original);
      title.textContent = nameOf();
      const meta = document.createElement("p"); meta.className = "hist-meta";
      meta.textContent = new Date(row.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " · " + (row.tone || "") + " · " + (row.strength || "");
      const snip = document.createElement("p");
      snip.textContent = row.rewritten.length > 140 ? row.rewritten.slice(0, 140) + "…" : row.rewritten;
      const actions = document.createElement("div"); actions.className = "hist-actions";
      const mk = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.onclick = fn; return b; };
      const copy = mk("Copy result", () => copyText(row.rewritten, copy));
      actions.append(
        mk("Open", () => openRow(row)),
        copy,
        ...(hasTitle ? [mk("Rename", () => {
          const input = document.createElement("input"); input.value = row.title || ""; input.maxLength = 80; input.setAttribute("aria-label", "Draft name"); input.placeholder = "Name this draft";
          const save = mk("Save", async () => {
            const name = input.value.trim() || null;
            const { error } = await db.from("rewrites").update({ title: name }).eq("id", row.id);
            if (error) { input.setCustomValidity("x"); input.title = "Couldn't save the name"; return; }
            row.title = name; renderHistory();
          });
          input.addEventListener("keydown", e => { if (e.key === "Enter") save.click(); if (e.key === "Escape") renderHistory(); });
          title.replaceWith(input); input.focus(); save.textContent = "Save";
          actions.replaceChildren(save, mk("Cancel", () => renderHistory()));
        })] : []),
        mk("Delete", async () => {
          if (!confirm("Delete this rewrite from your history? This can't be undone.")) return;
          const { error } = await db.from("rewrites").delete().eq("id", row.id);
          if (!error) { historyRows = historyRows.filter(r => r.id !== row.id); renderHistory(); }
        })
      );
      item.append(title, meta, snip, actions); list.append(item);
    });
  };
})();
