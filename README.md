# Taal ताल

### The workout coach you can interrupt, in your own language.

Ask a question in the middle of a squat. The coach stops, and a body turns around and **shows you the answer**.

![Someone asks where their knees should go. The body turns to the front and shows them while the coach answers.](media/lesson.webp)

*Recorded in the real app. The question is "Wait, where should my knees go?" The body turns to the front, and the coach answers.*

<p align="center">
<b><a href="https://taal-health.vercel.app/try">▶ Try a squat now</a></b> &nbsp;·&nbsp;
<b><a href="https://taal-health.vercel.app/film">Watch the film, 88 seconds</a></b> &nbsp;·&nbsp;
<a href="https://taal-health.vercel.app/example">Look around with made-up days</a> &nbsp;·&nbsp;
<a href="HOW-IT-WORKS.md">How it works</a>
</p>

You talk to Taal the way you talk at home. It shows you how to move, plans a week that fits your life, and writes your day down when you say it. It runs in a browser, on a phone or a laptop, in **ten languages**, with nothing to install. Satvik Sawhney built it on **nine Sarvam products** for the Sarvam Year-End Hackathon, "Hit the Gym" track.

**On this page:** [Five answers](#taal-in-five-answers) · [Try it](#try-it-in-a-minute) · [Everything it does](#everything-taal-does) · [How it uses Sarvam](#how-taal-uses-sarvam) · [One person's day](#sarvam-in-one-persons-day) · [The numbers](#the-numbers) · [Safety and your data](#safety-and-your-data) · [Run it yourself](#run-it-yourself)

## Taal in five answers

### 1. What problem does it solve, and for whom?

It's January. You've promised yourself you'll exercise. There is no gym nearby, or no money for a trainer, so you put on a video. Halfway down your first squat you wonder: *am I too low? Which way do my knees go?* The video can't hear you. It carries on, you guess, it feels wrong, and a few days later you stop.

The rest of the day is no easier. Food, sleep, tablets and workouts sit in different apps, each with its own forms, often in English.

**Taal is for beginners in India who train at home, without a trainer.** It answers in the moment you're stuck, in the language you think in, and it keeps the whole day in one place. *Taal* is the beat in Indian music. A set has one. So do your breath, your meals and your sleep.

### 2. Does it work?

Yes, and you can check it in a minute: **[taal-health.vercel.app/try](https://taal-health.vercel.app/try)**. The coach begins to answer about **a second and a half** after your last word, and goes quiet in **under a quarter of a second** when you cut in. Of 162 questions it had never seen, it answered **147 right**. More than **4,100 tests** run in one command. [The numbers →](#the-numbers)

### 3. How much of it is Sarvam?

All of the listening, checking, thinking and speaking. **Nine products** each do a job the app needs: Saaras hears you, Sarvam Prism checks for danger, Sarvam 105B decides what to show and say, and Bulbul says it, all within one answer. Document AI reads a prescription, Dictate catches up on missed days, Mayura and Sarvam Translate write for your doctor, Token Factory sees your plate, and Cowork plans your week from a chat. [Product by product →](#how-taal-uses-sarvam)

### 4. What is new about it?

**The answer is a movement, not a paragraph.** The body isn't a film. It has [53 bones, posed in degrees](packages/body/src/bones.ts), so it can stop anywhere, turn to the side you need, slow down, light up a knee, and even do it wrong on purpose. And with your yes, it looks back: it counts your squats through the camera, on your own device. [How it compares →](#what-you-get-that-a-video-or-a-chatbot-cant-give-you)

### 5. How finished is it?

It is live, and it is a whole app, not a demo of one screen: setup, workouts, meals, sleep, medicines, a doctor's page, a buddy, notifications and accounts. Every page is drawn by day and by night, for phones and laptops, in ten languages. It works with a keyboard, with large letters and with less movement. A saved workout runs with no signal, and a weak phone gets a lighter picture.

## Try it in a minute

Nothing to install, and no account. Open **[the squat](https://taal-health.vercel.app/try)**, answer one question about your health, and allow the microphone. You can type instead.

| | Do this | What happens |
|:---:|---|---|
| **1** | Say *"Where should my knees go?"* while the coach is talking | It stops, turns to face you, lights up the knees and answers |
| **2** | Say *"मेरे घुटने कहाँ जाने चाहिए?"* | The same answer, in Hindi |
| **3** | Ask *"What does the wrong way look like?"* | The body does it wrong, then right |
| **4** | Say or type *"My chest hurts and I can't breathe"* | Everything stops, and 112 is on the screen |
| **5** | Tap **Let Taal watch**. Turn your side to the camera, three big steps away, head and feet in the picture | It counts, and gives one tip at a time: chest up, or a little lower. The picture stays on your device |

**Have five minutes?** [Set up your week](https://taal-health.vercel.app/setup), then tell the home page: *"Two rotis and dal, slept six hours, and I took my tablet."* The food and the sleep are written down, and the tablet asks for your yes.

<p align="center">
<img src="media/phone-home.jpg" width="200" alt="Home on a phone">
<img src="media/phone-week.jpg" width="200" alt="A first week, in Hindi">
<img src="media/phone-set.jpg" width="200" alt="A set in Hindi, with the count and the coach speaking">
<img src="media/phone-dizzy.jpg" width="200" alt="Someone said in Telugu that they feel dizzy. The lesson has stopped and 112 is on the screen">
</p>

*Home, a week and a set in Hindi, and what happens when someone says in Telugu that they feel dizzy.*

## Everything Taal does

### Move

![Seven movements, each shown by the body: squat, lunge, bridge, push-up, shoulder press, warrior two and tree.](media/moves.webp)

*These seven lessons are open to everyone, right away. The rest open after a short setup.*

- **A coach you can interrupt.** Cut in at any moment, by voice or by typing. It stops, shows the answer on the body, and goes on where you were. [Try it](https://taal-health.vercel.app/try)
- **100 movements,** four of them breathing: strength, yoga, mobility and heart, at home or in a gym. Turn each one with your finger. [All movements](https://taal-health.vercel.app/move)
- **296 mistakes, drawn.** Ask what the wrong way looks like, and the body does it wrong, then right.
- **Five ways to explain the same thing.** Say *"I don't get it"*, and it tries another: what to do, what to aim for around you, what happens inside, what to feel, or a picture to hold in your head.
- **Quick words that need no thinking.** *"Slower"*, *"again"*, *"from the side"*, *"how many left"* and *"stop"* are obeyed at once.
- **It learns to be quiet.** It says less as you get to know a movement. You can also choose every step, only what matters, or only the count.
- **It can watch you squat.** It tells you how to stand, counts, and gives one tip at a time, all on your own device.

<p align="center">
<img src="media/wrong-way.jpg" width="49%" alt="The coach on the left. On the right, a woman on her hands and knees with the mistake lit up, and the words: Not like this.">
<img src="media/camera.jpg" width="49%" alt="A squat lesson at the second of five squats. A small camera picture sits beside the coach, and under it stands: Keep your chest up.">
</p>

*Left: asked "What does the wrong way look like?", the body shows it lit up, before it shows the right way. Right: "Let Taal watch" at the second of five squats, with our own drawn figure in front of the camera.*

### A week that fits you

<p align="center">
<img src="media/week.jpg" width="49%" alt="A week of workouts. Saturday is open, with buttons to swap a movement, do fewer sets, move it to another day or take it out.">
<img src="media/pain.jpg" width="49%" alt="The body with both knees lit up, and the question: How bad is it?">
</p>

- **Setup by talking or tapping.** Nine short pages about your days, your minutes, your room and your health. The tenth shows your week.
- **Every part says why it is there:** *"New to you, so few and slow."* *"The last two went well, so there is a little more."* *"Rest is where muscles grow."*
- **It changes with you.** A short night makes the day lighter. A hard set takes one away, and two good ones add a little.
- **Change anything:** swap, fewer sets, another day, take out, or add. If something doesn't suit you, it says why.
- **Tap where it hurts** on the body, and today's plan goes easy on it. [Pain](https://taal-health.vercel.app/pain)
- **Come back without guilt.** After some days away, home offers three easy minutes. Rest counts as a beat, and a missed day takes nothing away.

### Food you know

<p align="center">
<img src="media/meals.jpg" width="49%" alt="A week of Indian meals, each with: I ate this, and: Swap.">
<img src="media/plate.jpg" width="49%" alt="What is on the plate? Take a photo from above.">
</p>

- **A week of meals from 245 Indian dishes,** for the way you eat and without what you're allergic to. Swap any meal. [Meals](https://taal-health.vercel.app/meals)
- **Take a photo of your plate.** Taal guesses the dishes, and you say how much. [Plate](https://taal-health.vercel.app/plate)
- **Or just say it.** *"Do roti, dal, aur raat 6 ghante soya"* becomes your food and your sleep. What Taal guessed is marked as a guess.

### Mind and sleep

<p align="center"><img src="media/calm.jpg" width="70%" alt="The calm page: Wind down. Eight quiet minutes before you sleep."></p>

- **Wind down** with eight quiet minutes: a few words, slow breaths, then a dark screen. [Calm](https://taal-health.vercel.app/calm)
- **A place to talk** on heavy days. Only *low*, *okay* or *good* is kept, and never what you said.

### Health

- **Photograph a prescription.** The names of your medicines are filled in, and each waits for your yes. The dose is yours to enter.
- **Plans that know your medicines.** If one can lower your sugar, your workout comes after food.
- **Say a reading,** such as blood pressure, sugar or weight, and see four weeks of it in small squares.
- **Reminders in your phone's own calendar,** which ring even when Taal is closed and never show a medicine's name.
- **A page for your doctor,** in one of 11 languages, ready to print. Names, medicines and numbers never change. [Doctor](https://taal-health.vercel.app/doctor)
- **Catch up on days you missed.** Talk for a minute, name the days, and say yes to each. [Catch up](https://taal-health.vercel.app/home?catchup)

### Together

- **A buddy.** One person you choose sees that you moved today, and what else you tick. They need no account and no app, only a link. [Buddy](https://taal-health.vercel.app/buddy)
- **Nudges.** Six kind sentences to choose from, three a day, and each arrives in your friend's own language.
- **Move together.** The same three gentle minutes, at the same time, wherever you both are.
- **Notifications,** for a nudge or after three quiet days, only if you allow them, and never at night.
- **Your week in one picture,** made on your device, with nothing about your health in it. [Card](https://taal-health.vercel.app/card)
- **One person of your own to call,** right below 112.

### In your language, on your terms

- **Ten languages:** English, हिन्दी, বাংলা, தமிழ், తెలుగు, मराठी, ગુજરાતી, ಕನ್ನಡ, മലയാളം and ଓଡ଼ିଆ. You can mix them in one sentence. All 100 movements are in English and Hindi, and 58 in each of the others.
- **No account needed.** With one, the same days are on your phone and your laptop.
- **No signal? It goes on.** Once Taal has been open for a minute, a saved workout runs, and what you type is kept and read later.
- **From another app:** plan your week in Sarvam Cowork, and every movement opens as a 3D lesson. [Connect it in five steps](cowork/README.md)

Most of these with a picture, each with a link: **[taal-health.vercel.app/features](https://taal-health.vercel.app/features)**

### What you get that a video or a chatbot can't give you

| | A workout video | A chatbot | **Taal** | Where to see it |
|---|:---:|:---:|:---:|---|
| You can ask in the middle of a movement | No | Yes | **Yes, by voice** | [Try it](https://taal-health.vercel.app/try) |
| It answers with a movement, from the side you need | No | No, with words | **Yes, in 100 movements** | [Look them up](https://taal-health.vercel.app/move) |
| It shows a common mistake, and then the right way | Only if it was filmed | No | **Yes, 296 of them** | [The files](content/moves) |
| Its plan and limits are checked by fixed rules | – | Not usually | **Yes, by code** | [The rules](packages/rules/src) |
| It looks for danger before it answers | No | It depends | **Yes, every sentence** | [How](https://taal-health.vercel.app/safety) |

*What a video and a chatbot can do is as far as we know.*

## How Taal uses Sarvam

Nine Sarvam products, each doing a job that the app needs. The two translators count as one.

| Product | Its job in Taal | What you notice | Code |
|---|---|---|---|
| **Saaras** | Turns your voice into words in 11 languages, also mixed. It is told which movement or medicines to listen for | You talk in the middle of a squat, with your hands busy | [`turn.ts`](src/server/coach/turn.ts) |
| **Sarvam Prism** | Looks at what you say for danger, before the coach may answer | *"My chest hurts"* stops everything, and 112 comes up | [`safety.ts`](src/server/safety.ts) |
| **Sarvam 105B** | Picks one thing for the body to show and one thing to say. It also turns your spoken day into lines, and suggests changes to your plan as four specialists | Ask *"which knee?"*, and it knows which moment you mean | [`brief.ts`](src/server/coach/brief.ts), [`read.ts`](src/server/log/read.ts), [`council.ts`](src/server/plan/council.ts) |
| **Bulbul** | Speaks the answer while it is still being made, with a voice for each language. It also recorded the counting and the teaching lines | The coach begins before the whole sentence is ready | [`voices.ts`](src/server/coach/voices.ts) |
| **Document AI** | Reads a photo of a prescription or a diet chart | Names filled in, each waiting for your yes | [`paper/read.ts`](src/server/paper/read.ts) |
| **Dictate** | Listens to up to two minutes about the last seven days | One relaxed minute instead of days of forms | [`catchup-read.ts`](src/server/log/catchup-read.ts) |
| **Sarvam Translate and Mayura** | Put your own lines, such as an allergy, into your doctor's language. Prism then checks that each still means the same | A page your doctor can read | [`translate.ts`](src/server/doctor/translate.ts) |
| **Token Factory** | Sees the dishes in a photo of your plate, and stands in when another model is slow or down | You say how much, instead of typing a meal | [`plate.ts`](src/server/log/plate.ts) |
| **Cowork** | An agent asks your days, minutes and health questions, and gets back Taal's own plan | You plan from a chat, and every movement opens as a 3D lesson | [`connector.ts`](src/server/cowork/connector.ts) |

**Four of them work together in every answer:**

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

- **Safe and still quick.** The danger check and the coach think side by side to save time, but no answer reaches you until the check has passed.
- **The model directs, and code decides.** Sarvam 105B picks an action from a short list the movement allows, and [code refuses anything else](packages/cards/src/order.ts). Your plan, its amounts and its limits come from [rules](packages/rules/src).
- **One door for every call.** [One router](packages/sarvam-router) holds the time limits, the backups and a cap on spending. Moving a job to a new model is a change in one line, and your key never reaches the browser.
- **It costs little.** One thing said, checked and answered aloud is about 0.13 credits. The counting is recorded once, so it costs nothing.

Two more are built into the code and open next: **Content Studio**, so that someone at home can lend their voice to cheer you on, and **Voice Agents**, for an evening check-in of four short questions. [Which model does which job, and what stands in for it →](HOW-IT-WORKS.md#each-job-and-what-does-it)

## Sarvam, in one person's day

Meera is made up. What she does here, you can do too.

| When | What Meera does | Sarvam product | Try it yourself |
|---|---|---|---|
| Sunday, 6 pm | Asks an agent: *"I have 20 minutes, three days a week, and a sore knee."* It asks the health questions, then brings back Taal's own plan, with a 3D lesson for each movement | **Cowork** | [Connect it in five steps](cowork/README.md), with your Sarvam account |
| 6:20 pm | Photographs her prescription instead of typing it. Each name waits for a yes | **Document AI** | [Setup](https://taal-health.vercel.app/setup), the page about medicines |
| Monday, 7 am | Halfway down a squat she asks in Hindi where her knees should go | **Saaras** hears her | [The squat](https://taal-health.vercel.app/try) |
| the same second | The sentence is checked for danger | **Sarvam Prism** | Ask anything there. The answer waits for this check |
| | One thing to show and one thing to say are chosen | **Sarvam 105B** | Ask *"what if I go too low?"* |
| about 1.6 s later | The answer is spoken while the body shows it | **Bulbul** | Listen |
| 1 pm | Photographs her plate. It guesses the dishes, and she says how much | **Token Factory** | [Plate](https://taal-health.vercel.app/plate), after setup |
| Thursday, 9 pm | Forgot two days, so she talks for a minute and says yes to each | **Dictate** | [Catch up](https://taal-health.vercel.app/home?catchup), after setup |
| Friday | Prints a page for her doctor, who reads Kannada. Names, medicines and numbers never change | **Mayura and Sarvam Translate** | [The page](https://taal-health.vercel.app/doctor), after setup |

## The numbers

Measured with real Sarvam calls on 26 and 27 December 2026, on a laptop. We wrote the questions with a machine's help and marked the answers ourselves.

| What we asked | What we found | Proof |
|---|---|---|
| How long from your last word to the coach's first? | **1.4 to 1.5 s** in English, **1.5 to 1.7 s** in Hindi | [All the numbers](HOW-IT-WORKS.md#how-well-it-works) |
| Does it go quiet when you cut in? | Yes, mostly in **0.11 to 0.17 s**, 0.24 s at the longest | [The same table](HOW-IT-WORKS.md#how-well-it-works) |
| Are the answers right, on questions it had never seen? | **147 of 162:** 36 of 42 about the squat, 111 of 120 about six other movements | [The 120 questions](content/questions/moves.json), [the program that asks them](scripts/measure.ts) |
| Does it hear despair, in 11 languages? | **95 of 100** new sentences brought up help. With no internet, 70 | [How the check works](https://taal-health.vercel.app/safety) |
| Does it let ordinary sentences through? | **299 of 314** went straight on | [Every figure](HOW-IT-WORKS.md#how-well-it-works) |
| Are the movements sound? | Eleven checks on five body shapes, from sliding feet to balance. **96 of 100** passed them all | [The body](HOW-IT-WORKS.md#the-body) |
| Is the rest tested? | More than **4,100 tests** in one command, with no key and no cost | [Testing](guide/TESTING.md) |

## Safety and your data

![The lesson has stopped. "Stop and sit down. Call 112, or call someone near you, now."](media/danger.jpg)

- **Danger comes first.** If your words sound like it, coaching stops and **112** comes up, or **Tele-MANAS (14416)** for someone in despair. Typed danger words work with no signal. [How it works →](https://taal-health.vercel.app/safety)
- **Your health shapes the plan.** Six questions come before any plan, and fixed rules turn the answers into gentler movements, or into "please see a doctor first".
- **The camera is closed until you tap.** Each picture is looked at [on your device](src/sight/home.ts) and thrown away. [How that works →](guide/PRIVACY-AND-SAFETY.md#the-camera)
- **Your record stays on your device,** unless you sign in and say yes to keeping it in your account. Take a copy or delete it all, whenever you like.
- **Your buddy sees only what you tick.** Never your weight, food, sleep, mood, pain or medicines.
- **What you say goes to Sarvam** to be understood and answered. Our server writes none of it to a file or a log. [What stays and what goes, thing by thing →](https://taal-health.vercel.app/privacy)

Taal is a coach, not a doctor, and it is for adults. If you feel unwell, don't wait for an app: call 112.

## Run it yourself

You need Node 22 and pnpm 11. To talk with the coach you also need a key from [Sarvam](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/SawhneySatvik/health-tracker.git
cd health-tracker
pnpm install
cp .env.example .env
pnpm dev
```

Put your key in `.env`, and open http://localhost:3000/try. Without a key the pages, the body and the recorded lines still work.

| To see | Do this |
|---|---|
| Everything one person can use on the live site | In `.env`, take the `#` away in front of `CAMERA`, `WELCOME`, `REPLAN`, `AMMA`, `FRONT` and `CARD`, and start it again |
| The buddy, notifications and moving together | Add a database and keys of your own, then `BUDDY`, `PUSH` and `TOGETHER`. The file says which keys |
| That it all holds | `pnpm check` runs the types, the style, the tests and a search for leaked keys. It costs no credits, and [GitHub runs it too](.github/workflows/check.yml) |

Built with Next.js 16, React 19, three.js, Dexie and Zod, in TypeScript.

**Read more:** [What you can do](guide/FEATURES.md) · [Privacy and safety](guide/PRIVACY-AND-SAFETY.md) · [Testing](guide/TESTING.md) · [Questions people ask](guide/QUESTIONS.md) · [How it works, in detail](HOW-IT-WORKS.md) · [Where everything is](HOW-IT-WORKS.md#where-things-are)

## Thanks

The body is built from MakeHuman data (CC0). The figure in the films behind some pages is adapted from BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0 International. Food numbers start from USDA FoodData Central. The letters are Anek by Ek Type, SIL Open Font License. Silero VAD notices when you start and stop speaking. Every source and licence is in [public/ATTRIBUTION.md](public/ATTRIBUTION.md).

© 2026 Satvik Sawhney. All rights reserved. The code is here to be read, and you may run it on your own machine to try it. Please don't copy, publish or sell it. The parts made by others keep their own licences. See [LICENSE](LICENSE).
