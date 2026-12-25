# Taal ताल

**A health app where your body is the dashboard.**

*Taal* means beat, or rhythm. Your heart, your breath, your sets and your sleep all keep one. You open the app and see a body made of 108,000 points of light, gathered into lines like muscle fibres. What you train lights up. What you eat feeds it. Four coaches (trainer, dietitian, mind and sport) are to work from that same picture.

**[See the preview](https://taal-health.vercel.app)** · [How it is built](https://taal-health.vercel.app/build)

Built solo for the Sarvam Year-End Hackathon, "Hit the Gym" track. This is day 1 of 5.

## What works today

| | State |
|---|---|
| Sarvam router, with a function for every product that has a public API | Built. 52 tests pass against a fake Sarvam |
| Safety check before any coach speaks | Built and tested the same way |
| Speak or type, get an answer, hear it | Built. Needs a key. **Not yet run against the real Sarvam API** |
| Particle body that reacts to exercises and food | A first preview, driven by buttons |
| Public site | Sample mode only, and it says so |

**Not built yet:** saving anything, the numbers engine, agents that use tools and talk to each other, the Gym, Ground, Kitchen and Mind scenes, meal photos, and more than one language on screen.

## Run it

You need Node 22 and pnpm 11.

```bash
git clone https://github.com/SawhneySatvik/health-tracker.git
cd health-tracker
pnpm install
cp .env.example .env    # add your key from https://indus.sarvam.ai/key-management
pnpm dev                # http://localhost:3000
```

Every push to `main` goes live through Vercel, using the settings in [vercel.json](vercel.json).

Without a key everything runs in sample mode. Sample answers are always marked, and only a few fixed sentences are answered.

```bash
pnpm test               # no key needed, costs nothing
pnpm typecheck
pnpm scan               # looks for keys in the files and in every commit
pnpm smoke              # lists the live tests. Naming one runs it and spends credits
```

## How it is built

One sentence takes this path:

```
you speak → hear (Saaras) → check_safety (word list, then Prism) → coach_reply (Sarvam 105B) → speak (Bulbul)
                                      │
                                      └─ danger, or no answer from the check → no coach. Helplines instead.
```

Every call goes through one package, [`packages/sarvam-router`](packages/sarvam-router/src). The app asks for a *task*, such as `coach_reply`. One table, [`routes.ts`](packages/sarvam-router/src/routes.ts), decides the model, the time limit, the fallback, the cache and the largest cost. No other file knows a model name.

| Product | Tasks | State |
|---|---|---|
| Saaras | `hear` | Used by the app |
| Sarvam Prism | `check_safety`, `said_or_guessed` | First one used by the app |
| Sarvam 105B | `coach_reply`, `structure_log`, `coach_propose` | First one used by the app |
| Bulbul | `speak` | Used by the app |
| Token Factory | `read_plate`, `embed`, and fallbacks | Router only |
| Dictate | `catch_up` | Router only |
| Mayura / Sarvam Translate | `translate`, `transliterate`, `detect_language` | Router only |
| Document AI | `read_document` | Router only |
| Content Studio | `make_voice`, `speak_as`, `dub_clip` | Router only |
| Voice Agents | `call_checkin` | Router only. Needs an agent set up first |
| Managed Agents | `weekly_review` | Router only |
| Cowork | none | We found no public API |

"Router only" means the function exists and is tested against the fake, but nothing in the app uses it yet.

The whole design, with the folder structure, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Safety and privacy

- Taal notices. It never diagnoses, and it never sets crash diets or extreme targets.
- If someone sounds in danger, coaching stops and Tele-MANAS (14416) and 112 are shown. The check can miss things.
- The key stays on the server. Logs hold the task, model, time, cost and request id, never what a person said.
- Nothing you say is stored by Taal today. It is sent to Sarvam to be processed.

## Credits

The body comes from BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International. It is one adult male reference body, and not a medical model. The abs and lats are not in that dataset, so those points are placed by rule. See [public/ATTRIBUTION.md](public/ATTRIBUTION.md) for what was changed.
