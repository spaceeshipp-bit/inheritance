# The new cast

Characters drawn with Higgsfield, modelled and rigged by Hyper3D, and moved by the game's own springs, falls and
gestures. Off unless the address says `?look=cast`. Code: `client/src/render/cast/`.

| File | What it is |
|---|---|
| `nana.glb`, `cane.glb`, `specs.glb` | The light models the game loads (26,000, 1,000 and 1,600 triangles) |
| `nana-faces.webp` | Her swappable faces, 4 across and 2 down, in the order of `FACES` (`poses.ts`); the last is spare |
| `nana-moves.bin`, `moves.ts` | Recorded movement (standing, walking, backing away, her dances), mixed by weight |
| `poses.ts` | What her hands, head and face do in each gesture, and small things she does standing about |
| `body.ts` | Loads the models and turns the game's joints into a pose for a full skeleton, fingers and all |

## How one is made

1. **Draw** (Higgsfield, 2K, model `auto`): from an approved picture, the same character standing with straight arms
   held 45 degrees out, hands open and empty, eyes open, evenly lit on plain white. Then the back and the side *from
   that drawing*. Anything that comes off in play (glasses, a cane, a hat) is left out and drawn alone.
2. **Model** (Hyper3D `generate --tier Gen-2.5-High --mesh-mode Raw --quality 80000 --format glb`, all three views).
3. **Rig** (Hyper3D `rigging <id> --bone-template human --format glb`): 52 bones with fingers.
4. **Lighten:** `npx tsx scripts/bake-cast.ts in.glb out.glb …`. Nana: `--detail 2048 --free-arms 0.13 --plum 1
   --lining 1`; her glasses: `--tris 1600 --colour 256 --detail 256 --error 0.05 --hollow 1`; her cane: `--tris 1000
   --colour 512 --detail 256 --error 0.05`.
5. **Faces:** photograph the model's head straight on without lighting, have Higgsfield change only the expression,
   and put the results on one sheet of 512-pixel cells. The game paints the chosen eyes and mouth over the head.
   The square photographed is `face` in `body.ts`.
6. **Move:** `hyper3d retarget <rig id> --format glb --animation-preset human_000092 …` (ten at most; they come with
   `hyper3d result <rig id> --retarget`, and cost nothing), then `npx tsx scripts/bake-moves.ts rig.glb
   client/src/render/cast/nana-moves.bin stand=animation-0.glb …`. Nana's: stand 092, twist 066, charleston 009,
   chicken 117, walk 088, back 259. Gestures are hands laid over these (`own` in `body.ts`), swinging to their places.
7. **Fit:** an entry in `DEFS` (`body.ts`) and its poses, then look: `npx tsx tests/e2e/castshots.ts out.jpg
   "emote=blow-kiss&t=0.6" …`, `tests/e2e/castfilm.ts` for a film, `tests/e2e/gamefilm.ts` for a film of a whole
   real match (one frame at a time, so it is smooth even without a graphics card), `tests/e2e/clayshots.ts --look cast` in the house.

## The eight cousins (approved 2026-12-25)

All adults: grinning schemer (green, briefcase), smug socialite (red, phone), ageing rocker (purple, jacket),
professional widow (orange, rings), gentle ex-champion (yellow, trophy), jogger with a moustache (blue, sneakers),
gardener with a bone in her pocket (teal, trowel), fake weeper (pink, scarf). Standing drawings, in the owner's
Higgsfield account: schemer `32a4ff41`, socialite `5299b9f5`, rocker `8d5aac2d`, widow `1dd6ab94`, champion
`79b0e8d0`, jogger `6678b401`, gardener `5f099284`, weeper `66cfd7fc`. The schemer is modelled, rigged and has his moves
(`bake-cast.ts --tris 16000 --colour 2048 --detail 1024`); next he needs faces, poses and a place in `body.ts`.
The drawings, his light model and his moves are in `art/cousins/`; the steps are at the top of `docs/BUILD_PLAN.md`.

## The front hall

`hall.ts` (class `CastHall`) and `hall/`. The furniture stands exactly where the plain house has it, so nothing about
play changes: `manor.ts` asks `CastHall` for a column, a pedestal, a baluster and so on, and each kind of model is
drawn in one go (`furnish`). Mouldings, beams, curtains and the chandelier are the clay sample's joinery in the new
wood and marble. The light is the clay sample's stage (`clay/stage.ts`) with `castStage()`'s settings; on the low
graphics setting that stage is off and only the furniture and materials show.

1. **Draw** (Higgsfield, 2K, the approved front-hall picture as reference): each piece of furniture alone on white;
   each material flat, evenly lit and repeating; the ancestors four to a sheet, edge to edge.
2. **Model** (Hyper3D `generate --tier Gen-2.5-High --mesh-mode Raw --format glb`) with a low `--quality`, so that
   it comes light and its fine carving goes into the pictures: baluster 1200, pedestal, newel and column 4000, frame
   and table 5000, door 6000, chair 8000; the clock 60000, thinned. (Made heavy and thinned out here, they stop at about 20,000.)
3. **Lighten:** `npx tsx scripts/bake-cast.ts in.glb client/src/render/cast/hall/<name>.glb --tris 9000 --colour 1024
   --detail 1024` (the baluster 512 and 512), and `npx tsx scripts/bake-pictures.ts <folder of originals>
   client/src/render/cast/hall` for the materials and portraits.
4. **Look:** `npx tsx tests/e2e/lookshots.ts --shots clay --looks cast --cam 0.9,1.25,4.5,-0.1,1.75,-3,60`.

## Originals (in the owner's Hyper3D account)

| Piece | Generation |
|---|---|
| Nana | `a5823ed8-8531-4cdc-9adb-bd07803dcd98`, rigged `6f8a89f4-74db-4214-9db8-c13f42740c4b` |
| Glasses | `2f09f00f-27ec-493d-8e31-6c6932e1a856` |
| Cane | `3c84e1fb-b093-4f38-8336-0a59b8ee0ba0` |
| The schemer (green; not in the game yet) | `649a375e-2eb8-4e64-8cda-fd6ce1bad6c4`, rigged `e3064fbd-8954-458f-a87f-0135da86751e`; moves asked for: 025 121 029 188 259 010 027 075 140 062 |
| Hall: baluster | `73ca2fd1-5249-4253-8160-7d0e2061f3ee` |
| Hall: chair | `60215874-29e9-4b07-b482-c8dccb7cabe7` |
| Hall: clock (heavy: the light one lost its numerals) | `dd993fbb-46ec-4e79-8dbd-db5a2c8d0bd9` |
| Hall: column | `d7baaf56-ee28-4d2f-bec7-9ea965fe1021` |
| Hall: door | `6dc66254-b3df-47b1-b220-a33d7d82f67d` |
| Hall: frame | `90e14d82-1056-4783-9afc-48786bb2917d` |
| Hall: newel | `a1fd3639-7c5a-4c60-84dc-bfc992932762` |
| Hall: pedestal | `b6f39569-d9ec-4dbf-935f-b52d7d292cc5` |
| Hall: table | `734f1da2-f6b2-4793-9702-6f9125885213` |

Hyper3D's balance fell by 9.5 credits over the whole of Nana (560.5 to 551), including two trial models.
