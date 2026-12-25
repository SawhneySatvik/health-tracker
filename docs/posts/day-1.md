# Day 1 post

Draft for the author to post. Attach a screen recording of the body lighting up.

## X

**1**

Resha रेशा means fibre.

It's a health app where your body is the dashboard: 108,000 points of light, and what you train lights up.

Day 1 of my @SarvamAI Year-End Hackathon build, Hit the Gym track. Live preview: https://resha-cyan.vercel.app

@SarvamForDevs #SarvamYearEndHackathon

**2**

I built the engine room first: a router that sits between the app and Sarvam.

The app never names a model. It asks for a task: hear, check_safety, coach_reply, speak. One table picks the model, the time limit, the backup and the most it may cost.

**3**

Rate limiters have a trap. Set the refill to 80% of the limit and it looks safe.

But a full bucket plus a minute of refill can go past the limit. So the router keeps both together at 80%, and a test checks the worst minute for each limit.

**4**

One sentence takes this path:

Saaras hears it
→ a word list, then Prism, check for danger
→ Sarvam 105B answers
→ Bulbul says it

If the check fails, no coach speaks. If someone sounds in danger, coaching stops and Tele-MANAS (14416) and 112 appear.

**5**

Folders:

packages/sarvam-router: the AI layer, knows nothing about health
src/server: safety and coaches
src/scene: the body
src/components: the panels
src/app: pages and 3 API routes

The router can move to another project as it is.

**6**

What doesn't work yet: nothing is saved, the numbers engine isn't built, and the public site answers with marked samples, not live ones.

Next: the Gym and Ground scenes, then four coaches that can disagree with each other.

## LinkedIn

I'm building Resha (रेशा, "fibre") for the Sarvam Year-End Hackathon: a health app where your body is the dashboard. It is drawn with 108,000 points of light, and the muscles you train light up.

On day 1 I built the part nobody sees first: a router between the app and Sarvam's models.

The app never names a model. It asks for a task, such as "check safety" or "coach reply", and one table decides the model, the time limit, the backup and the highest cost. The router also handles:

• Rate limits. They belong to the account, so all visitors share one bucket for each limit, kept at 80%.
• Retries. A busy server gets another try. A bad request never does, and neither does a phone call that may already be ringing.
• Money. The cost is set aside before a call, so calls at the same moment can't slip past the cap together.
• Privacy. The log has no field for what a person said, so it can't be logged by mistake.

Safety runs before any coach. If the check can't answer, no coach speaks. If someone sounds in danger, coaching stops and Tele-MANAS (14416) and 112 appear.

The folders follow the same idea: the router is its own package and knows nothing about health, the server folder holds safety and the coaches, and the scene folder holds the body.

It's early. Nothing is saved yet, the numbers engine isn't built, and the public site answers with marked samples. Next come the Gym and Ground scenes, and four coaches that can disagree with each other.

Live preview: https://resha-cyan.vercel.app

@Sarvam #SarvamYearEndHackathon
