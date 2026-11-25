import { expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { MAX_AUDIO_BYTES, mp3Header, readGeneratedAudio } from "./generation-audio";
import { generationRequestSchema } from "./api";

function mp3() {
  const bytes = new Uint8Array(128);
  bytes.set([0xff, 0xfb, 0x90, 0]);
  return bytes;
}
test("accepts the playable silent browser fixture", async () => {
  const bytes = readFileSync(new URL("../../../../tests/fixtures/speech.mp3", import.meta.url));
  expect(mp3Header(bytes)).toBe(true);
  expect(await readGeneratedAudio(new Response(bytes).body)).toEqual(new Uint8Array(bytes));
});
test("bounded MP3 chunks combine without accepting malformed streams", async () => {
  const bytes = mp3();
  const result = await readGeneratedAudio(
    new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, 2));
        controller.enqueue(bytes.slice(2));
        controller.close();
      },
    }),
  );
  expect(result).toEqual(bytes);
  for (const output of [
    null,
    {},
    new Uint8Array(128),
    new ReadableStream({
      start(c) {
        c.close();
      },
    }),
    new ReadableStream({
      start(c) {
        c.enqueue("bad");
        c.close();
      },
    }),
  ])
    await expect(readGeneratedAudio(output)).rejects.toThrow();
});
test("checks audio frames after bounded ID3 tags", () => {
  const bytes = new Uint8Array(138);
  bytes.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]);
  bytes.set(mp3(), 10);
  expect(mp3Header(bytes)).toBe(true);
  bytes[6] = 0xff;
  expect(mp3Header(bytes)).toBe(false);
  for (const header of [
    [0xff, 0xeb, 0x90],
    [0xff, 0xfb, 0xfc],
    [0xff, 0xff, 0x90],
    [0, 0, 0],
  ]) {
    const malformed = mp3();
    malformed.set(header);
    expect(mp3Header(malformed)).toBe(false);
  }
});
test("oversized and stalled audio streams cancel with a bounded failure", async () => {
  const cancel = vi.fn();
  await expect(
    readGeneratedAudio(
      new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(MAX_AUDIO_BYTES + 1));
        },
        cancel,
      }),
    ),
  ).rejects.toThrow("too large");
  expect(cancel).toHaveBeenCalledOnce();
  const stalledCancel = vi.fn();
  await expect(
    readGeneratedAudio(
      new ReadableStream({ pull: () => new Promise(() => {}), cancel: stalledCancel }),
      10,
    ),
  ).rejects.toThrow("timed out");
  expect(stalledCancel).toHaveBeenCalledOnce();
});
test("speech requests validate size and voice before charging", () => {
  expect(
    generationRequestSchema.safeParse({ kind: "speech", text: "Hello", voice: "luna" }).success,
  ).toBe(true);
  for (const input of [
    { kind: "speech", text: "x".repeat(1001) },
    { kind: "speech", text: "Hello", voice: "unknown" },
    { kind: "chat", text: "Hello", voice: "luna" },
  ])
    expect(generationRequestSchema.safeParse(input).success).toBe(false);
});
