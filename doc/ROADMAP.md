# Roadmap

[All docs](README.md) · [README](../README.md)

Taal grows in phases. Each part is built behind a switch of its own, gets its words in ten languages and its tests, goes through a round of trying to break it, and only then opens.

```mermaid
flowchart TB
  subgraph live["LIVE"]
    direction LR
    p1["<b>1. The coach</b>"] --> p2["<b>2. The company</b>"] --> p3["<b>3. Places and plate</b>"] --> p4["<b>4. More for the camera</b>"] --> p5["<b>5. The story</b>"]
  end
  subgraph built["BUILT, OPENS NEXT"]
    direction LR
    p6["<b>6. Closer to home</b>"]
  end
  subgraph plan["PLANNED"]
    direction LR
    p7["<b>7. Side by side</b>"] --> p8["<b>8. Wider</b>"]
  end
  live --> built --> plan
```

*As of 29 December 2026.*

## Live

**1. The coach** *(25 to 27 December).* The squat you can interrupt, the danger check, 100 movements, the week, meals, health, the doctor's page, ten languages, accounts, the planner for Sarvam Cowork.

**2. The company** *(28 December).* The camera, first for the squat, the buddy, nudges, moving together, notifications, three easy minutes after days away, the week as a picture, the example with made-up days.

**3. The places and the plate** *(29 December).* Light and air in every place the body stands in. The meal you are about to eat on the plate, where each dish can be opened, swapped or written down. A shopping list from your week that stays on your device.

**4. More for the camera** *(29 December).* It counts [20 movements](FEATURES.md#what-the-camera-counts), and in 15 of them says one thing to change, on its own page and in a workout. The counter was tried on films of our drawn body, and by one person with four movements. More people come next.

**5. The story** *(29 December).* The first page told in seven scenes with the live body in them. A body you turn, come closer to and take through a movement by hand. The same header everywhere, with help one tap away. What comes next after a workout.

**From phase 6: a voice from home** *(29 December, evening).* Someone at home lends their voice for five fixed lines, in English and Hindi. It needs an account, so that one tap can delete it everywhere. A few families trying it come next.

## Built, in this repository, opening next

**6. Closer to home.** A voice from home is live. Each of the others waits for something outside the code:

| | What it waits for |
|---|---|
| An evening check-in | The agent set up at Sarvam with the shortest storage there is |
| Sleep read from a watch | A project at Google, and its review |
| A reminder by phone | A number to call from, and a real test call. Today it only runs as practice, on a page |

## Planned

**7. Side by side.**
- Four more movements for the camera: forward lunge, good morning, front raise and overhead triceps
- Your outline beside the coach's, so that you see the difference yourself, still on your device
- A whole workout where the phone stays where you put it, and your voice does the rest
- A look back at your own movement afterwards, and a short first-day check that finds where to begin

**8. Wider.**
- Mind as a longer talk, with clear limits: it listens, it leads to people, and it is never a therapist
- A first sport, where Taal keeps count when you call it out
- The 42 movements that eight languages still miss, and Punjabi on screen
- Signing in with Google, and a way to replace a lost password

## Before any of it is bigger, it has to be truer

These matter more than new parts. They need people, not code:

1. Real people in front of the camera, and on real phones
2. Speakers of each language, reading the words
3. A trainer, a doctor and a dietitian, reading the movements and the rules
4. A few weeks with a few people, to learn whether they keep moving

What stands open today is listed under [Not tested yet](TESTING.md#not-tested-yet).
