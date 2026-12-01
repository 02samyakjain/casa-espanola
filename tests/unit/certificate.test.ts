import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { generateCertificatePdf } from "../../lib/certificate-pdf";
const base = { level: "B1", courseName: "Intermediate Spanish", completionDate: "2027-03-31", number: "CE-CERT-2027-00001-A1B2C3", verifyUrl: "https://example.com/verify/CE-CERT-2027-00001-A1B2C3" };
test("certificate PDF is valid, single page, A4 landscape", async () => {
  const bytes = await generateCertificatePdf({ ...base, studentName: "Ana Peña" });
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
  const doc = await PDFDocument.load(bytes); assert.equal(doc.getPageCount(), 1); assert.deepEqual(doc.getPage(0).getSize(), { width: 842, height: 595 });
});
test("non-Latin and very long names never crash generation", async () => {
  await generateCertificatePdf({ ...base, studentName: "अनन्या शर्मा" });
  await generateCertificatePdf({ ...base, studentName: "Maria de los Angeles Fernandez-Gonzalez de la Vega y Montenegro Segunda" });
});
