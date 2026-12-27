import { FILES, type FileKind, sizeText } from "./project";

export const extensionOf = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";

/** Looks at a chosen file on the student's own device, before a slow upload. Returns what is wrong with it, or nothing. */
export async function checkFile(kind: FileKind, file: File): Promise<string> {
  const { max, types } = FILES.find((f) => f.key === kind)!;
  const extension = extensionOf(file.name);
  if (!(extension in types))
    return kind === "zip"
      ? "Choose a .zip file. RAR and 7z files do not open everywhere."
      : "Choose a PDF or PowerPoint file.";
  if (!file.size) return "This file is empty.";
  const names = extension === "zip" ? await zipNames(file).catch(() => null) : undefined;
  if (names === null || !(await startsRight(file, extension)))
    return `This file does not open as a ${extension.toUpperCase()}. It may be damaged, or renamed from another type.`;
  if (names?.some((n) => /(^|\/)node_modules\//.test(n)))
    return "This ZIP holds node_modules. Delete that folder, make the ZIP again, and it will be far smaller.";
  const secret = names?.find((n) => /(^|\/)\.env(\.(?!example$|sample$|template$)[^/]*)?$/.test(n));
  if (secret)
    return `This ZIP holds ${secret}, a file that usually keeps secret keys. Take it out and make the ZIP again.`;
  return file.size > max
    ? `This file is ${sizeText(file.size)}. The limit is ${sizeText(max)}.`
    : "";
}

const FIRST_BYTES: Record<string, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46],
  pptx: [0x50, 0x4b],
  zip: [0x50, 0x4b],
  ppt: [0xd0, 0xcf, 0x11, 0xe0],
};
async function startsRight(file: Blob, extension: string) {
  const start = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const wanted = FIRST_BYTES[extension];
  // a PDF may carry a few stray bytes before its first line
  return extension === "pdf"
    ? Array.from(start).some((_, i) => wanted.every((b, j) => start[i + j] === b))
    : wanted.every((b, i) => start[i] === b);
}

const END = 0x06054b50;
const ENTRY = 0x02014b50;
const END_SIZE = 22;
const LONGEST_COMMENT = 65_535;
/** The names inside a ZIP, read from the list at its end, so that nothing is unpacked. */
export async function zipNames(file: Blob): Promise<string[]> {
  const from = Math.max(0, file.size - END_SIZE - LONGEST_COMMENT);
  const tail = new DataView(await file.slice(from).arrayBuffer());
  let end = tail.byteLength - END_SIZE;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) throw new Error("No list of files at the end of this ZIP");
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const list = new DataView(await file.slice(start, start + size).arrayBuffer());
  const names: string[] = [];
  for (let at = 0; at + 46 <= list.byteLength && list.getUint32(at, true) === ENTRY;) {
    const length = list.getUint16(at + 28, true);
    names.push(
      new TextDecoder()
        .decode(new Uint8Array(list.buffer, at + 46, Math.min(length, list.byteLength - at - 46)))
        .replaceAll("\\", "/"),
    );
    at += 46 + length + list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
  }
  return names;
}
