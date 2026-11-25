import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
const MAGIC = Buffer.from("SEXTANT1");
export const checksum = (bytes) => createHash("sha256").update(bytes).digest("hex");
export function encryptBundle(bundle, key) {
  if (key.length !== 32) throw new Error("A 256-bit backup key is required");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(MAGIC);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(bundle), "utf8"), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}
export function decryptBundle(bytes, key) {
  if (key.length !== 32 || !bytes.subarray(0, 8).equals(MAGIC)) throw new Error("Invalid backup");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(8, 20));
  decipher.setAAD(MAGIC);
  decipher.setAuthTag(bytes.subarray(20, 36));
  return JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(36)), decipher.final()]).toString("utf8"),
  );
}
