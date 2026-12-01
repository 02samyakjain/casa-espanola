"use client";
import { useState } from "react";
import { ActionForm } from "@/components/forms/action-form";
import { DirectUpload } from "@/components/forms/direct-upload";
import { Field, TextArea, Select } from "@/components/forms/fields";
import { QTYPES, type QType } from "@/lib/quiz";
import { addQuestion } from "@/lib/actions-exams";
export function AddQuestionForm({ quizId }: { quizId: string }) {
  const [type, setType] = useState<QType>("mcq");
  return (
    <ActionForm action={addQuestion} submit="Add question" className="max-w-2xl space-y-4 rounded-xl bg-white p-6"><input type="hidden" name="quiz_id" value={quizId} />
      <div className="grid gap-4 md:grid-cols-2"><div><label htmlFor="type" className="mb-1 block text-sm font-medium text-navy">Question type</label>
        <select id="type" name="type" value={type} onChange={(e) => setType(e.target.value as QType)} className="h-10 w-full rounded-md border border-navy/20 bg-white px-3 text-sm">{QTYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
        <Field label="Marks" name="marks" type="number" min={0.5} step="0.5" defaultValue={1} required /></div>
      {type !== "sentence_order" && type !== "match" && <TextArea label={type === "fill_blank" ? "Sentence (use ____ for the blank)" : type === "translation" ? "Text to translate" : "Question"} name="prompt" rows={2} required />}
      {(type === "match" || type === "sentence_order") && <Field label="Instruction (optional)" name="prompt" />}
      {type === "audio" && <DirectUpload bucket="reference" label="Audio clip (mp3, wav, m4a)" accept=".mp3,.wav,.m4a,.webm,.ogg" />}
      {(type === "mcq" || type === "audio") && <><TextArea label="Options (one per line)" name="options" rows={4} required /><Field label="Number of the correct option (1, 2, 3…)" name="correct" type="number" min={1} required /></>}
      {type === "true_false" && <Select label="Correct answer" name="correct" options={[{ value: "true", label: "True" }, { value: "false", label: "False" }]} />}
      {(type === "fill_blank" || type === "translation") && <TextArea label="Accepted answers (one per line; accents must match)" name="answers" rows={3} required />}
      {type === "match" && <TextArea label={'Pairs (one per line, "left | right")'} name="pairs" rows={5} required />}
      {type === "sentence_order" && <Field label="Correct sentence (words are scrambled for students)" name="sentence" required />}
      {type === "short_answer" && <TextArea label="Model answer for the marker (optional)" name="sample" rows={2} />}
      <Field label="Explanation shown after results are released (optional)" name="explanation" /></ActionForm>);
}
