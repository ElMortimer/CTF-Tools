const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

class ChallengeService {
  constructor(baseDir) {
    this.baseDir = baseDir;
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  listChallenges() {
    const dirs = fs.readdirSync(this.baseDir, { withFileTypes: true }).filter((d) => d.isDirectory());
    return dirs
      .map((dir) => {
        const challengeDir = path.join(this.baseDir, dir.name);
        const metadataPath = path.join(challengeDir, "challenge.json");
        if (!fs.existsSync(metadataPath)) return null;
        try {
          const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf-8"));
          return metadata;
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }

  createChallenge(payload) {
    const id = randomUUID();
    const safeName = (payload.name || "challenge").replace(/[^\w\-]+/g, "-").toLowerCase();
    const challengeDir = path.join(this.baseDir, `${safeName}-${id.slice(0, 8)}`);
    fs.mkdirSync(challengeDir, { recursive: true });
    ["artifacts", "loot", "scripts", "pcaps", "binaries"].forEach((dir) => {
      fs.mkdirSync(path.join(challengeDir, dir), { recursive: true });
    });
    fs.writeFileSync(path.join(challengeDir, "notes.md"), `# ${payload.name || "Challenge"}\n\n`);
    fs.writeFileSync(path.join(challengeDir, "findings.md"), "# Findings\n\n");

    const now = new Date().toISOString();
    const metadata = {
      id,
      name: payload.name || "Untitled Challenge",
      category: payload.category || "misc",
      target: payload.target || "",
      status: "active",
      path: challengeDir,
      createdAt: now,
      updatedAt: now
    };
    fs.writeFileSync(path.join(challengeDir, "challenge.json"), JSON.stringify(metadata, null, 2));
    return metadata;
  }

  updateChallenge(id, patch) {
    const challenge = this.listChallenges().find((item) => item.id === id);
    if (!challenge) throw new Error("Challenge not found");
    const metadataPath = path.join(challenge.path, "challenge.json");
    const next = { ...challenge, ...patch, updatedAt: new Date().toISOString() };
    fs.writeFileSync(metadataPath, JSON.stringify(next, null, 2));
    return next;
  }

  getChallenge(id) {
    return this.listChallenges().find((item) => item.id === id) || null;
  }

  deleteChallenge(id) {
    const challenge = this.getChallenge(id);
    if (!challenge) throw new Error("Challenge not found");
    fs.rmSync(challenge.path, { recursive: true, force: true });
    return { ok: true, id };
  }

  resolveSafePath(challengeId, relPath = ".") {
    const challenge = this.getChallenge(challengeId);
    if (!challenge) throw new Error("Challenge not found");
    const root = path.resolve(challenge.path);
    const target = path.resolve(root, relPath);
    const normalizedRoot = `${root.toLowerCase()}${path.sep}`;
    const normalizedTarget = target.toLowerCase();
    if (normalizedTarget !== root.toLowerCase() && !normalizedTarget.startsWith(normalizedRoot)) {
      throw new Error("Invalid path");
    }
    return { challenge, root, target };
  }
}

module.exports = { ChallengeService };
