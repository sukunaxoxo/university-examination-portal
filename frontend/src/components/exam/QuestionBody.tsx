/**
 * Renders one question and its answer input by question type.
 */
import { Check } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import type { QuestionType } from "@/types/api";
import { cn } from "@/lib/utils";

export interface AnswerValue { selected_option_ids: string[]; text_answer: string | null }
const TYPE_LABEL: Record<QuestionType, string> = { SINGLE_CHOICE: "Choose one", MULTIPLE_CHOICE: "Choose all that apply", TRUE_FALSE: "True or false", SHORT_ANSWER: "Short answer" };

/** Renders a question's response controls. Never receives correctness data in exam mode. */
export function QuestionBody({ qid, type, text, options, value, onChange, disabled, feedback }: {
  qid: string; type: QuestionType; text: string; options: { id: string; text: string }[]; value: AnswerValue; onChange: (v: AnswerValue, immediate: boolean) => void; disabled: boolean;
  feedback?: { correct_option_ids: string[]; is_correct: boolean } | null;
}) {
  const multi = type === "MULTIPLE_CHOICE";
  const toggle = (id: string) => {
    const sel = multi ? (value.selected_option_ids.includes(id) ? value.selected_option_ids.filter((x) => x !== id) : [...value.selected_option_ids, id]) : [id];
    onChange({ selected_option_ids: sel, text_answer: null }, true);
  };
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{TYPE_LABEL[type]}</p>
      <h2 id={`q-${qid}`} className="mt-2 text-lg font-medium leading-relaxed sm:text-xl">{text}</h2>
      {type === "SHORT_ANSWER" ? (
        <div className="mt-5"><label htmlFor={`ans-${qid}`} className="sr-only">Your answer</label><Textarea id={`ans-${qid}`} value={value.text_answer ?? ""} disabled={disabled} onChange={(e) => onChange({ selected_option_ids: [], text_answer: e.target.value }, false)} rows={4} maxLength={500} placeholder="Type your answer" className="bg-card text-base" /></div>
      ) : (
        <div role={multi ? "group" : "radiogroup"} aria-labelledby={`q-${qid}`} className="mt-5 grid gap-2">
          {options.map((o, i) => {
            const on = value.selected_option_ids.includes(o.id);
            const correct = feedback?.correct_option_ids.includes(o.id);
            return (
              <button key={o.id} type="button" role={multi ? "checkbox" : "radio"} aria-checked={on} disabled={disabled} onClick={() => toggle(o.id)}
                className={cn("flex min-h-12 w-full items-center gap-3 rounded-md border bg-card px-3 py-2.5 text-left text-[15px] transition-colors duration-150 disabled:cursor-not-allowed",
                  on ? "border-role bg-role-soft" : "border-border hover:border-role/50",
                  feedback && correct && "border-success bg-success/10", feedback && on && !correct && "border-destructive bg-destructive/5")}>
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center border text-xs font-semibold", multi ? "rounded" : "rounded-full", on ? "border-role bg-role text-role-foreground" : "border-input text-muted-foreground")}>{on ? <Check className="h-3.5 w-3.5" /> : String.fromCharCode(65 + i)}</span>
                <span className="min-w-0">{o.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
