# Development

## Prerequisites

- Node.js 22, 24, or 26 (CI matrix)
- npm; `package-lock.json` is authoritative

```bash
npm ci          # clean dependency install
npm test        # clean compile, then all node:test suites
npm run package # full validation plus VSIX packaging
```

Run `npm test` for code changes. Also run `npm run package` when changing the
manifest, packaging rules, dependencies, or release-facing content. Press F5
with the repository launch configuration for an Extension Development Host.

## Live checks

Ampersand Bridge talks to the public [ai&](https://docs.aiand.com) API. In the
Extension Development Host, add a provider entry in Manage Language Models with
a real ai& API key, then run **Ampersand Bridge: Test Inference**,
**Refresh Models**, and **Show Usage and Credits**. Optionally put
`AMPERSAND_API_KEY` in a git-ignored `.env` for the model-resync script:

```bash
node scripts/refresh-models.mjs            # report drift only
node scripts/refresh-models.mjs --apply    # edit bundled metadata + changeset
node scripts/refresh-models.mjs --pr       # open a resync pull request
```

The script probes the live `/v1/models` catalog (with models.dev as
supplemental metadata), recompiles `out/` when sources are newer than the
build, and never prints or stores the key.

## Architecture

```mermaid
flowchart TD
  subgraph VSCODE["VS Code"]
    UI[Chat UI] ---|prepareLanguageModelChat| PROV[AmpersandProvider]
    CMD[Commands<br/>ampersandBridge.*] --- PROV
    INLINE[InlineCompletions<br/>autocomplete/] --- PROV
    SB[Status Bar<br/>renderUsageStatus] ---|onDidChangeUsage| SNAP[AmpersandUsageSnapshot]
  end

  subgraph STATE["globalState (Memento)"]
    CAT[(ampersandBridge.entryCatalogs.v1)]
    DEV[(models.dev metadata<br/>TTL 6h)]
    USAGE[(ampersandBridge.entryUsage.v1)]
  end

  subgraph SERVICE["Hosted model API"]
    MODELS["GET /v1/models"]
    CHAT["POST /v1/chat/completions<br/>SSE stream"]
    BALANCE["GET /billing/balance"]
  end

  PROV -->|"Bearer API key"| MODELS
  PROV -->|"Bearer API key, stream:true"| CHAT
  INLINE -->|"Bearer API key"| CHAT
  PROV -->|"Bearer API key"| BALANCE

  MODELS --> ENRICH["modelCatalogFromApi + models.dev"]
  ENRICH --- CAT
  CHAT --> PARSE["ChatCompletionStreamParser<br/>text / thinking / tool-call / usage"]
  PARSE --- SNAP
  SNAP --- USAGE
  SNAP --- SB
```

Key properties:

- Native provider entries carry only a VS Code-owned API key; the extension
  keeps provisioned keys only in memory and tracks no entry identifiers. The
  editor namespaces model identifiers per entry group.
- The live `/v1/models` response, including an empty directory, is
  authoritative for that credential and persisted per key fingerprint. A refused
  key (HTTP 401/403) lists no models. Cached or fallback models are served only
  when a refresh fails.
- Streaming is incremental. A request-scoped reporter emits thinking before
  text, closes it before tools and at every terminal path, and assigns
  distinct fallback call IDs. The SSE parser joins indexed and ID-only
  fragments for parallel tools and accepts CRLF split across transport chunks.
- The service streams reasoning under `delta.reasoning` (verified live
  2026-10-09); the parser also accepts the `reasoning_content` spelling some
  dialects use.
- Balance usage is fetched live per entry and never persisted; only locally
  tracked token/cost activity survives restarts, scoped per credential.
- Retries are pre-stream only, on network errors and HTTP 429/502/503/504, and
  never retry cancellation or a started stream.

## Provider invariants

- Use the fixed endpoints from `src/transport/protocol.ts` with the extension's
  own user agent.
- Treat a successful live `/v1/models` response as authoritative for that key.
- Never widen a live per-model reasoning-effort list with metadata, and never
  send an effort outside the list.
- Do not guess model prices or send undocumented request fields.
- Keep prompts, tool arguments, responses, and keys out of logs and fixtures.

## Shared kit

`src/kit/` is the
[copilot-chat-kit](https://github.com/copilot-chat-userland/kit) git submodule
shared by every Copilot Chat provider extension, so a fresh clone needs
`git clone --recurse-submodules` or `git submodule update --init`.
[Developing an extension](https://github.com/copilot-chat-userland/kit/blob/main/docs/extension-development.md#shared-kit)
covers bumping the kit and what belongs there instead of in this repository.

## Release flow

User-visible changes include a Changeset:

```bash
npm run changeset
```

Merging the version pull request publishes
`grikomsn.ampersand-bridge-copilot-chat` to the Visual Studio Marketplace and
attaches the VSIX to a GitHub release.
[Release workflow](https://github.com/copilot-chat-userland/kit/blob/main/docs/extension-development.md#release-workflow)
covers the shared pipeline and what the package contains.

## Sources

- [ai& API keys](https://console.aiand.com/settings/api-keys)
- [models.dev](https://models.dev/)
