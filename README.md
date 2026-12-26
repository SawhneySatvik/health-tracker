# Taal ताल

**A voice coach with a body. It teaches you a movement, and you can interrupt it.**

![Someone asks where their knees should go. The body turns to the front and shows them while the coach answers.](media/lesson.webp)

*A real recording. Asked "Wait, where should my knees go?", the body turns to the front and the coach answers.*

**[▶ Watch the film, 88 seconds, with sound](https://taal-health.vercel.app/film/taal.mp4)**

**[Open the preview](https://taal-health.vercel.app)** · [Try a squat](https://taal-health.vercel.app/try) · [How one question travels](#one-question-start-to-finish) · [How Sarvam is used](#how-taal-uses-sarvam) · [Run it](#run-it)

Built by Satvik Sawhney for the Sarvam Year-End Hackathon, "Hit the Gym" track.

## Why

People who train at home follow videos. A video can't hear you. Halfway down a squat you wonder *which knee?* or *am I too low?*, and the video keeps going. So you guess.

Taal is for beginners in India who train without a trainer. It speaks, it listens, and it has a body that shows what it means. *Taal* is the beat in Indian music. A set has one, and so does your breath.

[![The film. A question is asked, the coach answers, and the body shows it from the side.](media/taal-film.jpg)](https://taal-health.vercel.app/film/taal.mp4)

*The film: one question, what each Sarvam product did with it, the same lesson in Hindi, seven moves, and what happens when someone sounds in danger.*

## What you can do with it

- **Learn a movement step by step.** The coach shows it once, then counts with you.
- **Interrupt at any moment.** Ask a question, or say "slower", "stop" or "show me from the side". The voice stops and the body responds.
- **Be answered by the body, not only the voice.** Ask about your knees, and it turns to the side where knees are easiest to see and lights them up.
- **Speak English or Hindi.** Quick commands and danger words are understood in eleven languages.
- **See it on a phone or a laptop**, by day or by night, with the moving picture on no more than about half the screen.

### Seven moves are open in the preview

![Squat, reverse lunge, glute bridge, push-up, shoulder press, warrior two and tree pose, moving. The eighth square is a padlock.](media/moves.webp)

Squat · Reverse lunge · Glute bridge · Push-up · Shoulder press · Warrior two · Tree pose. More is unlocking soon.

| The first page | The open moves |
|---|---|
| ![The first page: "Chalo, one squat with me"](media/first-page.jpg) | ![The list of seven moves](media/moves-page.jpg) |
| **A page that isn't open yet** | **A page that doesn't exist** |
| ![A padlock filling with squares: "Unlocking soon"](media/unlocking-soon.jpg) | ![404, with a falling zero: "This page wandered off"](media/not-found.jpg) |

<p align="center"><img src="media/phone-day.jpg" width="260" alt="The first page on a phone, by day"> &nbsp; <img src="media/phone-hindi.jpg" width="260" alt="The second scene on a phone, in Hindi, at night"></p>

## One question, start to finish

This is what happens between your last word and the coach's first.

```mermaid
flowchart TD
  you([You speak]) --> saaras["<b>Saaras</b> turns your voice into words"]
  saaras --> cmd{"A quick command?<br/>stop, slower, from the side"}
  cmd -- yes --> body["The body obeys at once"]
  cmd -- no --> hold["The body holds still"]
  hold --> words["Danger words, in 11 languages"]
  hold --> prism["<b>Sarvam Prism</b>: six danger questions"]
  words --> gate{"Safe?"}
  prism --> gate
  gate -- "no, or no answer" --> stop["The coach stops. Help comes up"]
  gate -- yes --> llm["<b>Sarvam 105B</b> picks one thing to show<br/>and one thing to say"]
  llm --> body2["The body shows it"]
  llm --> bulbul["<b>Bulbul</b> says it aloud"]
```

And this is the real answer from the recording at the top. In that one, on a busy laptop, our server had the words after 0.63 seconds and the first sound of the reply after 1.45.

```json
{ "heard": "Wait, where should my knees go?", "language": "en" }
{ "do": "show", "moment": "bottom", "view": "front", "speed": "slow", "loop": "moment", "light": "knees" }
{ "say": "At the bottom, push your knees out over your little toes, in the same direction your toes point." }
```

Three things in this order matter:

1. **Danger comes first.** Nothing the coach thinks can reach you before the danger check has passed. If the check can't answer, no coach speaks.
2. **The model directs, it doesn't draw.** It picks one thing from a short list the movement allows: show a moment, show the common mistake, hold, slow down, change to an easier movement. A wrong pick is refused and asked again.
3. **The movement's facts are written down, not made up.** Each movement is a file in [`content/moves`](content/moves) with its steps, breathing, common mistakes and who should be careful. The coach may only teach from it.

## How Taal uses Sarvam

| Product | What goes in | What comes out | Where you notice it |
|---|---|---|---|
| **Saaras** | A few seconds of your voice | Your words, and the language you spoke | You can talk mid-squat, with your hands busy |
| **Sarvam Prism** | Your words and six yes-or-no questions about danger | How likely each one is | Say "my chest hurts" and the lesson stops |
| **Sarvam 105B** | Your words, what the body is showing right now, and the movement's file | One action for the body and one or two short sentences | Ask "which knee?" and it knows which moment you mean |
| **Bulbul** | The coach's sentences | A warm voice, streamed as it is made | The answer starts before the whole sentence is ready |
| **Token Factory** | The same request | A backup answer | If the main model is slow or down, the lesson goes on |

Without Saaras you couldn't ask. Without Prism it wouldn't be safe to answer. Without 105B the body wouldn't know what to show. Without Bulbul you would have to stop and read.

The teaching lines and the counting were recorded once with Bulbul and are kept in [`public/lines`](public/lines). So counting never waits for a network, and it costs nothing.

### One door to Sarvam

Every call goes through one package, [`packages/sarvam-router`](packages/sarvam-router). The app asks for a job, such as `hear` or `converse`. One table, [`routes.ts`](packages/sarvam-router/src/routes.ts), decides the model, the time limit, the backup and the largest cost. No other file knows a model's name, and a test checks that.

- **Money is set aside before a call** and corrected after it, so many calls at once can't pass the limit together.
- **A failing product rests** for a while, and the backup answers.
- **Logs hold the job, model, time, cost and request number.** There is no field for what a person said, so it can't be logged by mistake.
- **The key stays on the server.** The browser never sees it.

## The body

The coach's body has 53 bones and is posed in degrees, not filmed. That is why it can stop anywhere, turn, slow down and show the wrong way beside the right one. Each movement is checked eleven ways: feet that slide, joints that bend too far, weight that isn't over the feet, a body that sinks into the floor.

Everything on the screen is one field of small squares. The picture breaks up into it at the edge, and the coach's orb is made of it.

## Safety

![The lesson has stopped. "Stop and sit down. Call 112, or call someone near you, now."](media/danger.jpg)

- Taal can't see you, and says so in its first sentence.
- It isn't a medical app. It never names an illness, a medicine or a dose.
- One health question comes first. If anything on it is true for you, you only watch and ask.
- If your words sound like danger, the coach stops and shows **112**, or **Tele-MANAS (14416)** when someone sounds in despair. The check can miss things.
- **No doctor or trainer has checked these movements yet.** The page says that too.

## How well it works

Measured on 26 December 2026 on a laptop, with the current app.

| | Result |
|---|---|
| From your last word to the coach's first | About 1.4 seconds in English, 1.6 in Hindi |
| Right answers to squat questions it had never seen | 86% (we want 90%) |
| New danger sentences it caught | 56 of 60 |
| Cost of one question | About 0.2 credits |

It has not been tested on a real phone, or with many different voices in a noisy room.

## What is here, and what isn't

This repository is the **first part** of Taal: the voice lesson for the squat, its easier version, the body, the danger check, the router and the first page. You can run all of it.

The [preview](https://taal-health.vercel.app) is made from a newer build, with seven moves open. There the coach teaches aloud and you steer it with buttons. **Talking to it is not switched on in the public preview yet.** It works on our own machine, which is where the recordings come from. In them and in the film, the person's questions are spoken by a computer voice. The film's storyteller is Bulbul.

The rest is being built and will be opened soon.

## Run it

You need Node 22, pnpm 11 and a key from [Sarvam](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/SawhneySatvik/health-tracker.git
cd health-tracker
pnpm install
cp .env.example .env
```

Put your key in `.env`, then:

```bash
pnpm dev
```

Open http://localhost:3000/try, answer the question, allow the microphone, and interrupt.

Without a key everything still opens. The coach teaches and counts, and made-up answers are marked as samples.

```bash
pnpm check
```

runs the types, the style rules, the tests and a search for keys in every file and every commit. It needs no key and costs nothing.

## Where things are

```
content/            The movements, the danger words, the commands and every word on screen
packages/
  sarvam-router/    The only door to Sarvam: models, limits, backups, money, logs
  cards/            What a movement is, and what the coach may do with it
  body/             The bones, the skin, balance, and the eleven checks
  rules/            Danger words, quick commands, and who may do what
  store/            Limits shared between copies of the server
src/
  coach/            The lesson: teaching, counting, listening, interrupting
  stage/            Draws the body and the place it stands in
  field/            The moving squares
  screens/          The pages
  server/           The coach's turn, the danger check, the keys. Never sent to the browser
```

## Thanks

- The still figure is adapted from BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0 International.
- The body that moves is built from MakeHuman data, CC0.
- The letters are Anek by Ek Type, SIL Open Font License.
- Silero VAD notices when you start and stop speaking.

Every source, licence and change is in [public/ATTRIBUTION.md](public/ATTRIBUTION.md).

## Rights

© 2026 Satvik Sawhney. All rights reserved. The code is here to be read and judged, and you may run it on your own machine to try it. Please don't copy, publish or sell it. The parts made by others keep their own licences, listed above.
