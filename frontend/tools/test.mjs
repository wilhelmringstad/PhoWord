import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FOLDERS = { unit: ["tests/unit"], browser: ["tests/e2e"], all: ["tests/unit", "tests/e2e"] };

const kind = process.argv[2] || "all";
const folders = FOLDERS[kind];
if (!folders) {
  console.error("Use: node tools/test.mjs unit | browser | all");
  process.exit(1);
}

const files = folders.flatMap((folder) =>
  readdirSync(join(ROOT, folder))
    .filter((name) => /\.test\.m?js$/.test(name))
    .sort()
    .map((name) => join(folder, name))
);

const result = spawnSync(process.execPath, ["--test", ...process.argv.slice(3), ...files], { cwd: ROOT, stdio: "inherit" });
process.exit(result.status === null ? 1 : result.status);
