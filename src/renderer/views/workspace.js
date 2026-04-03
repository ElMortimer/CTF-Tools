export function renderWorkspaceList(root, challenges, onSelect) {
  root.innerHTML = "";
  challenges.forEach((challenge) => {
    const row = document.createElement("button");
    row.className = "challenge-row";
    row.textContent = `${challenge.name} [${challenge.category}]`;
    row.onclick = () => onSelect(challenge);
    root.appendChild(row);
  });
}

export function renderFileList(root, entries, currentPath, onOpen, onGoUp) {
  root.innerHTML = "";
  const header = document.createElement("div");
  header.className = "file-path";
  header.textContent = `Path: ${currentPath}`;
  root.appendChild(header);

  if (currentPath !== ".") {
    const up = document.createElement("button");
    up.className = "file-row";
    up.textContent = "⬆ ..";
    up.onclick = () => onGoUp();
    root.appendChild(up);
  }

  entries
    .sort((a, b) => Number(b.isDirectory) - Number(a.isDirectory) || a.name.localeCompare(b.name))
    .forEach((entry) => {
      const row = document.createElement("button");
      row.className = "file-row";
      row.textContent = entry.isDirectory ? `📁 ${entry.name}` : `📄 ${entry.name}`;
      row.onclick = () => onOpen(entry);
      root.appendChild(row);
    });
}

