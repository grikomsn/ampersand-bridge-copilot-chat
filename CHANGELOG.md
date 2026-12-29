# Changelog

## 2.1.8

### Patch Changes

- d769d4e: Add GLM 5.4 to the bundled catalog with its live limits, image input, reasoning efforts, and USD pricing.

## 2.1.7

### Patch Changes

- fb44c4f: Point repository, support, and documentation links at the new `copilot-chat-userland/ampersand-bridge` home. The Marketplace extension ID is unchanged.

## 2.1.6

### Patch Changes

- 9a0ca24: Add DeepSeek V4.1 Flash 1214 to the bundled catalog, retire Kimi K3 ahead of its 2027-01-05 end of support, and resync bundled model limits and reasoning efforts with the live hosted catalog.

## 2.1.5

### Patch Changes

- 9cb0ddf: Keep the release workflow publishing with changesets/action v2 (renamed `version-script`, `commit-message`, `pr-title`, and `push-with-git-cli` inputs plus the `has-changesets` output), and bump `@vscode/vsce` to 4.1.1.

## 2.1.4

### Patch Changes

- e0ce0df: Keep speech-to-text models out of the chat picker and drop them from persisted catalog snapshots.

## 2.1.3

### Patch Changes

- 5eacad8: Add Amazon Ergo to the bundled catalog and retire Motif 3 ahead of its 2026-12-17 end of support.
- a3c6d15: Resync bundled model metadata with the live hosted catalog (contexts, output limits, image input, reasoning efforts, and USD pricing).

## 2.1.2

### Patch Changes

- 243f787: Resync bundled model metadata with the live hosted catalog (contexts, output limits, image input, reasoning efforts, and USD pricing).

## 2.1.1

### Patch Changes

- a1ecb9b: Forward tool-result images and tighten error details
  
  - Vision models now receive images returned by tools (for example screenshots) after every parallel tool call settles; text-only models keep a placeholder.
  - HTTP errors show only a bounded, provider-authored message from structured error bodies; raw response bodies are never echoed.
  - Inline suggestions also strip code fences that some models wrap around completions.
  
  Shared provider plumbing now comes from the copilot-chat-kit submodule, so fixes land in every Copilot Chat provider extension at once.
- e86834b: Retire the `qwen/qwen3.6-27b` model ahead of its December 2, 2026 end of support on the ai& service. The id is filtered from the model picker, the inline-suggestion candidate list, and persisted per-credential snapshots; `qwen/qwen3.8-27b` remains the recommended replacement.

## 2.1.0

### Minor Changes

- 9757ae6: Retire DeepSeek V4.1 Flash. The hosted catalog removed `deepseek-ai/deepseek-v4.1-flash` after its 2026-11-06 end of support, so it now leaves the model picker, the fallback catalog, the inline-suggestion candidate list, and persisted per-credential snapshots. Its replacement, `deepseek-ai/deepseek-v4.1-flash-1017`, becomes the default inline-suggestions model, and a stored `ampersandBridge.inlineSuggestionsModel` naming any retired id now falls back to that default instead of failing silently.

## 2.0.8

### Patch Changes

- d7433fc: Stabilize reasoning segment identity so thinking stays in one bubble

  The chat renderer assigns fallback ids and timing to id-less thinking
  parts as they render; the next delta then reads as a different reasoning
  run and the model stops merging, splitting one reasoning stream into a
  bubble per delta ("thinking cut off"). Reporters now send a stable
  request-scoped segment id on every thinking part, keeping all deltas of
  a segment mergeable for the whole stream.

## 2.0.7

### Patch Changes

- 90af866: Keep streamed reasoning in one thinking bubble when usage arrives mid-stream

  Copilot Chat merges a provider's thinking deltas only while the previous
  reported part is also thinking, so interleaved usage data parts split
  reasoning into one "Thought" bubble per delta and made long reasoning
  appear cut off. Usage data parts are now held back while a thinking
  segment is open and flushed when the segment closes.

## 2.0.6

### Patch Changes

- 82c2ee2: Resync bundled model metadata with the live hosted catalog: DeepSeek V4.1 Flash (both variants) now advertise their full effort list, Muse Spark Open defaults to `xhigh`, and Kimi K3.1 Pro joins the bundled fallback catalog with limits, efforts, and pricing.

## 2.0.5

### Patch Changes

- 6c0a64b: Add DeepSeek V4.1 Flash 1017 and Muse Spark Open to the bundled fallback catalog.

## 2.0.4

### Patch Changes

- 80a2db3: Remove DeepSeek V4 Flash, Kimi K2.7 Code, and GLM 5.2 ahead of their October 27, 2026 end of support, and point inline-completion guidance to DeepSeek V4.1 Flash.

## 2.0.3

### Patch Changes

- 3287303: Count tool results, tool arguments, thinking, and image inputs when budgeting Copilot Chat context, and explain how to recover from context-window errors.

## 2.0.2

### Patch Changes

- 039505e: Map aborted requests to a friendly "Request cancelled or timed out" message in
  shared error formatting instead of surfacing the raw AbortError text.

## 2.0.1

### Patch Changes

- 7edc9ed: Document Copilot SDK reasoning controls and their supported effort tiers, and add regression coverage for discovery and native request translation. Existing provider request behavior is preserved.

## 2.0.0

### Major Changes

- 267f4e2: Native entries no longer require an `entryId`: the group name you type in Manage Language Models is the entry's identity, and only the API key is prompted. Model IDs are raw hosted ids (the editor namespaces them per entry group), so saved model selections must be rechosen once after upgrading. Forget/restore and entry-selection commands and settings, and the observation journal, were removed; management commands and inline suggestions use the most recently provisioned entry key.

## 1.0.0

### Major Changes

- 6865e1b: First stable release. Mark the provider as production-ready: native entries with
  stable `entryId`s and VS Code-owned keys, the live ai& catalog with per-credential
  snapshots, per-model reasoning efforts, credit-balance usage tracking, and opt-in
  fill-in-the-middle inline suggestions have all settled across the 0.x bootstrap
  releases with no further breaking changes planned.

## 0.2.0

### Minor Changes

- 9667969: Initial bootstrap of Ampersand Bridge for GitHub Copilot Chat: native VS Code
  provider entries with a required stable `entryId` and VS Code-owned API keys,
  hosted model discovery with per-credential persisted catalogs and models.dev
  enrichment, streamed reasoning and tool calls with fragment/CRLF-safe parsing,
  per-model reasoning-effort lists, credit-balance usage with locally tracked
  tokens, and opt-in fill-in-the-middle inline suggestions with measured model
  candidates.

### Patch Changes

- 55b7b4d: Align the extension icon and README cover with the sibling providers' black
  background, white provider mark, and blue-purple Copilot motif using an
  independent angular ampersand identity.

All notable changes to this project will be documented in this file.

Versioning follows semver. Releases are managed with Changesets and published to
the Visual Studio Marketplace as `grikomsn.ampersand-bridge-copilot-chat`.

## [Unreleased]

### Added

- Initial bootstrap: native VS Code provider entries with a required stable
  `entryId` and VS Code-owned API keys, hosted model discovery with per-credential
  persisted catalogs, models.dev metadata enrichment, streamed reasoning and tool
  calls, per-model reasoning-effort lists, credit-balance usage, and opt-in
  fill-in-the-middle inline suggestions with measured model candidates.
