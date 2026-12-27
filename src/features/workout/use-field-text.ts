import { useState } from "react";

/**
 * The text in a field: what is being typed, starting from the saved value. A finished set starts
 * without the draft. When the saved value changes or the set is ticked, here or on another
 * device, the field shows what is saved.
 */
export function useFieldText(saved: string, done: boolean, draft: string | undefined) {
  const [field, setField] = useState({ saved, done, text: done ? saved : (draft ?? saved) });
  if (field.saved !== saved || field.done !== done) setField({ saved, done, text: saved });
  return [field.text, (text: string) => setField({ saved, done, text })] as const;
}
