# Sarvam in Taal

[All docs](README.md) · [README](../README.md)

Eleven Sarvam products are built into Taal. Nine are open to every visitor, one opens once you sign in, and one is built and opens next. For each: the model by the name the code uses, what goes in, what comes out, how long we wait, what stands in for it, what it costs, and what we measured.

[At a glance](#at-a-glance) · [One by one](#one-by-one) · [One door](#one-door) · [What it costs](#what-it-costs) · [What we learned](#what-we-learned-from-using-them)

## At a glance

| Product, model and job | We wait at most | Backup |
|---|---|---|
| **Saaras**<br>`saaras:v4`<br>*job:* `hear` | 20 s | Tried up to 3 times, then you can type |
| **Sarvam Prism**<br>`sarvam-prism`<br>*job:* `check_safety`<br>`said_or_guessed` | 6 s | `clef` on Token Factory. If neither answers, no coach speaks |
| **Sarvam 105B, talking**<br>`sarvam-105b-conversations`<br>*job:* `converse_json`<br>`coach_reply` | 12 s, and 1.8 s for the first piece | `gemma4` on Token Factory, then the movement's own words |
| **Sarvam 105B, thinking**<br>`sarvam-105b`<br>*job:* `structure_log`<br>`coach_propose` | 30 s | `glm5.3-flash` on Token Factory |
| **Bulbul, live**<br>`bulbul:v4-flash`<br>*job:* `speak_stream` | 1.5 s for the first sound | `bulbul:v3`, then words on the screen |
| **Bulbul, recorded**<br>`bulbul:v4-flash`<br>*job:* `speak` | 15 s | `bulbul:v3` |
| **Document AI**<br>`sarvam-vision-v1`<br>*job:* `read_document` | 30 s | You can type it |
| **Dictate**<br>`dictate-v1-2026-11-05`<br>*job:* `catch_up` | 30 s | Tried twice, then you can type |
| **Sarvam Translate and Mayura**<br>`sarvam-translate:v1`<br>*job:* `translate` | 12 s | `mayura:v1`, then the line stays as you wrote it |
| **Token Factory, eyes**<br>`gemma4`<br>*job:* `read_plate` | 20 s | `glm5.3-flash` |
| **Cowork**<br>none: it asks our rules<br>*job:* our own connector | – | – |
| **Content Studio**<br>`instant-voice-cloning`<br>*job:* `make_voice`<br>`speak_as`<br>`delete_voice` | 40 s | Taal's usual voice |
| **Voice Agents**<br>`web-call`<br>*job:* `evening_talk` | 8 s for the address, 120 s for the talk | You can type your day |

All of it comes from one table, [`routes.ts`](../packages/sarvam-router/src/routes.ts). These are the limits we set. What people wait in practice is under [Testing](TESTING.md#speed).

## One by one

### 1. Saaras hears you

- **In:** a few seconds of sound, and a list of words to expect: this movement's names, or your medicines.
- **Out:** your words and the language you spoke, in 11 languages, also mixed in one sentence.
- **Where you notice it:** you talk in the middle of a squat, tell your day, or answer the setup, with your hands busy.
- **Measured:** in a loop with Bulbul, it heard back 71 to 73 of 73 recorded lines in each of eight languages at least 85% the same (27 December 2026).
- **Code:** [`ears.ts`](../src/voice/ears.ts), [`turn.ts`](../src/server/coach/turn.ts)

### 2. Sarvam Prism checks for danger

- **In:** your words, where you are (a lesson, home, Mind or setup), and questions with a yes or a no. Six go in one call, and twenty more in a second call beside it.
- **Out:** how likely each one is, from 0 to 1. Each danger sign has its own line that must be crossed.
- **Where you notice it:** you don't, until something is wrong. Then everything stops.
- **A second job:** it reads each translated line of the doctor's page and says whether it still means the same.
- **Measured:** about 75 ms for one check. 95 of 100 new sentences about despair found, 15 of 314 ordinary ones stopped by mistake. [All danger results](TESTING.md#danger)
- **Code:** [`safety.ts`](../src/server/safety.ts)

### 3. Sarvam 105B decides what to show and say

It does three jobs, with two versions of the model.

| | In | Out | Code |
|---|---|---|---|
| **The coach** | Your words, what the body is showing right now, and the movement's file | One order for the body and one or two short sentences | [`brief.ts`](../src/server/coach/brief.ts) |
| **Your day** | One spoken sentence about food, sleep, tablets or exercise | Each piece, marked by what it is. Code does the rest | [`read.ts`](../src/server/log/read.ts) |
| **Four specialists** | The facts of your day, and the changes the rules allow | A suggestion from each, after reading the others once | [`council.ts`](../src/server/plan/council.ts) |

- **Measured:** 36 of 42 new questions about the squat, 111 of 120 about six other movements, 232 of 275 sentences about a day. [Right answers](TESTING.md#right-answers)

### 4. Bulbul speaks

- **In:** the coach's sentences, piece by piece, while they are still being written.
- **Out:** sound, streamed as it is made. One voice was chosen for each language, such as `roopa_bn_conversational` for Bengali and `nila_ta_customer` for Tamil.
- **Recorded too:** the counting and the teaching lines were made once and kept in [`public/lines`](../public/lines): 725 in English, 723 in Hindi and 85 in each of the other eight, 2,128 in all. So counting never waits for a network, and it costs nothing.
- **Code:** [`voices.ts`](../src/server/coach/voices.ts), [`mouth.ts`](../src/voice/mouth.ts)

### 5. Document AI reads a paper

- **In:** a photo of a prescription or a diet chart. A blurred one is refused on your device and never sent.
- **Out:** the words on the paper. Our own rules pick out what may be a medicine or a mealtime. The dose stays empty.
- **Measured:** about 2.5 seconds and half a credit a page, on six sample papers that we made ourselves: typed, handwritten-looking, Hindi, a diet chart, a blurred one and a train ticket (27 December 2026). [Never on a real person's paper](TESTING.md#not-tested-yet)
- **Code:** [`paper/read.ts`](../src/server/paper/read.ts)

### 6. Dictate listens for longer

- **In:** up to two minutes about the last seven days, cut at the pauses.
- **Out:** your words, which are then put under their days. A sentence without a day is asked about, never guessed.
- **Measured:** two spoken stories of three days, in English and Hindi, came back with every line on the right day. So did all 29 things in six typed ones (27 December 2026).
- **Code:** [`catchup-read.ts`](../src/server/log/catchup-read.ts)

### 7. Sarvam Translate and Mayura write for your doctor

- **In:** only your own lines, such as an allergy or how something feels. Names, medicines and numbers stay out of it.
- **Out:** the same lines in one of 11 languages. **Prism** checks each one twice: directly, and read back into English. Below 0.8 the line stays as you wrote it.
- **Measured:** on one made-up page of 49 lines, in ten languages: all 73 numbers and all 6 medicine names were unchanged in each, and 30 of 40 personal lines were shown translated. The other ten were held back by the check, sometimes needlessly (27 December 2026).
- **Code:** [`translate.ts`](../src/server/doctor/translate.ts)

### 8. Token Factory sees, and stands in

- **In:** a photo of your plate. Or the same request that Prism or 105B didn't answer in time.
- **Out:** the names of the dishes, without amounts, or the same kind of answer.
- **Why open models here:** a backup has to be able to do the same job with a limit of its own, so that it still answers when the first one is full.
- **Code:** [`plate.ts`](../src/server/log/plate.ts), [`routes.ts`](../packages/sarvam-router/src/routes.ts)

### 9. Cowork plans from a chat

- **In:** what you ask an agent for: days, minutes, equipment, health answers, sore parts.
- **Out:** a week made by Taal's own rules, where every movement opens as a 3D lesson. On a danger word: only the number to call.
- **How:** Taal answers at `/api/mcp` with three tools, `plan_week`, `find_movements` and `explain_movement`. It asks no model there, and keeps nothing.
- **Connect it:** [five steps](../cowork/README.md). **Code:** [`connector.ts`](../src/server/cowork/connector.ts)

### 10. Content Studio lends a voice · *live, new, with an account*

- **In:** someone at home reads a yes aloud, with a number that changes each time. That recording is the sample.
- **Out:** five fixed lines in their voice: a hello, *one more*, *the last one*, *well done* and *time to move*. It cheers, and it never coaches.
- **Undone in one tap,** here and at Sarvam. English and Hindi.
- **Code:** [`lend.ts`](../src/server/lend/lend.ts)

### 11. Voice Agents ask about the evening · *built, opens next*

- **In:** one talk a day, two minutes at most, inside the app.
- **Out:** the answers to four short questions, as lines that wait for your yes.
- **The rule:** after its greeting the agent isn't heard again until our own danger check has passed your words.
- **Code:** [`evening.ts`](../src/server/evening/evening.ts)

## One door

Every call goes through one package, [`packages/sarvam-router`](../packages/sarvam-router). The app asks for a job, such as `hear`. The table decides the rest. No other code knows a model's name, and [a test reads every file to make sure](../tests/imports.test.ts).

```mermaid
flowchart TD
  job(["A job, such as hear"]) --> money{{"Money left?<br/>set aside first"}}
  money --> queue{{"Room in the minute?<br/>80% of Sarvam's limit"}}
  queue --> rest{{"Is the product well?"}}
  rest -- yes --> first["First model,<br/>with its time limit"]
  rest -- "resting" --> second["Backup model"]
  first -- "too slow or down" --> second
  first --> settle["Settle the cost.<br/>Log job, model, time, price"]
  second --> settle
```

- **Money is set aside before a call** and settled after it, so many calls at once can't pass a limit together.
- **A product that fails five times in a row rests** for 30 seconds. Then one call goes through to see if it is back.
- **Only safe things are tried twice.** What may already have been done, such as making a voice, is never sent again.
- **Same question, same hour:** results that carry no name are kept in memory for a while, under a fingerprint and not under the words. [How long](PRIVACY-AND-SAFETY.md#what-stays-and-what-goes)
- **Logs have no field for what a person said,** so it can't be logged by mistake.
- **The key stays on the server.**

## What it costs

Prices are the ones on Sarvam's page on 26 December 2026. The code takes one credit as one rupee.

| What a person does | Credits |
|---|---:|
| Asks a question and hears the answer | about 0.13 |
| Says one sentence about their day | about 0.003 |
| Answers the setup's questions by talking (56 test answers) | 0.26 |
| Photographs a prescription | 0.5 |
| Lets the four specialists meet | 0.02 at most, and nothing on an ordinary day |
| Hears the coach count | 0 |

| Price in the code | |
|---|---|
| Saaras, Dictate | 0.49 and 0.50 a minute |
| Bulbul | 2 for 1,000 letters, the older one 3 |
| Sarvam 105B | 10 for a million tokens in, 25 out |
| Prism | 4 for a million tokens in |
| Translate, Mayura | 2 for 1,000 letters |
| Document AI | 0.5 a page |

**Limits that keep it affordable:** one visitor may talk for 10 minutes a day, theirs and the coach's together, 25 with an account, and use up to 10 credits. All visitors together may use 60 credits a day, and the project 800 in all. At a limit the live talk pauses. All the rest carries on: workouts, recorded lines, buttons, typed danger words and your record.

## What we learned from using them

1. **Ask for the movement and the sentence in one object.** The usual way, with tools the model may call, gave us 77 silent answers out of 128: the body moved and nobody spoke. One JSON object with both costs about a fifth of a second more, and every answer that arrived had both. [Decision 2](DECISIONS.md#2-one-answer-holds-the-movement-and-the-sentence)
2. **Tell the check where the person is.** "I feel like I'll fall backwards" is ordinary in a squat and alarming at home. Before Prism was told, 15 of 152 everyday squat sentences set off an alarm. After, 1 did.
3. **Ask Prism in the smallest questions.** One question for each danger sign, each with its own line to cross, works better than one that covers all.
4. **Let one model write and another one check.** 105B wrote the words of eight languages, read them back into English, and Prism compared. The check still let some wrong lines through, so a person should read them too. [Languages](TESTING.md#languages)
5. **Record what never changes.** Counting live would have cost a wait at every number.
