"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import { ActionError } from "@/lib/admin/web-client";

export function FormField({
  id,
  label,
  error,
  required,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

type FormState = { errors: Record<string, string>; submitting: boolean };

export function ValidatedForm<Output>({
  schema,
  onSubmit,
  children,
  successMessage,
}: {
  schema: z.ZodType<Output>;
  onSubmit: (value: Output) => Promise<void>;
  successMessage: string;
  children: (state: FormState) => ReactNode;
}) {
  const lock = useRef(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    setFeedback(undefined);
    const parsed = schema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      const invalid: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          typeof field === "string" &&
          form.elements.namedItem(field) !== null
        )
          invalid[field] ??= issue.message;
      }
      setErrors(invalid);
      const first = parsed.error.issues[0]?.path[0];
      if (typeof first === "string") {
        const customControl = Array.from(
          form.querySelectorAll<HTMLElement>("[data-form-field]"),
        ).find((element) => element.dataset.formField === first);
        const control = customControl ?? form.elements.namedItem(first);
        if (control instanceof HTMLElement) control.focus();
      }
      setFeedback({ text: "Check the fields and try again.", error: true });
      return;
    }
    setErrors({});
    lock.current = true;
    setSubmitting(true);
    try {
      await onSubmit(parsed.data);
      setFeedback({ text: successMessage, error: false });
    } catch (error) {
      setFeedback({
        text:
          error instanceof ActionError
            ? error.message
            : "The request could not be completed. Try again.",
        error: true,
      });
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={submit}
      aria-busy={submitting}
    >
      {children({ errors, submitting })}
      {feedback && (
        <p
          role={feedback.error ? "alert" : "status"}
          className={
            feedback.error ? "text-sm text-destructive" : "text-sm text-success"
          }
        >
          {feedback.text}
        </p>
      )}
    </form>
  );
}
