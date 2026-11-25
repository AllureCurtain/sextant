export const SPEECH_MODEL = "@cf/deepgram/aura-2-en";
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

/** Check an MP3 frame after an optional ID3v2 tag; this is not a full audio decoder. */
export function mp3Header(bytes: Uint8Array): boolean {
  if (bytes.length < 32) return false;
  let offset = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    if (bytes[3] < 2 || bytes[3] > 4 || bytes.slice(6, 10).some((value) => value > 127))
      return false;
    offset = 10 + bytes[6] * 2097152 + bytes[7] * 16384 + bytes[8] * 128 + bytes[9];
    if (bytes[3] === 4 && bytes[5] & 0x10) offset += 10;
  }
  const first = bytes[offset],
    second = bytes[offset + 1],
    third = bytes[offset + 2];
  return (
    offset + 4 < bytes.length &&
    first === 0xff &&
    (second & 0xe0) === 0xe0 &&
    ((second >> 3) & 3) !== 1 &&
    ((second >> 1) & 3) === 1 &&
    third >> 4 > 0 &&
    third >> 4 < 15 &&
    ((third >> 2) & 3) !== 3
  );
}

/** Bound streamed inference separately from the initial model-response deadline. */
export async function readGeneratedAudio(
  output: unknown,
  timeoutMs = 30000,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!(output instanceof ReadableStream)) throw new Error("Invalid audio stream");
  const reader = output.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const consume = async () => {
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw new Error("Invalid audio bytes");
      length += value.byteLength;
      if (length > MAX_AUDIO_BYTES) throw new Error("Audio output too large");
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    if (!mp3Header(bytes)) throw new Error("Invalid MP3 output");
    return bytes;
  };
  try {
    return await Promise.race([
      consume(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Audio stream timed out")), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
