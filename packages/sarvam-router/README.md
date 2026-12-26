# The Sarvam router

Every call to Sarvam goes through here. You name a job, not a model. The router picks the model, waits its turn, counts the money, and tries another model when the first one fails.

```ts
const r = createRouter({ apiKey, budget: new FileBudget(".ledger/ledger.json") });
const { value, trace } = await r.hear(clip, { visitor }, { deadline: Date.now() + 2_000 });
```

`value` is the answer. `trace` says which model gave it, how long it took and what it cost. It never holds what the person said, and neither do the logs.

## The calls

Live talk:

- `hear(audio, caller, { language?, words?, written? })`: up to 30 seconds of speech to words, and the language it was in. `written` is `mixed` (the usual: English words in English letters), `native` or `latin`. Pass `audio.seconds`: Sarvam doesn't say how long the sound was, so without it all 30 seconds are counted.
- `converse({ system, messages, tools?, maxTokens? }, caller)`: a reply as it is made. Gives `text`, then a `call` the moment each tool call is whole, and `end` last.
- `converseJson(...)`: the same question answered as one JSON object. Only for comparing the two.
- `speakStream(text, { language, voice, backup?, pace? }, caller)`: speech as it is made. Gives `sound` pieces, and `end` last.
- `checkSafety(text, questions, caller)`: yes or no questions about danger. Throws unless Sarvam itself answered all of them.

Everything else:

- `catchUp`: a long, messy account, written the way the person meant it.
- `structureLog`, `coachPropose`: data of a fixed shape. `coachReply`: a short answer.
- `readPlate`: what is on the plate in a photo. `readDocument`, `documentStatus`, `documentResult`: a scanned page.
- `saidOrGuessed`: did the person say it, or did we guess it?
- `embed`: numbers for finding the nearest exercise, food or day.
- `speak`: a whole MP3 at once, for lines that are kept.
- `translate`, `transliterate`, `detectLanguage`.
- `makeVoice`, `speakAs`, `dubClip`, `startDub`, `dubStatus`, `callCheckIn`: these need the person's consent.
- `deleteVoice(voiceId)`: removes a lent voice from Sarvam. One that isn't there any more counts as gone. Needs no consent.
- `openTalk(agent, seconds, caller)`: the address a browser talks to a voice agent at, good for one talk. The credits for `seconds` are set aside and stay so until `closeTalk(hold, seconds)`, since the talk itself goes straight from the browser to Sarvam. A talk nobody closes is counted in full.
- `weeklyReview`: the weekly agent. `cowork`: always refuses, since there is no public API.
- `status()`: what is ready or resting. `spent(visitor?)`: credits and talk so far.

## Reading a stream

```ts
for await (const e of r.converse(talk, caller, { signal, firstBy, deadline })) {
  if (e.is === "text") say(e.text);
  if (e.is === "call") move(e.call.name, e.call.args); // check both first: a model can ask for a tool that isn't there
}
```

It starts at once, even before you read it. Leaving the loop stops the request. If it fails before the first piece, the other model gets a try. After the first piece it throws, because starting again would say things twice.

## Time

Every call takes these, and all three are optional. The two times are timestamps, like `Date.now()`.

- `signal` stops the call.
- `deadline` is the end of everything: waiting for a place, tries, other models, and a stream that is still going. A step that can't finish by then isn't started.
- `firstBy` is only for the first piece. Use it for "a sound within 4 seconds", and a later `deadline` for the rest.

## Sound

`speakStream` gives plain 16-bit sound: 24,000 samples a second, one channel, low byte first, no file header. The type is `audio/pcm;rate=24000;channels=1`.

An `<audio>` tag can't play it. Use Web Audio, which Safari and Chrome both have:

1. Make an `AudioContext` with a `sampleRate` of 24,000, and call `resume()` on it inside a tap.
2. Divide each sample by 32,768 and copy the piece into an `AudioBuffer`.
3. Start each buffer at the moment the one before it ends.

A piece always holds whole samples, so any piece can be played alone.

## Limits

**Places.** Sarvam limits calls per minute for the whole account. We stay at 80% of that. When a queue is full, a call waits up to 8 seconds, or moves to the other model.

**Money.** The most a call can cost is set aside before it is sent, and corrected afterwards. If nothing was sent, or Sarvam refused, it all comes back. If we can't know, as when a stream is cancelled, it stays counted.

There are two purses. `public` is for visitors. `building` is for our own tests and scripts. The server picks the purse, never the request.

| Limit | Usual | Setting |
| --- | --- | --- |
| Everything, for good, both purses | 800 credits | `TAAL_CREDITS_TOTAL` |
| All visitors, a day | 60 credits | `TAAL_CREDITS_PUBLIC_DAY` |
| Building, a day | 150 credits | `TAAL_CREDITS_BUILDING_DAY` |
| One visitor, a day | 10 credits | `TAAL_CREDITS_VISITOR` |
| Talk for a guest, a day | 10 minutes | `TAAL_TALK_GUEST_MINUTES` |
| Talk when signed in, a day | 25 minutes | `TAAL_TALK_SIGNED_IN_MINUTES` |

Talk is sound heard plus sound spoken.

`whyResting(error)` gives `visitor`, `day` or `all` when a limit or empty credits stopped the call, and null for any other failure. When Sarvam says the credits are gone, live talk rests for 10 minutes. Then one call is let through to see.

**More than one server.** `MemoryBudget`, `FileBudget` and `MemoryLimits` only know about their own machine. The live site needs versions that keep the counts in the database. Write a class for `Budget` and one for `RateLimits`, and pass them to `createRouter`. Setting money aside has to be one step in the database, or two calls can both take the last credit. If the counts can't be read, nothing is sent.

## The stand-in, for tests

It answers in place of Sarvam, in Sarvam's own shapes, and can fail on purpose.

```ts
const fetch = standIn({ hear: { text: "और नीचे?" }, converse: ["silent", "fine"], speak: "cut_off" });
const r = createRouter({ apiKey: "test", fetch });
// Afterwards, fetch.sent lists what was asked.
```

The parts are `hear`, `converse`, `think`, `safety`, `speak` and `other`. A list is used one by one, and the last one repeats. Each entry is one of these words:

`fine`, `slow` (3 seconds), `silent` (never answers), `cut_off`, `down`, `garbled` (not an answer at all), `wrong` (the right shape with nothing usable in it), `nonsense`, `unknown_tool`, `overloaded`, `busy`, `out_of_credits`

or your own mix, such as `{ slowMs: 700, gapMs: 50, cutAfter: 3, text: "Sit back.", calls: [{ name: "show", args: { moment: "go_down" } }] }`. For danger, `{ yes: ["emergency"] }` answers yes to that question.

Everything it says is marked, so `trace.sample` is true and `checkSafety` refuses it. A test that needs the danger check to pass has to ask: `allowFakeSafety: true`.

Use fake timers for `slow` and `silent`, or the test really waits.

`createRouter({ mode: "sample" })` uses the stand-in for a whole app on your own machine. The live site never does: there it is `live` or `resting`.
