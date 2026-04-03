function groupByCategory(items) {
  const map = {};
  items.forEach((s) => {
    const cat = s.category || "misc";
    if (!map[cat]) map[cat] = [];
    map[cat].push(s);
  });
  return Object.keys(map)
    .sort()
    .map((cat) => ({ category: cat, scripts: map[cat].sort((a, b) => a.name.localeCompare(b.name)) }));
}

export function renderScripts(root, scripts, selectedCategory, onPickCategory, onPick, activeScriptId) {
  root.innerHTML = "";

  const toolbar = document.createElement("div");
  toolbar.className = "script-toolbar";

  const label = document.createElement("label");
  label.className = "script-filter-label";
  label.textContent = "Category";
  const select = document.createElement("select");
  select.className = "script-category-select";
  const categories = ["all", ...new Set(scripts.map((s) => s.category || "misc").sort())];
  categories.forEach((cat) => {
    const option = document.createElement("option");
    option.value = cat;
    option.textContent = cat === "all" ? "All categories" : cat;
    if (cat === selectedCategory) option.selected = true;
    select.appendChild(option);
  });
  select.onchange = () => onPickCategory(select.value);
  label.appendChild(select);
  toolbar.appendChild(label);

  const count = document.createElement("span");
  count.className = "script-count";
  toolbar.appendChild(count);
  root.appendChild(toolbar);

  const filtered =
    selectedCategory === "all" ? scripts : scripts.filter((s) => (s.category || "misc") === selectedCategory);

  count.textContent = `${filtered.length} script${filtered.length === 1 ? "" : "s"}`;

  const byPack = new Map();
  filtered.forEach((s) => {
    const id = s.pack || "other";
    if (!byPack.has(id)) {
      byPack.set(id, { packName: s.packName || id, items: [] });
    }
    byPack.get(id).items.push(s);
  });

  const packOrder = [...byPack.entries()].sort((a, b) => {
    const ia = a[1].items[0]?.packIndex ?? 0;
    const ib = b[1].items[0]?.packIndex ?? 0;
    if (ia !== ib) return ia - ib;
    return a[1].packName.localeCompare(b[1].packName);
  });

  packOrder.forEach(([packId, { packName, items }]) => {
    const details = document.createElement("details");
    details.className = "script-pack";
    details.open = true;

    const summary = document.createElement("summary");
    summary.className = "script-pack-summary";
    summary.textContent = packName;
    const badge = document.createElement("span");
    badge.className = "script-pack-badge";
    badge.textContent = String(items.length);
    summary.appendChild(badge);
    details.appendChild(summary);

    const body = document.createElement("div");
    body.className = "script-pack-body";

    groupByCategory(items).forEach(({ category, scripts: catScripts }) => {
      const block = document.createElement("div");
      block.className = "script-category-block";

      const catLabel = document.createElement("div");
      catLabel.className = "script-category-title";
      catLabel.textContent = category;
      block.appendChild(catLabel);

      const grid = document.createElement("div");
      grid.className = "script-grid";
      catScripts.forEach((script) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "script-card";
        if (activeScriptId && script.id === activeScriptId) btn.classList.add("active");

        const title = document.createElement("span");
        title.className = "script-card-title";
        title.textContent = script.name;
        btn.appendChild(title);

        if (script.description) {
          const desc = document.createElement("span");
          desc.className = "script-card-desc";
          desc.textContent = script.description;
          btn.appendChild(desc);
        }

        btn.onclick = () => onPick(script);
        grid.appendChild(btn);
      });
      block.appendChild(grid);
      body.appendChild(block);
    });

    details.appendChild(body);
    root.appendChild(details);
  });
}

export function renderScriptInputs(root, script, onRun) {
  root.innerHTML = "";
  if (!script) return;
  const form = document.createElement("form");
  form.className = "script-form";
  const inputs = {};
  (script.inputs || []).forEach((field) => {
    const wrap = document.createElement("div");
    wrap.className = "script-field";
    const label = document.createElement("label");
    label.textContent = field.label;
    const input = document.createElement("input");
    input.name = field.id;
    input.placeholder = field.placeholder || "";
    input.required = Boolean(field.required);
    input.autocomplete = "off";
    label.appendChild(input);
    wrap.appendChild(label);
    form.appendChild(wrap);
    inputs[field.id] = input;
  });

  const preview = document.createElement("pre");
  preview.className = "script-preview";
  preview.textContent = "";

  const run = document.createElement("button");
  run.type = "submit";
  run.className = "script-run-btn";
  run.textContent = "Run in active terminal";

  const updatePreview = async () => {
    const values = {};
    Object.keys(inputs).forEach((key) => {
      values[key] = inputs[key].value;
    });
    try {
      preview.textContent = await window.api.scripts.render(script.commandTemplate, values);
    } catch {
      preview.textContent = "";
    }
  };

  Object.values(inputs).forEach((input) => {
    input.addEventListener("input", updatePreview);
  });

  form.appendChild(preview);
  form.appendChild(run);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const values = {};
    Object.keys(inputs).forEach((key) => {
      values[key] = inputs[key].value;
    });
    onRun(script, values);
  };

  root.appendChild(form);
  updatePreview();
}
