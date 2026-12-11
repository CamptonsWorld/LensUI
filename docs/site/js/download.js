// download.html: the Copy button next to the installer's SHA-256.
for (const b of document.querySelectorAll("[data-copy]")) {
  b.addEventListener("click", async () => {
    const text = document.querySelector(b.dataset.copy)?.textContent ?? "";
    try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { getSelection()?.selectAllChildren(document.querySelector(b.dataset.copy)); b.textContent = "Selected"; }
    setTimeout(() => { b.textContent = "Copy"; }, 1600);
  });
}
