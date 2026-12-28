# Design

[All docs](README.md) · [README](../README.md)

**Everything is made of small squares, and lit like a lamp at dusk.**

[The squares](#the-squares) · [The body in lamp-light](#the-body-in-lamp-light) · [Day and night](#day-and-night) · [Ten scripts](#ten-scripts) · [Moving less](#moving-less) · [Small phones and weak ones](#small-phones-and-weak-ones) · [Signs and words](#signs-and-words)

![The first page at night: a figure stands by a lake, and the picture breaks up into squares beside the words](../media/first-page.jpg)

## The squares

*Taal* is a beat, and a square is the smallest one we can draw. A set done is a square. A day moved is a square. An hour slept is a square. So one shape carries the picture, the progress and the brand.

- **One field behind every page.** There is one canvas, and it never goes away when you change pages. Pictures come apart into squares of 2, 4, 8 and 16 pixels at their edge, and come together again as the next one.
- **The coach's orb** is made of squares of four pixels. Rings move into it while it listens and out of it while it speaks, and it spins faster while it thinks.
- **Headlines** on the first page are drawn from the same squares.
- **It has a budget:** 150,000 specks on a laptop, 46,000 on a phone, 24,000 on a weak device. [`src/field`](../src/field)

![The progress page by day: one square is one set, one hour, one day](../media/rhythm.jpg)

## The body in lamp-light

The body is dark, and warm light lies on it in fine grains, like dust in the light of a lamp. Three reasons:

1. **It shows form.** Where a knee points is easier to see from light and shadow than from a flat colour.
2. **It is nobody in particular.** You choose a woman or a man, height, build, skin, hair and clothes. It is a figure to learn from, not one to compare yourself with.
3. **The part you asked about glows.** A light falls on the knees, the back, or one of eighteen places, and on muscles by name. [`src/stage`](../src/stage)

It stands in a place we drew ourselves: a lotus lake, an old gym, a temple court, the reeds by the water. Each has its own light and air: sun through the gym's window and on its boards, rings and mist on the lake, dust that floats in the beams. [`air.ts`](../src/stage/air.ts) Moving has its place, and so does calming down, so you know where you are before you read a word.

## Day and night

![The same week by day and by night](../media/day-night.jpg)

Two moods with the same layout. The change takes half a second, because the browser is told that the colours are colours.

| | Night | Day |
|---|---|---|
| Page | `#090b0e` | `#edf0ee` |
| Words | `#eceee9` | `#14181b` |
| Lit: what is done, what you can press | `#e6b68b` | `#a8512a` |
| Stop: danger only | `#e5786d` | `#b3261e` |

One warm colour and one red. Red is kept for danger, so it still means something when it comes.

## Ten scripts

![The first page on a phone in ten languages](../media/languages.jpg)

- **Ten scripts, eleven languages.** Hindi and Marathi share one. Punjabi's is there for its name, and for what you say in it.
- **One family.** Anek, by Ek Type, was drawn for Indian scripts and Latin together, so English and Odia look like the same app.
- **Only what you read.** Each script is a file of its own, fetched when a letter of it is on the page. The row of language names uses files of about 2 KB that hold only those letters.
- **Room to breathe.** Telugu, Kannada, Malayalam and Odia reach higher and lower than Latin, so their lines stand further apart.
- **Room to grow.** A Tamil or Malayalam sentence can be much longer than the English one. Every page is drawn in long languages on a small phone before it opens. A few lines are still cut short there: [what is left](TESTING.md#not-tested-yet).

## Moving less

An app about movement has to be able to hold still. When your device asks for less motion, films become still pictures, the squares stop drifting, and pages change without sliding. The coach's body still moves, because that is the answer. When your device asks to save data, the films stay away too.

## Small phones and weak ones

- **A weak device is noticed in its first second.** The films stop and the drawing gets lighter. With no 3D at all, the body moves in small pixels, and the whole lesson still works. [`pixels.ts`](../src/stage/pixels.ts)
- **Four sizes for every page:** 360 and 390 wide, 1280 and 1440 wide, and a phone on its side.
- **Room for a thumb:** 52 pixels for what you press. Text is 18 pixels, 17 on phones.

![A set in Hindi on a phone](../media/phone-set.jpg)

## Signs and words

- **A sign has a shape, not only a colour.** Done is a full square, open is an outline, a rest day is dotted. It works without seeing red or green.
- **A guess looks like a guess.** What Taal isn't sure of has a dotted square until you say yes.
- **Short sentences.** The coach says one or two. Buttons say what will happen, not "OK".
- **No scolding.** There are no streaks, no red days, no "you missed". It says "not yet today".
- **The Tab key goes everywhere,** with a ring you can see and a link that skips to the content. Pages hold at double letter size. [How that is checked](TESTING.md#in-a-real-browser)
