#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SOURCES_PATH = path.join(ROOT, "sources.json");

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MEDIA_EXTS = new Set([
  ".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac",
  ".gif", ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".ico", ".zip", ".gz", ".psd",
  ".aep", ".pdf", ".woff", ".woff2", ".ttf", ".otf",
]);

function run(cmd, args, cwd = ROOT) {
  return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function shouldSkipName(name) {
  return name === ".git" || name === "node_modules" || name === "__pycache__" || name === ".DS_Store" || name.endsWith(".pyc");
}

function isFilteredFile(filePath, sizeBytes, opts) {
  if (opts.allowMedia) return false;
  if (sizeBytes > MAX_FILE_BYTES) return true;
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tar.gz")) return true;
  return MEDIA_EXTS.has(path.extname(lower));
}

function isExcludedRel(relPosix, excludeDirs) {
  if (!Array.isArray(excludeDirs) || excludeDirs.length === 0) return false;
  return excludeDirs.some((ex) => {
    const clean = ex.replace(/^\/+|\/+$/g, "");
    return relPosix === clean || relPosix.startsWith(`${clean}/`);
  });
}

function copyFiltered(src, dest, opts = {}, relPrefix = "") {
  const stat = fs.lstatSync(src);
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    const relPosix = relPrefix.replace(/\\/g, "/");
    if (relPosix && isExcludedRel(relPosix, opts.excludeDirs)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (shouldSkipName(entry)) continue;
      const nextRel = relPrefix ? `${relPrefix}/${entry}` : entry;
      copyFiltered(path.join(src, entry), path.join(dest, entry), opts, nextRel);
    }
  } else if (stat.isFile()) {
    if (isFilteredFile(src, stat.size, opts)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    const mode = stat.mode & 0o777;
    if (mode & 0o111) fs.chmodSync(dest, mode);
  }
}

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (shouldSkipName(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full);
    else if (entry.isFile()) count += 1;
  }
  return count;
}

function parseFrontmatter(mdText) {
  const match = mdText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const data = {};
  const lines = match[1].split(/\r?\n/);
  let activeKey = null;
  let blockLines = [];
  const flushBlock = () => {
    if (activeKey) {
      data[activeKey] = blockLines.join(" ").trim();
      activeKey = null;
      blockLines = [];
    }
  };
  for (const line of lines) {
    if (activeKey && (/^\s+/.test(line) || line.trim() === "")) {
      if (line.trim() !== "") blockLines.push(line.trim());
      continue;
    }
    flushBlock();
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim();
    if (/^[>|][+-]?$/.test(val)) {
      activeKey = key;
      blockLines = [];
    } else {
      data[key] = val.replace(/^['"]|['"]$/g, "").trim();
    }
  }
  flushBlock();
  return data;
}

function findSkillFiles(dir, relBase = "") {
  const found = [];
  if (!fs.existsSync(dir)) return found;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (shouldSkipName(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...findSkillFiles(full, rel));
    else if (entry.isFile() && entry.name.toLowerCase() === "skill.md") found.push({ full, rel: rel.replace(/\\/g, "/") });
  }
  return found.sort((a, b) => a.rel.localeCompare(b.rel));
}

function generateSkillIndex(name, spec, destDir) {
  const skills = findSkillFiles(destDir);
  const groups = new Map();
  for (const item of skills) {
    const dirRel = path.posix.dirname(item.rel);
    const topGroup = dirRel === "." ? "root" : dirRel.split("/")[0];
    if (!groups.has(topGroup)) groups.set(topGroup, []);
    const fm = parseFrontmatter(fs.readFileSync(item.full, "utf8"));
    const skillName = fm.name || (dirRel === "." ? name : path.posix.basename(dirRel));
    const desc = (fm.description || "Read entry SKILL.md for instructions.")
      .replace(/\|/g, "\\|").replace(/\s+/g, " ").trim().slice(0, 220);
    groups.get(topGroup).push({ skillName, rel: item.rel, desc });
  }
  const lines = [`# ${name} — Skill Index`, "", `Upstream: ${spec.repo}`, "", "Read **only** the specific `SKILL.md` needed for the current task.", ""];
  const sortedGroups = [...groups.keys()].sort((a, b) => a.localeCompare(b));
  for (const grp of sortedGroups) {
    if (sortedGroups.length > 1) lines.push(`## ${grp}`, "");
    lines.push("| Skill | Entry | Purpose |", "|---|---|---|");
    for (const row of groups.get(grp)) lines.push(`| \`${row.skillName}\` | [${row.rel}](${row.rel}) | ${row.desc} |`);
    lines.push("");
  }
  fs.writeFileSync(path.join(destDir, "INDEX.md"), lines.join("\n"), "utf8");
}

function cloneGitEngine(spec, srcTmp) {
  const branch = spec.branch || "main";
  const hasSparse = Array.isArray(spec.sparsePaths) && spec.sparsePaths.length > 0;
  if (hasSparse) {
    run("git", ["clone", "--depth", "1", "--filter=blob:none", "--no-checkout", "--branch", branch, spec.repo, srcTmp]);
    run("git", ["sparse-checkout", "init", "--cone"], srcTmp);
    run("git", ["sparse-checkout", "set", ...spec.sparsePaths], srcTmp);
    run("git", ["checkout"], srcTmp);
  } else {
    run("git", ["clone", "--depth", "1", "--branch", branch, spec.repo, srcTmp]);
  }
  return {
    branch,
    sha: run("git", ["rev-parse", "HEAD"], srcTmp),
    commitDate: run("git", ["show", "-s", "--format=%cI", "HEAD"], srcTmp),
  };
}

function syncEngine(name, spec, enginesRoot, tmpRoot) {
  const destDir = path.join(enginesRoot, name);
  const srcTmp = path.join(tmpRoot, `src-${name}`);
  fs.mkdirSync(srcTmp, { recursive: true });
  const meta = cloneGitEngine(spec, srcTmp);
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  for (const rule of spec.copies) {
    const srcPath = rule.from === "." ? srcTmp : path.join(srcTmp, rule.from);
    if (!fs.existsSync(srcPath)) throw new Error(`Missing upstream path "${rule.from}" in ${name}`);
    const destPath = rule.to === "." ? destDir : path.join(destDir, rule.to);
    copyFiltered(srcPath, destPath, { excludeDirs: spec.excludeDirs, allowMedia: spec.allowMedia });
  }
  if (spec.generateIndex) generateSkillIndex(name, spec, destDir);
  const entryFile = path.join(destDir, spec.entrySkill);
  if (!fs.existsSync(entryFile)) throw new Error(`Entry skill missing after sync for ${name}: ${entryFile}`);
  return {
    type: spec.type,
    repo: spec.repo,
    license: spec.license,
    entrySkill: spec.entrySkill,
    branch: meta.branch,
    sha: meta.sha,
    commitDate: meta.commitDate,
    fileCount: countFiles(destDir),
  };
}

function syncTrackedRuntimes(trackedSpec = {}) {
  const locked = {};
  for (const name of Object.keys(trackedSpec).sort()) {
    const info = trackedSpec[name];
    const branch = info.branch || "main";
    let sha = "";
    try {
      let out = run("git", ["ls-remote", info.repo, `refs/heads/${branch}`]);
      sha = out.split(/\s+/)[0] || "";
      if (!sha) {
        out = run("git", ["ls-remote", info.repo, "HEAD"]);
        sha = out.split(/\s+/)[0] || "";
      }
    } catch { sha = ""; }
    locked[name] = { repo: info.repo, branch, role: info.role, sha };
  }
  return locked;
}

function writeUpstreamWatch(manifest, lockPayload) {
  const watchPath = path.join(ROOT, manifest.watchFile || "UPSTREAM-WATCH.md");
  const lines = [
    "# Upstream Watch", "",
    `Auto-generated by \`scripts/sync.mjs\`. Locked snapshot timestamp: \`${lockPayload.updatedAt}\`.`, "",
    "## Vendored Software Engineering Skill Engines", "",
    "| Engine | Source | Ref | Files |", "|---|---|---|---|",
  ];
  for (const [name, info] of Object.entries(lockPayload.engines || {})) {
    lines.push(`| \`${name}\` | ${info.repo.replace(/\.git$/, "")} | \`${info.sha.slice(0, 12)}\` | ${info.fileCount} |`);
  }
  lines.push("", "## Tracked Runtime Repositories (SHA Watch)", "", "| Runtime | Repo | Branch | Latest SHA | Role |", "|---|---|---|---|---|");
  for (const [name, info] of Object.entries(lockPayload.trackedRuntimes || {})) {
    lines.push(`| \`${name}\` | ${info.repo.replace(/\.git$/, "")} | \`${info.branch}\` | ${info.sha ? `\`${info.sha.slice(0, 12)}\`` : "`unresolved`"} | ${info.role} |`);
  }
  lines.push("");
  fs.writeFileSync(watchPath, lines.join("\n"), "utf8");
}

function validateRepo(manifest) {
  const errors = [];
  const skillRoot = path.join(ROOT, "skills/super-dev");
  const coreSkill = path.join(skillRoot, "SKILL.md");
  if (!fs.existsSync(coreSkill)) errors.push("Missing core skills/super-dev/SKILL.md");
  else {
    const stat = fs.statSync(coreSkill);
    if (stat.size > 8192) errors.push(`Core SKILL.md exceeds 8192 bytes (${stat.size})`);
    const fm = parseFrontmatter(fs.readFileSync(coreSkill, "utf8"));
    if (fm.name !== "super-dev") errors.push(`Core SKILL.md frontmatter name must be "super-dev", got "${fm.name || ""}"`);
    if (!fm.description || fm.description.length < 40) errors.push("Core SKILL.md description missing or too short");
  }
  if (!fs.existsSync(path.join(skillRoot, "overrides/preferences.md"))) errors.push("Missing overrides/preferences.md");
  for (const rel of [
    "recommender/SKILL.md", "recommender/catalog.json", "t-app-macos-standards/SKILL.md", "dev-playbooks/INDEX.md",
    "dev-playbooks/fullstack-web-nextjs.md", "dev-playbooks/backend-api-postgres.md", "dev-playbooks/cloudflare-edge-workers.md",
    "dev-playbooks/macos-ios-swift-tapp.md", "dev-playbooks/electron-desktop-app.md", "dev-playbooks/tdd-debug-refactor-qa.md",
    "dev-playbooks/app-store-google-play-compliance.md",
    "store-compliance/app-review-readiness.template.json", "store-compliance/review-notes.template.md",
  ]) {
    if (!fs.existsSync(path.join(skillRoot, "companions", rel))) errors.push(`Missing companion: companions/${rel}`);
  }
  const catPath = path.join(skillRoot, "companions/recommender/catalog.json");
  if (fs.existsSync(catPath)) {
    try {
      const cat = JSON.parse(fs.readFileSync(catPath, "utf8"));
      for (const [id, pInfo] of Object.entries(cat.playbooks || {})) {
        if (!fs.existsSync(path.join(skillRoot, pInfo.file))) errors.push(`Missing playbook file for ${id}: ${pInfo.file}`);
      }
      for (const a of cat.archetypes || []) {
        if (!cat.playbooks?.[a.primaryPlaybook]) errors.push(`Archetype ${a.id} references unknown playbook ${a.primaryPlaybook}`);
        for (const ref of [...(a.templateRefs || []), ...(a.engineRefs || [])]) {
          if (!fs.existsSync(path.join(skillRoot, ref))) errors.push(`Archetype ${a.id} missing ref on disk: ${ref}`);
        }
      }
    } catch (e) { errors.push(`Invalid catalog.json: ${e.message}`); }
  }
  const lockPath = path.join(ROOT, manifest.lockFile);
  if (!fs.existsSync(lockPath)) errors.push(`Missing ${manifest.lockFile}`);
  else {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    for (const [name, spec] of Object.entries(manifest.engines)) {
      if (!lock.engines?.[name]) errors.push(`Engine ${name} missing from lockfile`);
      else if (!fs.existsSync(path.join(ROOT, manifest.enginesDir, name, spec.entrySkill))) errors.push(`Missing entrySkill for ${name}`);
    }
  }
  for (const sh of ["install.sh", "update.sh", "doctor.sh"]) {
    try { run("bash", ["-n", path.join(ROOT, "scripts", sh)]); } catch (e) { errors.push(`Bash check failed ${sh}: ${e.message}`); }
  }
  for (const js of ["sync.mjs", "recommend.mjs", "inspect.mjs", "store-check.mjs"]) {
    try { run(process.execPath, ["--check", path.join(ROOT, "scripts", js)]); } catch (e) { errors.push(`Node check failed ${js}: ${e.message}`); }
  }
  if (errors.length > 0) {
    console.error("Validation failed:");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`Validation passed: core SKILL.md, overrides, 7 dev playbooks, store-compliance templates, T-App standards, catalog, lockfile, and ${Object.keys(manifest.engines).length} engines verified.`);
}

function main() {
  const args = process.argv.slice(2);
  const manifest = JSON.parse(fs.readFileSync(SOURCES_PATH, "utf8"));
  if (args.includes("--validate")) { validateRepo(manifest); return; }
  let onlyEngine = null;
  const idx = args.indexOf("--engine");
  if (idx !== -1) onlyEngine = args[idx + 1];
  const enginesRoot = path.join(ROOT, manifest.enginesDir);
  const lockPath = path.join(ROOT, manifest.lockFile);
  let existingLock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : { schemaVersion: 1, engines: {}, trackedRuntimes: {} };
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "super-dev-sync-"));
  try {
    const nextEngines = { ...(existingLock.engines || {}) };
    const names = onlyEngine ? [onlyEngine] : Object.keys(manifest.engines).sort();
    for (const name of names) {
      console.log(`Syncing ${name}...`);
      const res = syncEngine(name, manifest.engines[name], enginesRoot, tmpRoot);
      nextEngines[name] = res;
      console.log(`  ok (${res.sha.slice(0, 12)}, ${res.fileCount} files)`);
    }
    const sorted = {};
    for (const k of Object.keys(nextEngines).sort()) sorted[k] = nextEngines[k];
    const trackedRuntimes = onlyEngine ? existingLock.trackedRuntimes || {} : syncTrackedRuntimes(manifest.trackedRuntimes);
    const unchanged =
      !onlyEngine &&
      Boolean(existingLock.updatedAt) &&
      fs.existsSync(path.join(ROOT, manifest.watchFile || "UPSTREAM-WATCH.md")) &&
      JSON.stringify({ engines: sorted, trackedRuntimes }) ===
        JSON.stringify({ engines: existingLock.engines || {}, trackedRuntimes: existingLock.trackedRuntimes || {} });
    if (unchanged) {
      console.log(`All engines & tracked runtimes unchanged; keeping existing ${path.relative(ROOT, lockPath)} and UPSTREAM-WATCH.md.`);
      return;
    }
    const lockPayload = { schemaVersion: 1, updatedAt: new Date().toISOString(), engines: sorted, trackedRuntimes };
    fs.writeFileSync(lockPath, JSON.stringify(lockPayload, null, 2) + "\n", "utf8");
    writeUpstreamWatch(manifest, lockPayload);
    console.log(`Wrote ${path.relative(ROOT, lockPath)} and UPSTREAM-WATCH.md`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}
main();
