const fs = require("fs");
const path = require("path");

class ScriptService {
  constructor(packDir) {
    this.packDir = packDir;
    fs.mkdirSync(this.packDir, { recursive: true });
  }

  listScripts() {
    const packs = fs
      .readdirSync(this.packDir)
      .filter((file) => file.endsWith(".json"))
      .map((file) => JSON.parse(fs.readFileSync(path.join(this.packDir, file), "utf-8")));
    return packs.flatMap((pack, packIndex) =>
      (pack.scripts || []).map((script) => ({
        ...script,
        pack: pack.id,
        packName: pack.name || pack.id,
        packIndex
      }))
    );
  }

  renderCommand(template, inputs) {
    return template.replace(/\{\{(\w+)(\|sh)?\}\}/g, (_, key, shellEscape) => {
      const raw = inputs[key];
      const value = raw == null ? "" : String(raw).trim().replace(/[\r\n]/g, " ");
      if (shellEscape) {
        return `'${value.replace(/'/g, `'\\''`)}'`;
      }
      return value;
    });
  }
}

module.exports = { ScriptService };
