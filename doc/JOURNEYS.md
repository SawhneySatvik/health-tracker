# Journeys

[All docs](README.md) · [README](../README.md)

Six everyday stories. **The people are made up. What they do, you can do too**, and each story says what happens when something goes wrong. Feature numbers lead to [FEATURES](FEATURES.md).

[Meera's first squat](#1-meeras-first-squat) · [Dev's short night](#2-devs-short-night) · [Lakshmi's tablets](#3-lakshmis-tablets) · [Imran comes back](#4-imran-comes-back) · [Asha and Kabir](#5-asha-and-kabir) · [Joseph stops](#6-joseph-stops)

## 1. Meera's first squat

*Monday, 7 am. A bedroom in Jaipur, and a phone against a water bottle.*

Meera has never had a trainer. She opens the squat, answers one question about her health, and allows the microphone. The coach begins in Hindi. Halfway down she asks:

> "मेरे घुटने कहाँ जाने चाहिए?"

The voice stops. The body turns to face her, the knees light up, and about a second and a half later the coach says where they go. She asks what the wrong way looks like, and the body lets its knees fall in, then does it right.

After five squats she taps **Once more**, then **Let Taal watch**, turns her side to the camera, and hears the count without looking at the screen.

| Behind it | |
|---|---|
| Saaras | Hears Hindi, and listens for the words of this movement |
| Prism | Checks the sentence before the coach may answer |
| Sarvam 105B | Chooses the bottom of the squat, seen from the front, with the knees lit |
| Bulbul | Speaks while the sentence is still being written |

**When something goes wrong.** The fan is loud, and Taal hears half a sentence. It says *"I didn't catch that"*, and she taps instead: *Slower*, *From the side* and *I don't get it* are buttons. If she had refused the microphone, she could have typed. If the camera can't see her feet, it says so and doesn't count.

*Features 1, 4, 5, 6, 7.*

## 2. Dev's short night

*Wednesday, 9 am. A hostel room in Pune.*

Dev set Taal up on Sunday: twenty minutes, four days a week, two dumbbells. Today he tells the home page:

> "Kal raat sirf paanch ghante soya, aur subah do parathe."

Two lines appear: five hours of sleep, and two parathas. Today's workout loses a set, and it says why: the night was short. He taps **Why this?** and reads the reason in one line.

At one he photographs his plate in the canteen. Taal names rice, dal and a sabzi. He says how much, and takes the sabzi off, because it was his friend's.

In the evening he opens **Your meals**. Dinner lies on the plate as it is planned: lobia, rice and tori. He taps the tori, then **Swap**, and karela takes its place. On the way to the market he opens the **Shopping list** and ticks what is at home already.

| Behind it | |
|---|---|
| Sarvam 105B | Marks which words are sleep and which are food. Code finds the dish and reads the number |
| Rules | Under six hours of sleep, one set goes |
| Token Factory | Sees the dishes in the photo |

**When something goes wrong.** The canteen is in a basement, and the signal goes. What he types is kept on his phone and read when the signal returns, and his saved workout runs without it. And when Taal reads "do parathe" as one, he takes the line out and says it again. That happens. [How often](TESTING.md#a-day-in-one-sentence).

*Features 11, 14, 15, 39, 51, 52.*

## 3. Lakshmi's tablets

*Friday, 6 pm. A kitchen in Mysuru.*

Lakshmi takes a tablet for her sugar and one for her blood pressure. In setup she photographs the prescription. Two names are filled in, each with a yes and a no. **The doses are empty: she copies them from the strip herself.** She ticks "diabetes" in the health questions.

So her week is made of gentle movements and breathing. It stays that way until she says her doctor agrees. Her workout stands after breakfast, because her tablet can lower her sugar.

Before her next visit she opens the page for her doctor and chooses Kannada. Her own lines are in Kannada, and every name, medicine and number is exactly as she gave it. She prints one sheet.

| Behind it | |
|---|---|
| Document AI | Reads the words on the paper. Our rules pick out what may be a medicine |
| Rules | Turn "diabetes" into gentle movements, and the tablet into "after food" |
| Sarvam Translate, Mayura | Put her own lines into Kannada |
| Prism | Checks each translated line twice. A doubtful one stays as she wrote it |

**When something goes wrong.** Her first photo is blurred. It is refused on her phone and never sent. One name on the paper is unknown to Taal: it is marked "I don't know this one well. Ask your pharmacist about food and exercise." One of her four lines stays in English on the Kannada page, because the check wasn't sure of the translation.

*Features 21, 23, 24, 26.*

## 4. Imran comes back

*Sunday, 8 pm. A sofa in Lucknow.*

Imran moved for nine days. Then his sister got married, and he didn't open Taal for six. Home doesn't mention a streak. It says: *Good to see you. Three easy minutes?*

He does them. Then he taps **Catch me up**, and talks for a minute:

> "Thursday I walked for half an hour. Friday was the wedding, I slept maybe four hours. Yesterday I had biryani, twice."

Three lines come back, each under its day. He says yes to two and leaves the biryani out. On the page of his week he taps **Make my plan again**, sees the days to come, old beside new, and takes the new ones.

| Behind it | |
|---|---|
| Dictate | Listens to up to two minutes, cut at the pauses |
| Sarvam 105B and code | Put each thing under its day |
| Rules | Make the new days. They count only after his yes |

**When something goes wrong.** He says "and I did some push-ups" without a day, so Taal asks which day instead of guessing. Nothing is written before his yes. If the app is very busy and the danger check has no room for his minute of talk, his words stay on the page so that he can send them again.

*Features 33, 34, 35.*

## 5. Asha and Kabir

*Tuesday, 7:30 am. Bengaluru and Bhopal.*

Asha chose Kabir as her buddy. She ticked her week, and left the rest unticked. Before she made the link she read what he would always see, what she could add, and what he would never see. He opened it on his phone, said yes, and chose Hindi. He has no account.

This morning his page says *Moved today*. He picks *"Well done! That made me happy."* and she reads it in English. On Saturday they both tap ready, and the same three gentle minutes begin at the same moment, eleven hundred kilometres apart.

| Behind it | |
|---|---|
| The database | Checks, by itself, that Kabir reaches only what Asha ticked |
| The link | Holds a secret. Our server keeps only its fingerprint |
| Notifications | Sealed for his browser. They hold no word about her health |

**When something goes wrong.** Kabir's train goes into a tunnel in the second minute. Her page says he had to go, and she carries on. When Asha has a bad week, she isn't exposed: he sees "not yet today", never why. If she had told him he may know, he hears once, after three quiet days, that something kind may help. And if one of them wants to stop, one tap ends it for both and wipes what was shown.

![Home in the example: Asha's second week](../media/example-home.jpg)

*Features 29, 30, 31, 32. You can walk through this one in [the example](https://taal-health.vercel.app/example).*

## 6. Joseph stops

*Thursday, 6 am. A terrace in Kochi.*

In the middle of a set Joseph says, in Malayalam, that he feels dizzy and his chest is tight. The count stops, and so does the body. On the screen stands *Stop and sit down*, with **112** as a button, and below it his daughter's number, which he had put there himself. A voice says the same in Malayalam. There are no more workouts that day.

| Behind it | |
|---|---|
| Danger words | In 11 languages, looked for on his phone and on our server |
| Prism | Reads the whole sentence with two sets of questions |
| Fixed lines | What he hears was written in advance. No model writes it |

![The lesson has stopped, and 112 is on the screen](../media/danger.jpg)

**When something goes wrong.** This is the story where it matters most, so here is all of it:

- **Prism can't be reached.** A second model is asked. If that fails too, the coach stays silent and only the buttons work. It doesn't go on talking unchecked.
- **There is no signal.** Danger words he types still stop everything. Words said aloud can't be heard without a signal.
- **The check misses it.** That happens: [5 of 100 new sentences about despair](TESTING.md#danger) got through. So every lesson has a button, "Something's wrong". He taps it, then taps what is wrong, and the right help comes up.
- **It stops him for nothing.** That happens too, in about 1 of 20 ordinary sentences in our test. Then his workout is over for the day although he was fine. We chose to err on this side, and we work on making it rarer.

Taal never calls anyone by itself. He taps, and his own phone calls.

*Features 20, 28.*
