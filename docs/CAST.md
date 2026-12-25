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
   "emote=blow-kiss&t=0.6" …`, `tests/e2e/castfilm.ts` for a film, `tests/e2e/clayshots.ts --look cast` in the house.

## Originals (in the owner's Hyper3D account)

| Piece | Generation |
|---|---|
| Nana | `a5823ed8-8531-4cdc-9adb-bd07803dcd98`, rigged `6f8a89f4-74db-4214-9db8-c13f42740c4b` |
| Glasses | `2f09f00f-27ec-493d-8e31-6c6932e1a856` |
| Cane | `3c84e1fb-b093-4f38-8336-0a59b8ee0ba0` |

Hyper3D's balance fell by 9.5 credits over the whole of Nana (560.5 to 551), including two trial models.
