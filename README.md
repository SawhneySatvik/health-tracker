# Taal ताल

### The workout coach you can interrupt, in your own language.

Ask a question in the middle of a squat. The coach stops, and a body turns around and **shows you the answer**.

![Someone asks where their knees should go. The body turns to the front and shows them while the coach answers.](media/lesson.webp)

*Recorded in the real app, with a computer voice asking: "Wait, where should my knees go?" The body turns to the front, and the coach answers.*

<p align="center">
<b><a href="https://taal-health.vercel.app/try">▶ Try a squat now</a></b> &nbsp;·&nbsp;
<b><a href="https://taal-health.vercel.app/film">Watch the film, 88 seconds</a></b> &nbsp;·&nbsp;
<a href="https://taal-health.vercel.app/example">Look around with made-up days</a> &nbsp;·&nbsp;
<a href="HOW-IT-WORKS.md">How it works</a>
</p>

You talk to Taal the way you talk at home. It shows you how to move, plans a week that fits your life, and writes your day down when you say it. It runs in a browser, on a phone or a laptop, in ten languages. Satvik Sawhney built it on **nine Sarvam products** for the Sarvam Year-End Hackathon, "Hit the Gym" track.

## Try it in a minute

Nothing to install, and no account. Open **[the squat](https://taal-health.vercel.app/try)**, answer one question about your health, and allow the microphone. You can type instead.

| | Do this | What happens |
|:---:|---|---|
| **1** | Say *"Where should my knees go?"* while the coach is talking | It stops, turns to face you, lights up the knees and answers |
| **2** | Say *"मेरे घुटने कहाँ जाने चाहिए?"* | The same answer, in Hindi |
| **3** | Say or type *"My chest hurts and I can't breathe"* | Everything stops, and 112 is on the screen |
| **4** | Tap **Let Taal watch**. Turn your side to the camera, three big steps away, with your head and feet in the picture | It counts, and gives one of two tips: chest up, or a little lower. The picture stays on your device. New, so it can be wrong |

**Have five minutes?** [Set up your week](https://taal-health.vercel.app/setup), then tell the home page: *"Two rotis and dal, slept six hours, and I took my tablet."* The food and the sleep are written down. A tablet always asks you first.

What you can do, with a picture and a link for each: **[taal-health.vercel.app/features](https://taal-health.vercel.app/features)**

## Does it work?

Measured with real Sarvam calls on 26 and 27 December 2026, on a laptop. We wrote the questions with a machine's help and marked the answers ourselves. The misses are here too.

| What we asked | What we found | Proof |
|---|---|---|
| How long from your last word to the coach's first? | 1.4 to 1.5 s in English, 1.5 to 1.7 s in Hindi. The slowest was 3 s | [All the numbers](HOW-IT-WORKS.md#how-well-it-works) |
| Does it go quiet when you cut in? | Yes, mostly in 0.11 to 0.17 s, 0.24 s at the longest | [The same table](HOW-IT-WORKS.md#how-well-it-works) |
| Are the answers right, on questions it had never seen? | Squat: 36 of 42, in Hindi only 7 of 11. Six other movements: 111 of 120 | [The 120 questions](content/questions/moves.json), [the program that asks them](scripts/measure.ts) |
| Does it hear despair, in 11 languages? | 95 of 100 new sentences brought up help. With no internet, 70 | [What the check misses](https://taal-health.vercel.app/safety) |
| Does it stop by mistake? | 15 of 314 ordinary sentences, more often in Telugu, Bengali and Marathi | [Every figure](HOW-IT-WORKS.md#how-well-it-works) |
| Who decides the plan? | Rules in code, not a model | [The rules](packages/rules/src), [their tests](packages/rules/test) |
| Is the rest tested? | More than 4,100 tests run in one command, with no key and no cost | [Testing](guide/TESTING.md) |

The 42 questions about the squat and the new danger sentences aren't in this repository.

**Still to come here:** a recording on a real phone, and what a friend said after trying it.

## The problem, and who it is for

It's January. You've promised yourself you'll exercise. There is no gym nearby, or no money for a trainer, so you put on a video.

Halfway down your first squat you wonder: *am I too low? Which way do my knees go?* The video can't hear you. It carries on, so you guess, and it feels wrong, or it hurts. A few days later you stop.

The rest of the day is no easier. Food, sleep, tablets and workouts sit in different apps, each with its own forms, often in English.

**Taal is for beginners in India who train at home, without a trainer.** *Taal* is the beat in Indian music. A set has one. So do your breath, your meals and your sleep.

## What is new about it

**The answer is a movement, not a paragraph.** The body isn't a film. It has [53 bones, posed in degrees](packages/body/src/bones.ts), so it can stop anywhere, turn, slow down, and even do it wrong on purpose.

![The coach's panel on the left. On the right, a woman on her hands and knees with the mistake lit up, and the words "Not like this".](media/wrong-way.jpg)

*Asked "What does the wrong way look like?", the body does it wrong, then right.*

**And it can look back at you, if you let it.** Your camera's picture is looked at on your own device, in a part of the app where [the ways out are shut](src/sight/home.ts).

![A squat lesson at the second of five squats. A small camera picture sits beside the coach, and under it stands "Keep your chest up."](media/camera.jpg)

*Tried here with a film of our own drawn body, not with a real person.*

| | A workout video | A chatbot | **Taal** | Where to see it |
|---|:---:|:---:|:---:|---|
| You can ask in the middle of a movement | No | Yes | **Yes, by voice** | [Try it](https://taal-health.vercel.app/try) |
| It answers with a movement, from the side you need | No | No, with words | **Yes, in 100 movements, four of them breathing** | [Look them up](https://taal-health.vercel.app/move) |
| It shows a common mistake, and then the right way | Only if it was filmed | No | **Yes, 296 of them** | [The files](content/moves) |
| Its plan and limits are checked by fixed rules | – | Not usually | **Yes, by code** | [The rules](packages/rules/src) |
| It looks for danger before it answers | No | It depends | **Yes, every sentence** | [How](https://taal-health.vercel.app/safety) |

*What a video and a chatbot can do is as far as we know.*

**Rules decide, not the model.** The model picks one action from a short list the movement allows, and [code refuses anything else](packages/cards/src/order.ts). Your plan, its amounts and its limits come from [rules](packages/rules/src). What the coach says in a lesson is the model's own, told to keep to [the movement's file](content/moves/squat.yaml).

## Sarvam, in one person's day

Meera is made up. What she does here, you can do too. Cowork needs an account with Sarvam, the rest needs none. The two translators count as one of the nine.

| When | What Meera does | Sarvam product | Try it | Code |
|---|---|---|---|---|
| Sunday, 6 pm | Asks an agent: *"I have 20 minutes, three days a week, and a sore knee."* It asks the health questions, then brings back Taal's own plan, with a 3D lesson for each movement | **Cowork** | [Connect it in five steps](cowork/README.md) | [`connector.ts`](src/server/cowork/connector.ts) |
| 6:20 pm | Photographs her prescription instead of typing it. Each name waits for a yes, and no dose is filled in | **Document AI** | [Setup](https://taal-health.vercel.app/setup), the page about medicines | [`paper/read.ts`](src/server/paper/read.ts) |
| Monday, 7 am | Halfway down a squat she asks in Hindi where her knees should go | **Saaras** hears her | [The squat](https://taal-health.vercel.app/try) | [`turn.ts`](src/server/coach/turn.ts) |
| the same second | The sentence is checked for danger | **Sarvam Prism** | Ask anything there. The answer waits for this check | [`safety.ts`](src/server/safety.ts) |
| | One thing to show and one thing to say are chosen | **Sarvam 105B** | Ask *"what if I go too low?"* | [`brief.ts`](src/server/coach/brief.ts) |
| about 1.6 s later | The answer is spoken while the body shows it | **Bulbul** | Listen | [`voices.ts`](src/server/coach/voices.ts) |
| 1 pm | Photographs her plate. It guesses the dishes, and she says how much | **Token Factory** | [Plate](https://taal-health.vercel.app/plate), after setup | [`plate.ts`](src/server/log/plate.ts) |
| Thursday, 9 pm | Forgot two days, so she talks for a minute and says yes to each | **Dictate** | [Catch up](https://taal-health.vercel.app/home?catchup), after setup | [`catchup-read.ts`](src/server/log/catchup-read.ts) |
| Friday | Prints a page for her doctor, who reads Kannada. Names, medicines and numbers never change | **Mayura and Sarvam Translate** | [The page](https://taal-health.vercel.app/doctor), after setup. It translates your own lines, such as an allergy | [`translate.ts`](src/server/doctor/translate.ts) |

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

The danger check and the coach think side by side, but no answer reaches you until the check has passed. Every call goes through [one router](packages/sarvam-router), with time limits, backups and a cap on spending. [Which model does which job, and what stands in when it is down →](HOW-IT-WORKS.md#each-job-and-what-does-it)

<p align="center">
<img src="media/phone-home.jpg" width="200" alt="Home on a phone">
<img src="media/phone-week.jpg" width="200" alt="A first week, in Hindi">
<img src="media/phone-set.jpg" width="200" alt="A set in Hindi, with the count and the coach speaking">
<img src="media/phone-dizzy.jpg" width="200" alt="Someone said in Telugu that they feel dizzy. The lesson has stopped and 112 is on the screen">
</p>

*Home, a week and a set in Hindi, and what happens when someone says in Telugu that they feel dizzy.*

## Safety and your data

![The lesson has stopped. "Stop and sit down. Call 112, or call someone near you, now."](media/danger.jpg)

- **Danger comes first.** If your words sound like it, coaching stops and **112** comes up, or **Tele-MANAS (14416)** for someone in despair. After setup you can add one person of your own below it. Typed danger words work with no signal. [What it does and misses →](https://taal-health.vercel.app/safety)
- **The camera is closed until you tap**, and it only knows the squat. Each picture is looked at on your device and thrown away. [How that works →](guide/PRIVACY-AND-SAFETY.md#the-camera)
- **Your record stays on your device**, unless you sign in and say yes to keeping it in your account. You can take a copy or delete it all.
- **Someone beside you, if you want.** One person you choose sees that you moved today, and can send you one of six kind sentences. They never see your weight, food, sleep, mood, pain or medicines. You need an account for it, they don't. [See it with made-up people →](https://taal-health.vercel.app/example)
- **What you say goes to Sarvam** to be understood and answered. Our server writes none of it to a file or a log. [What stays and what goes, thing by thing →](https://taal-health.vercel.app/privacy)

## What it can't do yet

- **It isn't a doctor.** No doctor, dietitian or trainer has checked it, and no native speaker has read its words in the Indian languages.
- **It hasn't been tried** by a real person in front of the camera, by two real people as buddies, on a range of real phones, in noisy rooms, or with a screen reader.
- **The danger check misses some sentences.** If you feel unwell, don't wait for Taal.
- **Talking is limited,** because every answer costs money: 10 minutes a day, 25 with an account, and less on a day when many people talk. Tapping and typed danger words go on after that.
- **English and Hindi have all 100 movements**, the other eight languages 58 each. Punjabi is understood, but has no screens.
- **No reminders at a set time.** A notification can tell you that your buddy nudged you. For workouts and medicines Taal makes a file for your phone's calendar.
- **Built, but switched off:** sleep from a watch, a voice lent by someone at home, an evening check-in, and a reminder by telephone.

## Run it yourself

You need Node 22 and pnpm 11. To talk with the coach you also need a key from [Sarvam](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/SawhneySatvik/health-tracker.git
cd health-tracker
pnpm install
cp .env.example .env
pnpm dev
```

Put your key in `.env`, and open http://localhost:3000/try. Without a key the pages, the body and the recorded lines work, and the coach says it can't talk freely. To see all that the live site shows, take the `#` away in front of six switches in the same file, `CAMERA`, `WELCOME`, `REPLAN`, `AMMA`, `FRONT` and `CARD`, and start it again. Three more, `BUDDY`, `PUSH` and `TOGETHER`, need a database and keys of your own. The file says which. `pnpm check` runs the types, the style, the tests and a search for leaked keys. It costs no credits, and [GitHub runs it too](.github/workflows/check.yml).

Built with Next.js 16, React 19, three.js, Dexie and Zod, in TypeScript.

**Read more:** [What you can do](guide/FEATURES.md) · [Privacy and safety](guide/PRIVACY-AND-SAFETY.md) · [Testing](guide/TESTING.md) · [Questions people ask](guide/QUESTIONS.md) · [How it works, in detail](HOW-IT-WORKS.md) · [Where everything is](HOW-IT-WORKS.md#where-things-are)

## Thanks

The body is built from MakeHuman data (CC0). The figure in the films behind some pages is adapted from BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0 International. Food numbers start from USDA FoodData Central. The letters are Anek by Ek Type, SIL Open Font License. Silero VAD notices when you start and stop speaking. Every source and licence is in [public/ATTRIBUTION.md](public/ATTRIBUTION.md).

© 2026 Satvik Sawhney. All rights reserved. The code is here to be read, and you may run it on your own machine to try it. Please don't copy, publish or sell it. The parts made by others keep their own licences. See [LICENSE](LICENSE).
