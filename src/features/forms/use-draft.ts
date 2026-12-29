import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import {
  dropDraft,
  keepDraft,
  listDraftKeys,
  loadDraft,
  saveForm,
  type DraftKey,
} from "@/data/local/drafts";
import { isEqual } from "@/data/local/save";
import { useSignedIn } from "@/features/account/signed-in";

type Draft<Values, Stored> = { values: Values; seen: Stored };

/**
 * What a form shows. Everything typed is kept on this device at once, so it is still there after
 * a phone call, an update or a closed app. Until something is typed, the form shows what is
 * stored and follows changes from other devices.
 *
 * Returns undefined until it knows whether there is a draft from before.
 */
export function useDraft<Values extends object, Stored>(
  key: DraftKey,
  stored: Stored,
  toValues: (stored: Stored) => Values,
) {
  const { db } = useSignedIn();
  const [draft, setDraft] = useState<Draft<Values, Stored> | null>();
  const [state, setState] = useState<"ready" | "saving" | "failed">("ready");

  useEffect(() => {
    let current = true;
    void loadDraft(db, key).then((found) => {
      if (current) setDraft((found as Draft<Values, Stored> | undefined) ?? null);
    });
    return () => {
      current = false;
    };
  }, [db, key]);

  if (draft === undefined) return undefined;
  const seen = draft ? draft.seen : stored;
  const values = draft ? draft.values : toValues(stored);

  function discard() {
    setDraft(null);
    setState("ready");
    void dropDraft(db, key);
  }

  function change(next: Partial<Values>) {
    const changed = { ...values, ...next };
    if (isEqual(changed, toValues(seen))) return discard();
    setDraft({ values: changed, seen });
    setState("ready");
    void keepDraft(db, { key, values: changed, seen });
  }

  /** Forgets the draft together with the work. Resolves to undefined when that did not work. */
  async function save<T>(work: () => Promise<T>): Promise<T | undefined> {
    setState("saving");
    try {
      return await saveForm(db, key, work);
    } catch {
      setState("failed");
      return undefined;
    }
  }

  return {
    values,
    /** What was stored when the person started typing. */
    seen,
    isDraft: draft !== null,
    state,
    change,
    discard,
    save,
  };
}

/** Which forms were left without saving. */
export function useDraftKeys(): Set<string> {
  const { db } = useSignedIn();
  return new Set(useLiveQuery(() => listDraftKeys(db), [db]));
}
