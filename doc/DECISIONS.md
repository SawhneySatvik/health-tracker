# Eight decisions

[All docs](README.md) · [README](../README.md)

Eight big choices behind Taal. For each: what we chose, why, and what it cost.

1. [The body is computed, not filmed](#1-the-body-is-computed-not-filmed)
2. [One answer holds the movement and the sentence](#2-one-answer-holds-the-movement-and-the-sentence)
3. [The danger check runs beside the answer, and holds it back](#3-the-danger-check-runs-beside-the-answer-and-holds-it-back)
4. [Models suggest, rules decide](#4-models-suggest-rules-decide)
5. [One door to every model](#5-one-door-to-every-model)
6. [The device comes first, the account second](#6-the-device-comes-first-the-account-second)
7. [The camera stays in a locked room](#7-the-camera-stays-in-a-locked-room)
8. [Ten languages now, checked by machine first](#8-ten-languages-now-checked-by-machine-first)

## 1. The body is computed, not filmed

**We could have** filmed a trainer, or bought clips.
**We chose** a body with 53 bones, posed in degrees and drawn in the browser.
**Why.** A film answers the question it was filmed for. The questions people ask in the middle of a squat are about *this* instant, from *that* side, slower, and wrong on purpose. A posed body can do all of them, and 296 mistakes cost no more filming.
**What it cost.** A hundred movements had to be written by hand, angle by angle, and then checked. The body and its skin are 1.7 MB. Crossed legs are still hard: 4 of 100 movements don't pass every check. And a drawn body is less warm than a person.

## 2. One answer holds the movement and the sentence

**We could have** let the model call tools, the usual way.
**We chose** one JSON object with the order for the body and the sentence for the voice.
**Why.** We asked 128 questions the usual way. In 77 the model moved the body and said nothing. With one object, every answer that arrived had both.
**What it cost.** About a fifth of a second more for each answer, and a reader of our own that can act on the first half of an object while the second half is still being written.

## 3. The danger check runs beside the answer, and holds it back

**We could have** checked first and answered afterwards, or answered and checked later.
**We chose** both at once, and nothing is released until the check has passed. If neither the check nor its backup answers, the coach stays silent.
**Why.** Checking first makes everyone wait. Checking later means that somebody with chest pain hears about their knees. Side by side is as fast as the slower of the two.
**What it cost.** Every answer pays for two checks, also the ones about toes. When the check is down, so is the coach. It stopped 15 of 314 ordinary sentences for nothing. And it's still not perfect: [what it misses](PRIVACY-AND-SAFETY.md#danger).

## 4. Models suggest, rules decide

**We could have** asked a model for the plan, the calories and the dose.
**We chose** plain code for everything that could hurt: which movements suit a condition, how much, how often, food floors, medicine times. The model picks from lists that code made, and points at words that code then reads.
**Why.** Rules give the same answer every time, and can be read, tested and corrected. A model can't.
**What it cost.** Many rules to write, and a narrower coach. It says "I don't know this one well" where a model would have guessed. Good ideas are sometimes thrown away because no rule allows them. And our rules are only as good as we are: no doctor has read them yet.

## 5. One door to every model

**We could have** called each product where we need it.
**We chose** one package that knows every model, limit, price and backup. The rest of the app asks for a job by name.
**Why.** Eleven products have eleven ways to be slow. In one place, a backup, a budget and a privacy rule are written once and hold everywhere. Moving a job to a new model is a change in one line.
**What it cost.** A piece of our own to build and keep, before the first word was spoken. It holds a few jobs that nothing in the app asks for yet. And everything depends on it, so it has some of the strictest tests.

## 6. The device comes first, the account second

**We could have** started with a sign-in and a database, like most apps.
**We chose** the browser's own database as the first home of everything. An account is a choice, and needs a second yes before anything goes there.
**Why.** This is health. Nobody should have to hand it over to try a squat. It also makes the app quick, and able to open with no signal.
**What it cost.** Two devices can change the same day, so we had to write how changes meet. Someone who clears their browser without an account loses their record. We can't see how people use Taal, so we learn more slowly.

## 7. The camera stays in a locked room

**We could have** sent pictures to a model that understands them.
**We chose** to find the body on the device, in a worker whose known ways out are shut before the finder is loaded. A count and one tip come out, never a picture.
**Why.** A camera in a bedroom has to be beyond doubt. It is also faster, costs nothing, and works with a weak signal once it is loaded.
**What it cost.** It knows one movement, where a large model might guess at many. The first start loads several megabytes. A weak phone may be too slow for it. And we can't look at what went wrong, because nobody ever sends us a picture.

## 8. Ten languages now, checked by machine first

**We could have** opened in English and Hindi, and waited for readers in the other eight.
**We chose** to open all ten. Sarvam's models wrote the lines, turned them back into English, and compared the two. The lines where a mistake could hurt someone, about medicine, pain, health and danger, had a second reading from us. Where nobody who speaks the language has read them yet, the first page says so, in that language.
**Why.** People who don't read English are the ones Taal is for. A line that is slightly stiff helps them more than a perfect one that they can't read.
**What it cost.** Some lines are wrong. In five of the languages our second reading found mistakes that had passed the check, such as "stay" for "stop". We mended those, and there will be others. Only 58 of the 100 movements are in those eight languages so far.
