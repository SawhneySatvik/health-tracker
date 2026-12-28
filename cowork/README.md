# Taal in Sarvam Cowork

**A Sunday planner.** Tell a Cowork agent how much time you have. It asks Taal, and brings back a week in which every movement opens as a 3D lesson you can interrupt.

> "I have 20 minutes, three days a week, no equipment, and a sore knee. Plan my week."

The agent talks. Taal's own rules choose the movements, the same rules as in the app. No model can add a movement or change an amount inside Taal. The first time someone opens a lesson, Taal asks a few short questions of its own. Seven movements, such as the squat, open without them.

## Set it up

1. In [Cowork](https://indus.sarvam.ai/indus), open **Connectors** and add a custom MCP connector.
2. Name it `taal`, with the address `https://taal-health.vercel.app/api/mcp` and no sign-in.
3. Check the connection. It has three tools.
4. Make an agent with the words in [`agent.md`](agent.md), and give it only this connector. [`SKILL.md`](SKILL.md) can be added as a skill.
5. For every Sunday, make a scheduled task with the last text in `agent.md`.

Cowork may review a new connector before an agent can use it.

## The tools

| Tool | What it gives |
|---|---|
| `plan_week` | A week that fits the days, minutes, equipment, health answers and sore parts. The first time, it gives the health questions instead |
| `find_movements` | Movements by place, equipment and kind |
| `explain_movement` | The steps, the common mistakes, who should take care, and the lesson |

## Safety and privacy

- **Danger comes first.** Every tool takes the person's own words and looks for danger words in them, in eleven languages. If there are any, it gives Taal's fixed words and the number to call, and no plan. This is the word list only, without Sarvam Prism, so it misses more than the app does.
- **No health answers, no plan.** Chest pain or fainting leads to a doctor. Anything else that is ticked leads to gentle movements only.
- **It can't reach anyone's record.** It only reads what Taal knows about movements. Taal keeps and logs nothing that is sent to it. What is said to the agent is kept in Cowork, under Sarvam's own rules.

Code: [`connector.ts`](../src/server/cowork/connector.ts), [the address](../src/app/api/mcp/route.ts) and [its tests](../src/server/cowork/connector.test.ts).
