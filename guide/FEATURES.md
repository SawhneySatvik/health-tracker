# What you can do with Taal

Each of these opens in a browser, on a phone or a laptop. Only the buddy needs an account with Taal. Most of them with a picture: [taal-health.vercel.app/features](https://taal-health.vercel.app/features).

[Back to the README](../README.md)

## Without a setup

| | What happens | Try it |
|---|---|---|
| **Learn a movement, and interrupt** | Ask in the middle of a squat. The coach stops, turns the body and shows you the answer. Seven movements are open to everyone, after one question about your health | [The squat](https://taal-health.vercel.app/try), [push-up](https://taal-health.vercel.app/try/push_up), [shoulder press](https://taal-health.vercel.app/try/shoulder_press) |
| **Let Taal watch your squat** | It counts, tells you how to stand, and gives one of two tips: chest up, or a little lower. The picture stays on your device. It is new, and hasn't been tried on real people yet | [In the squat lesson](https://taal-health.vercel.app/try), "Let Taal watch" |
| **Look up 100 movements** | Each one done right, and you can turn it. In a lesson, ask for the wrong way and you see that too: 296 mistakes are drawn. Four of the 100 are breathing | [All movements](https://taal-health.vercel.app/move) |
| **Look around with made-up days** | The app in the second week of Asha, who doesn't exist. Lessons there only show and talk | [The example](https://taal-health.vercel.app/example) |
| **Tap where it hurts** | On the body, with your finger. After setup, today's plan goes easy on it | [Pain](https://taal-health.vercel.app/pain) |
| **Wind down** | Eight quiet minutes before sleep: a few words, slow breaths, then a dark screen | [Calm](https://taal-health.vercel.app/calm) |

## After a short setup

Nine short pages of questions, by tapping or talking. The tenth shows your week.

| | What happens | Try it |
|---|---|---|
| **Get a week that fits** | Your days, your minutes, your room, your health. Move, swap or skip anything, and every part says why it is there | [Setup](https://taal-health.vercel.app/setup) |
| **Do the workout** | The coach shows, counts and answers. "Slower", "stop", "show me from the side" and "I don't get it" work at any moment. After some days away, home offers you three easy minutes | [Today's workout](https://taal-health.vercel.app/move/now) |
| **Tell it about your day** | *"Two rotis and dal, slept six hours."* It becomes your food and your sleep, and what Taal guessed is marked as a guess | [Home](https://taal-health.vercel.app/home) |
| **Catch up on days you missed** | Talk for a minute, name the days, and say yes to each | [Catch up](https://taal-health.vercel.app/home?catchup) |
| **Eat what you know** | A week from 245 Indian dishes, for the way you eat, without what you are allergic to | [Meals](https://taal-health.vercel.app/meals) |
| **Take a photo of your plate** | Taal guesses the dishes. You say how much, or take one off | [Plate](https://taal-health.vercel.app/plate) |
| **Take a photo of a prescription** | The names of your medicines are filled in, and each waits for your yes. The dose stays empty | [Setup](https://taal-health.vercel.app/setup), the page about medicines |
| **Say how you are** | A place to talk, for the days that are heavy. Only low, okay or good is kept | [Home](https://taal-health.vercel.app/home), Mind |
| **Make a page for your doctor** | What you told Taal, in one of 11 languages your doctor may read. Names, medicines and numbers never change | [Doctor](https://taal-health.vercel.app/doctor) |
| **See your week in one picture** | Made on your device. Share it if you like. Nothing about your health is in it | [Card](https://taal-health.vercel.app/card) |
| **Keep one person to call** | Someone of your own. They stand below 112 when Taal stops you | [You](https://taal-health.vercel.app/you#amma) |

![A week of workouts. Saturday is open, with buttons to swap a movement, do fewer sets, move it to another day or take it out.](../media/week.jpg)

![A week of Indian meals, each with "I ate this" and "Swap"](../media/meals.jpg)

## With someone you trust

You need an account for this. The other person needs neither an account nor an app: they get a link.

| | What happens | Try it |
|---|---|---|
| **Have someone beside you** | One person sees that you moved today, and what else you tick. They never see your weight, food, sleep, mood, pain or medicines. Either of you can stop at any time, and what was shown is wiped | [Buddy](https://taal-health.vercel.app/buddy), or with made-up people from [the example](https://taal-health.vercel.app/example) |
| **Nudge each other** | Six kind sentences to choose from, three a day. No free text, and none after a danger sign | On the same page |
| **Move together** | The same three gentle minutes at the same time. No picture, sound or count goes between you | On the same page |
| **Get a notification** | For a nudge, or after three quiet days, if you allow it. Nothing about your health is in it, and nights stay quiet | [You](https://taal-health.vercel.app/you), or your friend's link |

It hasn't been used by two real people yet.

## In another app

**Plan your week from Sarvam Cowork.** An agent asks your health questions and brings back Taal's own plan, with a 3D lesson for every movement. It needs an account with Sarvam. [Connect it in five steps](../cowork/README.md).

## Languages

English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam and Odia. You can mix them in one sentence. English and Hindi have all 100 movements, the others 58 each. Punjabi is understood, but has no screens yet.

## Built, but switched off

They are in the code with their tests, and nobody can open them on the live site: sleep from a watch, a voice lent by someone at home, an evening check-in, and a reminder by telephone. Each has a switch in [`src/switches.ts`](../src/switches.ts) or [`.env.example`](../.env.example).
