const { execFile } = require("child_process");

function probeWsl() {
  return new Promise((resolve) => {
    execFile("wsl.exe", ["-e", "bash", "-lc", "echo WSL_OK"], { timeout: 10000 }, (error, stdout, stderr) => {
      if (error) {
        resolve({
          ok: false,
          message: (stderr || error.message || "Unknown WSL error").trim()
        });
        return;
      }
      resolve({ ok: stdout.includes("WSL_OK"), message: "" });
    });
  });
}

function checkWslTool(tool) {
  return new Promise((resolve) => {
    execFile("wsl.exe", ["-e", "bash", "-lc", `command -v ${tool}`], { timeout: 10000 }, (error, stdout, stderr) => {
      resolve({
        tool,
        installed: !error && Boolean(stdout.trim()),
        path: stdout.trim() || "",
        error: error ? (stderr || error.message || "").trim() : ""
      });
    });
  });
}

class ToolsService {
  async getStatus() {
    const tools = ["nmap", "ffuf", "feroxbuster", "sqlmap", "john", "hashcat", "binwalk", "exiftool"];
    const probe = await probeWsl();
    if (!probe.ok) {
      return {
        runtime: "wsl",
        runtimeOk: false,
        runtimeError: probe.message,
        checks: []
      };
    }
    const checks = await Promise.all(tools.map(checkWslTool));
    return { runtime: "wsl", runtimeOk: true, runtimeError: "", checks };
  }

  getBootstrapScript(profile = "base") {
    const baseTools = ["nmap", "ffuf", "sqlmap", "john", "hashcat", "binwalk", "exiftool", "ripgrep"];
    const webExtra = ["nikto", "gobuster"];
    const selected = profile === "web" ? [...baseTools, ...webExtra] : baseTools;
    return [
      "set +e",
      "sudo apt update",
      `sudo DEBIAN_FRONTEND=noninteractive apt install -y ${selected.join(" ")}`,
      "if command -v feroxbuster >/dev/null 2>&1; then echo 'feroxbuster already installed'; else echo 'feroxbuster not in default repos, skipping (install manually or via cargo)'; fi",
      "echo 'CTF toolkit profile installed.'"
    ].join(" ; ");
  }
}

module.exports = { ToolsService };
