export function renderToolsStatus(root, payload) {
  if (!payload) return { mode: "empty" };
  root.innerHTML = "";
  root.classList.remove("tools-hidden");
  if (payload.runtimeOk === false) {
    const row = document.createElement("div");
    row.className = "tool-row";
    row.textContent = `WSL runtime error: ${payload.runtimeError || "Unknown error"}`;
    root.appendChild(row);

    const hint1 = document.createElement("div");
    hint1.className = "tool-row";
    hint1.textContent = "Try in Windows terminal: wsl --shutdown";
    root.appendChild(hint1);

    const hint2 = document.createElement("div");
    hint2.className = "tool-row";
    hint2.textContent = "Then: wsl --update && wsl -l -v";
    root.appendChild(hint2);
    return { mode: "error" };
  }
  const missing = payload.checks.filter((c) => !c.installed);
  if (missing.length === 0) {
    root.classList.add("tools-hidden");
    return { mode: "all_ok" };
  }
  missing.forEach((check) => {
    const row = document.createElement("div");
    row.className = "tool-row tool-row-missing";
    row.textContent = `MISSING ${check.tool}${check.path ? ` -> ${check.path}` : ""}`;
    root.appendChild(row);
  });
  return { mode: "missing", count: missing.length };
}
