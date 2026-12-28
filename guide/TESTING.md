# Testing

[Back to the README](../README.md)

```bash
pnpm install
pnpm check
```

`pnpm check` needs no key, calls nobody and costs nothing. It runs four things side by side, and [GitHub runs the same](../.github/workflows/check.yml):

| | What it looks for |
|---|---|
| Types | Anything that doesn't fit together |
| Style | `eslint`, with no warning allowed |
| Tests | More than 4,100 of them (28 December 2026) |
| Keys | A leaked key in any file in git or any earlier commit |

## What the tests hold

- **Movements.** Eleven checks on five body shapes: feet that slide, joints that bend too far, weight that isn't over the feet, a body that sinks into the floor. The tests hold them against a squat and seven others, and hold every drawn mistake against the right way. Run over all 100 on 28 December 2026, 96 passed. Four seated ones are reported, and on the smallest body a crossed leg goes into the other in two of them. [`packages/body/test`](../packages/body/test), [`library.test.ts`](../tests/library.test.ts), [`mistakes.test.ts`](../tests/mistakes.test.ts)
- **Rules.** Danger words, health answers, food limits, the week, medicine times. No model is in here, so the same question always gets the same answer. [`packages/rules/test`](../packages/rules/test)
- **The door to Sarvam.** Time limits, backups, money set aside before a call, and that no other code knows a model's name. [`packages/sarvam-router/test`](../packages/sarvam-router/test)
- **The camera's counter,** on squats that are drawn point by point: slow and fast, tilted, half out of the picture, two people, a child. [`squats.test.ts`](../packages/sight/test/squats.test.ts)
- **Words.** Every new line is there in ten languages, in its own letters, with the same blanks, and is shown somewhere. [`more.test.ts`](../src/screens/shell/more.test.ts)
- **The pages about Taal.** What privacy, safety, features and about say, and [`/llms.txt`](https://taal-health.vercel.app/llms.txt), comes from one place, and the numbers in it are counted. [`plain.test.ts`](../src/server/plain.test.ts)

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
| `node tests/eyes.mjs <address>` | A film of our own drawn body is given to the browser as its camera. It counts, says one thing, sends no picture, and stops on a danger word. `node tests/sight.mjs` makes the films first. Both need `ffmpeg` and the switch `CAMERA`. With a key, one question to the coach costs a little |

## With real Sarvam calls

These need a key and spend credits, a little each time.

| Command | What it does |
|---|---|
| `pnpm measure choose` | Asks the coach [questions about the squat](../content/questions) and marks what it chose. `pnpm measure` lists the others |
| `node tests/days.mjs --url <address>` | Four made-up people live a whole day |
| `pnpm smoke` | Lists one live test for each Sarvam job. Naming one runs it |

The results are in [How well it works](../HOW-IT-WORKS.md#how-well-it-works), with their dates and with what went wrong.

## Never tested yet

- A real person in front of the camera. It has only seen drawn bodies.
- Two real people as buddies. Two made-up ones have done all of it, on a database like the real one. One real notification reached Chrome on a laptop with Taal closed. None has been tried on a phone.
- A range of real phones, Safari and Firefox, a noisy room, and a real person's voice. In the recordings the questions are spoken by a computer voice.
- A screen reader, used by somebody who needs one.
- Photos of real plates and of real, handwritten prescriptions.
- The words in the Indian languages, read by people who speak them.
- The movements and the rules, by a doctor, a dietitian or a trainer.
