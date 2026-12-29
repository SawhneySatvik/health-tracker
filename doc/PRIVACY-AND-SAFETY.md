# Privacy and safety

The short versions, in ten languages, are in the app: [privacy](https://taal-health.vercel.app/privacy) and [safety](https://taal-health.vercel.app/safety). This page adds where each thing is in the code, so that you can check it.

[All docs](README.md) · [README](../README.md)

## What stays, and what goes

| | This device | Sarvam | Your account, if you want one |
|---|---|---|---|
| The sound of your voice | Never kept | Sent | Never |
| Your days: food, sleep, sets, tablets taken | Kept | A part is sent | Kept |
| Your name, goal and what hurts | Kept | Sent | Kept |
| Health answers and medicines | Kept | A part is sent | Kept |
| A photo of a plate or a paper | Never kept | Sent | Never |
| The camera's picture | Never kept | Never | Never |
| What you say in Mind | Never kept | Sent | Never |
| The person you would call | Kept | Never | Never |
| Your shopping list, and what you ticked on it | Kept | Never | Never |

- **The device.** Your record is in the browser's own database, on your device. A sentence that couldn't be read yet waits there in your own words, and in your account if you have one, until it is read. [`packages/store`](../packages/store/src/device.ts)
- **The shopping list** is made on your device from your week of meals. It goes only where you share it. [`shop.ts`](../src/device/shop.ts)
- **Our server** passes on what you say, and writes it to no file and no log. A log line has the job, the model, the time and the cost, and [no field for what was said](../packages/sarvam-router/src/router.ts). To save time a few results stay in its memory without a name: how a sentence was read or checked, for about an hour, and a line put into the doctor's language, for up to 30 days. [`routes.ts`](../packages/sarvam-router/src/routes.ts)
- **An account** needs an email address and a password. Nothing else goes there until you tick a box. Then your days are in a Supabase database in Mumbai, where [each person can reach only their own rows](../supabase/migrations). Whoever runs Taal runs that database, so they could open it.
- **Sarvam** decides what happens to what it gets. As we read [its policy](https://www.sarvam.ai/privacy-policy) on 28 December 2026, it keeps such things for 30 days unless set otherwise, and may learn from them unless Taal asks it not to.
- **No ads, no tracking, and no cookie** unless you sign in. In a built app a page may [talk only to Taal itself](../next.config.ts), except the evening check-in, which opens next and may also reach Sarvam. Vercel, where Taal runs, sees the address your visit comes from, as every host does.
- **Your buddy,** if you choose one, sees your first name, whether you moved today, and what you tick. That can include today's workout, meals, hours of sleep, and how many of your medicines are taken, never their names. Of those four the server never holds more than one day for your buddy, and a tick taken back wipes it at once. Our server drops what isn't ticked, and [the database checks it as well](../supabase/migrations/20261229100000_closer.sql). When you move together, only "here", "ready" and "gone" are sent. The link holds a secret that our server keeps only as a fingerprint.
- **A voice from home,** if someone lends you theirs: they read a sentence with a yes in it aloud. The recording goes to Sarvam, who make the copy, and we don't keep it. With your account we keep both names, the sentence with the yes, the language, the time, and the number Sarvam knows the voice by. One tap silences it at once, and we ask Sarvam to delete it until it is gone. It goes with your account too. [`lend.ts`](../src/server/lend/lend.ts)
- **Notifications,** if you allow them: your account keeps the address your browser gives for them. The company that makes your browser delivers the message, sealed so that it can't read it.
- **A copy, or all of it gone:** [You, then Your data](https://taal-health.vercel.app/you#data).

## The camera

It opens only when you tap, and closes when you leave.

![A squat lesson with the small camera picture beside the coach, and under it "Keep your chest up."](../media/camera.jpg)

*Shown here with a film of our own drawn body.*

1. Google's MediaPipe finds a body in the picture, inside a worker on your device. The file comes from Taal's own address, not from Google. [`finder.worker.ts`](../src/sight/finder.worker.ts)
2. Before it is loaded, the ways out of that worker that we know of are shut: it may fetch files from Taal, and send nothing to anyone else. [`home.ts`](../src/sight/home.ts), and [the test that tries them](../src/sight/home.test.ts)
3. What comes out is a count, in the squat a depth, one short note, and whether it sees you clearly. [`squats.ts`](../packages/sight/src/squats.ts) and, for the other movements, [`reps.ts`](../packages/sight/src/reps.ts)
4. When you talk to the coach, the count, the note and whether it sees you clearly go along. Never a picture.

It knows [20 movements](FEATURES.md#what-the-camera-counts). It tells you how to stand, and in 15 of them gives one tip at a time. In a squat that is chest up, or a little lower. It says "lower" only to someone who answered no to the health question, and in your own workout only when nothing hurts. It can't see that something hurts.

## Danger

Every sentence goes through this, until something is found:

1. **Words that mean danger, in 11 languages,** are looked for on your device and on our server. What you type is checked with no signal too. [`packages/rules`](../packages/rules/src/sort.ts)
2. **Sarvam Prism** looks at the whole sentence, with two sets of questions. The coach stays silent until it has passed. If it can't answer and its backup can't either, no coach speaks. [`safety.ts`](../src/server/safety.ts)
3. **On a danger sign the lesson stops.** The number to call comes up, 112 or Tele-MANAS (14416). After setup, there are no more workouts that day. A sharp pain stops it too, without a number. The words are [fixed](../content/safety/lines.json). No model writes them.

You tap the number, and your own phone calls. Taal never calls anyone by itself.

**It misses some.** Of 100 new sentences about not wanting to live, 95 brought up help, and 70 with no signal. It stopped 15 of 314 ordinary sentences by mistake. Among those it missed were someone who wanted to disappear for good, thoughts of death that kept coming, someone worried about their child, someone given no food, and a fall with numb legs. When talking is paused for the day, it can't hear a danger sentence that is said aloud. No language has met our own aim yet: two new sets in a row with nothing missed. Measured on 26 and 27 December 2026 with real calls to Sarvam.

## Before a workout

- Six questions about your health come before any plan. One left open counts as a yes. [`gate.ts`](../packages/rules/src/gate.ts)
- Chest pain, fainting, odd breathlessness or an uneven heartbeat lately: no workouts, only breathing. See a doctor first. It stays like that until you change the answer.
- Heart disease, a stroke, diabetes, kidney disease, high blood pressure that isn't under control, a pregnancy or recent birth, or a doctor's limit: only six gentle movements, short walks and breathing, until you say that your doctor agrees.
- Food numbers have [limits in code](../packages/rules/src/food.ts), and are left out altogether where they could do harm.

## What Taal is not

Not a doctor and not a therapist. No doctor, dietitian or trainer has checked it. No native speaker has read its words in the Indian languages. It is for adults, 18 and over.

**If something is wrong now, don't wait for Taal: stop, and call 112.** If it all gets too much, Tele-MANAS is there on 14416, free, day and night.

## Found a mistake in how we protect you?

Please [open an issue](https://github.com/SawhneySatvik/health-tracker/issues). Everyone can read it, so leave out your name, your health, and any key you may have found.
