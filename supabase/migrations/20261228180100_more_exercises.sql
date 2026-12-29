-- The rest of the built-in exercises. Every row is one variation, and `movement` keeps variations of
-- the same lift together. Primary muscles are what an exercise is chosen for. Secondary muscles
-- help noticeably.
--
-- Sets count reps, so exercises measured in time, such as planks, are not in here. Neither are
-- exercises with bands, because a band has no load in kilograms.
-- Never change an id: programs and recorded sessions point to it.
insert into public.exercises (id, name, movement, equipment, load_type, primary_muscles, secondary_muscles)
values
  -- Bench press
  ('0966c597-c7ee-410e-bee6-b653815e4ae5', 'Barbell bench press', 'Bench press', 'barbell', 'total',
    array['chest'], array['front delts', 'triceps']),
  ('50277107-786c-4518-8981-d5c97da697e7', 'Dumbbell bench press', 'Bench press', 'dumbbell', 'per_hand',
    array['chest'], array['front delts', 'triceps']),
  ('dba4b252-59af-4165-ae0a-385db70b6cf5', 'Smith machine bench press', 'Bench press', 'machine', 'total',
    array['chest'], array['front delts', 'triceps']),
  ('9c9bb8a3-3154-49bf-a16e-a2d138d04dcb', 'Machine chest press', 'Bench press', 'machine', 'total',
    array['chest'], array['front delts', 'triceps']),
  ('e89d73dc-1b84-4dfe-88a5-05ba0a15b998', 'Close-grip bench press', 'Bench press', 'barbell', 'total',
    array['triceps', 'chest'], array['front delts']),
  ('f23d8128-6476-463c-b160-4ec4ab8589ef', 'Decline bench press', 'Bench press', 'barbell', 'total',
    array['chest'], array['front delts', 'triceps']),
  ('ca056e97-af31-47f2-a98d-618882d285b4', 'Decline dumbbell press', 'Bench press', 'dumbbell', 'per_hand',
    array['chest'], array['front delts', 'triceps']),

  -- Incline press
  ('cca8381b-72d7-4fa9-8f0f-d543a504c532', 'Incline barbell bench press', 'Incline press', 'barbell', 'total',
    array['chest'], array['front delts', 'triceps']),
  ('6988164f-f68b-439d-9c3b-0b525c0bf085', 'Incline machine press', 'Incline press', 'machine', 'total',
    array['chest'], array['front delts', 'triceps']),
  ('481724a3-4c2d-4dcd-914e-053adff7e3b1', 'Smith machine incline press', 'Incline press', 'machine', 'total',
    array['chest'], array['front delts', 'triceps']),

  -- Chest fly
  ('31bd0ec9-bfba-4eac-a714-8843693626b6', 'Dumbbell fly', 'Chest fly', 'dumbbell', 'per_hand',
    array['chest'], array['front delts']),
  ('7f1054c0-f45a-44e6-824a-17783ea92f25', 'Incline dumbbell fly', 'Chest fly', 'dumbbell', 'per_hand',
    array['chest'], array['front delts']),
  ('4930bbba-c4a2-404e-b20a-8cd210f1fb04', 'Cable fly', 'Chest fly', 'cable', 'per_hand',
    array['chest'], array['front delts']),
  ('0eeea6f2-1c05-4c54-a77e-5b5c87c5ed1b', 'Low-to-high cable fly', 'Chest fly', 'cable', 'per_hand',
    array['chest'], array['front delts']),
  ('8e6b3436-831d-407f-9150-b7caec3cdfcf', 'Pec deck', 'Chest fly', 'machine', 'total',
    array['chest'], array['front delts']),

  -- Push-up
  ('7615467a-dc97-4bb3-a955-e28ab0c1589d', 'Weighted push-up', 'Push-up', 'bodyweight', 'bodyweight_added',
    array['chest'], array['front delts', 'triceps', 'abs']),
  ('05373f8d-04d6-4be9-a653-d724ffc3c07a', 'Incline push-up', 'Push-up', 'bodyweight', 'bodyweight',
    array['chest'], array['front delts', 'triceps']),
  ('5fc4ff5e-1ea7-4129-9ba3-a8104ad45009', 'Close-grip push-up', 'Push-up', 'bodyweight', 'bodyweight',
    array['triceps', 'chest'], array['front delts', 'abs']),

  -- Dip
  ('035f4ff0-cf6d-4253-b872-da1f68c337d9', 'Chest dip', 'Dip', 'bodyweight', 'bodyweight',
    array['chest'], array['triceps', 'front delts']),
  ('954cfbf2-bf30-4703-9582-8ef3ba0c4d45', 'Triceps dip', 'Dip', 'bodyweight', 'bodyweight',
    array['triceps'], array['chest', 'front delts']),
  ('128e5c59-808f-42ca-93db-74ae5f09933e', 'Weighted dip', 'Dip', 'bodyweight', 'bodyweight_added',
    array['chest', 'triceps'], array['front delts']),
  ('d6734234-3ad3-490b-af2b-b723a70fff9b', 'Assisted dip', 'Dip', 'machine', 'assisted',
    array['chest', 'triceps'], array['front delts']),
  ('32c419b1-29a1-4463-90c5-0af1c23a066d', 'Bench dip', 'Dip', 'bodyweight', 'bodyweight',
    array['triceps'], array['chest', 'front delts']),

  -- Overhead press
  ('cf4e3a0f-383a-4ed0-bce5-4fbf1688ac75', 'Barbell overhead press', 'Overhead press', 'barbell', 'total',
    array['front delts'], array['side delts', 'triceps']),
  ('3e7f1171-4269-4488-a724-89ff4bb87ba6', 'Seated barbell shoulder press', 'Overhead press', 'barbell', 'total',
    array['front delts'], array['side delts', 'triceps']),
  ('b578e8be-5ddb-4145-a93a-fd6c85eefb18', 'Standing dumbbell shoulder press', 'Overhead press', 'dumbbell', 'per_hand',
    array['front delts'], array['side delts', 'triceps']),
  ('593d4294-2f15-4cb4-a294-f8b6e9601382', 'Arnold press', 'Overhead press', 'dumbbell', 'per_hand',
    array['front delts'], array['side delts', 'triceps']),
  ('450b9e9c-cc30-44c7-87fc-5bf6f0efec1f', 'Machine shoulder press', 'Overhead press', 'machine', 'total',
    array['front delts'], array['side delts', 'triceps']),
  ('4b40e743-f432-4a3d-beba-5816ca2d04ba', 'Smith machine shoulder press', 'Overhead press', 'machine', 'total',
    array['front delts'], array['side delts', 'triceps']),
  ('a41ef3e2-c7c3-41f0-8b62-f4e102ceddfb', 'Landmine press', 'Overhead press', 'barbell', 'total',
    array['front delts'], array['chest', 'triceps']),
  ('1db87b80-4721-484f-b36b-dc7773863e15', 'Push press', 'Overhead press', 'barbell', 'total',
    array['front delts'], array['side delts', 'triceps', 'quads']),

  -- Lateral raise
  ('315eda51-f465-492b-9531-544ef908fc1a', 'Cable lateral raise', 'Lateral raise', 'cable', 'total',
    array['side delts'], '{}'),
  ('f66180f9-0aa2-4992-859e-f6c38a657245', 'Machine lateral raise', 'Lateral raise', 'machine', 'total',
    array['side delts'], '{}'),

  -- Front raise
  ('18307e34-b2da-446e-a744-77acd361059a', 'Dumbbell front raise', 'Front raise', 'dumbbell', 'per_hand',
    array['front delts'], array['side delts']),
  ('dd264ee2-c6be-417b-ac40-b85e54da039f', 'Cable front raise', 'Front raise', 'cable', 'total',
    array['front delts'], array['side delts']),

  -- Rear delt fly
  ('a591f214-4024-46b2-bb9d-aedc0b34108b', 'Dumbbell rear delt fly', 'Rear delt fly', 'dumbbell', 'per_hand',
    array['rear delts'], array['upper back']),
  ('4fb673e7-6ec9-4dfd-b54b-b5773160a532', 'Cable rear delt fly', 'Rear delt fly', 'cable', 'per_hand',
    array['rear delts'], array['upper back']),
  ('79d54722-2451-4404-a521-41159deefa6e', 'Reverse pec deck', 'Rear delt fly', 'machine', 'total',
    array['rear delts'], array['upper back']),

  -- Face pull
  ('bfaa4c59-9f0a-4806-9273-6d256ab59243', 'Face pull', 'Face pull', 'cable', 'total',
    array['rear delts', 'upper back'], array['traps']),

  -- Upright row
  ('a50d8171-d252-4056-9ece-fae5ceb65afd', 'Barbell upright row', 'Upright row', 'barbell', 'total',
    array['side delts', 'traps'], array['front delts', 'biceps']),
  ('d3e91066-f472-4b94-bca1-ccb80090967f', 'Cable upright row', 'Upright row', 'cable', 'total',
    array['side delts', 'traps'], array['front delts', 'biceps']),

  -- Shrug
  ('0d6984b5-6e3a-42cd-a585-872c3b4acdf7', 'Barbell shrug', 'Shrug', 'barbell', 'total',
    array['traps'], array['forearms']),
  ('25bf6baa-f1c0-4454-ae3f-6ab48c6eb014', 'Dumbbell shrug', 'Shrug', 'dumbbell', 'per_hand',
    array['traps'], array['forearms']),
  ('354cda45-f19e-45b2-8bbe-93fe6082fedd', 'Machine shrug', 'Shrug', 'machine', 'total',
    array['traps'], array['forearms']),

  -- Row
  ('ef795c7b-0ecd-4d46-b5a2-e89cfac16bda', 'Barbell row', 'Row', 'barbell', 'total',
    array['upper back', 'lats'], array['rear delts', 'biceps', 'lower back']),
  ('3877373c-c71a-4dc0-b8aa-92eaa46eedd6', 'Pendlay row', 'Row', 'barbell', 'total',
    array['upper back', 'lats'], array['rear delts', 'biceps', 'lower back']),
  ('b7a0766e-68d9-4602-a221-096e35e08c07', 'T-bar row', 'Row', 'barbell', 'total',
    array['upper back', 'lats'], array['rear delts', 'biceps', 'lower back']),
  ('12afb2a0-56c7-4c89-876c-95caf055de69', 'Dumbbell row', 'Row', 'dumbbell', 'per_hand',
    array['lats', 'upper back'], array['rear delts', 'biceps']),
  ('241b511b-91b5-40f4-b1c0-273c7d863c27', 'Chest-supported dumbbell row', 'Row', 'dumbbell', 'per_hand',
    array['upper back', 'lats'], array['rear delts', 'biceps']),
  ('32c0979e-9b15-48f8-8fcb-e46b59c7e8bd', 'Seated cable row', 'Row', 'cable', 'total',
    array['upper back', 'lats'], array['rear delts', 'biceps']),
  ('c9b68091-d348-4c60-a62f-392d1df304dc', 'Single-arm cable row', 'Row', 'cable', 'total',
    array['lats', 'upper back'], array['rear delts', 'biceps']),
  ('aee47172-7781-498d-becc-9d2dfdc9f8ec', 'Machine row', 'Row', 'machine', 'total',
    array['upper back', 'lats'], array['rear delts', 'biceps']),
  ('217fa756-9e77-49af-bab8-a83dd49439af', 'Inverted row', 'Row', 'bodyweight', 'bodyweight',
    array['upper back', 'lats'], array['rear delts', 'biceps']),

  -- Vertical pull
  ('055d3e27-1301-43fc-a9ae-b214e6b10004', 'Close-grip lat pulldown', 'Vertical pull', 'cable', 'total',
    array['lats'], array['upper back', 'biceps']),
  ('489f86fa-8b77-467f-88d8-b22694dc3ce6', 'Neutral-grip lat pulldown', 'Vertical pull', 'cable', 'total',
    array['lats'], array['upper back', 'biceps']),
  ('ce1c5f59-5f20-45d1-a2aa-bdd1441d7d2c', 'Single-arm lat pulldown', 'Vertical pull', 'cable', 'total',
    array['lats'], array['upper back', 'biceps']),
  ('5a54b1a5-500e-4411-a264-bf6a426d3718', 'Machine lat pulldown', 'Vertical pull', 'machine', 'total',
    array['lats'], array['upper back', 'biceps']),

  -- Pull-up
  ('de0875c2-af20-4e54-b4b2-50fa1d86c71d', 'Pull-up', 'Pull-up', 'bodyweight', 'bodyweight',
    array['lats'], array['upper back', 'biceps']),
  ('b3b4f3dd-ec1e-4f37-9051-af0c830d6963', 'Chin-up', 'Pull-up', 'bodyweight', 'bodyweight',
    array['lats', 'biceps'], array['upper back']),
  ('8072e1b7-54c6-4c2f-bb52-0c1ce5ebfd98', 'Neutral-grip pull-up', 'Pull-up', 'bodyweight', 'bodyweight',
    array['lats'], array['upper back', 'biceps']),
  ('8681f906-0b65-4b46-a831-4df9f45027eb', 'Weighted pull-up', 'Pull-up', 'bodyweight', 'bodyweight_added',
    array['lats'], array['upper back', 'biceps']),
  ('095e0988-41bd-4f90-89b4-11cc31a225c9', 'Weighted chin-up', 'Pull-up', 'bodyweight', 'bodyweight_added',
    array['lats', 'biceps'], array['upper back']),
  ('d3f04a86-c398-4f32-a1e2-50c47f083be9', 'Assisted pull-up', 'Pull-up', 'machine', 'assisted',
    array['lats'], array['upper back', 'biceps']),

  -- Pullover
  ('d8620e28-292e-4a20-9583-9ebf10bf83fc', 'Dumbbell pullover', 'Pullover', 'dumbbell', 'total',
    array['lats', 'chest'], array['triceps']),
  ('2655ad3f-0d27-4ecc-a45b-5ecf3a956f08', 'Straight-arm pulldown', 'Pullover', 'cable', 'total',
    array['lats'], array['triceps']),
  ('66b4fa41-a352-44f4-81fc-53e3b3a35b9d', 'Machine pullover', 'Pullover', 'machine', 'total',
    array['lats'], array['chest', 'triceps']),

  -- Back extension
  ('6d0c02b1-2d70-4f37-b83b-da0205f35a8e', 'Back extension', 'Back extension', 'bodyweight', 'bodyweight',
    array['lower back'], array['glutes', 'hamstrings']),
  ('92d07817-a33c-4195-97ad-46a15a02044c', 'Weighted back extension', 'Back extension', 'bodyweight', 'bodyweight_added',
    array['lower back'], array['glutes', 'hamstrings']),
  ('849615b5-e274-411a-b1d2-f4f5459976c3', 'Machine back extension', 'Back extension', 'machine', 'total',
    array['lower back'], array['glutes']),

  -- Biceps curl
  ('62f5610d-43b6-48b7-b0eb-4d1989fde637', 'Barbell curl', 'Biceps curl', 'barbell', 'total',
    array['biceps'], array['forearms']),
  ('a7545ef2-2e7e-4745-baa6-90a1a0c6fb98', 'EZ-bar curl', 'Biceps curl', 'barbell', 'total',
    array['biceps'], array['forearms']),
  ('6bf5061b-18b4-443a-b29b-170df8dfb7ad', 'Dumbbell curl', 'Biceps curl', 'dumbbell', 'per_hand',
    array['biceps'], array['forearms']),
  ('3cdf2f69-c1f9-46af-bfb7-aae7cbdb95f9', 'Incline dumbbell curl', 'Biceps curl', 'dumbbell', 'per_hand',
    array['biceps'], array['forearms']),
  ('b255520b-0de5-4a21-aa9a-2fed45d51124', 'Concentration curl', 'Biceps curl', 'dumbbell', 'per_hand',
    array['biceps'], array['forearms']),
  ('e17705b8-351e-4a2e-a7de-08403a01c830', 'Cable curl', 'Biceps curl', 'cable', 'total',
    array['biceps'], array['forearms']),
  ('8e237e4d-b253-4936-b683-cf541b423fab', 'Bayesian cable curl', 'Biceps curl', 'cable', 'total',
    array['biceps'], array['forearms']),
  ('b62fe99b-dd16-45f3-a67e-91025dfe4f62', 'Machine curl', 'Biceps curl', 'machine', 'total',
    array['biceps'], array['forearms']),

  -- Preacher curl
  ('c57715ef-4534-4150-9bc4-a493f8de7325', 'EZ-bar preacher curl', 'Preacher curl', 'barbell', 'total',
    array['biceps'], array['forearms']),
  ('90657ad9-8e0d-409b-ba1b-eb0161fe9915', 'Dumbbell preacher curl', 'Preacher curl', 'dumbbell', 'per_hand',
    array['biceps'], array['forearms']),
  ('1bb87088-3414-4a0f-a99d-c6a00596ca5b', 'Machine preacher curl', 'Preacher curl', 'machine', 'total',
    array['biceps'], array['forearms']),

  -- Hammer curl
  ('d9850d15-8cc1-4173-a4fe-2a8c5a878663', 'Dumbbell hammer curl', 'Hammer curl', 'dumbbell', 'per_hand',
    array['biceps', 'forearms'], '{}'),
  ('8975ecf6-2138-4e81-827e-0547f3fd7af9', 'Rope hammer curl', 'Hammer curl', 'cable', 'total',
    array['biceps', 'forearms'], '{}'),

  -- Reverse curl
  ('026a6041-17e2-41f9-9d39-ccda7b127a6f', 'Reverse barbell curl', 'Reverse curl', 'barbell', 'total',
    array['forearms'], array['biceps']),
  ('b5aac2a8-9dd4-4bbf-80e1-9fd36a16ee34', 'Reverse cable curl', 'Reverse curl', 'cable', 'total',
    array['forearms'], array['biceps']),

  -- Wrist curl
  ('93a46332-4768-4909-b3b6-d8d5343fc3bb', 'Barbell wrist curl', 'Wrist curl', 'barbell', 'total',
    array['forearms'], '{}'),
  ('6d8a9f44-de02-4c64-99e9-69c5c67c05d5', 'Dumbbell wrist curl', 'Wrist curl', 'dumbbell', 'per_hand',
    array['forearms'], '{}'),

  -- Triceps pushdown
  ('59d7632a-6fbc-40c2-9a3e-17035a493d68', 'Rope triceps pushdown', 'Triceps pushdown', 'cable', 'total',
    array['triceps'], '{}'),
  ('411cde51-ed5c-4c84-96bb-e144d93d835c', 'Bar triceps pushdown', 'Triceps pushdown', 'cable', 'total',
    array['triceps'], '{}'),
  ('9a620dc9-54f7-4b86-ac52-9ba331f7e2f0', 'Single-arm triceps pushdown', 'Triceps pushdown', 'cable', 'total',
    array['triceps'], '{}'),

  -- Triceps extension
  ('09127a64-f259-4702-959c-4b5fc9b449ad', 'Skull crusher', 'Triceps extension', 'barbell', 'total',
    array['triceps'], '{}'),
  ('6334e814-4019-455f-a1b4-e75f891c2adf', 'Dumbbell skull crusher', 'Triceps extension', 'dumbbell', 'per_hand',
    array['triceps'], '{}'),
  ('47397bd0-ec29-4347-8c80-fb1519bbe0bb', 'Overhead dumbbell triceps extension', 'Triceps extension', 'dumbbell', 'total',
    array['triceps'], '{}'),
  ('54960362-774d-49cb-8c6d-bdcf9d1e2211', 'Overhead cable triceps extension', 'Triceps extension', 'cable', 'total',
    array['triceps'], '{}'),
  ('fd7c5afc-354e-4297-8507-7f4826a4476b', 'Machine triceps extension', 'Triceps extension', 'machine', 'total',
    array['triceps'], '{}'),

  -- Triceps kickback
  ('875e1f0b-18e3-4098-adff-cafa90f4f85c', 'Dumbbell triceps kickback', 'Triceps kickback', 'dumbbell', 'per_hand',
    array['triceps'], '{}'),
  ('58337eb9-4091-4c39-b28a-e706bb04f1e5', 'Cable triceps kickback', 'Triceps kickback', 'cable', 'total',
    array['triceps'], '{}'),

  -- Squat
  ('f18ee6b0-d0bc-4af6-a870-223fd207419a', 'Front squat', 'Squat', 'barbell', 'total',
    array['quads', 'glutes'], array['adductors', 'lower back']),
  ('5c995a52-f8e9-4ac9-bbcf-59bb7d677a06', 'Box squat', 'Squat', 'barbell', 'total',
    array['glutes', 'quads'], array['adductors', 'lower back']),
  ('139026c9-bb87-4bc7-b007-6f3ad5e43b82', 'Goblet squat', 'Squat', 'dumbbell', 'total',
    array['quads', 'glutes'], array['adductors']),
  ('e466fd60-2381-497c-83c9-214299aa6f6a', 'Smith machine squat', 'Squat', 'machine', 'total',
    array['quads', 'glutes'], array['adductors']),
  ('90aee5ad-e550-4afd-8fc6-aeac49d8fb87', 'Hack squat', 'Squat', 'machine', 'total',
    array['quads'], array['glutes', 'adductors']),
  ('0047a95d-8ed8-4273-b9cf-ed813c88b6a4', 'Pendulum squat', 'Squat', 'machine', 'total',
    array['quads'], array['glutes', 'adductors']),
  ('7d481f36-0352-4a0e-abd9-fc77a71797bd', 'Belt squat', 'Squat', 'machine', 'total',
    array['quads', 'glutes'], array['adductors']),
  ('f8bee83b-8699-4e2d-bea9-b9360f6356fc', 'Bodyweight squat', 'Squat', 'bodyweight', 'bodyweight',
    array['quads', 'glutes'], array['adductors']),

  -- Leg press
  ('c47f14df-83bf-4030-b87f-c70dc52df8f2', 'Single-leg press', 'Leg press', 'machine', 'total',
    array['quads'], array['glutes', 'adductors']),

  -- Split squat
  ('5d80b724-9818-46c1-9041-fab545b361be', 'Bulgarian split squat', 'Split squat', 'dumbbell', 'per_hand',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('495f6b9f-ea14-4186-b547-0a380584a88c', 'Barbell Bulgarian split squat', 'Split squat', 'barbell', 'total',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('c8f3dd78-c254-4b48-96ed-d673bb5a71c9', 'Dumbbell split squat', 'Split squat', 'dumbbell', 'per_hand',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('3e2ef789-b626-4839-a9af-caf785a78e00', 'Smith machine split squat', 'Split squat', 'machine', 'total',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),

  -- Lunge
  ('3e35127b-4aca-4d1f-8819-7a956b9b49d4', 'Dumbbell walking lunge', 'Lunge', 'dumbbell', 'per_hand',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('3a7bf54f-2c6a-4ccc-b6b9-f9cd0470adcc', 'Dumbbell reverse lunge', 'Lunge', 'dumbbell', 'per_hand',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('8a31f548-1496-4ffc-9c92-77669ea3fb85', 'Barbell lunge', 'Lunge', 'barbell', 'total',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('90d4df32-6a14-4075-85bf-bcb6d33b0240', 'Bodyweight lunge', 'Lunge', 'bodyweight', 'bodyweight',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),

  -- Step-up
  ('397020d9-d838-4a00-819b-e0649cbaa9cb', 'Dumbbell step-up', 'Step-up', 'dumbbell', 'per_hand',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),
  ('f88fd0b5-7a36-47cf-b9a2-e8b7f7a102dc', 'Bodyweight step-up', 'Step-up', 'bodyweight', 'bodyweight',
    array['quads', 'glutes'], array['adductors', 'hamstrings']),

  -- Leg extension
  ('9df8ea3d-aedb-4456-ae91-7e5cb05b5d47', 'Leg extension', 'Leg extension', 'machine', 'total',
    array['quads'], '{}'),
  ('f3544e3b-45b2-4a82-be26-cbf140b91c3b', 'Single-leg extension', 'Leg extension', 'machine', 'total',
    array['quads'], '{}'),

  -- Leg curl
  ('1e44e474-f707-4d77-a4be-de3343cbd3ac', 'Lying leg curl', 'Leg curl', 'machine', 'total',
    array['hamstrings'], array['calves']),
  ('428535c9-c953-4527-b817-12b91d2d3574', 'Standing leg curl', 'Leg curl', 'machine', 'total',
    array['hamstrings'], array['calves']),
  ('a791ce27-6b6a-4262-bf18-29d0d90f82d9', 'Nordic hamstring curl', 'Leg curl', 'bodyweight', 'bodyweight',
    array['hamstrings'], array['calves']),

  -- Hip hinge
  ('fa3b61de-2c7f-44b0-8d00-a976c921a4a5', 'Dumbbell Romanian deadlift', 'Hip hinge', 'dumbbell', 'per_hand',
    array['hamstrings', 'glutes'], array['lower back', 'forearms']),
  ('9a019e77-610e-4551-b943-35b5d3e5ca51', 'Single-leg Romanian deadlift', 'Hip hinge', 'dumbbell', 'per_hand',
    array['hamstrings', 'glutes'], array['lower back', 'forearms']),
  ('c641704b-ca14-4550-91a3-11f5b8a99845', 'Stiff-leg deadlift', 'Hip hinge', 'barbell', 'total',
    array['hamstrings', 'glutes'], array['lower back', 'forearms']),
  ('6d7911cf-4265-4982-a767-2954f0e93876', 'Good morning', 'Hip hinge', 'barbell', 'total',
    array['hamstrings', 'lower back'], array['glutes']),
  ('841d8409-ec7f-47d1-ae54-e133e503892f', 'Kettlebell swing', 'Hip hinge', 'kettlebell', 'total',
    array['glutes', 'hamstrings'], array['lower back', 'forearms']),
  ('7b2f48c0-c2b7-4e73-85a8-9e90c4e410d1', 'Cable pull-through', 'Hip hinge', 'cable', 'total',
    array['glutes', 'hamstrings'], array['lower back']),

  -- Deadlift
  ('5a70ecd6-153d-4b85-935a-10ee1167a7df', 'Deadlift', 'Deadlift', 'barbell', 'total',
    array['glutes', 'hamstrings', 'lower back'], array['quads', 'traps', 'forearms']),
  ('4dd86963-cf05-42c8-8696-967a80ff3a82', 'Sumo deadlift', 'Deadlift', 'barbell', 'total',
    array['glutes', 'quads', 'adductors'], array['hamstrings', 'lower back', 'traps', 'forearms']),
  ('e90e5368-1cc1-4556-80de-8cba14b3a193', 'Trap bar deadlift', 'Deadlift', 'barbell', 'total',
    array['glutes', 'quads'], array['hamstrings', 'lower back', 'traps', 'forearms']),
  ('9bb9c36b-d4ad-4bee-bd40-676007fc2201', 'Rack pull', 'Deadlift', 'barbell', 'total',
    array['lower back', 'glutes'], array['hamstrings', 'traps', 'forearms']),

  -- Hip thrust
  ('f6ff61fa-4fcb-4f7d-9693-5eb21edc8797', 'Barbell hip thrust', 'Hip thrust', 'barbell', 'total',
    array['glutes'], array['hamstrings']),
  ('47057618-4362-46aa-ab04-d9aab3ff21db', 'Machine hip thrust', 'Hip thrust', 'machine', 'total',
    array['glutes'], array['hamstrings']),
  ('4a1904de-a081-4ecd-8006-36fc8e64893d', 'Smith machine hip thrust', 'Hip thrust', 'machine', 'total',
    array['glutes'], array['hamstrings']),
  ('36d360f5-f634-4952-9da0-ad71bf04c7e8', 'Single-leg hip thrust', 'Hip thrust', 'bodyweight', 'bodyweight',
    array['glutes'], array['hamstrings']),
  ('c233bfed-8fc2-4ae6-a73e-f51f3cc03491', 'Glute bridge', 'Hip thrust', 'bodyweight', 'bodyweight',
    array['glutes'], array['hamstrings']),

  -- Glute kickback
  ('865d5ac4-3d1c-4eb8-8ed4-c0ce30f7fc09', 'Cable glute kickback', 'Glute kickback', 'cable', 'total',
    array['glutes'], array['hamstrings']),
  ('45f29d03-33bc-478e-88f9-ded3541573ad', 'Machine glute kickback', 'Glute kickback', 'machine', 'total',
    array['glutes'], array['hamstrings']),

  -- Hip abduction
  ('9c843a4e-b1fe-40d1-b3a0-3c40ad195c77', 'Machine hip abduction', 'Hip abduction', 'machine', 'total',
    array['abductors'], array['glutes']),
  ('c112cf1c-c595-4359-8ded-df269de2e93c', 'Cable hip abduction', 'Hip abduction', 'cable', 'total',
    array['abductors'], array['glutes']),

  -- Hip adduction
  ('c734c805-d626-4fe4-8df6-deaf356aa5c8', 'Machine hip adduction', 'Hip adduction', 'machine', 'total',
    array['adductors'], '{}'),
  ('d5ced4fc-934c-4f33-94f3-bc7648b6cdc4', 'Cable hip adduction', 'Hip adduction', 'cable', 'total',
    array['adductors'], '{}'),

  -- Calf raise
  ('900428aa-5264-468f-a975-884067ece526', 'Seated calf raise', 'Calf raise', 'machine', 'total',
    array['calves'], '{}'),
  ('c6398c39-011d-4af5-85f0-912695f76ff0', 'Leg press calf raise', 'Calf raise', 'machine', 'total',
    array['calves'], '{}'),
  ('508b6d58-e885-4a5a-8737-6316829fa138', 'Smith machine calf raise', 'Calf raise', 'machine', 'total',
    array['calves'], '{}'),
  ('ea0455d7-42b5-491d-b3a1-1edebeb896d2', 'Dumbbell calf raise', 'Calf raise', 'dumbbell', 'per_hand',
    array['calves'], '{}'),
  ('25c0b352-eabf-45c7-832f-7dfeea38cef1', 'Single-leg calf raise', 'Calf raise', 'bodyweight', 'bodyweight',
    array['calves'], '{}'),

  -- Crunch
  ('426ce8c8-a284-4a41-9c88-710bf57b522f', 'Crunch', 'Crunch', 'bodyweight', 'bodyweight',
    array['abs'], array['obliques']),
  ('5229435c-f90c-4214-bc67-b06b59e4167c', 'Decline sit-up', 'Crunch', 'bodyweight', 'bodyweight',
    array['abs'], array['obliques']),
  ('2b149903-7236-4231-bc4e-70371ffdea33', 'Cable crunch', 'Crunch', 'cable', 'total',
    array['abs'], array['obliques']),
  ('8b68f6ce-27ce-4d47-ba3d-31c7628df985', 'Machine crunch', 'Crunch', 'machine', 'total',
    array['abs'], array['obliques']),

  -- Leg raise
  ('aa773eda-17aa-43aa-a09d-279b9c3b5d24', 'Hanging leg raise', 'Leg raise', 'bodyweight', 'bodyweight',
    array['abs'], array['obliques']),
  ('ec432426-25c1-4511-adba-435ce7334328', 'Hanging knee raise', 'Leg raise', 'bodyweight', 'bodyweight',
    array['abs'], array['obliques']),
  ('3b741b64-e6b9-48b5-b5ce-de80e74d1237', 'Captain''s chair knee raise', 'Leg raise', 'bodyweight', 'bodyweight',
    array['abs'], array['obliques']),
  ('e57eb241-c1de-4ed5-b41e-85918c052c17', 'Lying leg raise', 'Leg raise', 'bodyweight', 'bodyweight',
    array['abs'], array['obliques']),

  -- Ab rollout
  ('e537c853-2d8f-4c40-9d4d-c5aa01459fab', 'Ab wheel rollout', 'Ab rollout', 'other', 'bodyweight',
    array['abs'], array['obliques', 'lats']),

  -- Twist
  ('5e2a31d8-fa44-468c-9f63-54770f6110cb', 'Cable woodchop', 'Twist', 'cable', 'total',
    array['obliques'], array['abs']),
  ('6cf538bd-10a6-4dfb-8604-3f41dd5ec7af', 'Russian twist', 'Twist', 'other', 'total',
    array['obliques'], array['abs']),
  ('9880ece0-5381-48dc-9a87-ec2ef6222b41', 'Pallof press', 'Twist', 'cable', 'total',
    array['obliques', 'abs'], '{}'),

  -- Side bend
  ('c53624d6-264f-4d0c-84f4-715cc038d8a1', 'Dumbbell side bend', 'Side bend', 'dumbbell', 'total',
    array['obliques'], array['lower back']),

  -- Olympic lift
  ('c270b6e6-6cbe-4127-a803-255c96d910a3', 'Power clean', 'Olympic lift', 'barbell', 'total',
    array['glutes', 'quads', 'traps'], array['hamstrings', 'lower back', 'forearms']),
  ('1c6aae92-c4d7-4a02-b7ec-f7b4e5026079', 'Hang power clean', 'Olympic lift', 'barbell', 'total',
    array['glutes', 'hamstrings', 'traps'], array['quads', 'lower back', 'forearms']),

  -- Jump
  ('c97efc2b-31ee-4fc5-8b7f-4972a9c14612', 'Box jump', 'Jump', 'bodyweight', 'bodyweight',
    array['quads', 'glutes'], array['hamstrings', 'calves']);
