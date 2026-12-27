-- Built-in exercises. They have no owner, and every signed-in person can read them.
-- This is the short list the first workouts need. Step 3 of the plan extends it.
-- Never change an id: recorded sessions point to it.
insert into public.exercises (id, name, movement, equipment, load_type, primary_muscles, secondary_muscles)
values
  ('a46a1b5d-b5e7-40e1-8bcd-c20ff4572742', 'Incline dumbbell press', 'Incline press', 'dumbbell', 'per_hand',
    array['chest'], array['front delts', 'triceps']),
  ('b8253b2a-9ee6-4365-8be4-f62cea2108f8', 'Chest-supported row', 'Row', 'machine', 'total',
    array['upper back', 'lats'], array['rear delts', 'biceps']),
  ('81f614ed-3bf3-4519-9466-a2a3421a72a7', 'Seated dumbbell shoulder press', 'Overhead press', 'dumbbell', 'per_hand',
    array['front delts'], array['side delts', 'triceps']),
  ('cde70562-3ca1-44b2-aef2-b318a31ebff6', 'Lat pulldown', 'Vertical pull', 'cable', 'total',
    array['lats'], array['upper back', 'biceps']),
  ('04cea4da-2c2e-42ad-9277-6e8bd32b999d', 'Dumbbell lateral raise', 'Lateral raise', 'dumbbell', 'per_hand',
    array['side delts'], '{}'),
  ('8b6023f9-f34a-4ade-93c6-985a6cd4d085', 'Push-up', 'Push-up', 'bodyweight', 'bodyweight',
    array['chest'], array['front delts', 'triceps', 'abs']),
  ('1bd6b859-a1aa-4eb9-a74e-4928408a9618', 'Back squat', 'Squat', 'barbell', 'total',
    array['quads', 'glutes'], array['adductors', 'lower back']),
  ('4bf0a625-3ee9-4dca-9214-534fb9e0f2e8', 'Romanian deadlift', 'Hip hinge', 'barbell', 'total',
    array['hamstrings', 'glutes'], array['lower back', 'forearms']),
  ('7bb951d1-dbd3-4362-907d-26a3b82c52a6', 'Leg press', 'Leg press', 'machine', 'total',
    array['quads'], array['glutes', 'adductors']),
  ('c1763ba3-7de1-4833-9f58-385d8fd70e7f', 'Seated leg curl', 'Leg curl', 'machine', 'total',
    array['hamstrings'], array['calves']),
  ('6b230d20-e20f-4ffb-ac6f-399a653758eb', 'Standing calf raise', 'Calf raise', 'machine', 'total',
    array['calves'], '{}');
