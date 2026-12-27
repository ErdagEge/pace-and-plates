import { liveQuery, type Subscription } from "dexie";
import type { LocalDatabase } from "@/data/local/database";
import { syncOnce, type Remote } from "./sync";

/** Thrown by a remote when this device has to sign in again before it can sync. */
export class SignInNeededError extends Error {
  override name = "SignInNeededError";
}

/**
 * working         busy, or everything is up to date
 * retrying        the last attempt failed and another one is planned
 * sign_in_needed  nothing can sync until the person signs in again
 */
export type SyncPhase = "working" | "retrying" | "sign_in_needed";

const FIRST_RETRY = 2_000;
const LONGEST_RETRY = 60_000;

/** The screens report a database that cannot be read. */
const ignore = () => {};

/** Decides when to sync: after every change, when asked, and again after a failure. */
export class SyncEngine {
  #db: LocalDatabase;
  #remote: Remote;
  #phase: SyncPhase = "working";
  #listeners = new Set<() => void>();
  #abort: AbortController | null = null;
  #queue: Subscription | null = null;
  #running: Promise<void> | null = null;
  /** Something changed since the current round began. */
  #wanted = false;
  #failures = 0;
  #retry: ReturnType<typeof setTimeout> | undefined;

  constructor(db: LocalDatabase, remote: Remote) {
    this.#db = db;
    this.#remote = remote;
  }

  start() {
    if (this.#abort) return;
    this.#abort = new AbortController();
    // A refusal may have been fixed since, so refused operations get one more try per visit.
    this.#db.outbox.where("status").equals("failed").modify({ status: "pending" }).catch(ignore);
    void this.syncNow();
    this.#queue = liveQuery(() =>
      this.#db.outbox.where("status").equals("pending").primaryKeys(),
    ).subscribe({
      next: (waiting) => {
        if (waiting.length > 0) void this.syncNow();
      },
      error: ignore,
    });
  }

  /** Stops at once. Whatever was not confirmed yet stays in the queue. */
  stop() {
    this.#abort?.abort();
    this.#abort = null;
    this.#running = null;
    this.#queue?.unsubscribe();
    clearTimeout(this.#retry);
  }

  /** Resolves when the attempt is over, whether or not it worked. */
  syncNow = (): Promise<void> => {
    if (!this.#abort) return Promise.resolve();
    clearTimeout(this.#retry);
    this.#wanted = true;
    this.#running ??= this.#run(this.#abort.signal);
    return this.#running;
  };

  getPhase = (): SyncPhase => this.#phase;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  async #run(signal: AbortSignal): Promise<void> {
    while (this.#wanted && !signal.aborted) {
      this.#wanted = false;
      try {
        await syncOnce(this.#db, this.#remote, signal);
        this.#failures = 0;
        this.#setPhase("working");
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof SignInNeededError) {
          this.#setPhase("sign_in_needed");
        } else {
          this.#setPhase("retrying");
          const delay = Math.min(FIRST_RETRY * 2 ** this.#failures, LONGEST_RETRY);
          this.#failures += 1;
          this.#retry = setTimeout(this.syncNow, delay);
        }
        break;
      }
    }
    // Together with the last look at #wanted, so that no change can slip in between.
    if (!signal.aborted) this.#running = null;
  }

  #setPhase(phase: SyncPhase) {
    if (this.#phase === phase) return;
    this.#phase = phase;
    for (const listener of this.#listeners) listener();
  }
}
