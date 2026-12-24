# Brag Plan: Scrapify (API Routes)

## What is this app?
Scrapify turns any website into structured data, and its newest feature — API Routes — points at any API reference page or OpenAPI/Swagger document, extracts every endpoint, and generates a typed TypeScript client plus an OpenAPI 3.0 spec. The funniest, most impressive thing: a scraper that reads an API's own docs and hands the API back to you as working code.

## The angle
A developer-tool launch, played straight and satisfying. The premise: *you hand Scrapify a boring URL full of API docs, and it hands you back the API — as a typed client and a spec.* The joke is the sheer competence of it: paste docs, get code. Ground it in the product's real flow (paste → analyze → endpoints → typed client → OpenAPI), keep the dark "Void Prism" glass UI, and let the colored HTTP-method badges do the visual talking.

## Hook (first 2-3 seconds)
A dark glass URL bar. A cursor types a real-looking OpenAPI URL character by character. The gradient **Scrape** button gets one decisive click. On-screen line, big: **"Point it at an API."** This earns the next 20 seconds because it promises an absurd trade — a URL in, a whole API out.

## Key moments (the middle)
- **The endpoint flood.** When analysis lands, the stats row ticks up — **Endpoints 19**, **Collections 3** — and grouped endpoint rows arrive one by one, each stamped with a colored method badge: `GET` green, `POST` blue, `PUT` amber, `DELETE` red. This is the "it actually read the docs" moment.
- **The typed client.** The view flips to the **TypeScript** tab and a generated client reveals line by line — real function signatures like `export async function getPetById(`. The promise cashes out: docs → typed code.
- **The OpenAPI output.** The **OpenAPI** tab reveals a spec document. One more artifact, same URL.

## Outro / punchline
The glass UI settles to the **Scrapify** lockup with the product's own headline: **"Turn any website into structured data."** Then one line under it, deadpan-competent: **"Now it does APIs too."** (frame), landing on the brand mark. Let the logo hit on a strong music cue.

## User flow worth showing
entry → key action → result (the real working-app flow, pulled from the API Routes page):
1. **Entry** — paste an API docs / OpenAPI URL into the dark input bar (`Detect an API`).
2. **Key action** — the app shows **"Analyzing API surface…"** while it parses the spec, scrapes the docs, and asks the model to fill the gaps.
3. **Result** — a grouped endpoint interface with per-method badges, a count-up of endpoints/collections, then the **TypeScript** client and **OpenAPI 3.0** outputs ready to copy or download.

## Tone
- Preset: `default`
- Creative direction: "developer-tool launch — the moment API docs turn into a typed client"
- Interpretation: playful-clean and postable, but restrained and confident, not chaotic. Snappy entrances, comfortable holds on the copy that must be read, no winking. The product's competence is the punchline.

## Format: landscape — 1920x1080
## Duration: 21.5s

## Visual identity (from the project)
- Background: hsl(226 32% 5%) (dark "Void Prism"; approx #090B11) with the mesh glow overlay (violet/cyan radial gradients) and faint dot-grid
- Card/glass: hsl(228 28% 8%) at low alpha over the background
- Accent: primary hsl(217 91% 60%) (#3B82F6) → violet hsl(263 85% 70%) (#A78BFA), cyan hsl(191 97% 55%) (#22D3EE)
- Text: hsl(210 40% 98%) (#F8FAFC); muted hsl(218 11% 55%)
- HTTP method colors (from `api-interface-display.tsx`): GET hsl(158 64% 45%), POST hsl(217 91% 60%), PUT hsl(38 92% 50%), PATCH hsl(262 83% 62%), DELETE hsl(0 84% 60%)
- Display font: Poppins (weights 600-800)
- Body font: Inter
- Mono font: Source Code Pro
- Strongest visual element: the glass endpoint list with colored `GET/POST/DELETE` method badges, grouped under collection headers; the tri-color gradient headline ("Turn any website into **structured data**") with its underline; the gradient Scrape button.

## Share copy (draft)
Paste an API docs page or an OpenAPI/Swagger URL. Scrapify reads it and hands back every endpoint — plus a typed TypeScript client and an OpenAPI 3.0 spec. Now it does APIs, not just pages.

## Audio direction
- Role: warm, upbeat bed with a small number of precise, motion-matched UI accents; one payoff bell on the final lockup.
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3` (full upbeat, most energetic; best for `default`). Volume posture ~0.32.
- Music treatment: start at 0s under the typed URL, hold steady, small lift into the endpoint reveal, fade under the final logo.
- Music cue guidance: bundled preset read — `assets/music/cues/happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.json`; tempo 120.19 BPM; grid ~0.5s. Strong cues available in-window: 16.02, 17.02, 17.52, 18.02, 20.02, 23.02s. Plan to lock the OpenAPI reveal to 16.02s and the final logo to 20.02s. Snap the endpoint-row reveals to every-other beat (~1.0s apart) for readability. No strong cues exist before 16s, so hook and endpoint scenes use natural timing.
- Audio-reactive treatment: subtle; music RMS/bass makes the hero glow and the stat/glass panel presence breathe. No waveform/equalizer bars.
- SFX posture: moderate, motion-matched. Randomized keypress ticks for the typed URL, one click for the Scrape button, soft drop/card sounds for the endpoint rows, a soft announcement cue on the TypeScript reveal, and one bell on the final logo.
- Audio-coupled moments: typed URL (key ticks), Scrape click, endpoint rows arriving one by one, stats count-up, tab switch (select click), TS client line reveal, final logo (bell).
- Restraint rule: no dense stacking; sound must not outrun the copy. Nothing aggressive or comedic — this is confident, not chaotic.

## Storyboard

### Scene 1 — "Point it at an API" (hook) — 4.0s
Dark Void-Prism background with mesh glow + dot-grid. A glass app window (navbar with the Scrapify mark, "API Routes" heading). A centered glass URL bar. A cursor types `https://petstore.swagger.io/v2/swagger.json` character by character; the Globe icon lights up. Big centered overlay line (Poppins, 700): **"Point it at an API."** Cursor then clicks the gradient **Scrape** button, which depresses and glows.
Sequential/interaction: yes — type the URL char by char, then a simulated cursor click on Scrape.
Audio intent: eager, anticipatory; typing ticks build, one crisp click lands the action.
Audio-coupled idea: randomized `keyboard/keypress-*.wav` per character; one `interface/click_001.ogg` (or `ui/click1.ogg`) on the Scrape press.
Music: upbeat bed, low under the typing.
Transition mood: hard cut → Scene 2

### Scene 2 — "Analyzing API surface" → the endpoint flood — 5.5s
The input area collapses to a slim loading row: spinner + **"Analyzing API surface…"** (real UI copy), briefly. Then the result panel slides up: title line **"Petstore"**-style header is generic ("Discovered API"), and the stats row counts up — **Endpoints 19**, **Collections 3**, **From spec / AI / Heuristic**. Below, grouped endpoint rows arrive one by one under collection headers, each with a colored method badge (`GET`, `POST`, `PUT`, `DELETE`) and a monospace path. Overlay copy, mid-scene: **"Every endpoint."** then **"Every method."**
Sequential/interaction: yes — 5-6 endpoint rows appear one by one (badge + path), grouped under 2-3 collection headers.
Audio intent: momentum and payoff; each row lands with a soft tick.
Audio-coupled idea: soft `interface/drop_001.ogg` / card-place sounds on each row; a subtle counter tick on the stats count-up.
Music: bed steady; a small lift as the panel slides up.
Transition mood: crossfade → Scene 3

### Scene 3 — "A typed TypeScript client" — 4.5s
The result panel's tab strip highlights the **TypeScript** tab (a `select` click). The code panel reveals a generated client, line by line — `export async function getPetById(`, `export async function listPets(`, `export async function createPet(` — with syntax coloring in Source Code Pro. Overlay line (Poppins 700): **"A typed TypeScript client."** Plus a small grounded sub-line: "generates a typed TypeScript client" is the product's own claim, so keep the on-screen word **typed** and **client**.
Sequential/interaction: yes — code lines reveal top to bottom (fast reveal, hold the set).
Audio intent: satisfying, skillful; soft ticks as lines land.
Audio-coupled idea: light `keyboard` ticks thinned for the code reveal; one soft announcement accent as the tab flips.
Music: bed continues.
Transition mood: slide → Scene 4

### Scene 4 — "And an OpenAPI 3.0 spec" — 3.5s
The tab strip highlights **OpenAPI**. The spec panel reveals a JSON-ish OpenAPI document (`"openapi": "3.0.0"`, `"paths":`, `"components":`) with a gentle scroll. Overlay line (Poppins 700): **"And an OpenAPI 3.0 spec."**
Sequential/interaction: none (a gentle reveal + slow scroll).
Audio intent: the second payoff; confident and calm.
Audio-coupled idea: one soft accent as the spec lands. No busy sound.
Music: bed; approach the swell.
Transition mood: crossfade → Scene 5

### Scene 5 — Outro / punchline — 4.0s
Everything settles to the **Scrapify** logo lockup (the glowing mark) centered on the void. Under it, the product's own hero headline: **"Turn any website into structured data."** Then one line, smaller: **"Now it does APIs too."** Hold, then fade.
Sequential/interaction: none (two-line settle).
Audio intent: clean landing; the payoff.
Audio-coupled idea: one payoff bell (`impact/impactBell_heavy_000.ogg`) on the logo hit; music fades under it.
Music: bed fades out across the outro.
Transition mood: hold → fade to black

**Music mood for this video:** upbeat, polished, confident (default-tone business bed)
**Audio summary:** a warm upbeat bed carries a typed-URL build, small motion-matched ticks score the endpoint flood and code reveals, and one bell lands on the final logo as the music fades.
