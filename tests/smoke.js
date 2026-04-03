const fs = require("fs");
const path = require("path");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const root = path.resolve(__dirname, "..");
const requiredFiles = [
  "main.js",
  "preload.js",
  "renderer.js",
  "script-packs/base-recon.json",
  "script-packs/base-web.json",
  "script-packs/base-crypto.json",
  "script-packs/base-pwn.json",
  "script-packs/base-forensics.json",
  "script-packs/base-rev.json",
  "script-packs/base-misc.json",
  "script-packs/base-encoding.json",
  "script-packs/base-network.json",
  "script-packs/base-osint.json",
  "src/main/services/session-manager.js",
  "src/main/services/challenge-service.js",
  "src/main/services/artifact-service.js"
];

requiredFiles.forEach((file) => {
  assert(fs.existsSync(path.join(root, file)), `Missing required file: ${file}`);
});

const pack = JSON.parse(fs.readFileSync(path.join(root, "script-packs/base-recon.json"), "utf-8"));
assert(Array.isArray(pack.scripts) && pack.scripts.length > 0, "Recon pack should include scripts");

console.log("Smoke checks passed.");
