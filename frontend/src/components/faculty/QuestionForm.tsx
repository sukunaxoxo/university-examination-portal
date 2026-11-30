/**
 * Question create/edit form with type-specific options and validation.
 */
import { useEffect, useRef } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFieldArray, useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Plus, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Panel } from "@/components/app/data";
import { AlertBanner, Spinner } from "@/components/app/feedback";
import { QuestionBody } from "@/components/exam/QuestionBody";
import { facultyService } from "@/services/facultyService";
import type { Question, QuestionInput } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";

const schema = z.object({
  subject_id: z.string().min(1, "Select a subject."), topic: z.string().trim().min(2, "Enter a topic."), difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  question_type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER"]), question_text: z.string().trim().min(10, "Question text must be at least 10 characters."),
  explanation: z.string(), default_marks: z.number({ message: "Enter marks." }).min(0.5, "Marks must be at least 0.5.").max(20, "Marks can't exceed 20."), is_active: z.boolean(),
  options: z.array(z.object({ id: z.string(), option_text: z.string(), is_correct: z.boolean() })), correct_text: z.string(),
}).superRefine((v, ctx) => {
  if (v.question_type === "SHORT_ANSWER") { if (!v.correct_text.trim()) ctx.addIssue({ code: "custom", path: ["correct_text"], message: "Enter the expected answer." }); return; }
  if (v.options.length < 2) ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two options." });
  v.options.forEach((o, i) => { if (!o.option_text.trim()) ctx.addIssue({ code: "custom", path: ["options", i, "option_text"], message: "Option text is required." }); });
  const correct = v.options.filter((o) => o.is_correct).length;
  if (correct === 0) ctx.addIssue({ code: "custom", path: ["options"], message: "Mark the correct answer." });
  if (v.question_type !== "MULTIPLE_CHOICE" && correct > 1) ctx.addIssue({ code: "custom", path: ["options"], message: "Only one option can be correct for this type." });
});
type Values = z.infer<typeof schema>;

const blankOpts = () => [0, 1, 2, 3].map(() => ({ id: "", option_text: "", is_correct: false }));
const tfOpts = (correctTrue: boolean) => [{ id: "", option_text: "True", is_correct: correctTrue }, { id: "", option_text: "False", is_correct: !correctTrue }];

export function QuestionForm({ question }: { question?: Question }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const { register, control, handleSubmit, watch, setValue, setError, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: question ? { subject_id: question.subject.id, topic: question.topic, difficulty: question.difficulty, question_type: question.question_type, question_text: question.question_text, explanation: question.explanation ?? "", default_marks: question.default_marks, is_active: question.is_active, options: question.options.map((o) => ({ id: o.id, option_text: o.option_text, is_correct: o.is_correct })), correct_text: question.correct_text ?? "" }
      : { subject_id: "", topic: "", difficulty: "MEDIUM", question_type: "SINGLE_CHOICE", question_text: "", explanation: "", default_marks: 2, is_active: true, options: blankOpts(), correct_text: "" },
  });
  const opts = useFieldArray({ control, name: "options" });
  const type = watch("question_type");
  const values = watch();
  const prevType = useRef(type);
  useEffect(() => {
    if (prevType.current === type) return;
    if (type === "TRUE_FALSE") setValue("options", tfOpts(true));
    else if (prevType.current === "TRUE_FALSE" || prevType.current === "SHORT_ANSWER") setValue("options", type === "SHORT_ANSWER" ? [] : blankOpts());
    prevType.current = type;
  }, [type, setValue]);

  const save = useMutation({
    mutationFn: (v: Values & { publish: boolean }) => {
      const input: QuestionInput = { subject_id: v.subject_id, topic: v.topic, difficulty: v.difficulty, question_type: v.question_type, question_text: v.question_text, explanation: v.explanation || null, default_marks: v.default_marks, is_active: v.publish, options: v.question_type === "SHORT_ANSWER" ? [] : v.options.map((o, i) => ({ ...o, option_order: i + 1 })), correct_text: v.question_type === "SHORT_ANSWER" ? v.correct_text : null };
      return question ? facultyService.updateQuestion(question.id, input) : facultyService.createQuestion(input);
    },
    onSuccess: (_q, v) => { void qc.invalidateQueries({ queryKey: ["faculty", "questions"] }); toast.success(v.publish ? "Question saved and active" : "Saved as inactive draft"); void navigate({ to: "/faculty/questions" }); },
    onError: (e) => { if (isApiError(e)) for (const [k, msgs] of Object.entries(e.details)) setError(k as keyof Values, { message: msgs[0] ?? "" }); toast.error(errorMessage(e)); },
  });
  const submit = (publish: boolean) => handleSubmit((v) => save.mutate({ ...v, publish }));
  const optErr = (errors.options as { message?: string } | undefined)?.message ?? errors.options?.root?.message;

  return (
    <form noValidate onSubmit={submit(true)} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        {question?.used_in_locked_exam && <AlertBanner tone="warning">This question is used in a scheduled, live or completed examination. Edits apply to future use only — locked examination snapshots stay unchanged.</AlertBanner>}
        <Panel title="Question">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Subject</Label><Controller control={control} name="subject_id" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger aria-label="Subject" className="h-10"><SelectValue placeholder="Assigned subjects" /></SelectTrigger><SelectContent>{(subjects.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}</SelectContent></Select>} />{errors.subject_id && <p className="text-xs text-destructive">{errors.subject_id.message}</p>}</div>
            <div className="space-y-1.5"><Label htmlFor="topic">Topic</Label><Input id="topic" className="h-10" {...register("topic")} />{errors.topic && <p className="text-xs text-destructive">{errors.topic.message}</p>}</div>
            <div className="space-y-1.5"><Label>Question type</Label><Controller control={control} name="question_type" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger aria-label="Question type" className="h-10"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="SINGLE_CHOICE">Single choice</SelectItem><SelectItem value="MULTIPLE_CHOICE">Multiple choice</SelectItem><SelectItem value="TRUE_FALSE">True / false</SelectItem><SelectItem value="SHORT_ANSWER">Short answer</SelectItem></SelectContent></Select>} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Difficulty</Label><Controller control={control} name="difficulty" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger aria-label="Difficulty" className="h-10"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="EASY">Easy</SelectItem><SelectItem value="MEDIUM">Medium</SelectItem><SelectItem value="HARD">Hard</SelectItem></SelectContent></Select>} /></div>
              <div className="space-y-1.5"><Label htmlFor="marks">Default marks</Label><Input id="marks" type="number" step="0.5" className="tnum h-10" {...register("default_marks", { valueAsNumber: true })} />{errors.default_marks && <p className="text-xs text-destructive">{errors.default_marks.message}</p>}</div>
            </div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="qt">Question text</Label><Textarea id="qt" rows={4} {...register("question_text")} />{errors.question_text && <p className="text-xs text-destructive">{errors.question_text.message}</p>}</div>
          </div>
        </Panel>
        <Panel title={type === "SHORT_ANSWER" ? "Expected answer" : "Options and correct answer"}>
          {type === "SHORT_ANSWER" ? (
            <div className="space-y-1.5"><Label htmlFor="ct">Expected answer (exact match, case-insensitive)</Label><Input id="ct" className="h-10" {...register("correct_text")} />{errors.correct_text && <p className="text-xs text-destructive">{errors.correct_text.message}</p>}<p className="text-xs text-muted-foreground">Answers that don't match exactly are flagged for manual evaluation.</p></div>
          ) : (
            <div className="space-y-2">
              {opts.fields.map((f, i) => (
                <div key={f.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                  <Controller control={control} name={`options.${i}.is_correct`} render={({ field }) => (
                    <label className="flex h-10 items-center gap-2 rounded-md border border-border px-2 text-xs font-medium"><input type={type === "MULTIPLE_CHOICE" ? "checkbox" : "radio"} name="correct" checked={field.value} onChange={(e) => { if (type !== "MULTIPLE_CHOICE") opts.fields.forEach((_, j) => setValue(`options.${j}.is_correct`, j === i)); else field.onChange(e.target.checked); }} className="h-4 w-4 accent-[var(--role)]" aria-label={`Option ${String.fromCharCode(65 + i)} is correct`} />{String.fromCharCode(65 + i)}</label>
                  )} />
                  <div><Input aria-label={`Option ${String.fromCharCode(65 + i)} text`} disabled={type === "TRUE_FALSE"} className="h-10" {...register(`options.${i}.option_text`)} />{errors.options?.[i]?.option_text && <p className="text-xs text-destructive">{errors.options[i]?.option_text?.message}</p>}</div>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10" disabled={type === "TRUE_FALSE" || opts.fields.length <= 2} onClick={() => opts.remove(i)} aria-label={`Remove option ${String.fromCharCode(65 + i)}`}><Trash2 /></Button>
                </div>
              ))}
              {optErr && <p className="text-xs text-destructive">{optErr}</p>}
              {type !== "TRUE_FALSE" && opts.fields.length < 6 && <Button type="button" variant="outline" size="sm" onClick={() => opts.append({ id: "", option_text: "", is_correct: false })}><Plus /> Add option</Button>}
            </div>
          )}
          <div className="mt-4 space-y-1.5"><Label htmlFor="ex">Explanation (shown in practice and post-publication review only)</Label><Textarea id="ex" rows={2} {...register("explanation")} /></div>
        </Panel>
      </div>
      <aside className="space-y-4">
        <Panel title={<span className="flex items-center gap-2"><Eye className="h-4 w-4" /> Student preview</span>}>
          <div data-role="student"><QuestionBody qid="preview" type={values.question_type} text={values.question_text || "Question text appears here"} options={(values.options ?? []).map((o, i) => ({ id: String(i), text: o.option_text || `Option ${String.fromCharCode(65 + i)}` }))} value={{ selected_option_ids: [], text_answer: null }} disabled onChange={() => undefined} /></div>
          <p className="mt-3 text-xs text-muted-foreground">Students never receive the correct-answer flags during an examination.</p>
        </Panel>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending} className="bg-role text-role-foreground">{save.isPending && <Spinner />}Save & activate</Button>
          <Button type="button" variant="outline" disabled={save.isPending} onClick={submit(false)}>Save as inactive draft</Button>
          <Button asChild variant="ghost"><Link to="/faculty/questions">Cancel</Link></Button>
        </div>
        {question && <p className="text-xs text-muted-foreground">Owner: {question.owner.full_name} · Used in {question.usage_count} examination(s)</p>}
      </aside>
    </form>
  );
}
