/**
 * Generic create/edit dialog and delete confirmation for admin CRUD pages.
 */
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/app/feedback";

export function EntityDialog({ open, onOpenChange, title, pending, onSubmit, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; pending: boolean; onSubmit: () => void; children: ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display text-xl">{title}</DialogTitle></DialogHeader>
        <form noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="space-y-3">
          {children}
          <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={pending} className="bg-ink text-lime hover:bg-ink/90">{pending && <Spinner />}Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FieldError({ errors, name }: { errors: Record<string, string[]>; name: string }) {
  const m = errors[name]?.[0];
  return m ? <p className="text-xs text-destructive">{m}</p> : null;
}

export function ChipToggle({ items, value, onChange, label }: { items: { id: string; name: string }[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  return (
    <fieldset><legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">{items.map((i) => { const on = value.includes(i.id); return <button key={i.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== i.id) : [...value, i.id])} className={on ? "min-h-9 rounded-md border border-ink bg-ink px-2.5 text-xs font-medium text-ivory" : "min-h-9 rounded-md border border-border bg-card px-2.5 text-xs font-medium"}>{i.name}</button>; })}</div>
    </fieldset>
  );
}
