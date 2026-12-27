import { toCsv } from "@/modules/teams/csv";

/** Saves rows as a file. The mark at the start tells Excel that the text is UTF-8, so Tamil names survive. */
export function saveCsv(name: string, rows: string[][]) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", toCsv(rows)], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
