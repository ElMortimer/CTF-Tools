const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

class ArtifactService {
  createRun(challengePath, payload) {
    const runId = randomUUID();
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    const artifactsDir = path.join(challengePath, "artifacts");
    fs.mkdirSync(artifactsDir, { recursive: true });
    const outputFile = path.join(artifactsDir, `${ts}-${runId.slice(0, 8)}.log`);
    fs.writeFileSync(outputFile, payload.output || "", "utf-8");

    const runEntry = {
      id: runId,
      timestamp: new Date().toISOString(),
      command: payload.command,
      sessionId: payload.sessionId || "",
      exitCode: payload.exitCode ?? null,
      outputFile
    };

    fs.appendFileSync(path.join(artifactsDir, "runs.jsonl"), JSON.stringify(runEntry) + "\n", "utf-8");
    return runEntry;
  }

  listRuns(challengePath) {
    const logPath = path.join(challengePath, "artifacts", "runs.jsonl");
    if (!fs.existsSync(logPath)) return [];
    const lines = fs.readFileSync(logPath, "utf-8").split("\n").filter(Boolean);
    return lines.map((line) => JSON.parse(line)).reverse();
  }
}

module.exports = { ArtifactService };
