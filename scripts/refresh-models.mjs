#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const fields = ["contextLength", "maxOutputTokens", "imageInput", "toolCalling", "reasoningEfforts", "defaultReasoningEffort", "cost"];

/**
 * Compares normalized public metadata without writing source files or opening
 * a PR. `classify` returns `"chat"`, `"non-chat"`, or `"retired"` for an id the
 * snapshot does not bundle, so the report separates an id that needs maintainer
 * review from one the picker already filters out or has retired.
 */
export function compareCatalogs(bundled, live, classify = () => "chat") {
  const baseline = new Map(bundled.map((model) => [model.id, model]));
  const discovered = new Map(live.map((model) => [model.id, model]));
  const unlisted = live.filter((model) => !baseline.has(model.id));
  const bucket = (kind) => unlisted.filter((model) => classify(model.id) === kind).map((model) => model.id).sort();
  return {
    added: bucket("chat"),
    filtered: bucket("non-chat"),
    retired: bucket("retired"),
    absent: bundled.filter((model) => !discovered.has(model.id)).map((model) => model.id).sort(),
    changes: live.flatMap((model) => {
      const previous = baseline.get(model.id);
      return previous ? fields.flatMap((field) => isDeepStrictEqual(previous[field], model[field])
        ? [] : [{ id: model.id, field, before: previous[field], after: model[field] }]) : [];
    }),
  };
}

function cell(value) {
  return String(value === undefined ? "omitted" : typeof value === "string" ? value : JSON.stringify(value))
    .replace(/[\r\n]/g, " ").replace(/\|/g, "\\|").replace(/`/g, "'");
}

export function formatReport(comparison, source, date) {
  const rows = comparison.changes.map(({ id, field, before, after }) =>
    `| ${cell(id)} | ${cell(field)} | ${cell(before)} | ${cell(after)} |`);
  return [
    `# Ampersand Bridge model metadata comparison — ${date}`,
    "",
    `Source: ${source}. Public USD metadata only; account-specific availability and pricing may differ.`,
    "New or absent IDs require maintainer review; this command never edits source or creates a PR.",
    "",
    `New IDs: ${comparison.added.map(cell).join(", ") || "none"}`,
    `New non-chat IDs filtered from the picker: ${comparison.filtered?.map(cell).join(", ") || "none"}`,
    `Retired IDs still served: ${comparison.retired?.map(cell).join(", ") || "none"}`,
    `Bundled IDs absent from the public catalog: ${comparison.absent.map(cell).join(", ") || "none"}`,
    "",
    ...(rows.length ? ["| Model | Field | Bundled | Public |", "| --- | --- | --- | --- |", ...rows]
      : ["No field drift detected among shared models."]),
    "",
  ].join("\n");
}

export async function fetchCatalog(fetchImpl = fetch, bundledIds = null) {
  const { AMPERSAND_ENDPOINTS, extensionUserAgent } = requireBundled("out/transport/protocol.js");
  const manifest = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const response = await fetchImpl(AMPERSAND_ENDPOINTS.models, {
    headers: { accept: "application/json", "User-Agent": extensionUserAgent(manifest.version, manifest.engines.vscode.replace(/^\^/, "")) },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`Public Ampersand Bridge catalog request failed (HTTP ${response.status})`);
  }
  const payload = await response.json();
  if (!Array.isArray(payload?.data) || payload.data.some((model) => !model || typeof model.id !== "string")) {
    throw new Error("Public Ampersand Bridge catalog has an invalid shape");
  }
  if (payload.data.some((model) => model.currency !== undefined && model.currency !== "usd")) {
    throw new Error("Public Ampersand Bridge catalog did not return USD pricing");
  }
  // A drift report must not silently substitute bundled values for missing live
  // fields. The strict schema applies to models the snapshot bundles; newly
  // added ids (a service can list entries with sparse metadata, for example an
  // audio transcription model with a null output ceiling) surface in the
  // report's "New IDs" section for maintainer review instead.
  const complete = (model) => Number.isSafeInteger(model.context_window) && model.context_window > 0
    && Number.isSafeInteger(model.max_output_tokens) && model.max_output_tokens > 0
    && Array.isArray(model.capabilities) && model.capabilities.every((capability) => typeof capability === "string")
    && Array.isArray(model.reasoning_efforts) && model.reasoning_efforts.every((effort) => typeof effort === "string")
    && (model.reasoning_efforts.length
      ? model.reasoning_efforts.includes(model.reasoning_effort_default)
      : model.reasoning_effort_default === undefined || model.reasoning_effort_default === null)
    && [model.input_per_1m, model.output_per_1m].every((rate) => rate !== undefined && rate !== null && rate !== ""
      && Number.isFinite(Number(rate)) && Number(rate) >= 0);
  const bundled = bundledIds === null ? null : new Set(bundledIds);
  if (payload.data.some((model) => (bundled === null || bundled.has(model.id)) && !complete(model))) {
    throw new Error("Public Ampersand Bridge metadata is incomplete; review its schema before comparing the snapshot");
  }
  return payload;
}

/** Formats a number literal with thousands separators, matching the bundled style. */
function numericLiteral(value) {
  const text = String(value);
  return text.length >= 6 ? text.replace(/\B(?=(\d{3})+(?!\d))/g, "_") : text;
}

/** Loads a compiled module, recompiling first when any source is newer than out/. */
function requireBundled(relative) {
  const resolved = path.join(root, relative);
  if (!existsSync(resolved) || srcNewerThan(resolved)) {
    const compiled = spawnSync("npm", ["run", "compile"], { cwd: root, encoding: "utf8" });
    if (compiled.status) {
      console.error(compiled.stderr);
      process.exit(compiled.status ?? 1);
    }
  }
  return require(resolved);
}

/** True when any TypeScript source is newer than the compiled target. */
function srcNewerThan(target) {
  const compiled = statSync(target).mtimeMs;
  const stack = [path.join(root, "src")];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (/\.(?:ts|mts)$/.test(entry.name) && statSync(full).mtimeMs > compiled) return true;
    }
  }
  return false;
}

/** Serializes one FALLBACK_MODEL_METADATA row; trailing-false flags are trimmed. */
function metadataRow(model) {
  return `  model(${JSON.stringify(model.id)}, ${numericLiteral(model.contextLength)}, ${numericLiteral(model.maxOutputTokens)}${model.imageInput ? ", true" : ""}),`;
}

/** Serializes one FALLBACK_REASONING_EFFORTS entry, or undefined when the model has no effort list. */
function effortsEntry(model) {
  if (!model.reasoningEfforts?.length) return undefined;
  const defaultEffort = model.defaultReasoningEffort ?? model.reasoningEfforts.at(-1);
  return `  ${JSON.stringify(model.id)}: { efforts: [${model.reasoningEfforts.map((effort) => JSON.stringify(effort)).join(", ")}], defaultEffort: ${JSON.stringify(defaultEffort)} },`;
}

/** Serializes one OFFICIAL_MODEL_COSTS row, or undefined when live pricing is absent. */
function costEntry(model) {
  if (!model.cost) return undefined;
  return `  ${JSON.stringify(model.id)}: { input: ${model.cost.input}, cacheRead: ${model.cost.cacheRead}, output: ${model.cost.output} },`;
}

/** Replaces a delimited source region between a start and end marker. */
function editRegion(source, startMarker, endMarker, next) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  if (start < 0 || end < 0) throw new Error("Bundled metadata region not found; review the source layout");
  const interiorStart = start + startMarker.length;
  return source.slice(0, interiorStart) + next + source.slice(end);
}

/** Rewrites bundled fallback regions from live metadata; only listed bundled IDs change. */
export function applyCatalog(sourceCatalog, sourcePricing, bundledIds, live) {
  const listed = new Set(bundledIds);
  const models = live.filter((model) => listed.has(model.id));
  const efforts = models.map(effortsEntry).filter((entry) => entry !== undefined).join("\n");
  const metadata = models.map(metadataRow).join("\n");
  const costs = models.map(costEntry).filter((entry) => entry !== undefined).join("\n");
  const nextCatalog = editRegion(
    editRegion(sourceCatalog,
      "const FALLBACK_REASONING_EFFORTS: Readonly<Record<string, {\n  readonly efforts: readonly ReasoningEffort[];\n  readonly defaultEffort: ReasoningEffort;\n}>> = {",
      "\n};",
      `\n${efforts}`),
    "export const FALLBACK_MODEL_METADATA: readonly AmpersandModelMetadata[] = [",
    "\n];",
    `\n${metadata}`);
  const nextPricing = editRegion(sourcePricing,
    "const OFFICIAL_MODEL_COSTS: Readonly<Record<string, ModelCost>> = {",
    "\n};",
    `\n${costs}`);
  return { catalog: nextCatalog, pricing: nextPricing };
}

const CHANGESET_SUMMARY = "Resync bundled model metadata with the live hosted catalog (contexts, output limits, image input, reasoning efforts, and USD pricing).";

function writeChangeset(date) {
  writeFileSync(path.join(root, ".changeset", `resync-model-metadata-${date}.md`),
    `---\n"ampersand-bridge-copilot-chat": patch\n---\n\n${CHANGESET_SUMMARY}\n`);
}

/** Applies live metadata to the bundled regions and writes the companion changeset. */
export function applyToSourceTree(live, date) {
  const catalogPath = path.join(root, "src/models/catalog.ts");
  const pricingPath = path.join(root, "src/models/pricing.ts");
  const { FALLBACK_MODELS } = requireBundled("out/models/catalog.js");
  const result = applyCatalog(readFileSync(catalogPath, "utf8"), readFileSync(pricingPath, "utf8"), FALLBACK_MODELS, live);
  writeFileSync(catalogPath, result.catalog);
  writeFileSync(pricingPath, result.pricing);
  writeChangeset(date);
  return result;
}

export async function main(args = process.argv.slice(2)) {
  let reportFile;
  let check = false;
  let apply = false;
  let pullRequest = false;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--check") check = true;
    else if (args[index] === "--apply" || args[index] === "--ci") apply = true;
    else if (args[index] === "--pr") { apply = true; pullRequest = true; }
    else if (args[index] === "--report-file" && args[index + 1] && !args[index + 1].startsWith("--")) reportFile = args[++index];
    else throw new Error("Usage: npm run refresh-models -- [--check] [--apply] [--pr] [--report-file path]");
  }
  const date = new Date().toISOString().slice(0, 10);
  const { FALLBACK_MODEL_METADATA, FALLBACK_MODELS, isAmpersandChatModel, isRetiredModel, modelCatalogFromApi } =
    requireBundled("out/models/catalog.js");
  const { AMPERSAND_ENDPOINTS } = requireBundled("out/transport/protocol.js");
  const livePayload = await fetchCatalog(undefined, FALLBACK_MODELS);
  const live = modelCatalogFromApi(livePayload);
  // Discovery drops non-chat families, but the report must still name a newly
  // listed one. Compare against every advertised id, using normalized metadata
  // where discovery kept it.
  const listed = new Map(live.map((model) => [model.id, model]));
  for (const model of livePayload.data) {
    const id = typeof model?.id === "string" ? model.id.trim().toLowerCase() : "";
    if (id && !listed.has(id)) listed.set(id, { id });
  }
  const comparison = compareCatalogs(FALLBACK_MODEL_METADATA, [...listed.values()], (id) =>
    isRetiredModel(id) ? "retired" : isAmpersandChatModel(id) ? "chat" : "non-chat");
  let report = formatReport(comparison, AMPERSAND_ENDPOINTS.models, date);
  if (apply && (comparison.changes.length)) {
    applyToSourceTree(live, date);
    report += "Applied bundled metadata changes for the drifted fields above; new and absent IDs still require maintainer review.\n";
  } else if (apply) {
    report += "No bundled metadata changes to apply.\n";
  }
  if (reportFile) writeFileSync(reportFile, report);
  process.stdout.write(report);
  if (pullRequest) {
    if (process.env.AMPERSAND_API_KEY === undefined && process.env.CI) {
      throw new Error("--pr requires AMPERSAND_API_KEY for an authenticated push context");
    }
    const branch = `resync/model-metadata-${date}`;
    const { execFileSync } = await import("node:child_process");
    const git = (gitArgs) => execFileSync("git", gitArgs, { cwd: root, encoding: "utf8" });
    git(["switch", "--create", branch]);
    git(["add", "src/", ".changeset/"]);
    git(["commit", "-m", "Resync model metadata"]);
    git(["push", "-u", "origin", branch]);
    execFileSync("gh", ["pr", "create", "--fill", "--body-file", reportFile ?? "/dev/stdin"], { cwd: root, stdio: "inherit" });
    git(["switch", "main"]);
  }
  if (check && (comparison.changes.length || comparison.added.length || comparison.absent.length)) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main().catch((error) => {
    console.error(error instanceof Error ? error.message : "Model comparison failed");
    process.exitCode = 1;
  });
}
