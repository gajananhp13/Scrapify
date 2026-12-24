# Hyperframes Composition Brief: Scrapify (API Routes)

## Objective
Create a short launch-style brag video for Scrapify's API Routes feature.

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080
- Duration: 21.5 seconds

## Source Material
- Project root: `D:\scapify\Scrapify`
- Primary files read: `src/app/api-routes/page.tsx`, `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/components/api-interface-display.tsx`, `src/components/url-input-form.tsx`, `src/components/app-navbar.tsx`, `src/components/hero-visual.tsx`, `src/lib/api-endpoints.ts`, `README.md`
- Product name: Scrapify
- Tagline / strongest claim: "Turn any website into structured data."
- Key UI or visual moment to recreate: the dark "Void Prism" glass endpoint interface — grouped endpoint rows with colored HTTP-method badges, the stats row, the TypeScript / OpenAPI tab strip, and the gradient Scrape button.
- Copy that must appear verbatim:
  - "Point it at an API." (hook overlay — creative framing)
  - "Detect an API" (real UI label)
  - "Analyzing API surface…" (real UI copy)
  - "Turn any website into structured data." (product headline)
  - "Now it does APIs too." (outro line — creative framing)

## Creative Direction
- Tone preset: `default`
- Creative direction: "developer-tool launch — the moment API docs turn into a typed client"
- Interpretation: playful-clean and postable, but restrained and confident, not chaotic. Snappy entrances, comfortable holds on copy that must be read, no winking. The product's competence is the punchline.
- Angle: You hand Scrapify a boring URL full of API docs, and it hands the API back — as a typed client and a spec. Paste docs, get code.
- Hook: a dark glass URL bar; a cursor types a real OpenAPI URL character by character; the gradient **Scrape** button gets one decisive click. On-screen: **"Point it at an API."**
- Outro / punchline: **"Scrapify"** lockup + "Turn any website into structured data." then "Now it does APIs too."
- Avoid:
  - Generic SaaS language ("streamline your workflow", "10x faster")
  - Abstract filler visuals (equalizer bars, generic particles, pulsing orbs)
  - Unrelated visual redesign — keep the Void Prism palette and glass UI

## Visual Identity
- Background: `#090B11` (hsl(226 32% 5%)) with mesh glow (violet + cyan radial gradients) and a faint dot-grid
- Card/glass: `rgba(148,163,184,0.06)` surface over the background, `1px` border `rgba(148,163,184,0.14)`, subtle blur
- Text: `#F8FAFC` (primary), `#A6B0C3` (muted — brightened from the app's muted token to clear WCAG AA on the void background)
- Accent: primary `#3B82F6`, violet `#A78BFA`, cyan `#22D3EE`
- HTTP method colors (from `api-interface-display.tsx`): GET `#22C55E`, POST `#3B82F6`, PUT `#F59E0B`, PATCH `#A855F7`, DELETE `#EF4444`
- Display font: Poppins (600-800) with system fallback
- Body font: Inter with system fallback
- Mono font: Source Code Pro with `ui-monospace` fallback
- Visual references from the project: the glass endpoint list with colored method badges; the tri-color gradient headline; the gradient Scrape button; the tab strip (Detected / TypeScript / OpenAPI)

## Storyboard
Use the storyboard in `brag-output/brag-plan.md` as the creative contract.

Scene summary (with clip windows; 0.3s overlaps create the crossfades):
1. "Point it at an API" (hook) — 0.0-4.0s — glass app window, typed OpenAPI URL, cursor click on the gradient Scrape button; overlay line "Point it at an API."
2. "Analyzing API surface" → endpoint flood — 3.7-9.5s — loading row then the result panel; stats count up (Endpoints 19, Collections 3); grouped endpoint rows arrive one by one with colored method badges; overlay "Every endpoint." → "Every method."
3. "A typed TypeScript client" — 9.2-14.0s — tab strip highlights TypeScript; code panel reveals real `export async function getPetById(` signatures; overlay "A typed TypeScript client."
4. "And an OpenAPI 3.0 spec" — 13.7-17.5s — tab highlights OpenAPI; a spec document reveals; overlay "And an OpenAPI 3.0 spec."
5. Outro / punchline — 17.2-21.5s — Scrapify logo lockup + "Turn any website into structured data." / "Now it does APIs too."

## Audio
- Audio role: warm, upbeat bed with a small number of precise, motion-matched UI accents; one payoff bell on the final lockup.
- Audio arc: typed URL build → endpoint flood / code reveals scored with ticks → calm second payoff → clean bell landing as the bed fades.
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`
- Music treatment: start at 0s under the typed URL, hold steady, small lift into the endpoint reveal, fade out across the final logo (volume ~0.32; fade to 0 over the last ~1.6s).
- Music cue guidance: bundled preset read — `assets/music/cues/happy-beats-business-moves-vol-1-by-ende-dot-app.music-cues.json`; tempo 120.19 BPM; grid ~0.5s. Strong cues in-window: 16.02, 17.02, 17.52, 18.02, 18.52, 20.02, 21.01, 22.01, 23.02. Plan locks: OpenAPI spec reveal → 16.02s (`// beat-locked`), final logo → 20.02s (`// beat-locked`). Endpoint-row reveals snap to every-other beat (~1.0s apart) for readability (`// beat-grid`).
- Audio-reactive treatment: **skipped — extraction unavailable.** The `hyperframes-creative` extraction helper (`scripts/extract-audio-data.py`) requires Python audio deps (`librosa`/`scipy`/`soundfile`); this machine has Python 3.14 but none of those modules and no `uv`. Per the /brag contract, note and continue without audio-reactive. Compensating motion: continuous ambient mesh-glow breathing, a blinking code caret, and beat-snapped entrances keep the frame alive.
- Audio-coupled moments:
  - Scene 1 — typed URL → randomized keypress ticks; Scrape press → interface click
  - Scene 2 — endpoint rows → soft drop, one per row; stats count-up → soft tick; loading → no sound
  - Scene 3 — tab flip → select click; code lines → thinned keypress ticks
  - Scene 4 — OpenAPI tab → select click; spec reveal → soft bong (beat-locked 16.02s)
  - Scene 5 — final logo → heavy bell (beat-locked 20.02s) over the fading bed
- SFX selection guidance: match each sound to its gesture; keep ticks low high-frequency risk; reserve the bell for the final payoff. Prefer fewer, well-timed cues.
- SFX analysis guidance: `.agents/skills/brag/assets/sfx/sfx-analysis.md` — chosen files are low/medium HF risk.
- Exact SFX choice: Hyperframes chose the filenames, timestamps, density and volume below.
- Audio files: chosen music + SFX copied into `composition/assets/`.

SFX used (all copied into `composition/assets/sfx/`):
- `keyboard/keypress-001..008.wav` — typing ticks (randomized across the set)
- `interface/click_003.ogg` — Scrape press (button)
- `interface/select_008.ogg` — tab switches (selection)
- `interface/drop_001.ogg` — endpoint-row arrivals (soft placement)
- `interface/bong_001.ogg` — OpenAPI spec reveal (soft announcement)
- `impact/impactSoft_medium_001.ogg` — TypeScript client reveal (major reveal)
- `impact/impactBell_heavy_000.ogg` — final logo payoff (bell)

## Hyperframes Instructions
Load the composition-building Hyperframes domain skills — `hyperframes-core` (composition contract + `data-*` timing), `hyperframes-animation` (motion), `hyperframes-creative` (design spec, beats, audio-reactive), `hyperframes-keyframes` (seek-safe keyframes), and `hyperframes-cli` (lint/check/render). /brag is its own workflow: do not enter the `hyperframes` entry-point intent interview and do not route into its generic promo / launch-video workflow. Prefer native Hyperframes conventions over anything in `/brag`.

Requirements:
- Show at least one real UI, copy, or visual element from the source project. → the recreated API Routes endpoint interface, tab strip, and verbatim UI copy.
- Keep all text readable in the final render. → WCAG AA expected; `check` gates.
- Keep the video within 15-25 seconds. → 21.5s.
- Include the planned music/SFX layer. → present.
- Treat `/brag` audio notes as guidance, not a fixed cue sheet.
- Use only 1-3 strong cue locks. → OpenAPI reveal (16.02s) and final logo (20.02s).
- Run `hyperframes check` before render — brag's single gate.
- Keep creation and rendering local.
