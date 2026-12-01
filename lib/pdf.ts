import type { PDFFont } from "pdf-lib";
/** Standard PDF fonts only cover Western characters. Replace anything unencodable so a name never crashes PDF generation. */
export function pdfSafe(font: PDFFont, text: string): string {
  let out = ""; for (const ch of text.normalize("NFC")) { try { font.encodeText(ch); out += ch; } catch { out += "?"; } } return out;
}
