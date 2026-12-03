import assert from "node:assert/strict";
import test from "node:test";
import { parseCatalogSnapshots } from "./cache";

test("restores only complete persisted Ampersand Bridge catalogs", () => {
  const model = {
    id: "m",
    name: "M",
    version: "1",
    contextLength: 10,
    maxOutputTokens: 5,
    imageInput: false,
    toolCalling: true,
    reasoningEfforts: ["none", "high"],
  };
  assert.deepEqual(parseCatalogSnapshots({ legacy: [model], broken: [{ id: "bad" }] }), { legacy: [model] });
  assert.deepEqual(parseCatalogSnapshots(null), {});
  assert.deepEqual(parseCatalogSnapshots({ legacy: [], invalid: [null] }), { legacy: [] });
});

test("drops non-chat and retired ids from persisted snapshots on their own", () => {
  const chat = { id: "acme/chat-model", name: "Chat", version: "1", contextLength: 10,
    maxOutputTokens: 5, imageInput: false, toolCalling: true };
  const speech = { ...chat, id: "nvidia/nvidia-nemotron-3.5-transcribe-30b-a4b" };
  const retired = { ...chat, id: "motif-technologies/motif-3" };
  // A snapshot written before the filter learned about speech models, or before
  // a retirement, still restores its chat models instead of being discarded.
  assert.deepEqual(parseCatalogSnapshots({ entry: [chat, speech, retired] }), { entry: [chat] });
});
