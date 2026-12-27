import { useState } from "react";

/**
 * The text in a field: what is being typed, starting from the saved value. When the saved value
 * changes, here or on another device, the field shows the new one.
 */
export function useFieldText(saved: string, draft: string | undefined) {
  const [field, setField] = useState({ saved, text: draft ?? saved });
  if (field.saved !== saved) setField({ saved, text: saved });
  return [field.text, (text: string) => setField({ saved, text })] as const;
}
