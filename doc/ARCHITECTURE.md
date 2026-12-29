# Architecture

[All docs](README.md) · [README](../README.md) (the picture of the whole app is there)

[The parts](#the-parts) · [One question](#one-question-from-start-to-finish) · [One day](#one-day-in-one-sentence) · [Four specialists](#four-specialists-and-rules-that-decide) · [The body](#the-body) · [The camera](#the-camera) · [The data](#the-data) · [Rules the code enforces](#rules-the-code-enforces) · [Where things are](#where-things-are)

## The parts

Taal is one Next.js app and six packages. Each package has one job, and may use only the packages named beside it.

| Package | Its job | May use |
|---|---|---|
| [`cards`](../packages/cards) | What a movement is, and what the coach may do with it | nothing |
| [`body`](../packages/body) | The bones, the skin, balance, and the eleven checks | `cards` |
| [`rules`](../packages/rules) | Danger words, quick words, health answers, food limits, the week. No model in here | `cards`, `store` |
| [`sight`](../packages/sight) | What the camera's points mean: counting, depth, one note | nothing |
| [`store`](../packages/store) | The record on the device, syncing, and limits shared between servers | `cards` |
| [`sarvam-router`](../packages/sarvam-router) | The only door to Sarvam: models, limits, backups, money, logs | nothing |

| In the browser | On our server (Mumbai) |
|---|---|
| Hears when you start and stop speaking (Silero VAD) | Holds the keys and the prompts |
| Draws the 53-bone body with three.js, and the squares around it | Looks for danger, then asks the coach |
| Watches the squat in a worker, if you let it | Checks every order against the movement's file |
| Keeps your record in its own database (Dexie) | Reads your day, the plate and the paper |
| Runs the same danger words and quick words, with no signal too | Plans for Cowork, and syncs accounts and buddies |

`body`, `cards`, `rules` and `sight` never touch the network. That is why a workout runs with no signal, and why more than 4,200 tests need no key.

## One question, from start to finish

What happens between your last word and the coach's first:

```mermaid
flowchart TD
  you([You speak]) --> saaras["<b>Saaras</b> turns your voice into words"]
  saaras --> words{{"Danger words? In 11 languages"}}
  words -- yes --> stop["The coach stops. Help comes up"]
  words -- no --> cmd{{"A quick word? Stop, slower, from the side"}}
  cmd -- yes --> body["The body obeys at once"]
  cmd -- no --> hold["The body holds still"]
  hold --> prism["<b>Sarvam Prism</b><br/>two sets of danger questions"]
  hold --> llm["<b>Sarvam 105B</b><br/>one thing to show, one thing to say"]
  prism --> gate{{"Safe?"}}
  llm --> gate
  gate -- "no" --> stop
  gate -- "no answer" --> silent["The coach stays silent. The buttons work"]
  gate -- yes --> body2["The body shows it"]
  gate -- yes --> bulbul["<b>Bulbul</b> says it aloud"]
```

1. **Your device notices that you stopped speaking** and sends the sound. The coach's voice went quiet when you began.
2. **Danger words, then quick words.** Both are lists in code. "Slower" needs no language model, so it works at once.
3. **The check and the coach run side by side.** That saves time. Nothing the coach thinks is released before the check has passed: [`turn.ts`](../src/server/coach/turn.ts).
4. **The order is checked against the movement's file.** If a name isn't on it, the code turns the order down, sends back the list, and lets the model try one more time: [`order.ts`](../packages/cards/src/order.ts).
5. **The answer streams.** The order goes out first, so the body moves while Bulbul is still speaking the sentence.
6. **There is always an end.** The first sound is due within 4 seconds and the whole turn within 12. If no model helps, the movement's own written words are used. If the danger check can't be made at all, the coach says nothing.

The real answer behind the recording in the README is [shown there](../README.md#what-is-new-the-answer-is-a-movement). This is a piece of the file it was checked against, shortened, from [`squat.yaml`](../content/moves/squat.yaml):

```yaml
- id: go_down
  pose: { root_pitch: 37, hip_bend: 121, knee_bend: 115, ankle_up: 32 }
  contacts: [{ part: heel, "on": floor }, { part: ball, "on": floor }]
  breath: in
  muscles: { main: [thigh_front, buttocks], help: [thigh_inner, back, calf] }
  feel: The front of your thighs and your buttocks slowly loading.
  stuck: Stop at this height and stand up. This is your depth today.
```

## One day, in one sentence

```mermaid
flowchart TD
  say(["Two rotis and dal, slept six hours, took my tablet"]) --> safe{{"Danger? The words, then <b>Prism</b>"}}
  safe -- yes --> help["Help comes up"]
  safe -- no --> mark["<b>Sarvam 105B</b> marks the food, the sleep, the tablet"]
  mark --> code["Code looks up the dish, amount, time and medicine"]
  code --> lines["Food and sleep are written down, guesses marked"]
  code --> yes["The tablet waits for your yes"]
```

The model only points at words. Code finds the dish in our own table, reads the number and works out the time. So a food, a dose or a number that you didn't say gets in less often. It still happens: [how often](TESTING.md#a-day-in-one-sentence).

## Four specialists, and rules that decide

```mermaid
flowchart TD
  day["Your day, as facts"] --> m["Move"] & f["Food"] & h["Health"] & n["Mind"]
  m & f & h & n --> read["Each reads the others once, and agrees, objects or changes"]
  read --> rules{{"Rules in code decide"}}
  rules --> plan["At most a few changes, each with its reason"]
```

Each specialist is a short question to Sarvam 105B, asked twice at most, and all of them together have 12 seconds. They can only choose from a list of changes that code made. Then the rules decide, in this order: **safety, then pain and sleep, then your days and time, then your goal.** On an ordinary day nobody is asked. They look when you open the app, not at night.

What you say in Mind never reaches the others. They only learn *low*, *okay* or *good*.

## The body

- **53 bones, posed in degrees.** [`bones.ts`](../packages/body/src/bones.ts). The skin follows the bones, and hands and feet are pinned to the floor, the wall or the bench.
- **It finds its own balance:** the weight moves before a foot lifts. [`solve.ts`](../packages/body/src/solve.ts)
- **Eleven checks on five body shapes** look for feet that slide, joints that bend too far, weight that isn't over the feet, a body that sinks into the floor, and more. [`faults.ts`](../packages/body/src/faults.ts), [results](TESTING.md#movements)
- **A mistake is a pose too.** The 296 mistakes are small changes to the right pose, so the wrong way and the right way are the same body.
- **How it is drawn** is under [Design](DESIGN.md).

## The camera

It is closed until you tap "Let Taal watch", and it counts 20 movements. In 15 of them it also picks one thing to change.

```mermaid
flowchart LR
  cam([Your camera]) --> worker["A worker on your device<br/>finds 33 points of the body,<br/>then throws the picture away"]
  worker --> count["Code counts<br/>and picks one tip"]
  count --> coach["The coach says it,<br/>in the words of that movement"]
```

The body finder is Google's MediaPipe, served from Taal's own address. Before it is loaded, the ways out of its worker that we know of are shut. [What leaves, and what doesn't](PRIVACY-AND-SAFETY.md#the-camera).

**One counter reads them all.** [`plan.ts`](../tools/sight/plan.ts) takes the angles in a movement's file and works out what the camera has to look at: which joint, how far it goes, from which side, and which one mistake shows. The answers are in [`plan.json`](../content/sight/plan.json), and [`reps.ts`](../packages/sight/src/reps.ts) counts with them. The squat has [a counter of its own](../packages/sight/src/squats.ts), because it also measures the depth.

## The data

**Your device comes first.** Every log, plan and answer is written to the browser's own database, and the screens read from there. It works for ever with no account, no server and no signal.

```mermaid
flowchart LR
  you([You]) --> device[("Your device<br/>logs, plan, answers")]
  device -- "only after your yes" --> account[("Your account<br/>Supabase, Mumbai")]
  account --> other["Your other devices"]
  account -- "only what you ticked" --> buddy["Your buddy's page"]
```

**Never kept anywhere by Taal:** the sound of your voice, the camera's pictures, photos of plates and papers, and what you say in Mind.

| Where | What | How it is kept apart |
|---|---|---|
| The device | Days, meals, sleep, sets, tablets taken, setup, medicines, plan, memories | The browser's own database, one for each person signed in |
| The account | The same, after a yes | Row level security: each person can reach only their own rows |
| The buddy tables | First name, today's sign, and what was ticked | In a private part of the database, reached only through functions that check each time |
| The money tables | Credits and minutes for each day, under a mark that changes daily | No name, no words |

The database is described in [sixteen files](../supabase/migrations). A page in the built app may talk only to Taal itself, by a rule the browser enforces: [`next.config.ts`](../next.config.ts). One page is an exception: the evening check-in, which opens next, may also reach Sarvam's voice agent.

## Rules the code enforces

These aren't good intentions. Each is a test, a type or a rule in the database.

| Rule | Where it is enforced |
|---|---|
| No answer before the danger check has passed | [`turn.ts`](../src/server/coach/turn.ts) and its tests |
| The coach can't do what the movement doesn't allow | [`order.ts`](../packages/cards/src/order.ts) |
| Only movements that have been approved are shown | [`approved.json`](../content/approved.json), [`approved.ts`](../src/server/approved.ts) |
| Chest pain or fainting lately: no workouts, only breathing | [`gate.ts`](../packages/rules/src/gate.ts) |
| A health question left open counts as a yes | [`gate.ts`](../packages/rules/src/gate.ts) |
| No food target under 1,200 kcal for a woman or 1,500 for a man, and none more than 500 under what the body uses | [`food.ts`](../packages/rules/src/food.ts) |
| No food numbers at all in pregnancy, with type 1 diabetes, kidney or liver disease, or an eating disorder | [`food.ts`](../packages/rules/src/food.ts) |
| Nobody under 18 gets a week of meals, food numbers or a shopping list | [`meals.ts`](../src/device/meals.ts) |
| A dose is never filled in for you | [`medicines.ts`](../src/server/paper/medicines.ts) |
| Only the router knows a model's name | [`imports.test.ts`](../tests/imports.test.ts) |
| Only the server uses the router or reads a key | [`imports.test.ts`](../tests/imports.test.ts) |
| `body`, `cards`, `rules` and `sight` never touch the network | [`imports.test.ts`](../tests/imports.test.ts) |
| No log line can hold what a person said | [`router.ts`](../packages/sarvam-router/src/router.ts): there is no field for it |
| Each person reaches only their own rows | [`supabase/migrations`](../supabase/migrations) |
| Every sentence on screen exists in ten languages | [`more.test.ts`](../src/screens/shell/more.test.ts) |
| A new part can't open until the privacy page speaks of it | [`plain.test.ts`](../src/server/plain.test.ts) |
| No key in any file or any earlier commit | [`scan-keys.mjs`](../scripts/scan-keys.mjs), on every push to `main` |

## Where things are

```
content/            What Taal knows: movements, breaths, dishes, medicines, danger words, every word on screen
packages/           The six packages above
src/
  app/              The addresses: 36 pages and 42 server routes
  coach/            The lesson: teaching, counting, listening, interrupting
  voice/            Ears and mouth
  sight/            The camera, and the worker it runs in
  stage/            Draws the body, the place it stands in, and its light
  plate/            Lays the real meal on the plate, dish by dish
  field/            The moving squares and the orb
  screens/          One folder for each page
  device/           What is kept on your device, and what works with no signal
  server/           The coach, home, setup, logs, the specialists, the keys. Never sent to the browser
doc/                These pages
cowork/             A planner for Sarvam Cowork: how to connect it, and what its agent is told
supabase/           The database files
scripts/  tests/  tools/
```
