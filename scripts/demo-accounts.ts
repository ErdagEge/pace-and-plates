import { DEMO_ACCOUNTS } from "../fixtures/demo-accounts.ts";
import { adminClient, createAccount, deleteAccount } from "../fixtures/local-supabase.ts";
import {
  LOWER_BODY_A,
  pastWorkoutOperation,
  plannedWorkouts,
  programOperation,
  UPPER_BODY_A,
} from "../fixtures/programs.ts";
import type { Json } from "../src/data/remote/database.types.ts";
import { addDays, localDateOf, weekdayOf } from "../src/domain/calendar.ts";
import type { LoadType } from "../src/domain/loads.ts";

/**
 * Creates the demo accounts on this machine, or puts them back to how they started.
 * Their data takes the same route as in the app: signed in, through `push_operations`.
 */

const [robinDetails, samDetails] = DEMO_ACCOUNTS;

const { data, error } = await adminClient().auth.admin.listUsers({ perPage: 1000 });
if (error) throw error;
const demoEmails = DEMO_ACCOUNTS.map(({ email }) => email);
for (const user of data.users) {
  if (user.email && demoEmails.includes(user.email)) await deleteAccount(user.id);
}

const robin = await createAccount({ ...robinDetails!, displayName: robinDetails!.name });
await createAccount({ ...samDetails!, displayName: samDetails!.name });

const exercises = await robin.client.from("exercises").select("id, name, load_type");
if (exercises.error) throw exercises.error;
const library = exercises.data.map((row) => ({ ...row, load_type: row.load_type as LoadType }));

// Robin always has something planned today, so the weekdays depend on the day of creation.
const today = localDateOf(new Date(), "Europe/Brussels");
const weekdayIn = (days: number) => weekdayOf(addDays(today, days));
const plan = {
  name: "Upper / Lower",
  workouts: [
    { ...UPPER_BODY_A, weekdays: [weekdayIn(0), weekdayIn(3)] },
    { ...LOWER_BODY_A, weekdays: [weekdayIn(1), weekdayIn(4)] },
  ],
};
const program = programOperation(plan, library, addDays(today, -21));
const [upper, lower] = plannedWorkouts(program, library);

const eveningDaysAgo = (days: number) => new Date(`${addDays(today, -days)}T17:05:00Z`);

const operations = [
  program,
  pastWorkoutOperation(upper!, {
    startedAt: eveningDaysAgo(7),
    minutes: 58,
    reps: [10, 9, 8, 12, 11, 10, 10, 9, 8, 12, 11, 10, 15, 14, 12, 18, 15],
  }),
  pastWorkoutOperation(lower!, {
    startedAt: eveningDaysAgo(6),
    minutes: 64,
    reps: [5, 5, 8, 7, 6, 10, 9, 8, 12, 12, 10, 14, 12, 11, 15, 15, 13],
  }),
  pastWorkoutOperation(upper!, {
    startedAt: eveningDaysAgo(4),
    minutes: 55,
    reps: [10, 10, 8, 12, 12, 10, 11, 9, 9, 12, 12, 10, 15, 15, 13, 20, 16],
  }),
  pastWorkoutOperation(lower!, {
    startedAt: eveningDaysAgo(3),
    minutes: 49,
    reps: [5, 5, 8, 8, 6, 10, 10, 8, 12, 12, 11, 15, 12, 12, 15],
  }),
];

const pushed = await robin.client.rpc("push_operations", {
  account_id: robin.id,
  operations: operations as Json,
});
if (pushed.error) throw pushed.error;
const refused = (pushed.data as { status: string }[]).filter(({ status }) => status !== "applied");
if (refused.length > 0) throw new Error(`Not saved: ${JSON.stringify(refused)}`);

console.log("Demo accounts are ready:");
for (const { email, password, about } of DEMO_ACCOUNTS) {
  console.log(`  ${email}  ${password}  (${about})`);
}
