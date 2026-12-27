/** Reads RFC 4180 CSV: quoted cells may hold commas, doubled quotes and line breaks. Cells copied from a spreadsheet are the same with tabs. */
export function parseCsv(text: string, comma = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === comma) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Writes CSV. A cell that a spreadsheet would run as a formula gets a leading apostrophe. */
export function toCsv(rows: readonly (readonly (string | number | null | undefined)[])[]): string {
  return rows
    .map(
      (row) =>
        row
          .map((value) => {
            const text = String(value ?? "");
            const safe = typeof value === "string" && /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
            return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
          })
          .join(",") + "\r\n",
    )
    .join("");
}
