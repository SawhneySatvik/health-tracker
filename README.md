# Taal ताल

### Be in sync with your body.

A health coach you talk to, in your own language. It sees you move, shows you how, and plans around your day.

Ask a question in the middle of a squat. The coach pauses, and a 3D body turns around and **shows you the answer**.

![Someone asks where their knees should go. The body turns to the front and shows them while the coach answers.](media/lesson.webp)

*Recorded in the real app. The question is "Wait, where should my knees go?" The body turns to the front, and the coach answers.*

<p align="center">
<b><a href="https://taal-health.vercel.app/demo">▶ Try the demo, 2 minutes</a></b> &nbsp;·&nbsp;
<b><a href="https://taal-health.vercel.app/try">Try a squat</a></b> &nbsp;·&nbsp;
<b><a href="https://taal-health.vercel.app/film">Watch the film, under 3 minutes</a></b> &nbsp;·&nbsp;
<b><a href="https://taal-health.vercel.app/example">Look around with made-up days</a></b>
</p>

<p align="center"><sub>The people in the film were made with AI video (Google Veo), the voices with Sarvam's Bulbul. App screens marked "Real recording" come from the real app.</sub></p>

<p align="center">
<a href="https://github.com/SawhneySatvik/health-tracker/actions/workflows/check.yml"><img src="https://github.com/SawhneySatvik/health-tracker/actions/workflows/check.yml/badge.svg?branch=main" alt="GitHub's check of the main branch"></a>
<a href="https://taal-health.vercel.app"><img src="https://img.shields.io/badge/live-taal--health.vercel.app-a8512a" alt="Live at taal-health.vercel.app"></a>
<a href="cowork/README.md"><img src="https://img.shields.io/badge/Sarvam%20Cowork-connector%20ready-14181b" alt="A connector for Sarvam Cowork is ready"></a>
<a href="doc/README.md"><img src="https://img.shields.io/badge/docs-in%20doc%2F-5a6570" alt="The documentation is in the doc folder"></a>
</p>

| In short | |
|---|---|
| **What it is** | A voice health coach with a 3D body. It teaches movements, plans your week, and writes your day down when you say it |
| **Who it's for** | Beginners in India, 18 and over, who train at home, on their own, in the language they think in |
| **Where it runs** | In a browser, on a phone or a laptop. It speaks **ten languages** and understands **eleven**, with Punjabi |
| **What it costs** | Free. An account is your choice |
| **What it's built on** | **Eleven Sarvam products**: nine are open to every visitor today, one opens once you sign in, and one is built and opens next |
| **What to try first** | [The demo](https://taal-health.vercel.app/demo): seven stops with made-up days, no microphone needed. Then [the squat](https://taal-health.vercel.app/try): interrupt it with a question |

Satvik Sawhney built Taal for the Sarvam Year-End Hackathon, "Hit the Gym" track.

**On this page:** [This year I'll hit the gym](#this-year-ill-hit-the-gym) · [Six promises](#one-resolution-six-promises) · [Two-minute tour](#a-two-minute-tour) · [What is new](#what-is-new-the-answer-is-a-movement) · [Sarvam](#eleven-sarvam-products-each-with-a-job) · [Under the hood](#under-the-hood) · [At a glance](#at-a-glance) · [What comes next](#where-taal-goes-next) · [Safety and data](#safety-and-your-data) · [Run it](#run-it-yourself) · [Docs](#read-deeper)

## "This year I'll hit the gym"

It's January, and you mean it. You put on a video and start your first squat. Three things can get in the way, and Taal is built around them.

| Why resolutions fail | Taal's answer |
|---|---|
| **You get stuck, and the video keeps playing.** Halfway down you wonder: *am I too low? Which way do my knees go?* You guess, it feels odd, and you press pause for the last time | **A coach that listens while you move.** Interrupt it with your question. It pauses in under a quarter of a second, turns the body to the side you need, and shows you |
| **The plan was made for someone else.** Yours has a sore knee, five hours of sleep, a tablet after breakfast and a late meeting | **A plan made of your day.** Say what happened in one sentence. A short night makes today lighter, a sore knee changes the movements, and each change says why |
| **You're on your own, and one missed day feels like the end** | **Someone beside you.** One friend sees that you moved and sends a kind word. A day of rest counts too, and after some days away Taal offers three easy minutes |

*Taal* is the beat in Indian music. A set has one. So do your breath, your meals and your sleep. [The problem, the people and the principles →](doc/PRODUCT.md)

## One resolution, six promises

**Move · Eat · Sleep · Mind · Health · Stick to it.** Everything in this table is live. The seven open lessons begin after one question about your health. The library, the calm page, tapping where it hurts and the example open straight away. The rest opens after a short setup, by talking or tapping.

| What you can do | What happens |
|---|---|
| **MOVE** | |
| [Interrupt the coach](https://taal-health.vercel.app/try) | It pauses, shows the answer on the body, and carries on where you were |
| [Look up 100 movements](https://taal-health.vercel.app/move) | Strength, yoga, mobility, cardio and four breaths, all in English and Hindi, and 58 in each of the other eight. Turn each one with your finger |
| [See the wrong way](https://taal-health.vercel.app/try/push_up) | 296 mistakes are drawn. The body does it wrong, then right |
| [Say *"I don't get it"*](https://taal-health.vercel.app/try/shoulder_press) | It explains again in another of five ways: what to do, what to aim for, what happens inside, what to feel, or a picture to hold in your head |
| [Use quick words](https://taal-health.vercel.app/try) | *Slower, again, from the side, how many left, stop*: fifteen commands are obeyed at once |
| [Let Taal watch you move](https://taal-health.vercel.app/sight) | It counts 20 movements, from squats and push-ups to curls and jumping jacks, and in 15 of them gives one tip at a time. Each picture is looked at on your device and thrown away |
| [Get a week that fits](https://taal-health.vercel.app/setup) | Your days, minutes, room and health become a plan, and every part says why it is there |
| [Change anything](https://taal-health.vercel.app/week) | Swap, fewer sets, another day, take out, add, undo |
| [Do today's workout](https://taal-health.vercel.app/move/now) | The coach shows, counts and answers. Hard sets make the next one lighter |
| [Train in a place with its own light](https://taal-health.vercel.app/try) | Sun falls through the gym's window, and rings spread on the lake where you do yoga. Each has its night |
| **EAT** | |
| [Get a week of meals you know](https://taal-health.vercel.app/meals) | 245 Indian dishes, for the way you eat, with your allergies left out |
| [See your real meal on the plate](https://taal-health.vercel.app/meals) | The plate holds the meal you are about to eat. Tap a dish to see what is in it, swap it or write it down |
| [Take a shopping list along](https://taal-health.vercel.app/meals/list) | Made on your device from your week, with amounts for one person. Tick, or share it |
| [Photograph your plate](https://taal-health.vercel.app/plate) | Taal names the dishes, and you say how much |
| [Say your day](https://taal-health.vercel.app/home) | *"Do roti, dal, aur raat 6 ghante soya"* becomes your food and your sleep, with every guess marked as a guess |
| **SLEEP** | |
| [Wind down](https://taal-health.vercel.app/calm) | Eight quiet minutes: a few words, slow breaths, then a dark screen |
| [See fourteen nights](https://taal-health.vercel.app/progress) | One square is one hour, and a short night makes the next day lighter |
| **MIND** | |
| [Say how you are](https://taal-health.vercel.app/home) *(Mind)* | A place to talk on heavy days. Taal keeps one word: *low*, *okay* or *good* |
| [Breathe](https://taal-health.vercel.app/move) *(Breath)* | Belly, box, alternate-nostril and humming-bee breath, each taught by the body |
| **HEALTH** | |
| [Tap where it hurts](https://taal-health.vercel.app/pain) | Today's plan goes easy on it |
| [Photograph a prescription](https://taal-health.vercel.app/setup) *(Medicines)* | The medicines' names are filled in, each waits for your yes, and the dose is yours to enter |
| [Plan around medicines](https://taal-health.vercel.app/setup) *(Medicines)* | If one can lower your sugar, your workout comes after food |
| [Track a reading](https://taal-health.vercel.app/progress) | Say your blood pressure, sugar or weight, and see four weeks in small squares |
| [Print a page for your doctor](https://taal-health.vercel.app/doctor) | In your doctor's language, one of 11, with names, medicines and numbers kept exactly as they are |
| [Put reminders in your calendar](https://taal-health.vercel.app/you) | Your phone's own calendar rings for workouts and medicines, and keeps the medicine's name private |
| [Keep one person to call](https://taal-health.vercel.app/you#amma) | Their number comes up under 112 when you need help |
| **STICK TO IT** | |
| [Have a buddy](https://taal-health.vercel.app/buddy) | One person sees that you moved, and only what you tick |
| [Send a nudge](https://taal-health.vercel.app/buddy) | Eight kind sentences to choose from |
| [Move together](https://taal-health.vercel.app/buddy) | The same three minutes, at the same time |
| [Get a notification](https://taal-health.vercel.app/you) | For a nudge, or after three quiet days, always during the day. On an iPhone, put Taal on your home screen first |
| [Keep your rhythm](https://taal-health.vercel.app/progress) | Five beats complete a week, and rest is one of them |
| [Come back gently](https://taal-health.vercel.app/home) | After some days away, home offers three easy minutes |
| [Catch up by talking](https://taal-health.vercel.app/home?catchup) | Talk for up to two minutes about the days you missed, and say yes to each line |
| [Share your week in one picture](https://taal-health.vercel.app/card) | Made on your device, from your days of moving |
| **EVERYWHERE** | |
| [Plan from a chat](cowork/README.md) | An agent in Sarvam Cowork brings back Taal's own plan |
| [Keep going offline](doc/FEATURES.md#everywhere) | A saved workout runs, and what you type is read when the signal returns |

![Seven movements, each shown by the body: squat, lunge, bridge, push-up, shoulder press, warrior two and tree.](media/moves.webp)

*The seven open lessons: squat, lunge, bridge, push-up, shoulder press, warrior two and tree. A short setup opens the rest.*

<p align="center">
<img src="media/week.jpg" width="49%" alt="A week of workouts. Saturday is open, with buttons to swap a movement, do fewer sets, move it to another day or take it out.">
<img src="media/shopping-list.jpg" width="49%" alt="The shopping list, by kind of food, with amounts. Three things on it are ticked.">
<img src="media/calm.jpg" width="49%" alt="The calm page: Wind down. Eight quiet minutes before you sleep.">
<img src="media/pain.jpg" width="49%" alt="The body with both knees lit up, and the question: How bad is it?">
</p>

*Move, eat, sleep, health: a week with Saturday tapped open, the shopping list, the calm page, and tapping where it hurts.*

### Your real meal, on the plate

<p align="center"><img src="media/meals.jpg" width="80%" alt="Wednesday's lunch on a brass plate: palak paneer, roti, bhindi and buttermilk. Beside it the same four dishes as a list."></p>

*The meals page, with a made-up person's Wednesday lunch.*

- **The plate is the plan.** Each dish of your next meal lies on it, drawn by us, by day and by night.
- **Tap a dish.** You see what is in it as an estimate, swap that one dish, or tap *I ate this*. The old and the new stand side by side, with one tap to undo.
- **The week becomes a shopping list.** It counts what is still to come, and stays on your device until you share it.

[How the plate and the list work →](doc/FEATURES.md#eat)

### Stick to it, together

<p align="center"><img src="media/buddy.jpg" width="80%" alt="The buddy page with made-up people. Kabir moved today. Below are his last seven days, his kind words, and four nudges to send back."></p>

*The buddy page, shown with made-up people. [Open it in the example](https://taal-health.vercel.app/example).*

- **A buddy.** You choose one person and tick what they may see: that you moved today, your week, your days ahead, your last movement. With someone you really trust you can **share a little more**: today's workout, meals, hours of sleep, or how many of your medicines are taken, each with a tick of its own that starts empty. A medicine's name, your weight, mood and pain are never offered. All they need is a link.
- **Nudges.** *"I'm with you." "Well done! That made me happy." "Rest well today."* You pick one of eight, up to three a day, and it arrives in your friend's own language.
- **Moving together.** Both of you tap ready, and the same three gentle minutes start at the same moment, wherever you are.

[How each of these works, step by step →](doc/FEATURES.md#stick-to-it)

## A two-minute tour

**No time to talk?** [The demo](https://taal-health.vercel.app/demo) walks you through seven stops in about two minutes: a question, a mistake, the camera, one sentence, a lighter day, a meal, and a buddy. The days are made up, and it needs no sign-in, no microphone and no camera.

Open **[the squat](https://taal-health.vercel.app/try)**, answer one question about your health, and allow the microphone. Typing works too.

| Time | Do this | What you should see |
|:---:|---|---|
| **0:00** | Let the coach begin | A body sits down into a squat while a voice teaches it |
| **0:15** | Interrupt: *"Where should my knees go?"* | The voice stops. The body turns to face you, the knees light up, and the coach answers |
| **0:30** | Say *"मेरे घुटने कहाँ जाने चाहिए?"* | The same answer, now in Hindi |
| **0:45** | Ask *"What does the wrong way look like?"* | The body does it wrong, then right |
| **1:00** | Say *"From the side"*, then *"slower"* | It obeys right away: it turns, then slows down |
| **1:10** | Carry on with the set, and tap **Let Taal watch**. Turn your side to the camera, three big steps away, with your head and feet in the picture | It counts your squats and gives one tip: chest up, or a little lower |
| **1:50** | Type *"My chest hurts"* | Everything stops, and **112** is on the screen |

**Have three more minutes?** Open [the example](https://taal-health.vercel.app/example) and walk through the second week of Asha, who is made up. Then [set up your own](https://taal-health.vercel.app/setup), and tell the home page: *"Two rotis and dal, slept six hours, and I took my tablet."*

<p align="center">
<img src="media/wrong-way.jpg" width="49%" alt="The coach on the left. On the right, a woman on her hands and knees with the mistake lit up, and the words: Not like this.">
<img src="media/camera.jpg" width="49%" alt="A squat lesson at the second of five squats. A small camera picture sits beside the coach, and under it are the words: Keep your chest up.">
</p>

*Left: the wrong way, lit up before the right way follows. Right: "Let Taal watch" at the second of five squats, with our own drawn figure in front of the camera.*

## What is new: the answer is a movement

Ask a chat about your knees and you get a paragraph. Ask Taal, and a body moves. Four things in the code make that possible.

**1. The model answers with an order for the body.** It writes the order and the sentence together, as one JSON object, and the server streams it on in pieces. This is the real answer behind the recording at the top:

```json
{ "heard": "Wait, where should my knees go?", "language": "en" }
{ "do": "show", "moment": "bottom", "view": "front", "speed": "slow", "loop": "moment", "light": "knees" }
{ "say": "At the bottom, push your knees out over your little toes, in the same direction your toes point." }
```

**2. The body is posed, so it can obey.** It has [53 bones set in degrees](packages/body/src/bones.ts). It can stop at any instant, turn to any side, slow down, and light up a knee. All of it is computed in your browser.

**3. Every movement is a file the coach teaches from.** It holds the steps, the angles, the breath, the muscles, the common questions, and the mistakes as poses of their own. From [`squat.yaml`](content/moves/squat.yaml):

```yaml
- id: knees_cave
  looks: The knees fall in towards each other.
  fix: Push your knees out over your little toes.
  moment: bottom
  view: front
  pose: { hip_out: -4, hip_turn: -10 }
```

**4. Code checks every order before the body moves.** The coach has [ten kinds of order](packages/cards/src/order.ts): show, show a mistake, explain, ask, change, nudge, pace, hold, carry on, stop for safety. Each name in an order has to be on that movement's file. When a name is off the list, code sends the list back and the model chooses again.

So you can ask anything, and the movement stays inside what the file allows. On 162 questions it met for the first time, it said and showed the right thing **147 times**. [How one question travels, from start to finish →](doc/ARCHITECTURE.md#one-question-from-start-to-finish)

## Eleven Sarvam products, each with a job

| Product, model and where it works | Its job in Taal |
|---|---|
| **1. Saaras**<br>`saaras:v4`<br>**Live**: lesson, home, setup | Turns your voice into words in 11 languages, also mixed. It gets a list of words to expect, such as this movement's names or your medicines |
| **2. Sarvam Prism**<br>`sarvam-prism`<br>**Live**: everywhere you talk or type | Looks at every sentence for danger. The coach's answer waits until it has passed |
| **3. Sarvam 105B**<br>`sarvam-105b-conversations` to coach, `sarvam-105b` to think<br>**Live**: lesson, home, setup, week | As a coach, it chooses one thing to show and one thing to say. As a thinker, it turns your spoken day into lines, and speaks for four specialists: Move, Food, Health and Mind |
| **4. Bulbul**<br>`bulbul:v4-flash`, with `bulbul:v3` as its backup<br>**Live**: lesson, home, setup, calm | Speaks the answer while it is still being written, with one voice for each language. It also recorded 2,128 lines for counting and teaching |
| **5. Document AI**<br>`sarvam-vision-v1`<br>**Live**: setup | Reads a photo of a prescription or a diet chart |
| **6. Dictate**<br>`dictate-v1-2026-11-05`<br>**Live**: catch up | Listens to up to two minutes about your last seven days |
| **7. Sarvam Translate and Mayura**<br>`sarvam-translate:v1`, with `mayura:v1` as its backup<br>**Live**: doctor's page | Put your own lines into your doctor's language. Prism then checks that each one still means the same |
| **8. Token Factory**<br>`gemma4`<br>`glm5.3-flash`<br>`clef`<br>**Live**: plate, and behind the coach | `gemma4` sees the dishes on your plate. All three step in when another model is slow |
| **9. Cowork**<br>Taal's own connector, `/api/mcp`<br>**Live**: Sarvam Cowork | An agent asks your days, minutes and health questions, and gets back Taal's own plan |
| **10. Content Studio**<br>`instant-voice-cloning`<br>**Live, new**: after a set, with an account | Someone at home lends their voice to cheer you on with five fixed lines, in English and Hindi |
| **11. Voice Agents**<br>`web-call`<br>**Built, opens next**: evening | An evening check-in inside the app: four short questions |

*Mayura and Sarvam Translate share one job, so they count as one. All model names live in one file, [`routes.ts`](packages/sarvam-router/src/routes.ts).*

**The whole app in one picture:**

```mermaid
flowchart TB
  you(["<b>You</b><br/>talk, type, tap or move, in eleven languages"])

  subgraph device["ON YOUR PHONE OR LAPTOP"]
    direction LR
    voice["<b>Ears and mouth</b><br/>hear you start and stop"]
    body["<b>3D body</b><br/>53 bones,<br/>100 movements"]
    camera["<b>Camera eyes</b><br/>count 20 movements,<br/>on the device"]
    record[("<b>Your record</b><br/>days, plan,<br/>answers")]
    voice ~~~ body
    camera ~~~ record
  end

  subgraph server["TAAL'S SERVER, IN MUMBAI"]
    direction LR
    danger{{"<b>Danger gate</b><br/>words, then Prism"}} --> rules["<b>Rules in code</b><br/>orders, health,<br/>food, week"] --> door["<b>One door</b><br/>time limits,<br/>backups, budget"]
  end

  subgraph sarvam["SARVAM"]
    direction LR
    hear["<b>Hear</b><br/>Saaras<br/>Dictate"]
    think["<b>Think and check</b><br/>Sarvam 105B<br/>Sarvam Prism<br/>Token Factory"]
    speak["<b>Speak</b><br/>Bulbul<br/>Content Studio"]
    read["<b>Read and write</b><br/>Document AI<br/>Translate and Mayura"]
    next["<b>Opening next</b><br/>Voice Agents"]
    hear ~~~ think ~~~ speak
    read ~~~ next
  end

  cowork(["<b>Sarvam Cowork</b><br/>an agent asks for a plan"])

  you <--> device
  device <-- "your words out, an order and a voice back" --> server
  server <--> sarvam
  cowork --> server
```

Saaras, Prism, 105B and Bulbul work together in every spoken answer. The danger check and the coach think side by side, which saves time, and the answer is released once the check has passed. One question, checked and answered aloud, costs about **0.13 credits**, and the code counts one credit as one rupee. [Each product with its limits, backup, cost and results →](doc/SARVAM.md)

## Under the hood

**The front end** is one moving field of small squares. Pictures break into it at the edges, headlines and the coach's orb are made of it, and the 3D body stands in it, lit like a lamp at dusk. It has a day and a night, letters for every language, and a lighter version for smaller phones. [Design →](doc/DESIGN.md)

![The same week by day and by night](media/day-night.jpg)

![The first page on a phone in ten languages: English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Odia](media/languages.jpg)

**The back end** is a small set of rules around the models. Sarvam understands, listens for danger and speaks. Plain code decides which movements suit your health, what fits your week and what gets saved. The answer streams back piece by piece, so the body starts to move while the sentence is still being spoken. [Architecture →](doc/ARCHITECTURE.md)

**The engineering** holds it together:

| What | How |
|---|---|
| **One door to every model**<br>[`sarvam-router`](packages/sarvam-router) | A call names a job, such as `hear`. One table picks the model, the time limit, the backup and the top price |
| **A budget with a lid**<br>[`budget.ts`](packages/sarvam-router/src/budget.ts) | Money is set aside before each call, and the real price is written down after it |
| **Movements that stand up**<br>[`faults.ts`](packages/body/src/faults.ts) | Eleven checks on five body shapes: sliding feet, bent joints, balance, a foot through the floor |
| **Structure that stays**<br>[`imports.test.ts`](tests/imports.test.ts) | Tests read the imports: model names live in the router, and keys live on the server |
| **A switch for each new part**<br>[`switches.ts`](src/switches.ts) | Every new feature has its own, so it opens on the day it is ready |
| **Every change checked**<br>[`check.yml`](.github/workflows/check.yml) | Types, style, tests and a search for leaked keys, on every push to the main branch |

[Eight choices behind all this, and what each one cost →](doc/DECISIONS.md)

## At a glance

| Question | Number | Proof |
|---|---|---|
| How soon does the coach answer? | **1.4 to 1.5 s** after your last word in English, **1.5 to 1.7 s** in Hindi | [Speed](doc/TESTING.md#speed)<br>26 Dec 2026 |
| How soon does it pause when you interrupt? | **0.11 to 0.17 s**, 0.24 s at the longest | [Speed](doc/TESTING.md#speed)<br>26 Dec 2026 |
| How often is the answer right, on new questions? | **147 of 162**: 36 of 42 on the squat, 111 of 120 on six other movements | [Answers](doc/TESTING.md#right-answers)<br>26–27 Dec 2026 |
| How often does it hear despair, in 11 languages? | **95 of 100** new sentences brought up help | [Danger](doc/TESTING.md#danger)<br>27 Dec 2026 |
| How often do ordinary sentences pass? | **299 of 314** went straight on | [Danger](doc/TESTING.md#danger)<br>27 Dec 2026 |
| How many movements pass every body check? | **96 of 100**, on five body shapes | [Moves](doc/TESTING.md#movements)<br>28 Dec 2026 |
| How much is tested on every push to main? | **More than 4,200 tests**, free to run | [Run them](doc/TESTING.md#run-it)<br>29 Dec 2026 |
| What does one spoken answer cost? | **About 0.13 credits** | [Costs](doc/SARVAM.md#what-it-costs)<br>26 Dec 2026 |

| Content | Engineering |
|---|---|
| **100** movements in English and Hindi, **58** in the other eight languages, **296** drawn mistakes | **53** bones, **11** movement checks |
| **245** Indian dishes, **63** drawings of food | **11** Sarvam products, with every model in **1** table |
| **10** languages on screen and aloud, **11** understood | **2,128** recorded coach lines |

*Speed, answers and danger were measured with real Sarvam calls, on a laptop. We wrote the questions with a machine's help and marked the answers ourselves. [All results, and everything still to be tested →](doc/TESTING.md)*

## Where Taal goes next

Taal grows in phases. Each part is built behind its own switch, checked, and then opened.

| Phase | What it brings | Where it stands |
|---|---|---|
| **1. The coach** | The squat you can interrupt, the danger check, 100 movements, ten languages, the whole day in one place | **Live** |
| **2. The company** | The camera, first for the squat, the buddy, nudges, moving together, notifications, the week as a picture | **Live** |
| **3. The places and the plate** | Light and air in every place the body stands in, your real meal on the plate dish by dish, a shopping list from your week | **Live** |
| **4. More for the camera** | It counts 20 movements and says one thing to change in 15 of them, on its own page and in your workout | **Live**, new |
| **5. The story** | A first page told in seven scenes, a body you come closer to and take through a movement by hand, help one tap away on every page | **Live**, new |
| **6. Closer to home** | A voice lent by someone at home, an evening check-in, sleep read from a watch, a reminder by phone | The voice is **live**, new, with an account. The rest is **built**, in this code, and opens next |
| **7. Side by side** | Your outline beside the coach's, a whole workout led by voice, and a look back at your own movement | **Planned** |

**First come people.** Today the words are checked by Sarvam's models, the rules are our own, and the camera has been tried with drawn figures and by one person, with four movements. The next readers are native speakers of each language, a doctor, a dietitian and a trainer, and the next repetitions belong to many more people in front of the camera.

[The whole roadmap, and the ideas after it →](doc/ROADMAP.md) · [Everything still to be tested →](doc/TESTING.md#not-tested-yet)

## Safety and your data

![The lesson has stopped. "Stop and sit down. Call 112, or call someone near you, now."](media/danger.jpg)

- **Danger comes first.** If your words sound like it, coaching stops and **112** comes up, or **Tele-MANAS (14416)** for someone in despair. Typed danger words work offline too.
- **Your health shapes the plan.** Six questions come before any plan, and fixed rules turn the answers into gentler movements, or into "please see a doctor first".
- **The camera opens when you tap.** While it counts, each picture is looked at on your device and thrown away. A photo of a plate or a prescription goes to Sarvam to be read, and Taal keeps the words you say yes to.
- **Your record lives on your device.** With an account and your yes, it is on your other devices too. Take a copy or delete it all, whenever you like.
- **What you say goes to Sarvam** to be understood and answered. [What stays and what goes, thing by thing →](doc/PRIVACY-AND-SAFETY.md)

Taal is a coach for adults, 18 and over. **If you feel unwell, call 112 first.** Your doctor's word always comes before Taal's.

## Run it yourself

You need Node 22 and pnpm 11. To talk with the coach, add a key from [Sarvam](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/SawhneySatvik/health-tracker.git
cd health-tracker
pnpm install
cp .env.example .env
pnpm dev
```

Put your key in `.env`, and open http://localhost:3000/try. The pages, the body and the recorded lines work right away, even before you add a key.

| To see | Do this |
|---|---|
| Everything one person can use on the live site | In `.env`, take the `#` away in front of `CAMERA`, `TOUR`, `WELCOME`, `REPLAN`, `AMMA`, `FRONT`, `CARD`, `PLACES`, `MEALS`, `WATCH`, `BODY`, `STORY` and `FLOWS`, and start it again |
| The buddy, notifications and moving together | Add a database and keys of your own, then `BUDDY`, `PUSH` and `TOGETHER`. The file says which keys |
| That it all holds | `pnpm check` |

Built with Next.js 16, React 19, three.js, Dexie and Zod, in TypeScript.

## Read deeper

| Page | What it answers |
|---|---|
| **[The docs home](doc/README.md)** | Where to start, as a visitor, an engineer or a designer |
| [Product](doc/PRODUCT.md) | What problem is this, whose is it, and which principles hold it together? |
| [Features](doc/FEATURES.md) | What does each feature do, in which languages, and where do I try it? |
| [Journeys](doc/JOURNEYS.md) | What does a day with Taal look like, on good days and hard ones? |
| [Sarvam](doc/SARVAM.md) | What goes into each product, what comes out, and what did we measure? |
| [Architecture](doc/ARCHITECTURE.md) | What are the parts, and what happens to one question? |
| [Decisions](doc/DECISIONS.md) | Which choices shaped it, why, and what did they cost? |
| [Design](doc/DESIGN.md) | Why squares, why lamp-light, and how do ten languages fit? |
| [Testing](doc/TESTING.md) | What was measured, when, and what is still to be tested? |
| [Privacy and safety](doc/PRIVACY-AND-SAFETY.md) | What stays with me, and what happens when something is wrong? |
| [Roadmap](doc/ROADMAP.md) | What opens next? |
| [Questions](doc/QUESTIONS.md) | Does it cost anything? Which browser? Can it see me? |
| [Changelog](CHANGELOG.md) | How did it grow, day by day? |

## Thanks

To [Sarvam](https://www.sarvam.ai) for the models that hear, think and speak in Indian languages. To [MakeHuman](https://github.com/makehumancommunity/mpfb2) for the open body data (CC0), and to BodyParts3D, © The Database Center for Life Science, for the figure in the films behind some pages, adapted under CC Attribution 4.0 International. To USDA FoodData Central for the food numbers our recipes start from, to Ek Type for the Anek letters (SIL Open Font License), to Silero VAD for noticing when you start and stop speaking, and to Google's MediaPipe for finding a body in a picture. Every source and licence is in [public/ATTRIBUTION.md](public/ATTRIBUTION.md).

© 2026 Satvik Sawhney. All rights reserved. You are welcome to read this code and to run it on your own machine to try it. For anything more, please ask first. The parts made by others keep their own licences. See [LICENSE](LICENSE).
