import { expect, test } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptBundle, decryptBundle, checksum } from "./recovery-bundle.mjs";

test("encrypted database/object bundle preserves bytes and rejects tampering or a wrong key", () => {
  const key = randomBytes(32);
  const bytes = randomBytes(256);
  const bundle = {
    data: "INSERT INTO fixture VALUES ('private');",
    objects: [{ key: "files/fixture", checksum: checksum(bytes), bytes: bytes.toString("base64") }],
  };
  const archive = encryptBundle(bundle, key);
  expect(archive.includes(Buffer.from("private"))).toBe(false);
  expect(decryptBundle(archive, key)).toEqual(bundle);
  expect(() => decryptBundle(archive, randomBytes(32))).toThrow();
  archive[archive.length - 1] ^= 1;
  expect(() => decryptBundle(archive, key)).toThrow();
});
