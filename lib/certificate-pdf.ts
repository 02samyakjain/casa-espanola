import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pdfSafe } from "./pdf";
import { academy } from "./academy";

export const LEVEL_LABEL: Record<string, string> = { A1: "A1 · Beginner", A2: "A2 · Elementary", B1: "B1 · Intermediate", B2: "B2 · Upper Intermediate" };
export type CertData = { studentName: string; level: string; courseName: string; completionDate: string; number: string; verifyUrl: string };

/** A4 landscape certificate. Optional signature image: put public/signature.png in the project. */
export async function generateCertificatePdf(d: CertData): Promise<Uint8Array> {
  const doc = await PDFDocument.create(); const W = 842, H = 595; const page = doc.addPage([W, H]);
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), ital = await doc.embedFont(StandardFonts.TimesRomanItalic), serif = await doc.embedFont(StandardFonts.TimesRomanBold);
  const navy = rgb(0.063, 0.169, 0.341), red = rgb(0.847, 0.29, 0.29), ivory = rgb(0.961, 0.941, 0.906), grey = rgb(0.4, 0.4, 0.4);
  const center = (text: string, y: number, size: number, font = reg, color = navy) => { const t = pdfSafe(font, text); page.drawText(t, { x: (W - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color }); };
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: ivory });
  page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: navy, borderWidth: 4 });
  page.drawRectangle({ x: 32, y: 32, width: W - 64, height: H - 64, borderColor: red, borderWidth: 1 });
  center(academy.name.toUpperCase(), H - 88, 22, serif); center(academy.tagline, H - 108, 11, reg, grey);
  center("Certificate of Completion", H - 170, 38, serif, red);
  center("This is to certify that", H - 215, 14, ital, grey);
  let size = 40; const name = pdfSafe(serif, d.studentName); while (size > 18 && serif.widthOfTextAtSize(name, size) > W - 200) size -= 2;   // long names shrink to fit
  page.drawText(name, { x: (W - serif.widthOfTextAtSize(name, size)) / 2, y: H - 268, size, font: serif, color: navy });
  page.drawLine({ start: { x: 180, y: H - 280 }, end: { x: W - 180, y: H - 280 }, thickness: 1, color: red });
  center("has successfully completed the Spanish language course", H - 315, 14, ital, grey);
  center(`${d.courseName} — Level ${LEVEL_LABEL[d.level] ?? d.level}`, H - 345, 20, bold);
  center(`Completed on ${new Date(`${d.completionDate}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })}`, H - 372, 13, reg, grey);
  // signature block
  const sigX = 120, sigY = 112; const sigPath = join(process.cwd(), "public", "signature.png");
  if (existsSync(sigPath)) { try { const img = await doc.embedPng(readFileSync(sigPath)); const sc = Math.min(150 / img.width, 50 / img.height); page.drawImage(img, { x: sigX, y: sigY + 6, width: img.width * sc, height: img.height * sc }); } catch { /* ignore a bad image */ } }
  page.drawLine({ start: { x: sigX, y: sigY }, end: { x: sigX + 190, y: sigY }, thickness: 0.8, color: navy });
  page.drawText(pdfSafe(bold, process.env.CERT_SIGNATORY_NAME ?? "Authorized Signatory"), { x: sigX, y: sigY - 15, size: 11, font: bold, color: navy });
  page.drawText(pdfSafe(reg, process.env.CERT_SIGNATORY_TITLE ?? `Director, ${academy.name}`), { x: sigX, y: sigY - 29, size: 9, font: reg, color: grey });
  // verification
  const png = await doc.embedPng(await QRCode.toBuffer(d.verifyUrl, { margin: 1, width: 240, color: { dark: "#102B57", light: "#F5F0E7" } }));
  page.drawImage(png, { x: W - 190, y: 70, width: 90, height: 90 });
  page.drawText("Scan to verify", { x: W - 190, y: 58, size: 8, font: reg, color: grey });
  center(`Certificate no. ${d.number}`, 66, 10, bold); center(pdfSafe(reg, d.verifyUrl).replace(/^https?:\/\//, ""), 52, 8, reg, grey);
  center([academy.address, academy.phone, academy.email].filter(Boolean).join("  |  "), 40, 8, reg, grey);
  return doc.save();
}
