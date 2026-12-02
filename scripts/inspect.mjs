#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recommend } from "./recommend.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CATALOG_PATH = path.join(ROOT, "skills/super-dev/companions/recommender/catalog.json");

export function inspectRepo(targetDir) {
  const root = path.resolve(targetDir || process.cwd());
  if (!fs.existsSync(root)) throw new Error(`Path not found: ${root}`);

  const exists = (rel) => fs.existsSync(path.join(root, rel));
  const readJson = (rel) => {
    try { return JSON.parse(fs.readFileSync(path.join(root, rel), "utf8")); } catch { return null; }
  };
  const readText = (rel) => {
    try { return fs.readFileSync(path.join(root, rel), "utf8"); } catch { return ""; }
  };

  const pkg = readJson("package.json");
  const allDeps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
  const pyproject = readText("pyproject.toml") + "\n" + readText("requirements.txt");
  const hasXcode = fs.readdirSync(root).some((n) => n.endsWith(".xcodeproj") || n.endsWith(".xcworkspace"));

  const stacks = [];
  if (allDeps.next) stacks.push("nextjs");
  else if (allDeps.react) stacks.push("react");
  if (allDeps.electron || allDeps["electron-builder"] || allDeps["electron-forge"]) stacks.push("electron");
  if (allDeps.wrangler || exists("wrangler.toml") || exists("wrangler.jsonc") || exists("wrangler.json")) stacks.push("cloudflare-workers");
  if (allDeps["@supabase/supabase-js"] || exists("supabase")) stacks.push("supabase");
  if (allDeps["better-auth"]) stacks.push("better-auth");
  if (allDeps["drizzle-orm"] || allDeps.prisma) stacks.push("sql-orm");
  if (allDeps.turbo || exists("turbo.json")) stacks.push("turborepo");
  if (/fastapi/i.test(pyproject)) stacks.push("fastapi");
  else if (exists("pyproject.toml") || exists("requirements.txt")) stacks.push("python");
  if (exists("Package.swift") || hasXcode) stacks.push("swift-apple");
  if (exists("Dockerfile") || exists(".github/workflows")) stacks.push("ci-docker");
  if (stacks.length === 0 && pkg) stacks.push("nodejs");
  if (stacks.length === 0) stacks.push("general");

  let queryHint = stacks.join(" ");
  if (stacks.includes("swift-apple")) queryHint = "swift swiftui macos xcode concurrency";
  else if (stacks.includes("electron")) queryHint = "electron desktop app ipc codesign";
  else if (stacks.includes("cloudflare-workers")) queryHint = "cloudflare workers durable objects wrangler";
  else if (stacks.includes("fastapi")) queryHint = "fastapi python uv ruff";
  else if (stacks.includes("nextjs")) queryHint = "nextjs react vercel rsc performance";
  else if (stacks.includes("turborepo")) queryHint = "turborepo monorepo caching";
  else if (stacks.includes("supabase")) queryHint = "supabase postgres rls schema";

  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  const rec = recommend(catalog, { query: queryHint });

  return {
    root,
    stacks,
    scripts: pkg?.scripts || {},
    hygiene: {
      hasGitignore: exists(".gitignore"),
      hasLockfile: exists("package-lock.json") || exists("bun.lock") || exists("bun.lockb") || exists("pnpm-lock.yaml") || exists("uv.lock") || exists("Package.resolved"),
      hasCI: exists(".github/workflows"),
    },
    recommendation: rec,
  };
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "super-dev-inspect-"));
  try {
    const nextDir = path.join(tmp, "web");
    fs.mkdirSync(nextDir, { recursive: true });
    fs.writeFileSync(path.join(nextDir, "package.json"), JSON.stringify({ dependencies: { next: "15.0.0", react: "19.0.0" }, scripts: { build: "next build", test: "vitest run" } }));
    const swiftDir = path.join(tmp, "mac");
    fs.mkdirSync(swiftDir, { recursive: true });
    fs.writeFileSync(path.join(swiftDir, "Package.swift"), "// swift-tools-version:6.0\n");
    const pyDir = path.join(tmp, "api");
    fs.mkdirSync(pyDir, { recursive: true });
    fs.writeFileSync(path.join(pyDir, "pyproject.toml"), "[project]\ndependencies = [\"fastapi\"]\n");

    const r1 = inspectRepo(nextDir);
    const r2 = inspectRepo(swiftDir);
    const r3 = inspectRepo(pyDir);
    if (!r1.stacks.includes("nextjs") || r1.recommendation.archetype.id !== "nextjs-react-vercel") throw new Error(`Next detect mismatch: ${JSON.stringify(r1)}`);
    if (!r2.stacks.includes("swift-apple") || r2.recommendation.archetype.id !== "swiftui-macos-ios-native") throw new Error(`Swift detect mismatch: ${JSON.stringify(r2)}`);
    if (!r3.stacks.includes("fastapi") || r3.recommendation.archetype.id !== "python-fastapi-uv") throw new Error(`FastAPI detect mismatch: ${JSON.stringify(r3)}`);
    console.log("inspect self-test passed: nextjs, swift-apple, and fastapi stacks detected & routed cleanly.");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isEntry) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) { runSelfTest(); process.exit(0); }
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: super-dev-inspect [repo-dir] [--json] [--self-test]");
    process.exit(0);
  }
  const target = args.find((a) => !a.startsWith("-")) || process.cwd();
  const res = inspectRepo(target);
  if (args.includes("--json")) console.log(JSON.stringify(res, null, 2));
  else {
    console.log(`=== super-dev Repo Inspection: ${res.root} ===`);
    console.log(`Stacks:   ${res.stacks.join(", ")}`);
    console.log(`Hygiene:  gitignore=${res.hygiene.hasGitignore} · lockfile=${res.hygiene.hasLockfile} · CI=${res.hygiene.hasCI}`);
    console.log(`Playbook: ${res.recommendation.primaryPlaybook.file}`);
    console.log(`Matched:  ${res.recommendation.archetype.id}`);
    for (const f of [...res.recommendation.readFirst, ...res.recommendation.engineRefs]) console.log(`  - ${f}`);
  }
}
