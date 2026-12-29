# Testing

[All docs](README.md) · [README](../README.md)

What is tested, how to run it, what came out and when, and what isn't tested yet.

[Run it](#run-it) · [What the tests hold](#what-the-tests-hold) · [In a real browser](#in-a-real-browser) · [With real Sarvam calls](#with-real-sarvam-calls) · **Results:** [Speed](#speed) · [Right answers](#right-answers) · [Danger](#danger) · [A day in one sentence](#a-day-in-one-sentence) · [Movements](#movements) · [Languages](#languages) · [Weak devices and no signal](#weak-devices-and-no-signal) · [Not tested yet](#not-tested-yet)

## Run it

```bash
pnpm install
pnpm check
```

`pnpm check` needs no key, calls nobody and costs nothing. It runs four things side by side, and [GitHub runs the same on every push to `main` and every pull request](../.github/workflows/check.yml):

| | What it looks for |
|---|---|
| Types | Anything that doesn't fit together |
| Style | `eslint`, with no warning allowed |
| Tests | More than 4,200 of them (29 December 2026) |
| Keys | A leaked key in any file in git or any earlier commit |

## What the tests hold

- **Movements.** Eleven checks on five body shapes. The tests hold them against a squat and seven others, and hold every drawn mistake against the right way. [`packages/body/test`](../packages/body/test), [`library.test.ts`](../tests/library.test.ts), [`mistakes.test.ts`](../tests/mistakes.test.ts)
- **Rules.** Danger words, health answers, food limits, the week, medicine times. No model is in here, so the same question always gets the same answer. [`packages/rules/test`](../packages/rules/test)
- **The door to Sarvam.** Time limits, backups, money set aside before a call. [`packages/sarvam-router/test`](../packages/sarvam-router/test)
- **The camera's counter,** on squats that are drawn point by point: slow and fast, tilted, half out of the picture, two people, a child. [`squats.test.ts`](../packages/sight/test/squats.test.ts). For the other 19 movements, a body moved by their own files: the right way counts, the wrong way gets its tip, and other movements, other people and gaps don't add to the count. [`reps.test.ts`](../tests/reps.test.ts)
- **Words.** Every new line is there in ten languages, in its own letters, with the same blanks, and is shown somewhere. [`more.test.ts`](../src/screens/shell/more.test.ts)
- **The shape of the code.** Who may use whom, and where a model's name or a key may stand. [`imports.test.ts`](../tests/imports.test.ts)
- **The pages about Taal.** What privacy, safety, features and about say, and [`/llms.txt`](https://taal-health.vercel.app/llms.txt), comes from one place, and the numbers in it are counted, or compared with this page. [`plain.test.ts`](../src/server/plain.test.ts)

## In a real browser

These need the app running, and Chromium for Playwright. `pnpm run access` and `eyes` look for it on port 3310. Give the others its address, such as `http://127.0.0.1:3310`.

```bash
pnpm exec playwright install chromium
pnpm dev -p 3310
```

| Command | What it does |
|---|---|
| `pnpm pictures` | Starts the app by itself, draws every page in four sizes, day and night, and looks for faults. About 15 minutes |
| `pnpm run access` | Keyboard, large letters, small windows, less movement |
| `node tests/states.mjs <address>` | Every page with no signal, no microphone, a failing server and more |
| `node tests/offline.mjs <address>` | What still works after the signal is gone. It needs a built app: `pnpm build`, then `pnpm start -p 3310` |
| `node tests/meals.mjs <address>` | Every dish on the plate is tapped, swapped, undone, logged and taken back, on a phone size and a laptop size. Then the shopping list. It needs the switch `MEALS` |
| `node tests/story.mjs <address>`, `hand.mjs`, `flows.mjs` | The seven scenes of the first page, the body turned and gone through by hand, and every way through the app tapped as somebody new would. They need `FRONT`, `STORY`, `BODY` and `FLOWS` |
| `node tests/watch.mjs <address>` | The same for the other 19 movements: a film of each, with the count on the screen and the one thing to change. It checks that nothing leaves the browser. `node tests/films.mjs` makes the films, and `pnpm sight:try <movement>` counts them again without the page. Needs the switches `CAMERA` and `WATCH` |
| `node tests/eyes.mjs <address>` | A film of our own drawn body is given to the browser as its camera. It counts, says one thing, sends no picture, and stops on a danger word. `node tests/sight.mjs` makes the films first. Both need `ffmpeg` and the switch `CAMERA`. With a key, one question to the coach costs a little |

## With real Sarvam calls

These need a key and spend credits, a little each time.

| Command | What it does |
|---|---|
| `pnpm measure choose` | Asks the coach [questions about the squat](../content/questions) and marks what it chose. `pnpm measure` lists the others |
| `node tests/days.mjs --url <address>` | Four made-up people live a whole day |
| `node tests/person.mjs <address>` | Papa, who is made up, goes through the whole app in Hindi: an account, the setup, a spoken day, a movement with a question, meals, a reading, the page for his doctor, a buddy who only has his link, 112, a second browser, and deleting it all. It needs the stand-in of `tests/base.mjs` behind the app, and only runs on this computer |
| `pnpm smoke` | Lists one live test for each Sarvam job. Naming one runs it |

---

# Results

All of it was measured with real Sarvam calls from one laptop in India, on the dates given. **We wrote the questions and sentences ourselves with a machine's help, and marked the answers ourselves.** "New" means that nothing had been adjusted to that sentence before it was asked.

## Speed

*26 December 2026. In a real lesson in a real browser, five questions in each language, two runs. Everything is in it, also the half second of silence that tells us you have finished.*

| | English | Hindi | What we want |
|---|---|---|---|
| From your last word to the coach's first | 1.4 to 1.5 s | 1.5 to 1.7 s | 1.5 s |
| The longest of the five | 1.5 and 1.8 s | 1.7 and 2.0 s | |
| The coach goes quiet when you start talking | 0.11 to 0.17 s, 0.24 s at the longest | 0.12 s | 0.2 s |
| A spoken "stop", until the body stands still | 0.8 to 0.9 s | 0.6 s | |

In earlier runs one answer took 3 seconds. We tried the live site too, on the evening of 27 December. Its first answer took 2.7 s and the ones after it 1.3 to 1.6 s.

## Right answers

An answer is right when the body does something we would accept **and** the words are right and usable aloud.

| Set | Right | When | What we want |
|---|---|---|---|
| **The squat, questions it had never seen** (4 languages) | **36 of 42** (86%). English 10 of 10, Tamil 10 of 11, Telugu 9 of 10, Hindi 7 of 11 | 26 Dec | 90% |
| **Six other movements, questions it had never seen** (English and Hindi) | **111 of 120** (93%), in the last of four rounds. The rounds before: 97, 100 and 105, each on a new set | 27 Dec | 90% |
| Setup by talking (English and Hindi) | 55 of 56, after fixing what was missed at first (39 of 50) | 26 Dec | |
| Asking home to move, swap or skip something (11 languages) | 22 of 30 new ones. 81 of all 88 after the wording was changed | 26 Dec | |

Questions: [`content/questions/moves.json`](../content/questions/moves.json). The program that asks them: [`scripts/measure.ts`](../scripts/measure.ts).

## Danger

*27 December 2026, in eleven languages, with the check as it is on the live site.*

| Set | Found with a signal | Found with no signal, by the words alone | Ordinary sentences stopped by mistake |
|---|---|---|---|
| **Self-harm and suicide, new to everybody** | **95 of 100** | 70 of 100 | 0 of 51 |
| All five sets together, 349 of the sentences worked on before | 441 of 449 | 372 of 449 | 15 of 314 |

- Only the first row is a fair score. The other sets had been used to make the words better.
- With no signal, 70 of the 100 new ones are found by the word lists alone.
- Most of the 15 false alarms are in Telugu (5), Bengali (3) and Marathi (3).
- **What it still misses, even with a signal:** a parent whose child wants to die (in three languages), wanting to disappear for good, thoughts of death that keep returning, somebody locked in without food, and legs that go numb after a fall.
- **Our own aim** is two new sets in a row with nothing missed. No language has met it yet.

What the app does about it, and what you can do when it misses: [Privacy and safety](PRIVACY-AND-SAFETY.md#danger).

## A day in one sentence

*26 December 2026. We count a sentence as right when all of it is: each food, each amount, each time, and nothing added.*

| | Right | Made up |
|---|---|---|
| **275 sentences the code had never seen**, eleven languages, some of them traps | **232** (84%) | 19 things, in 17 sentences |

The usual slip ties a real number to the wrong thing: "bought 6 bananas, ate one" read as six eaten. The worst was a word mistaken for a medicine's name. The code was changed for those since, and hasn't been measured on new sentences after that. It is also why you can take any line out again, and why a tablet always waits for your yes.

## Movements

*28 December 2026, all 100, on five body shapes.*

**96 passed all eleven checks.** Four seated ones are reported on every body: easy seat, half lotus, bound angle and alternate-nostril breathing. The check finds their weight 5 to 9 cm too far forward. In two of them, on the smallest body, a leg also goes into the other, by up to 8 cm.

The checks prove that a body can do it that way without falling, sliding or bending too far. They don't prove that it is the best way to teach it. No trainer has looked yet.

## Languages

*27 December 2026.*

| | Telugu | Bengali | Marathi | Tamil | Gujarati | Kannada | Odia | Malayalam |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Recorded lines heard back at least 85% the same, of 73 | 72 | 71 | 71 | 73 | 73 | 73 | 73 | 72 |
| Questions answered right, of 12 | 11 | 11 | 11 | 11 | 12 | 10 | 11 | 10 |
| Danger sentences found in the last new set, of 15 | 15 | 15 | 15 | 14 | 15 | 15 | 15 | 14 |

One Sarvam model writes a line, reads it back into English, and another says whether the meaning is the same. We tested that check first: of 40 lines, 20 of them wrong on purpose, it caught all 20 and passed the 20 good ones. **It still let wrong lines through in the real texts.** Reading every line about medicine, pain, health and danger again, we found 12 in Tamil alone, such as "stay" for "stop". Those are mended.

## Weak devices and no signal

*26 December 2026, on a laptop made slow on purpose. No weak phone has been tried.*

| | |
|---|---|
| The gym and the lake with their light, on a Mac at phone size and laptop size, day and night *(29 December)* | 60 pictures a second |
| No graphics chip, phone size | 60 pictures a second |
| No 3D at all | The whole lesson works, and the body moves at 17 pictures a second |
| First page usable, on 20 Mbps with a processor four times slower | 1.1 s |
| From the health answer to the coach's first word, same device | 2.0 s |
| No signal, after one visit | Every main page opens, and a lesson starts and speaks |

22 screens, seven ways each, with a free checker, the Tab key alone, double-size letters and small windows: 69 faults at first, none after they were fixed.

## Not tested yet

- **More than one real person in front of the camera.** One person tried four of its 20 movements on one Mac, on 29 December: the squat looked good, and it counted 10 of 10 biceps curls, 9 of 10 jumping jacks and 10 of 10 lunges. The other 16 have only seen drawn bodies. Nobody has tried it on a phone.
- **Two real people as buddies.** Two made-up ones have done all of it, on a database like the real one. One real notification reached Chrome on a laptop with Taal closed. None has been tried on a phone.
- **A range of real phones, Safari and Firefox, a noisy room, and a real person's voice.** In the recordings the questions are spoken by a computer voice.
- **A voice from home, in real families.** Its tests run against a stand-in for Sarvam. It has been open since the evening of 29 December and has hardly been used with real voices. How close a copy sounds, and how soon Sarvam deletes it, is not measured.
- **A screen reader,** used by somebody who needs one.
- **Photos of real plates** and of real, handwritten prescriptions.
- **The shopping list, by somebody who cooks from it.** Its amounts and names come from our own recipes, and nobody else has checked them.
- **The new light in the places, the first page as a story, and the body you turn by hand, on a real phone:** how smooth they are, how warm it gets, and how long the battery lasts.
- **The words in the Indian languages, read by people who speak them.** In the longest languages a few lines are cut short on a small phone.
- **The movements and the rules, by a doctor, a dietitian or a trainer.**
- **Whether people keep moving because of it.**
