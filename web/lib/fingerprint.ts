/** A short text that stands for a value: the same value gives the same text. For noticing changes, never for secrets. */
export function fingerprint(value: unknown): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const letter of JSON.stringify(value)) {
    const c = letter.codePointAt(0)!;
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
