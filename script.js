const $ = id => document.getElementById(id);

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

  $("go").disabled = true;
  output.value = "Humanizing your text...";
  try {
    const response = await fetch("/api/humanize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, style: $("style").value })
    });
    const data = await response.json();
    output.value = data.result || data.error;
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
