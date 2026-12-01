import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { gradeAnswer, buildQuestion, seededShuffle, attemptDeadline, quizWindow, norm } from "../../lib/quiz";
import { pdfSafe } from "../../lib/pdf";

const q = (type: any, marks = 2) => ({ type, marks });
test("mcq / audio / true-false", () => {
  assert.equal(gradeAnswer(q("mcq"), { index: 1 }, { index: 1 }).marks, 2);
  assert.equal(gradeAnswer(q("mcq"), { index: 1 }, { index: 0 }).marks, 0);
  assert.equal(gradeAnswer(q("mcq"), { index: 1 }, null).marks, 0);
  assert.equal(gradeAnswer(q("audio"), { index: 0 }, { index: 0 }).correct, true);
  assert.equal(gradeAnswer(q("true_false"), { value: false }, { value: false }).marks, 2);
  assert.equal(gradeAnswer(q("true_false"), { value: false }, { value: true }).marks, 0);
});
test("fill blank: case/space/edge punctuation ignored, accents are NOT", () => {
  const k = { answers: ["está", "esta aquí"] };
  assert.equal(gradeAnswer(q("fill_blank"), k, { text: "  ESTÁ " }).marks, 2);
  assert.equal(gradeAnswer(q("fill_blank"), k, { text: "esta" }).marks, 0);          // missing accent is wrong
  assert.equal(gradeAnswer(q("fill_blank"), k, { text: "Esta   aquí." }).marks, 2);
  assert.equal(gradeAnswer(q("fill_blank"), k, { text: "" }).marks, 0);
});
test("match gives partial credit", () => {
  const k = { pairs: [2, 0, 1] };
  assert.deepEqual(gradeAnswer(q("match", 3), k, { pairs: [2, 0, 1] }), { marks: 3, correct: true, manual: false });
  assert.deepEqual(gradeAnswer(q("match", 3), k, { pairs: [2, 1, 0] }), { marks: 1, correct: false, manual: false });
  assert.equal(gradeAnswer(q("match", 3), k, { pairs: [null, null, null] }).marks, 0);
});
test("sentence order", () => {
  assert.equal(gradeAnswer(q("sentence_order"), { sentence: "Me llamo Ana" }, { tokens: ["Me", "llamo", "Ana"] }).marks, 2);
  assert.equal(gradeAnswer(q("sentence_order"), { sentence: "Me llamo Ana" }, { tokens: ["Ana", "llamo", "Me"] }).marks, 0);
});
test("translation: listed answer auto-graded, anything else goes to a teacher", () => {
  const k = { answers: ["Me gusta el café"] };
  assert.equal(gradeAnswer(q("translation"), k, { text: "me gusta el café." }).marks, 2);
  assert.deepEqual(gradeAnswer(q("translation"), k, { text: "Me encanta el café" }), { marks: 0, correct: null, manual: true });
  assert.equal(gradeAnswer(q("translation"), k, { text: "" }).manual, false);
});
test("short answer is always manual (unless blank)", () => {
  assert.equal(gradeAnswer(q("short_answer"), { sample: null }, { text: "algo" }).manual, true);
  assert.equal(gradeAnswer(q("short_answer"), { sample: null }, { text: "  " }).manual, false);
});
test("builders validate input", () => {
  assert.ok("error" in buildQuestion("mcq", { options: "a", correct: "1" }));
  assert.ok("error" in buildQuestion("mcq", { options: "a\nb", correct: "3" }));
  assert.ok("error" in buildQuestion("mcq", { options: "a\nA", correct: "1" }));
  assert.deepEqual(buildQuestion("mcq", { options: "uno\ndos\ntres", correct: "2" }), { options: ["uno", "dos", "tres"], key: { index: 1 } });
  assert.ok("error" in buildQuestion("fill_blank", { prompt: "no blank", answers: "x" }));
  assert.ok("error" in buildQuestion("match", { pairs: "solo uno" }));
  assert.ok("error" in buildQuestion("sentence_order", { sentence: "Hola" }));
});
test("match builder: answer key maps correctly through the shuffle and options never expose the pairing", () => {
  for (let i = 0; i < 25; i++) {
    const r: any = buildQuestion("match", { pairs: "casa | house\nperro | dog\ngato | cat\nlibro | book" }, `seed${i}`);
    const originalRight = ["house", "dog", "cat", "book"];
    r.options.left.forEach((_: string, li: number) => assert.equal(r.options.right[r.key.pairs[li]], originalRight[li]));
    assert.notDeepEqual(r.options.right, originalRight);                       // shuffled, so order does not leak the answer
    const perfect = gradeAnswer(q("match", 4), r.key, { pairs: r.key.pairs });
    assert.equal(perfect.marks, 4);
  }
});
test("sentence builder shuffles tokens and grading accepts the true order", () => {
  const r: any = buildQuestion("sentence_order", { sentence: "Yo vivo en Mumbai" }, "s1");
  assert.notEqual(r.options.tokens.join(" "), "Yo vivo en Mumbai"); assert.equal([...r.options.tokens].sort().join(), ["Yo", "vivo", "en", "Mumbai"].sort().join());
  assert.equal(gradeAnswer(q("sentence_order"), r.key, { tokens: ["Yo", "vivo", "en", "Mumbai"] }).marks, 2);
});
test("seeded shuffle is deterministic and a permutation", () => {
  const a = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], "attempt-1"), b = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], "attempt-1"), c = seededShuffle([1, 2, 3, 4, 5, 6, 7, 8], "attempt-2");
  assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
});
test("deadline is the earlier of duration end and quiz close", () => {
  const start = new Date("2027-01-01T10:00:00Z");
  assert.equal(attemptDeadline(start, 30, null).toISOString(), "2027-01-01T10:30:00.000Z");
  assert.equal(attemptDeadline(start, 30, new Date("2027-01-01T10:10:00Z")).toISOString(), "2027-01-01T10:10:00.000Z");
  assert.equal(attemptDeadline(start, 30, new Date("2027-01-01T12:00:00Z")).toISOString(), "2027-01-01T10:30:00.000Z");
});
test("quiz window", () => {
  const now = new Date("2027-01-01T10:00:00Z");
  assert.equal(quizWindow(new Date("2027-01-01T11:00:00Z"), null, now), "not_open");
  assert.equal(quizWindow(null, new Date("2027-01-01T09:00:00Z"), now), "closed");
  assert.equal(quizWindow(new Date("2027-01-01T09:00:00Z"), new Date("2027-01-01T11:00:00Z"), now), "open");
});
test("norm keeps accents, drops Spanish edge punctuation", () => { assert.equal(norm("¿Cómo estás?"), "cómo estás"); });
test("pdfSafe never throws on names the standard font cannot encode", async () => {
  const doc = await PDFDocument.create(); const f = await doc.embedFont(StandardFonts.Helvetica);
  assert.equal(pdfSafe(f, "Ana Peña"), "Ana Peña"); assert.equal(pdfSafe(f, "Ana ह"), "Ana ?");
});
import { sanitizeAnswer } from "../../lib/quiz";
test("sanitizeAnswer rejects forged / malformed answers", () => {
  assert.equal(sanitizeAnswer("mcq", ["a", "b"], { index: 5 }), null);
  assert.deepEqual(sanitizeAnswer("mcq", ["a", "b"], { index: 1 }), { index: 1 });
  assert.equal(sanitizeAnswer("true_false", null, { value: "true" }), null);
  assert.equal(sanitizeAnswer("fill_blank", null, { text: 5 }), null);
  assert.equal(sanitizeAnswer("fill_blank", null, "x"), null);
  assert.equal((sanitizeAnswer("short_answer", null, { text: "a".repeat(5000) }) as any).text.length, 2000);
  assert.deepEqual(sanitizeAnswer("match", { left: ["a", "b"], right: ["x", "y"] }, { pairs: [1, 9] }), { pairs: [1, null] });
  assert.equal(sanitizeAnswer("match", { left: ["a", "b"], right: ["x", "y"] }, { pairs: [1] }), null);
  assert.equal(sanitizeAnswer("sentence_order", { tokens: ["a", "b"] }, { tokens: ["a", "a"] }), null);       // cannot reuse a word
  assert.equal(sanitizeAnswer("sentence_order", { tokens: ["a", "b"] }, { tokens: ["a", "zzz"] }), null);     // cannot invent a word
  assert.deepEqual(sanitizeAnswer("sentence_order", { tokens: ["a", "b"] }, { tokens: ["b", "a"] }), { tokens: ["b", "a"] });
});
