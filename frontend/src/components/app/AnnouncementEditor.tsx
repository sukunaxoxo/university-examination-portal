/**
 * Create/edit announcement dialog shared by faculty and admin portals.
 */
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusChip } from "./data";
import { Spinner } from "./feedback";
import type { Announcement, AnnouncementInput, Ref } from "@/types/api";
import { cn } from "@/lib/utils";

const toLocal = (iso: string) => new Date(new Date(iso).getTime() + 330 * 60000).toISOString().slice(0, 16);
const fromLocal = (v: string) => new Date(`${v}:00+05:30`).toISOString();
const schema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters."), summary: z.string().trim().min(10, "Add a one-line summary.").max(200), body: z.string().trim().min(20, "Body must be at least 20 characters."),
  category: z.enum(["EXAMINATION", "ACADEMIC", "RESULTS", "GENERAL", "SYSTEM"]), priority: z.enum(["NORMAL", "IMPORTANT", "URGENT"]), audience: z.enum(["ALL", "STUDENTS", "FACULTY", "CLASSES"]),
  audience_class_ids: z.array(z.string()), visible_from: z.string().min(1, "Choose a start."), visible_until: z.string(),
}).refine((v) => v.audience !== "CLASSES" || v.audience_class_ids.length > 0, { path: ["audience_class_ids"], message: "Choose at least one class." })
  .refine((v) => !v.visible_until || v.visible_until > v.visible_from, { path: ["visible_until"], message: "End must be after the start." });
type Values = z.infer<typeof schema>;

export function AnnouncementEditor({ open, onOpenChange, initial, classes, audiences, pending, onSave }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial: Announcement | null; classes: Ref[]; audiences: Values["audience"][]; pending: boolean;
  onSave: (input: AnnouncementInput, publish: boolean) => void;
}) {
  const { register, control, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema) });
  useEffect(() => {
    if (!open) return;
    reset(initial ? { title: initial.title, summary: initial.summary, body: initial.body, category: initial.category, priority: initial.priority, audience: initial.audience, audience_class_ids: initial.audience_class_ids, visible_from: toLocal(initial.visible_from), visible_until: initial.visible_until ? toLocal(initial.visible_until) : "" }
      : { title: "", summary: "", body: "", category: "EXAMINATION", priority: "NORMAL", audience: audiences[0] ?? "ALL", audience_class_ids: [], visible_from: toLocal(new Date().toISOString()), visible_until: "" });
  }, [open, initial, reset, audiences]);
  const v = watch();
  const submit = (publish: boolean) => handleSubmit((x) => onSave({ title: x.title, summary: x.summary, body: x.body, category: x.category, priority: x.priority, audience: x.audience, audience_class_ids: x.audience === "CLASSES" ? x.audience_class_ids : [], visible_from: fromLocal(x.visible_from), visible_until: x.visible_until ? fromLocal(x.visible_until) : null }, publish));
  const err = (m?: string) => (m ? <p className="text-xs text-destructive">{m}</p> : null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display text-xl">{initial ? "Edit announcement" : "New announcement"}</DialogTitle></DialogHeader>
        <form noValidate onSubmit={submit(false)} className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="a-title">Title</Label><Input id="a-title" className="h-10" {...register("title")} />{err(errors.title?.message)}</div>
            <div className="space-y-1.5"><Label htmlFor="a-sum">Summary</Label><Input id="a-sum" className="h-10" {...register("summary")} />{err(errors.summary?.message)}</div>
            <div className="space-y-1.5"><Label htmlFor="a-body">Body</Label><Textarea id="a-body" rows={6} {...register("body")} />{err(errors.body?.message)}</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5"><Label>Category</Label><Controller control={control} name="category" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Category"><SelectValue /></SelectTrigger><SelectContent>{["EXAMINATION", "ACADEMIC", "RESULTS", "GENERAL", "SYSTEM"].map((c) => <SelectItem key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</SelectItem>)}</SelectContent></Select>} /></div>
              <div className="space-y-1.5"><Label>Priority</Label><Controller control={control} name="priority" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Priority"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="NORMAL">Normal</SelectItem><SelectItem value="IMPORTANT">Important</SelectItem><SelectItem value="URGENT">Urgent</SelectItem></SelectContent></Select>} /></div>
              <div className="space-y-1.5"><Label>Audience</Label><Controller control={control} name="audience" render={({ field }) => <Select value={field.value ?? ""} onValueChange={field.onChange}><SelectTrigger className="h-10" aria-label="Audience"><SelectValue /></SelectTrigger><SelectContent>{audiences.map((a) => <SelectItem key={a} value={a}>{a === "ALL" ? "All users" : a === "CLASSES" ? "Selected classes" : a.charAt(0) + a.slice(1).toLowerCase()}</SelectItem>)}</SelectContent></Select>} /></div>
            </div>
            {v.audience === "CLASSES" && <fieldset><legend className="mb-1.5 text-sm font-medium">Classes</legend><div className="flex flex-wrap gap-2">{classes.map((c) => { const on = v.audience_class_ids?.includes(c.id); return <button key={c.id} type="button" aria-pressed={on} onClick={() => setValue("audience_class_ids", on ? v.audience_class_ids.filter((x) => x !== c.id) : [...(v.audience_class_ids ?? []), c.id], { shouldValidate: true })} className={cn("min-h-10 rounded-md border px-3 text-sm", on ? "border-role bg-role-soft" : "border-border")}>{c.name}</button>; })}</div>{err(errors.audience_class_ids?.message)}</fieldset>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="vf">Visible from (IST)</Label><Input id="vf" type="datetime-local" className="tnum h-10" {...register("visible_from")} />{err(errors.visible_from?.message)}</div>
              <div className="space-y-1.5"><Label htmlFor="vu">Visible until (optional)</Label><Input id="vu" type="datetime-local" className="tnum h-10" {...register("visible_until")} />{err(errors.visible_until?.message)}</div>
            </div>
          </div>
          <aside aria-label="Publication preview" className="rounded-lg border border-border bg-background p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Preview</div>
            <div className="mt-3 flex flex-wrap gap-1.5"><StatusChip status={v.category ?? "GENERAL"} label={(v.category ?? "").toLowerCase()} />{v.priority && v.priority !== "NORMAL" && <StatusChip status={v.priority} />}</div>
            <h3 className="mt-2 font-display text-lg font-semibold leading-snug">{v.title || "Announcement title"}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{v.summary || "Summary line"}</p>
            <p className="mt-3 line-clamp-6 whitespace-pre-line text-sm">{v.body}</p>
          </aside>
          <DialogFooter className="gap-2 md:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="outline" disabled={pending}>{pending && <Spinner />}Save draft</Button>
            <Button type="button" disabled={pending} onClick={submit(true)} className="bg-role text-role-foreground">Publish</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
