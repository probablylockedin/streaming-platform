import assert from "node:assert/strict";
import test from "node:test";
import { getYouTubeEmbedInfo } from "../server/mediaProviders.ts";

test("official YouTube metadata returns the public title, channel, and source URL", async () => {
  let requested;
  const result = await getYouTubeEmbedInfo("abcdefghijk", async (input) => {
    requested = new URL(String(input));
    return new Response(JSON.stringify({ title: "Official full episode", author_name: "Official Publisher" }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  });
  assert.equal(result.title, "Official full episode");
  assert.equal(result.channel, "Official Publisher");
  assert.equal(result.sourceUrl, "https://www.youtube.com/watch?v=abcdefghijk");
  assert.equal(requested?.origin, "https://www.youtube.com");
  assert.equal(requested?.pathname, "/oembed");
  assert.equal(requested?.searchParams.get("format"), "json");
});

test("invalid IDs and unavailable YouTube metadata are rejected", async () => {
  let called = false;
  await assert.rejects(() => getYouTubeEmbedInfo("invalid", async () => {
    called = true;
    return new Response("{}");
  }), /11-character/);
  assert.equal(called, false);
  await assert.rejects(() => getYouTubeEmbedInfo("abcdefghijk", async () => new Response("{}", { status: 404 })),
    /public embed metadata/);
});
