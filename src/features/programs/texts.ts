/** The two fields that every part of a program has. */
export type Texts = { name: string; notes: string };

/** What the database allows. */
export const MAX_NAME = 120;
export const MAX_NOTES = 2000;

export const textsOf = (row: { name: string; notes: string | null } | null): Texts => ({
  name: row?.name ?? "",
  notes: row?.notes ?? "",
});

export const cleanNotes = (notes: string) => notes.trim() || null;

export const cleanTexts = ({ name, notes }: Texts) => ({
  name: name.trim(),
  notes: cleanNotes(notes),
});
