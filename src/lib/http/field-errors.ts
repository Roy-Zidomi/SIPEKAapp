"use client";

import { ClientApiError } from "@/lib/http/client";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function isField(element: unknown): element is Field {
  return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement;
}

/**
 * Marks the controls named in an API validation error, whose field names match
 * the request body, and shows the first message on its control. The mark clears
 * as soon as the person edits that control. Returns true when a field was marked.
 */
export function showFieldErrors(form: HTMLFormElement | null | undefined, error: unknown): boolean {
  if (!form || !(error instanceof ClientApiError)) return false;
  let first: Field | undefined;
  for (const [name, messages] of Object.entries(error.fields)) {
    const named = form.elements.namedItem(name);
    const field = named instanceof RadioNodeList ? named[0] : named;
    if (!isField(field) || !messages[0]) continue;
    field.setCustomValidity(messages[0]);
    field.setAttribute("aria-invalid", "true");
    const clear = () => { field.setCustomValidity(""); field.removeAttribute("aria-invalid"); };
    field.addEventListener("input", clear, { once: true });
    field.addEventListener("change", clear, { once: true });
    first ??= field;
  }
  if (!first) return false;
  first.focus();
  first.reportValidity();
  return true;
}
