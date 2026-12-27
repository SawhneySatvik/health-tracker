# Taal ताल

### The workout coach you can interrupt, in your own language.

Ask a question in the middle of a squat. The coach stops, and a body turns around and **shows you the answer**.

![Someone asks where their knees should go. The body turns to the front and shows them while the coach answers.](media/lesson.webp)

*Recorded in the real app, with a computer voice asking: "Wait, where should my knees go?" The body turns to the front, and the coach answers.*

<p align="center">
<b><a href="https://taal-health.vercel.app/try">▶ Try a squat now</a></b> &nbsp;·&nbsp;
<b><a href="https://taal-health.vercel.app/film">Watch the film, 88 seconds</a></b> &nbsp;·&nbsp;
<a href="https://taal-health.vercel.app">Open the whole app</a> &nbsp;·&nbsp;
<a href="HOW-IT-WORKS.md">How it works</a>
</p>

| **100** | **10** | **about 1.5 s** | **0.2 s or less** |
|:---:|:---:|:---:|:---:|
| movements the body can teach, stop in and turn around | languages the coach hears and answers in | from your last word to the coach's first | and the coach is quiet when you cut in |

Built on **nine Sarvam products** by Satvik Sawhney, for the Sarvam Year-End Hackathon, "Hit the Gym" track.

## Try it in a minute

Nothing to install, and no account. Open **[the squat](https://taal-health.vercel.app/try)**, press "None of these", and allow the microphone. You can type instead.

| | Say this | What happens |
|:---:|---|---|
| **1** | *"Where should my knees go?"* while the coach is talking | It stops, turns to face you, lights up the knees and answers |
| **2** | *"मेरे घुटने कहाँ जाने चाहिए?"* | The same answer, in Hindi |
| **3** | *"My chest hurts and I can't breathe"* | Everything stops, and 112 is on the screen |

**Have five minutes?** [Set up your week](https://taal-health.vercel.app/setup), then tell the home page: *"Two rotis and dal, slept six hours, and I took my tablet."* The food and the sleep are written down. The tablet asks you first.

## The problem

It's January. You've promised yourself you'll exercise. There is no gym nearby, or no money for a trainer, so you put on a video.

Halfway down your first squat you wonder: *am I too low? Which way do my knees go?* The video can't hear you. It carries on, so you guess, and it feels wrong, or it hurts. A few days later you stop.

The rest of the day is no easier. Food, sleep, tablets and workouts sit in different apps, each with its own forms, often in English.

**Taal is for beginners in India who train at home, without a trainer.** You talk to it the way you talk at home. It shows you how to move, plans a week that fits your life, and writes your day down when you say it.

*Taal* is the beat in Indian music. A set has one. So do your breath, your meals and your sleep.

## What makes it different

| | A workout video | A chatbot | **Taal** |
|---|:---:|:---:|:---:|
| You can ask in the middle of a movement | No | Yes | **Yes, by voice** |
| It answers with a movement, from the side you need | No | No, with words | **Yes** |
| It shows your mistake next to the right way | Only if it was filmed | No | **Yes, 296 of them** |
| Its plan and limits are checked by fixed rules | – | Not usually | **Yes, by code** |
| It looks for danger before it answers | No | It depends | **Yes, every sentence** |

**The answer is a movement, not a paragraph.** The body isn't a film. It has 53 bones, posed in degrees, so it can stop anywhere, turn, slow down, and even do it wrong on purpose.

![The coach's panel on the left. On the right, a woman on her hands and knees with the mistake lit up, and the words "Not like this".](media/wrong-way.jpg)

*Asked "What does the wrong way look like?", the body does it wrong, then right.*

## From your first word to a finished workout

**1. Tell it about yourself.** Ten short questions, by talking or tapping. Eight health questions come before any plan.

**2. Get a week that fits.** Rules in code build it around your days, your minutes, your equipment, your health and your medicine times. Every part says why it's there. Move, swap or skip anything.

![A week of workouts. Saturday is open, with buttons to swap a movement, do fewer sets, move it to another day or take it out.](media/week.jpg)

**3. Do the workout, and interrupt it.** The coach shows, counts and answers. "Slower", "stop", "show me from the side" and "I don't get it" work at any moment. Each set is written down as you finish it.

**4. Say how the day went.** One sentence becomes your food, sleep and medicines. What Taal guessed is marked as a guess, and a medicine always waits for your yes.

<p align="center">
<img src="media/phone-home.jpg" width="200" alt="Home on a phone">
<img src="media/phone-week.jpg" width="200" alt="A first week, in Hindi">
<img src="media/phone-set.jpg" width="200" alt="A set in Hindi, with the count and the coach speaking">
<img src="media/phone-dizzy.jpg" width="200" alt="Someone said in Telugu that they feel dizzy. The lesson has stopped and 112 is on the screen">
</p>

*Home, a week and a set in Hindi, and what happens when someone says in Telugu that they feel dizzy. The people in these pictures are made up.*

**And when the day isn't about exercise:**

| Meals for the week | Pain | Winding down |
|---|---|---|
| ![A week of Indian meals, each with "I ate this" and "Swap"](media/meals.jpg) | ![A knee is chosen on the body, and lit up](media/pain.jpg) | ![Eight quiet minutes before sleep, beside a lake at night](media/calm.jpg) |
| 245 Indian dishes, your food type, your allergies kept out | Tap where it hurts. Today's plan goes easy on it | A few words, slow breaths, then a dark screen |

- **A photo of a prescription** fills in the names of your medicines. Each one waits for your yes, and Taal never fills in a dose.
- **A page for your doctor**, in the language your doctor reads. Names, medicines and numbers never change.
- **Days you missed**, told in one minute of talking.

## Sarvam is what makes it work

Taal is voice first, and **nine Sarvam products are at work in it**. Take one out, and a part of it stops working.

```mermaid
flowchart LR
  you([You speak]) --> saaras["<b>Saaras</b><br/>your words"]
  saaras --> prism["<b>Sarvam Prism</b><br/>is this danger?"]
  saaras --> llm["<b>Sarvam 105B</b><br/>one thing to show,<br/>one thing to say"]
  prism --> gate{{"Safe?"}}
  llm --> gate
  gate -- no --> stop["Everything stops.<br/>112 comes up"]
  gate -- yes --> body["The body shows it"]
  gate -- yes --> bulbul["<b>Bulbul</b><br/>says it aloud"]
```

All of this happens in about a second and a half. The danger check and the coach think side by side, but no answer reaches you until the check has passed.

| Product | What it does in Taal | Without it | Code |
|---|---|---|---|
| **Saaras** | Hears you, in 11 languages, in the middle of a set | You'd have to stop and type | [`turn.ts`](src/server/coach/turn.ts) |
| **Sarvam Prism** | Checks every sentence for danger, and every translation for its meaning | No coach speaks, unless the backup answers | [`safety.ts`](src/server/safety.ts) |
| **Sarvam 105B** | Directs the body and answers. Sorts your day. Gives four specialists' views on your plan | No conversation, only fixed lessons | [`brief.ts`](src/server/coach/brief.ts), [`read.ts`](src/server/log/read.ts), [`council.ts`](src/server/plan/council.ts) |
| **Bulbul** | Speaks, with a voice for each language. It also recorded the counting | A silent coach | [`voices.ts`](src/server/coach/voices.ts) |
| **Document AI** | Reads a prescription or a diet chart | You'd type every medicine | [`paper/read.ts`](src/server/paper/read.ts) |
| **Mayura and Sarvam Translate** | Put your own lines into your doctor's language | Your doctor reads only what you wrote | [`translate.ts`](src/server/doctor/translate.ts) |
| **Dictate** | Turns a minute of talking into the days you missed | Days of forms | [`catchup-read.ts`](src/server/log/catchup-read.ts) |
| **Token Factory** | Sees the dishes on your plate, and stands in when another model is down | You'd type the meal, and lessons would stop more often | [`plate.ts`](src/server/log/plate.ts) |
| **Cowork** | An agent plans your week with Taal's own rules, and links a 3D lesson for every movement | You'd have to open Taal to plan | [`connector.ts`](src/server/cowork/connector.ts) |

**Plan your week from Cowork.** Tell the agent "I have 20 minutes, three days a week, and a sore knee". It asks the health questions, then brings back Taal's plan. [Connect it in five steps →](cowork/README.md)

**Two more are built, and open next.** With **Content Studio**, someone at home lends their voice to cheer you on. With **Voice Agents**, an evening check-in asks you four short questions. The code and tests for both are here.

**The model never has the last word.** It picks one action from a short list the movement allows, and code refuses anything else. A dose, a number or a limit is always checked by code. Every call goes through [one router](packages/sarvam-router), with time limits, backups and a cap on spending.

**[How it works, in detail →](HOW-IT-WORKS.md)**

## What works today

| | |
|---|---|
| **Open to everyone** | The coach you can talk to, and all 100 movements in English and Hindi. 58 of them also in Bengali, Telugu, Marathi, Tamil, Gujarati, Kannada, Odia and Malayalam. The coach understands Punjabi too, but it has no screens yet and may answer in English. The week, meals, pain, winding down, papers and the doctor's page |
| **Open, with a limit** | Talking: 10 minutes a day for each visitor, because every answer costs money. Tapping and danger words go on after that |
| **For our first testers** | Accounts, with an email address and a password |
| **In Sarvam Cowork** | A Sunday planner that brings back your week, with a 3D lesson for every movement |
| **Next** | Trials on real phones, in noisy rooms, and with people who use a screen reader |

Measured with real Sarvam calls on 26 and 27 December, on a laptop:

| | Result |
|---|---|
| From your last word to the coach's first | 1.4 to 1.5 s in English, 1.5 to 1.7 s in Hindi |
| Right answers to squat questions it had never seen | 86% |
| Right answers about six other movements, also never seen | 93% (111 of 120) |
| New sentences about self-harm, in 11 languages, that bring up help | 95 of 100 |
| Ordinary sentences stopped by mistake | 15 of 314 |

We publish the misses too. [All the numbers →](HOW-IT-WORKS.md#how-well-it-works)

## Safety and your data

![The lesson has stopped. "Stop and sit down. Call 112, or call someone near you, now."](media/danger.jpg)

- **Danger comes first.** If your words sound like it, coaching stops and **112** comes up, or **Tele-MANAS (14416)** for someone in despair. The fixed words work with no signal. The check still misses some.
- **Taal can't see you**, and says so in its first sentence.
- **It isn't a doctor.** It never diagnoses and never fills in a dose. No doctor, dietitian or trainer has checked it yet, and no native speaker has checked its words in the Indian languages.
- **Your record stays on your device**, unless you sign in and choose to keep it in your account. You can take a copy or delete it all.
- **Our server keeps none of what you say.** It goes to Sarvam to be understood and answered. Sarvam may keep a photo of a paper for some weeks, and the app tells you before you send it.

## Run it yourself

You need Node 22, pnpm 11 and a key from [Sarvam](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/SawhneySatvik/health-tracker.git
cd health-tracker
pnpm install
cp .env.example .env
pnpm dev
```

Put your key in `.env`, and open http://localhost:3000/try. Without a key everything still opens, and made-up answers are marked as samples. `pnpm check` runs the types, the style, about 3,200 tests and a search for leaked keys. It costs no credits.

Built with Next.js 16, React 19, three.js, Dexie and Zod, in TypeScript. [Where everything is →](HOW-IT-WORKS.md#where-things-are)

## Thanks

The body is built from MakeHuman data (CC0). The figure in the filmed places is adapted from BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0 International. Food numbers start from USDA FoodData Central. The letters are Anek by Ek Type, SIL Open Font License. Silero VAD notices when you start and stop speaking. Every source and licence is in [public/ATTRIBUTION.md](public/ATTRIBUTION.md).

© 2026 Satvik Sawhney. All rights reserved. The code is here to be read and judged, and you may run it on your own machine to try it. Please don't copy, publish or sell it. The parts made by others keep their own licences.
