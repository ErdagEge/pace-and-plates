/** The device creates every ID, so sending something twice cannot create a second copy. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  // Browsers offer randomUUID only on https and localhost, not on a local network address.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [8, 12, 16, 20].reduceRight((id, at) => `${id.slice(0, at)}-${id.slice(at)}`, hex);
}
