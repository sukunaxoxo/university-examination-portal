/**
 * Multi-section exam form: details, schedule, question selection, settings.
 */
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Check, Eye, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Panel, StatusChip } from "@/components/app/data";
import { AlertBanner, Spinner } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import type { Examination, ExamInput } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { fmtDateTime, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";

const toLocal = (iso: string) => { const d = new Date(new Date(iso).getTime() + 330 * 60000); return d.toISOString().slice(0, 16); };
const fromLocal = (v: string) => new Date(`${v}:00+05:30`).toISOString();

const schema = z.object({
  title: z.string().trim().min(5, "Enter a title of at least 5 characters."), description: z.string(), subject_id: z.string().min(1, "Select a subject."),
  class_ids: z.array(z.string()).min(1, "Select at least one class."), exam_type: z.enum(["INTERNAL", "MIDTERM", "END_SEMESTER", "QUIZ", "PRACTICAL"]),
  academic_year: z.string().min(4), semester: z.number().min(1).max(10),
  questions: z.array(z.object({ question_id: z.string(), order: z.number(), marks: z.number().min(0.5, "Min 0.5") })).min(1, "Add at least one question."),
  start_local: z.string().min(1, "Choose a start time."), end_local: z.string().min(1, "Choose an end time."), duration_minutes: z.number().min(5, "At least 5 minutes.").max(300, "At most 300 minutes."),
  instructions: z.string().trim().min(20, "Instructions must be at least 20 characters."),
  settings: z.object({ shuffle_questions: z.boolean(), shuffle_options: z.boolean(), negative_marking: z.boolean(), negative_mark_value: z.number().min(0).max(5), result_release: z.enum(["MANUAL", "AFTER_EVALUATION"]), answer_review: z.enum(["NONE", "AFTER_PUBLICATION"]), autosave_seconds: z.number().min(5).max(60), attempt_limit: z.number().min(1).max(3), late_submission: z.boolean(), pass_percentage: z.number().min(0).max(100) }),
}).refine((v) => new Date(fromLocal(v.end_local)) > new Date(fromLocal(v.start_local)), { path: ["end_local"], message: "End must be after the start." })
  .refine((v) => (new Date(fromLocal(v.end_local)).getTime() - new Date(fromLocal(v.start_local)).getTime()) / 60000 >= v.duration_minutes, { path: ["duration_minutes"], message: "Duration can't exceed the availability window." });
type Values = z.infer<typeof schema>;

const STEPS = [
  { key: "basic", label: "Basic information", fields: ["title", "subject_id", "class_ids", "exam_type", "academic_year", "semester"] },
  { key: "questions", label: "Questions", fields: ["questions"] },
  { key: "schedule", label: "Schedule & duration", fields: ["start_local", "end_local", "duration_minutes", "settings"] },
  { key: "settings", label: "Instructions & settings", fields: ["instructions", "settings"] },
  { key: "review", label: "Review", fields: [] },
] as const;

const DEFAULT_INSTR = "Read every question carefully.\nThe timer is controlled by the university server and the examination submits automatically at the deadline.\nAnswers save automatically; check the save indicator.\nOnce submitted, answers cannot be changed.";

export function ExamBuilder({ exam }: { exam?: Examination }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [preview, setPreview] = useState(false);
  const [confirmSchedule, setConfirmSchedule] = useState(false);
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const classes = useQuery({ queryKey: ["faculty", "classes"], queryFn: () => facultyService.classes() });
  const start = new Date(Date.now() + 3 * 864e5); start.setUTCHours(4, 30, 0, 0);
  const form = useForm<Values>({
    resolver: zodResolver(schema), mode: "onTouched",
    defaultValues: exam ? { title: exam.title, description: exam.description, subject_id: exam.subject.id, class_ids: exam.classes.map((c) => c.id), exam_type: exam.exam_type, academic_year: exam.academic_year, semester: exam.semester, questions: exam.questions, start_local: toLocal(exam.start_at), end_local: toLocal(exam.end_at), duration_minutes: exam.duration_minutes, instructions: exam.instructions, settings: exam.settings }
      : { title: "", description: "", subject_id: "", class_ids: [], exam_type: "INTERNAL", academic_year: "2026-2027", semester: 5, questions: [], start_local: toLocal(start.toISOString()), end_local: toLocal(new Date(start.getTime() + 120 * 60000).toISOString()), duration_minutes: 60, instructions: DEFAULT_INSTR, settings: { shuffle_questions: true, shuffle_options: true, negative_marking: false, negative_mark_value: 0, result_release: "MANUAL", answer_review: "AFTER_PUBLICATION", autosave_seconds: 10, attempt_limit: 1, late_submission: false, pass_percentage: 40 } },
  });
  const { register, control, watch, setValue, trigger, handleSubmit, setError, formState: { errors } } = form;
  const v = watch();
  const bank = useQuery({ queryKey: ["faculty", "questions", "bank", v.subject_id], queryFn: () => facultyService.questions({ subject: v.subject_id, status: "ACTIVE", page_size: 100 }), enabled: Boolean(v.subject_id) });
  const locked = exam && !["DRAFT", "SCHEDULED"].includes(exam.status);
  const total = v.questions.reduce((a, q) => a + (Number.isFinite(q.marks) ? q.marks : 0), 0);
  const allowedClasses = (classes.data ?? []).filter((c) => !v.subject_id || c.subject_ids.includes(v.subject_id));

  const toInput = (x: Values): ExamInput => ({ title: x.title, description: x.description, subject_id: x.subject_id, class_ids: x.class_ids, exam_type: x.exam_type, academic_year: x.academic_year, semester: x.semester, questions: x.questions.map((q, i) => ({ ...q, order: i + 1 })), start_at: fromLocal(x.start_local), end_at: fromLocal(x.end_local), duration_minutes: x.duration_minutes, instructions: x.instructions, settings: x.settings });
  const save = useMutation({
    mutationFn: async ({ values, schedule }: { values: Values; schedule: boolean }) => { const e = exam ? await facultyService.updateExamination(exam.id, toInput(values)) : await facultyService.createExamination(toInput(values)); if (schedule && e.status === "DRAFT") await facultyService.schedule(e.id); return e; },
    onSuccess: (e, { schedule }) => { void qc.invalidateQueries({ queryKey: ["faculty"] }); toast.success(schedule ? "Examination scheduled" : "Draft saved"); setConfirmSchedule(false); void navigate({ to: "/faculty/examinations/$id", params: { id: e.id } }); },
    onError: (e) => { setConfirmSchedule(false); if (isApiError(e)) for (const [k, m] of Object.entries(e.details)) setError(k as keyof Values, { message: m[0] ?? "" }); toast.error(errorMessage(e)); },
  });

  const go = async (to: number) => { if (to > step) { const ok = await trigger(STEPS[step]!.fields as unknown as (keyof Values)[]); if (!ok) return; } setStep(to); };
  const move = (i: number, d: -1 | 1) => { const q = [...v.questions]; const [x] = q.splice(i, 1); if (x) q.splice(i + d, 0, x); setValue("questions", q, { shouldDirty: true }); };
  const toggleQ = (id: string, marks: number) => setValue("questions", v.questions.some((q) => q.question_id === id) ? v.questions.filter((q) => q.question_id !== id) : [...v.questions, { question_id: id, order: v.questions.length + 1, marks }], { shouldValidate: true });
  const qText = (id: string) => bank.data?.results.find((q) => q.id === id);
  const err = (m?: string) => (m ? <p className="rise-in text-xs text-destructive">{m}</p> : null);

  if (locked) return <AlertBanner tone="warning">This examination is {exam.status.toLowerCase()} and its content is locked. Students have started or it has finished, so questions and schedule can't be changed.</AlertBanner>;

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Builder steps" className="lg:sticky lg:top-20 lg:h-fit">
        <ol className="flex gap-1 overflow-x-auto lg:flex-col">
          {STEPS.map((s, i) => (
            <li key={s.key} className="shrink-0"><button type="button" onClick={() => void go(i)} aria-current={i === step ? "step" : undefined} className={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium transition-colors", i === step ? "bg-role-soft text-foreground" : "text-muted-foreground hover:bg-accent")}>
              <span className={cn("tnum grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs", i < step ? "border-role bg-role text-role-foreground" : i === step ? "border-role text-role" : "border-border")}>{i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>{s.label}
            </button></li>
          ))}
        </ol>
      </nav>
      <form noValidate onSubmit={(e) => e.preventDefault()} className="min-w-0 space-y-4">
        {step === 0 && (
          <Panel title="Section 1 · Basic information" className="page-in">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="title">Title</Label><Input id="title" className="h-10" {...register("title")} />{err(errors.title?.message)}</div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="desc">Description</Label><Textarea id="desc" rows={2} {...register("description")} /></div>
              <div className="space-y-1.5"><Label>Subject</Label><Controller control={control} name="subject_id" render={({ field }) => <Select value={field.value ?? ""} onValueChange={(x) => { field.onChange(x); setValue("class_ids", []); setValue("questions", []); }}><SelectTrigger className="h-10" aria-label="Subject"><SelectValue placeholder="Assigned subjects" /></SelectTrigger><SelectContent>{(subjects.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}</SelectContent></Select>} />{err(errors.subject_id?.message)}</div>
              <div className="space-y-1.5"><Label>Exam type</Label><Controller control={control} name="exam_type" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Exam type"><SelectValue /></SelectTrigger><SelectContent>{["INTERNAL", "MIDTERM", "END_SEMESTER", "QUIZ", "PRACTICAL"].map((t) => <SelectItem key={t} value={t}>{titleCase(t)}</SelectItem>)}</SelectContent></Select>} /></div>
              <fieldset className="space-y-1.5 sm:col-span-2"><legend className="text-sm font-medium">Target classes</legend>
                <div className="flex flex-wrap gap-2">{allowedClasses.length === 0 ? <p className="text-sm text-muted-foreground">Select a subject to see your assigned classes.</p> : allowedClasses.map((c) => { const on = v.class_ids.includes(c.id); return <button type="button" key={c.id} aria-pressed={on} onClick={() => setValue("class_ids", on ? v.class_ids.filter((x) => x !== c.id) : [...v.class_ids, c.id], { shouldValidate: true })} className={cn("min-h-10 rounded-md border px-3 text-sm font-medium", on ? "border-role bg-role-soft" : "border-border bg-card")}>{on && <Check className="mr-1 inline h-3.5 w-3.5" />}{c.name}</button>; })}</div>{err(errors.class_ids?.message)}</fieldset>
              <div className="space-y-1.5"><Label htmlFor="ay">Academic year</Label><Input id="ay" className="tnum h-10" {...register("academic_year")} /></div>
              <div className="space-y-1.5"><Label htmlFor="sem">Semester</Label><Input id="sem" type="number" className="tnum h-10" {...register("semester", { valueAsNumber: true })} />{err(errors.semester?.message)}</div>
            </div>
          </Panel>
        )}
        {step === 1 && (
          <div className="page-in grid gap-4 xl:grid-cols-2">
            <Panel title={<span className="tnum">Section 2 · Selected ({v.questions.length} questions · {total} marks)</span>} bodyClassName="p-0">
              {v.questions.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Add questions from the bank.</p> : (
                <ol className="divide-y divide-border">{v.questions.map((q, i) => (
                  <li key={q.question_id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 p-3">
                    <p className="text-sm"><span className="tnum mr-1 font-semibold">{i + 1}.</span>{qText(q.question_id)?.question_text ?? "Question"}</p>
                    <div className="flex items-center gap-1">
                      <Input aria-label={`Marks for question ${i + 1}`} type="number" step="0.5" value={q.marks} onChange={(e) => setValue(`questions.${i}.marks`, Number(e.target.value), { shouldValidate: true })} className="tnum h-9 w-16" />
                      <Button type="button" size="icon" variant="ghost" className="h-9 w-9" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp /></Button>
                      <Button type="button" size="icon" variant="ghost" className="h-9 w-9" disabled={i === v.questions.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown /></Button>
                      <Button type="button" size="icon" variant="ghost" className="h-9 w-9" onClick={() => toggleQ(q.question_id, q.marks)} aria-label="Remove"><Trash2 /></Button>
                    </div>
                  </li>))}</ol>
              )}
              <div className="flex flex-wrap gap-2 border-t border-border p-3">{err(errors.questions?.message ?? errors.questions?.root?.message)}<Button type="button" size="sm" variant="outline" disabled={!v.questions.length} onClick={() => setPreview(true)}><Eye /> Preview exam</Button><Button asChild size="sm" variant="ghost"><Link to="/faculty/questions/create"><Plus /> New question</Link></Button></div>
            </Panel>
            <Panel title="Question bank (active, this subject)" bodyClassName="max-h-[520px] overflow-y-auto p-0">
              {!v.subject_id ? <p className="p-4 text-sm text-muted-foreground">Choose a subject in Section 1.</p> : bank.isPending ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : (
                <ul className="divide-y divide-border">{(bank.data?.results ?? []).map((q) => { const on = v.questions.some((x) => x.question_id === q.id); return (
                  <li key={q.id}><button type="button" onClick={() => toggleQ(q.id, q.default_marks)} aria-pressed={on} className={cn("grid w-full grid-cols-[auto_minmax(0,1fr)] gap-3 p-3 text-left text-sm hover:bg-accent", on && "bg-role-soft/60")}>
                    <span className={cn("mt-0.5 grid h-5 w-5 place-items-center rounded border", on ? "border-role bg-role text-role-foreground" : "border-input")}>{on && <Check className="h-3 w-3" />}</span>
                    <span><span className="block">{q.question_text}</span><span className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted-foreground">{q.topic} · {titleCase(q.question_type)} · <StatusChip status={q.difficulty} /> · {q.default_marks} marks</span></span>
                  </button></li>); })}</ul>
              )}
            </Panel>
          </div>
        )}
        {step === 2 && (
          <Panel title="Section 3 · Schedule and duration" className="page-in">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="st">Window opens (IST)</Label><Input id="st" type="datetime-local" className="tnum h-10" {...register("start_local")} />{err(errors.start_local?.message)}</div>
              <div className="space-y-1.5"><Label htmlFor="en">Window closes (IST)</Label><Input id="en" type="datetime-local" className="tnum h-10" {...register("end_local")} />{err(errors.end_local?.message)}</div>
              <div className="space-y-1.5"><Label htmlFor="du">Duration per attempt (minutes)</Label><Input id="du" type="number" className="tnum h-10" {...register("duration_minutes", { valueAsNumber: true })} />{err(errors.duration_minutes?.message)}</div>
              <div className="space-y-1.5"><Label htmlFor="al">Attempt limit</Label><Input id="al" type="number" className="tnum h-10" {...register("settings.attempt_limit", { valueAsNumber: true })} />{err(errors.settings?.attempt_limit?.message)}</div>
              <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm sm:col-span-2"><span><span className="font-medium">Allow late submission</span><span className="block text-xs text-muted-foreground">Subject to backend policy support.</span></span><Controller control={control} name="settings.late_submission" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} /></label>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Each student's deadline is the earlier of start + duration, or the window close. The server enforces it.</p>
          </Panel>
        )}
        {step === 3 && (
          <Panel title="Section 4 · Instructions and settings" className="page-in">
            <div className="space-y-1.5"><Label htmlFor="ins">Instructions (one per line)</Label><Textarea id="ins" rows={6} {...register("instructions")} />{err(errors.instructions?.message)}</div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {([["settings.shuffle_questions", "Shuffle questions"], ["settings.shuffle_options", "Shuffle options"], ["settings.negative_marking", "Negative marking"]] as const).map(([name, label]) => (
                <label key={name} className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm font-medium">{label}<Controller control={control} name={name} render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} /></label>
              ))}
              {v.settings.negative_marking && <div className="space-y-1.5"><Label htmlFor="nv">Marks deducted per wrong answer</Label><Input id="nv" type="number" step="0.25" className="tnum h-10" {...register("settings.negative_mark_value", { valueAsNumber: true })} /></div>}
              <div className="space-y-1.5"><Label>Result release</Label><Controller control={control} name="settings.result_release" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Result release"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="MANUAL">Manual publication by faculty</SelectItem><SelectItem value="AFTER_EVALUATION">Automatically after evaluation</SelectItem></SelectContent></Select>} /></div>
              <div className="space-y-1.5"><Label>Answer review</Label><Controller control={control} name="settings.answer_review" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Answer review"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="NONE">No review</SelectItem><SelectItem value="AFTER_PUBLICATION">After publication</SelectItem></SelectContent></Select>} /></div>
              <div className="space-y-1.5"><Label htmlFor="as">Autosave interval (seconds)</Label><Input id="as" type="number" className="tnum h-10" {...register("settings.autosave_seconds", { valueAsNumber: true })} /></div>
              <div className="space-y-1.5"><Label htmlFor="pp">Pass percentage</Label><Input id="pp" type="number" className="tnum h-10" {...register("settings.pass_percentage", { valueAsNumber: true })} /></div>
            </div>
          </Panel>
        )}
        {step === 4 && (
          <Panel title="Section 5 · Review" className="page-in">
            {Object.keys(errors).length > 0 && <div className="mb-4"><AlertBanner tone="danger">Some sections have errors. Use the step list to fix them.</AlertBanner></div>}
            <dl className="tnum grid gap-4 text-sm sm:grid-cols-3">
              {[["Title", v.title || "—"], ["Subject", subjects.data?.find((s) => s.id === v.subject_id)?.name ?? "—"], ["Classes", (classes.data ?? []).filter((c) => v.class_ids.includes(c.id)).map((c) => c.name).join(", ") || "—"], ["Type", titleCase(v.exam_type)], ["Opens", v.start_local ? fmtDateTime(fromLocal(v.start_local)) : "—"], ["Closes", v.end_local ? fmtDateTime(fromLocal(v.end_local)) : "—"], ["Duration", `${v.duration_minutes} min`], ["Questions", String(v.questions.length)], ["Total marks", String(total)], ["Negative marking", v.settings.negative_marking ? `−${v.settings.negative_mark_value}` : "Off"], ["Result release", titleCase(v.settings.result_release)], ["Answer review", titleCase(v.settings.answer_review)]].map(([k, val]) => <div key={k}><dt className="text-xs uppercase tracking-wider text-muted-foreground">{k}</dt><dd className="mt-0.5 font-medium">{val}</dd></div>)}
            </dl>
          </Panel>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
          {step < STEPS.length - 1 && <Button type="button" onClick={() => void go(step + 1)}>Continue</Button>}
          <div className="flex-1" />
          <Button type="button" variant="outline" disabled={save.isPending} onClick={handleSubmit((values) => save.mutate({ values, schedule: false }), () => toast.error("Fix the highlighted fields first."))}>{save.isPending && <Spinner />}Save draft</Button>
          {(!exam || exam.status === "DRAFT") && <Button type="button" className="bg-role text-role-foreground" disabled={save.isPending} onClick={handleSubmit(() => setConfirmSchedule(true), () => toast.error("Fix the highlighted fields first."))}>Schedule examination</Button>}
        </div>
      </form>
      <ConfirmDialog open={confirmSchedule} onOpenChange={setConfirmSchedule} title="Schedule this examination?" confirmLabel="Schedule" pending={save.isPending} onConfirm={handleSubmit((values) => save.mutate({ values, schedule: true }))}
        description={<>Students in the selected classes will be notified. Question content is snapshotted when the examination opens.</>} />
      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle className="font-display text-xl">{v.title || "Examination preview"}</DialogTitle></DialogHeader>
          <ol className="space-y-4">{v.questions.map((q, i) => { const d = qText(q.question_id); return <li key={q.question_id} className="rounded-md border border-border p-3"><div className="flex justify-between text-xs text-muted-foreground"><span>Question {i + 1}</span><span className="tnum">{q.marks} marks</span></div><p className="mt-1 font-medium">{d?.question_text}</p>{d && d.options.length > 0 && <ul className="mt-2 grid gap-1 text-sm">{d.options.map((o, j) => <li key={o.id} className="rounded border border-border px-2 py-1">{String.fromCharCode(65 + j)}. {o.option_text}</li>)}</ul>}</li>; })}</ol>
        </DialogContent>
      </Dialog>
    </div>
  );
}
