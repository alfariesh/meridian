# Meridian

Every team's year, on one planet.

Meridian is a year-in-review for a whole organization. A host opens a room and puts it on a shared screen. Everyone
scans the code and sends short signals from their own division to a division they worked with:

- **Kudos**: something that worked between the two teams
- **Friction**: something that got stuck between them
- **Promise**: a commitment for next year

Each division is a continent on a 3D planet, and each signal is an arc of light that lands on the screen a moment
after it is sent. When the room is ready, **Unwrap the year** turns the signals into a short story: the strongest
bridge, the roughest crossing, the themes that run through the year, the quiet side of the planet, and three
commitments worth making. The planet turns to whatever the story is talking about.

Built for Netlify Unwrapped 2026 (work tools track, theme: year in review).

## Try it

Open the site and choose **Open the live demo**. You get a private copy of a fictional company's year (Halcyon
Roasters, 47 signals between 8 divisions) that you can add to, remove from and unwrap without affecting anyone else.
Open the join link on a phone to send a signal and watch it land on the first screen.

Keyboard shortcuts on the shared screen: `S` send a signal, `U` unwrap, `L` list of signals, `R` replay, `F` full
screen. In the story: arrow keys to move, space to pause, `Esc` to close.

## How it uses Netlify

**Netlify Database** holds everything: rooms, signals and stories, in three Postgres tables created by one migration
(`netlify/database/migrations`). The phone and the shared screen read the same rows through Netlify Functions, which is
what makes the room live. Signals get a per-room sequence number inside a single statement, so the screen can ask for
"everything after number 31" every few seconds and never miss or repeat one. Stories are stored under a fingerprint of
the signals they describe, so unwrapping an unchanged room is a single read.

**Netlify AI Gateway** writes the story. The function creates an Anthropic client with no arguments and Netlify supplies
the credentials, so there is no API key in this project. The model receives the divisions, the counts and the signals
(never the authors' names) and returns structured JSON that is checked against the room before it is stored: a quote
must be a real signal between the two divisions it is attached to, and a commitment must name two divisions that exist.

Every number shown in the app is computed in `shared/stats.ts`, on the server and in the browser alike. The model only
writes the words around those numbers, so a story cannot invent a count. If the gateway is unavailable or the daily
budget is used up, the same chapters are filled from the counts alone and the screen says so.

## Run it locally

Requires Node 24 and pnpm.

```sh
pnpm install
pnpm dlx netlify database migrations apply   # creates the tables in the local database
pnpm dev
```

The Netlify Vite plugin runs the functions and a local Postgres database alongside the app. The AI Gateway only works
on a deployed site (or a linked one), so locally the story is the computed version.

```sh
pnpm test        # unit tests
pnpm typecheck
pnpm build
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/globe/` | The planet: layout maths, shaders and the three.js scene |
| `src/pages/` | Landing, new room, the shared screen, the phone form |
| `src/components/` | The story, the signal form, the feed, the join card |
| `shared/` | Types, limits, statistics and the demo story, used by browser and server |
| `server/` | Database access, validation and the story writer |
| `netlify/functions/` | The HTTP API |
| `netlify/database/migrations/` | The database schema |
| `tests/` | Unit tests for statistics, layout, validation and story checks |

## Settings

All optional, set as environment variables on the Netlify project.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MERIDIAN_MODEL` | `claude-haiku-5-5` | Model that writes the story for rooms people create |
| `MERIDIAN_SHOWCASE_MODEL` | `claude-opus-5-5` | Model that writes the story for the untouched demo, once |
| `MERIDIAN_DAILY_AI_RECAPS` | `40` | Model-written stories allowed per day across all rooms |

## Notes

- A room has no accounts. Anyone with its code can send signals and read them; the browser that created the room keeps
  a host key that allows removing a signal.
- Demo rooms are private copies and are deleted after seven days.
- Halcyon Roasters and everyone in it are invented for the demo.
