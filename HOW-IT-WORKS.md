# How Taal works

The details behind the [README](README.md): which product does what, what happens to one question, how the body is made, and every number we measured.

[Sarvam, product by product](#sarvam-product-by-product) · [Each job, and what does it](#each-job-and-what-does-it) · [One door to Sarvam](#one-door-to-sarvam) · [One question](#one-question-start-to-finish) · [One day](#one-day-in-one-breath) · [The body](#the-body) · [The camera](#the-camera) · [Your data](#your-data) · [How well it works](#how-well-it-works) · [What comes next](#what-comes-next) · [Checks](#checks) · [Where things are](#where-things-are)

## Sarvam, product by product

Nine products. All of them have been tried with real calls. Speech, the danger check, the coach and Cowork were tried on [the live site](https://taal-health.vercel.app) itself, on 27 December.

| Product | What goes in | What comes out | Where you notice it | Code |
|---|---|---|---|---|
| **Saaras**, speech to text | A few seconds of your voice, and the names of today's movement or your medicines to listen for | Your words, and the language you spoke | You talk in the middle of a squat, tell your day, or answer the setup questions, with your hands busy | [`ears.ts`](src/voice/ears.ts), [`turn.ts`](src/server/coach/turn.ts) |
| **Sarvam Prism**, quick yes-or-no decisions | Your words, and two sets of questions about danger | How likely each one is | Every answer waits for it. If it sees danger, everything stops | [`safety.ts`](src/server/safety.ts) |
| **Sarvam 105B**, for the coach | Your words, what the body is showing right now, and the movement's file | One action for the body and one or two short sentences | Ask "which knee?" and it knows which moment you mean | [`brief.ts`](src/server/coach/brief.ts) |
| **Sarvam 105B**, for your day | One spoken sentence about food, sleep, tablets and exercise, in any mix of languages | Each piece, marked by what it is | "Do roti, dal, aur raat 6 ghante soya" becomes three lines, and the dal is marked as a guess | [`read.ts`](src/server/log/read.ts) |
| **Sarvam 105B**, for the plan | The facts of your day, and the changes the rules allow | A suggestion from each of four specialists | After a short night it suggests a lighter day, and rules decide | [`council.ts`](src/server/plan/council.ts) |
| **Bulbul**, text to speech | The coach's sentences | A warm voice, streamed as it is made, with a voice chosen for each language | The answer starts before the whole sentence is ready. It also recorded the counting and the teaching lines | [`voices.ts`](src/server/coach/voices.ts), [`mouth.ts`](src/voice/mouth.ts) |
| **Document AI** | A photo of a prescription or a diet chart | The words on the paper | Our own rules pick out the medicines, and each waits for your yes | [`paper/read.ts`](src/server/paper/read.ts) |
| **Sarvam Translate, and Mayura as its backup** | Only your own lines and allergies, without names, medicines or numbers | The same lines in your doctor's language | The page for your doctor. **Prism** then checks that each line still means the same | [`translate.ts`](src/server/doctor/translate.ts) |
| **Dictate** | Up to two minutes about the last seven days, cut at the pauses | Your words | One relaxed minute instead of three days of forms | [`catchup-read.ts`](src/server/log/catchup-read.ts) |
| **Token Factory**, open models | A photo of your plate | The dishes it can see | You say how much, instead of typing a meal | [`plate.ts`](src/server/log/plate.ts) |
| **Token Factory**, as the backup | The same request, when Prism or 105B is slow or down | The same kind of answer | The lesson goes on, and you don't notice | [`routes.ts`](packages/sarvam-router/src/routes.ts) |
| **Cowork** | What you ask an agent for: days, minutes, equipment, health answers, sore parts | A week made by Taal's own rules, or only 112 when your words sound like danger | You plan from a chat, and every movement opens as a 3D lesson | [`connector.ts`](src/server/cowork/connector.ts), [how to connect it](cowork/README.md) |

### Two more, built and opening next

| Product | The feature | Why it matters | Code |
|---|---|---|---|
| **Content Studio**, voice cloning | Someone at home lends their voice, and it cheers you on after a set | "Well done" means more from your mother than from an app. She reads her yes aloud first, and one tap deletes the voice, at Sarvam too. It says five fixed lines and never coaches | [`lend.ts`](src/server/lend/lend.ts) |
| **Voice Agents** | An evening check-in inside the app: four short questions, then your day as lines that wait for your yes | For days when even one sentence is too much to start. After its greeting the agent isn't heard again until our own danger check has passed your words | [`evening.ts`](src/server/evening/evening.ts) |

Both have their pages, limits, danger checks and tests in this repository, and are the next to open.

## Each job, and what does it

| Job in the code | First choice | Backup |
|---|---|---|
| `hear` | Saaras | Tried again, then you can type |
| `check_safety` | Sarvam Prism | Clef on Token Factory. If neither answers, no coach speaks |
| `converse_json`: coach, home, setup | Sarvam 105B, the conversation version | Gemma on Token Factory |
| `structure_log`: your day into lines | Sarvam 105B | GLM on Token Factory |
| `coach_propose`: the four specialists | Sarvam 105B | GLM on Token Factory |
| `read_document`: a prescription or a diet chart | Document AI | You can type it instead |
| `translate`: the doctor's page | Sarvam Translate | Mayura, then the line stays as you wrote it |
| `speak_stream`: answers, live | Bulbul, the fast version | The Bulbul before it, then words on the screen |
| `speak`: lines recorded once | Bulbul | The Bulbul before it |
| `read_plate` | Gemma on Token Factory | GLM on Token Factory |

## One door to Sarvam

Every call goes through one package, [`packages/sarvam-router`](packages/sarvam-router). The app asks for a job, such as `hear`. One table, [`routes.ts`](packages/sarvam-router/src/routes.ts), decides the model, the time limit, the backup and the largest cost. No other code in the app knows a model's name, and a test checks that. Moving a job to a new model is a change in one line.

- **Money is set aside before a call** and corrected after it, so many calls at once can't pass the limit together. There are limits for one visitor, for a day and for good.
- **A product that keeps failing rests** for 30 seconds. Then one call goes through to see if it is back.
- **Only safe things are tried twice.** What may already have been done is never sent again.
- **Sarvam's own limits are respected** before a request is sent, with room to spare.
- **Logs hold the job, model, time, cost and request number.** There is no field for what a person said, so it can't be logged by mistake.
- **The key stays on the server.** The browser never sees it.

The counting and the teaching lines were recorded once with Bulbul and are kept in [`public/lines`](public/lines). So counting never waits for a network, and it costs nothing.

## One question, start to finish

This is what happens between your last word and the coach's first.

```mermaid
flowchart TD
  you([You speak]) --> saaras["<b>Saaras</b> turns your voice into words"]
  saaras --> words{{"Danger words? In 11 languages"}}
  words -- yes --> stop["The coach stops. Help comes up"]
  words -- no --> cmd{{"A quick command? Stop, slower, from the side"}}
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

This is the real answer from the recording at the top:

```json
{ "heard": "Wait, where should my knees go?", "language": "en" }
{ "do": "show", "moment": "bottom", "view": "front", "speed": "slow", "loop": "moment", "light": "knees" }
{ "say": "At the bottom, push your knees out over your little toes, in the same direction your toes point." }
```

1. **Danger comes first.** The check and the coach run side by side to save time, but nothing the coach thinks can reach you before the check has passed.
2. **The model directs, it doesn't draw.** It picks one thing from a short list the movement allows: show a moment, show a mistake, hold, slow down, change to an easier movement. A wrong pick is refused and asked again.
3. **The movement's facts are written down, not made up.** The coach is told to teach only from the movement's file.

A piece of that file, shortened, from [`content/moves/squat.yaml`](content/moves/squat.yaml):

```yaml
- id: go_down
  pose: { root_pitch: 37, hip_bend: 121, knee_bend: 115, ankle_up: 32 }
  contacts: [{ part: heel, "on": floor }, { part: ball, "on": floor }]
  breath: in
  muscles: { main: [thigh_front, buttocks], help: [thigh_inner, back, calf] }
  feel: The front of your thighs and your buttocks slowly loading.
  stuck: Stop at this height and stand up. This is your depth today.
```

## One day, in one breath

```mermaid
flowchart TD
  say(["Two rotis and dal, slept six hours, took my tablet"]) --> safe{{"Danger? The words, then <b>Prism</b>"}}
  safe -- yes --> help["Help comes up"]
  safe -- no --> mark["<b>Sarvam 105B</b> marks the food, the sleep, the tablet"]
  mark --> code["Code looks up the dish, amount, time and medicine"]
  code --> lines["Food and sleep are written down, guesses marked"]
  code --> yes["The tablet waits for your yes"]
```

The model only points at words. Code finds the dish in our own table, reads the number and works out the time. So a food, a dose or a number that you didn't say gets in less often. It still happens: see [the numbers](#how-well-it-works).

### Four specialists, and rules that decide

```mermaid
flowchart TD
  day["Your day, as facts"] --> m["Move"] & f["Food"] & h["Health"] & n["Mind"]
  m & f & h & n --> read["Each reads the others once, and agrees, objects or changes"]
  read --> rules{{"Rules in code decide"}}
  rules --> plan["At most a few changes, each with its reason"]
```

Each specialist is a short question to Sarvam 105B, asked twice at most: once on its own, and once after reading the others. They can only suggest changes from a list that code made. Then the rules decide, in this order: safety, then pain and sleep, then your days and time, then your goal. You can see every suggestion, what became of it, and why.

Mind is kept apart. What you say there never reaches the others. They only learn *low*, *okay* or *good*.

## The body

The coach's body has 53 bones and is posed in degrees, not filmed. That is why it can stop anywhere, turn, slow down, and show the wrong way and then the right one. There are eleven checks, on five body shapes: feet that slide, joints that bend too far, weight that isn't over the feet, a body that sinks into the floor. Run over all 100 on 28 December 2026, 96 passed. Four seated ones, such as half lotus, are reported, because crossed legs are hard to tell from a mistake. In two of them, on the smallest body, a leg really does go into the other, by up to 8 cm.

Everything on the screen is one field of small squares. The picture breaks up into it at the edge, and the coach's orb is made of it. On a weak device the body is drawn lighter. With no 3D at all, it moves in small pixels.

## The camera

It is closed until you tap "Let Taal watch", and it knows one movement, the squat.

```mermaid
flowchart LR
  cam([Your camera]) --> worker["A worker on your device<br/>finds 33 points of the body"]
  worker --> count["Code counts, measures the depth<br/>and picks one tip"]
  count --> coach["The coach says it:<br/>chest up, or a little lower"]
  worker -. "each picture is thrown away" .-> x[" "]
```

The body finder is Google's MediaPipe, served from Taal's own address. Before it is loaded, the ways out of its worker that we know of are shut: it may fetch files from Taal, and send nothing to anyone else. [`home.ts`](src/sight/home.ts) does that, and [its test](src/sight/home.test.ts) tries them. When you talk to the coach, the count, the note and whether it sees you clearly go along. Never a picture.

It has been tested with films of our own drawn body, never with a real person. So it can be wrong, and the app says so.

## Your data

- **Your record stays on your device,** unless you sign in and say yes to keeping it in your account. Then it is on your other devices too. Take a copy, or delete all of it, on the page called You.
- **Accounts are a choice.** Our server asks Supabase who is signed in, and the database lets each person reach only their own rows.
- **What you say or type goes to Sarvam** to be understood and answered. Our server writes none of it to a file or a log. To save time, a few results stay in its memory without your name: how a sentence was read or checked, for about an hour, and a line put into your doctor's language, for up to 30 days.
- **Never kept by Taal:** sound, the camera's pictures, photos of plates and papers, and what you say in Mind. Sarvam may keep what it gets for some weeks. The app says so before you send a photo of a paper.
- **It works with no signal** once it has been open for a minute. A saved workout runs, and what you type is kept and read later.

Thing by thing, with the code behind each: [Privacy and safety](guide/PRIVACY-AND-SAFETY.md).

## How well it works

Measured with real Sarvam calls on 26 and 27 December 2026, on a laptop.

| | Result | What we want |
|---|---|---|
| From your last word to the coach's first | 1.4 to 1.5 s in English, 1.5 to 1.7 s in Hindi. The slowest took 3 s, and the first one on the live site 2.7 s | 1.5 s |
| The coach goes quiet when you start talking | 0.11 to 0.17 s, 0.24 s at the longest | 0.2 s |
| Right answers to squat questions it had never seen | 86% (36 of 42, in Hindi 7 of 11) | 90% |
| Right answers about the six other open movements, on questions it had never seen | 93% (111 of 120), in the last of four rounds | 90% |
| New sentences about self-harm and suicide, in eleven languages, that bring up help | 95 of 100. With no signal, 70 | all |
| Danger sentences of every kind, in eleven languages, 349 of them worked on before | 441 of 449. With no signal, 372 | all |
| Ordinary sentences stopped by mistake | 15 of 314, most of them in Telugu, Bengali and Marathi | none |
| New sentences about a day, read fully right | 84% (232 of 275) | 90% |
| Setup answers understood | 55 of 56, after fixing what was missed at first (39 of 50) | |
| Cost of one thing said and answered aloud | about 0.13 credits | |
| Cost of writing down one sentence about your day | about 0.003 credits | |

We wrote the sentences with a machine's help, and marked the answers ourselves. In the 275 about a day it also made up 19 things, such as reading "bought 6 bananas, ate one" as six eaten. The code has been fixed for those since this was measured.

## What comes next

- **Signing in** is with an email address and a password, for our first testers. A way to replace a lost password, and Google, come next.
- **The lent voice and the evening check-in** are built, and open next.
- **Before setup, the home page shows a sample day** and says so. After setup it listens to you.
- **No reminders at a set time.** A notification comes when your buddy nudges you, or after three quiet days. For workouts and medicines Taal makes a file for your phone's calendar instead.
- **The specialists look when you open the app,** not at night.
- **The five newest languages are young.** Tamil, Gujarati, Kannada, Odia and Malayalam opened on 27 December. In their last rounds of new danger sentences, the check caught 13 to 15 of 15. On a small phone some lines are cut short. Punjabi has no screens yet, but Taal knows danger words and quick commands in it.
- **The camera** learns more movements, after a real person has tried the squat in front of it.
- **Trials** on real phones, in noisy rooms, with photos of real plates, and with people who use a screen reader. In the recordings and the film, the person's questions are spoken by a computer voice. The film's storyteller is Bulbul.
- **No native speaker has checked** our words in Hindi or the nine other Indian languages. All but Hindi were written and checked by Sarvam's own models: one writes, one reads it back into English, one says whether the meaning is the same, and one listens to the recording.

## Checks

| Command | What it does | Spends credits |
|---|---|---|
| `pnpm check` | Types, style, more than 4,100 tests, and a search for keys in every file in git and every commit | No |
| `pnpm pictures` | Draws every page in four sizes, day and night, and looks for faults | No |
| `pnpm run access` | Keyboard, large letters, small windows, less movement | No |
| `node tests/states.mjs <address>` | Every page with no signal, no microphone, a failing server and more | No |
| `node tests/days.mjs --url <address>` | Four made-up people live a whole day in a real browser | Yes |
| `pnpm smoke` | Lists one live test for each Sarvam job. Naming one runs it | Only if you name one |

How to start the browser checks, what each one holds, and what was never tested: [Testing](guide/TESTING.md).

## Where things are

```
content/            What Taal knows: movements, breaths, dishes, medicines, danger words, every word on screen
packages/
  sarvam-router/    The only door to Sarvam: models, limits, backups, money, logs
  cards/            What a movement is, and what the coach may do with it
  body/             The bones, the skin, balance, and the eleven checks
  rules/            Danger words, quick commands, health answers, food limits, the week. No model in here
  store/            The record on the device, syncing, and limits shared between servers
  sight/            What the camera's points mean: counting, depth, one note
src/
  app/              The addresses: pages and the server's doors
  coach/            The lesson: teaching, counting, listening, interrupting
  voice/            Ears and mouth
  sight/            The camera, and the worker nothing can leave
  stage/            Draws the body and the place it stands in
  field/            The moving squares and the orb
  screens/          One folder for each page
  device/           What is kept on your device, and what works with no signal
  server/           The coach, home, setup, logs, the specialists, the keys. Never sent to the browser
guide/              What you can do, privacy and safety, testing, questions people ask
cowork/             A planner for Sarvam Cowork: how to connect it, and what its agent is told
supabase/           The database files, with rules so that people can only reach their own rows
scripts/  tests/  tools/
```
