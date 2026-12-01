/** Spreadsheet-safe CSV: every field quoted; values starting with = + - @ (or tab/CR) are neutralised so Excel/Sheets never run them as formulas. */
export const csvCell = (v: unknown): string => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
export const toCsv = (rows: unknown[][]): string => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
