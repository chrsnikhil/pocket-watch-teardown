# Web Works milestone 1 implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything students need on the first morning: event site, sign-in, confirmed team, ID card, daily check-in, announcements and an admin desk.

**Architecture:** One Next.js app in `web/`, split into feature modules. Supabase holds data and enforces every rule in Postgres. A framework-free TypeScript physics core drives three.js scenes; anime.js handles choreography.

**Tech Stack:** Next.js 16.5.3, React, TypeScript strict, three 0.188.0, animejs 5.1.0, @supabase/supabase-js 2.121.0, @supabase/ssr 0.12.7, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-web-works-design.md`

**Execution:** native, in this session.

## Global Constraints

- Nothing may cost money: Supabase Free, Vercel Hobby, no paid services.
- Work on branch `web-works`, only in `web/` and `docs/`. The watch page and its assets stay unchanged.
- **Do not commit or push until the user asks.** Each task ends with `pnpm check` instead.
- The repository is public: no secrets, no student data. Keys live in `web/.env.local` (ignored) and Vercel settings.
- Registration is a "Register now" link to `https://forms.gle/NnbXhqFtgcSLcfjJ6`. Check-in never depends on Google Meet.
- Event name "Web Works". 29 to 31 December 2026, start 9:00 AM, deadline 6:00 PM on the 31st, India time (UTC+05:30).
- Colours `#121110`, `#f3efe9`, `#e2b56a`, `#ff6a55`; Space Grotesk, Cormorant Garamond italic for accents only.
- Every action works by keyboard, at 360 px, with 3D off and with reduced motion.
- The footer credits `chrsnikhil` for the original watch.

## Review Focus

1. A student double-taps Wind or has two tabs open: one check-in, first time kept. (Task 5)
2. A college email typed in the form with capitals or spaces: the student still matches their team. (Task 7)
3. The phone's clock or time zone is wrong: the server's India time decides, and the page shows it. (Tasks 1, 5)
4. The tab sleeps for an hour: the simulation resumes calmly, without a jump or a freeze. (Task 2)
5. WebGL is missing or its context is lost: the still picture appears and the form still works. (Task 3)

## File Structure

```
web/
  app/                    routes: (public) /, /tracks, /rules; /me, /me/card, /me/check-in; /admin; /auth/callback
  modules/event/          config.ts (dates, tracks, prizes, scoring), clock.ts (India-time windows), sections
  modules/physics/        escapement.ts, mainspring.ts, gearTrain.ts, crown.ts, lanyard.ts, pendulum.ts, stepper.ts
  modules/watch/          engine.ts, materials.ts, model.ts, teardown.ts, quality.ts, WatchCanvas.tsx
  modules/card/           traits.ts, draw.ts, exportCard.ts, LanyardCard.tsx
  modules/teams/          queries.ts, actions.ts, normalize.ts, csv.ts
  modules/checkin/        actions.ts, WindCrown.tsx, CheckInForm.tsx
  modules/admin/          queries.ts, actions.ts, tables
  lib/supabase/           browser.ts, server.ts, proxy helper
  public/watch/           watch.glb, textures, stills (copied from assets/)
  supabase/migrations/    schema, functions, policies
  supabase/tests/         permission and rule tests
  scripts/sheet-sync.gs   Google Apps Script for the form's response sheet
```

`modules/physics` imports nothing from React, three or anime. `modules/watch` is loaded only in the browser, by dynamic import.

---

### Task 1: App, event facts and public pages

**Files:** Create `web/` scaffold, `modules/event/{config,clock}.ts`, public routes. Test: `modules/event/clock.test.ts`, `e2e/public.spec.ts`

**Interfaces, produces:**
- `EVENT: { name, start: Date, deadline: Date, registerUrl, tracks: Track[], prizes, scoring }`
- `type Day = 1 | 2 | 3`
- `checkInWindow(day: Day): { opens: Date; closes: Date; lateUntil: Date }`
- `checkInState(day: Day, now: Date): 'early' | 'open' | 'late' | 'closed'`

- [ ] **Step 1:** Write `clock.test.ts`:

```ts
const at = (s: string) => new Date(s + '+05:30');
expect(checkInState(1, at('2026-12-29T08:59:59'))).toBe('early');
expect(checkInState(1, at('2026-12-29T09:00:00'))).toBe('open');
expect(checkInState(1, at('2026-12-29T23:59:59'))).toBe('open');
expect(checkInState(1, at('2026-12-30T00:00:00'))).toBe('late');
expect(checkInState(1, at('2026-12-30T10:00:00'))).toBe('closed');
expect(EVENT.scoring.reduce((n, s) => n + s.points, 0)).toBe(100);
expect(EVENT.tracks).toHaveLength(7);
```

- [ ] **Step 2:** Run `pnpm vitest run modules/event`. Expected: fails, module not found.
- [ ] **Step 3:** Implement `config.ts` and `clock.ts`. Dates are built from fixed `+05:30` strings, never from the device's time zone.
- [ ] **Step 4:** Tests pass, also with `TZ=America/New_York`.
- [ ] **Step 5:** Build the public pages: event, seven tracks, rules, schedule, prizes (₹2,500, ₹1,500, ₹1,000), scoring, contact, Register now. Server-rendered, readable without JavaScript.
- [ ] **Step 6:** `public.spec.ts`: Register now has the exact form address; no sideways scroll at 360 px; one `h1` per page; no console errors.
- [ ] **Step 7:** Add `pnpm check` = typecheck, lint, unit tests, build. It passes.

### Task 2: Physics core

**Files:** Create `modules/physics/*.ts`. Test: `modules/physics/physics.test.ts`

**Interfaces, produces:**
- `createStepper(hz: number, step: (dt: number) => void): (elapsed: number) => void`, at most 0.1 s simulated per call
- `torque(wind: number): number`, input and output 0 to 1
- `createEscapement(o?: { wind?: number }): { theta, omega, beats, amplitude, wind, running, step(dt), kick(omega) }`
- `trainAngles(beats: number): Record<'escape'|'fourth'|'third'|'center'|'barrel', number>`
- `createCrown(o: { teeth: number; turns: number }): { angle, wind, clicks, drag(delta), release(), step(dt) }`
- `createLanyard(o: { points: number; length: number; card: { w: number; h: number } }): { points, card: { x, y, z, quaternion }, grab(p), move(p), release(), step(dt) }`
- `createPendulum(o: { omega: number; zeta: number }): { angle, velocity, push(v), step(dt) }`

**Values:** 18,000 beats an hour, so `ω0 = 5π` rad/s; `Q = 40`; full-wind amplitude 270°; unlock angle 22°. Energy lost each half swing is `πE/Q`, so the impulse at full torque is `πω0²A²/(2Q)` per unit inertia. Teeth: barrel 84, centre 80/12, third 75/10, fourth 80/10, escape 15/8. Step rate 480 Hz.

- [ ] **Step 1:** Write failing tests with these assertions:

```ts
// 60 s fully wound
expect(Math.abs(esc.beats - 300)).toBeLessThanOrEqual(1);
expect(deg(esc.amplitude)).toBeCloseTo(270, -1);
// amplitude follows the square root of torque
expect(ampAt(0.3) / ampAt(1)).toBeCloseTo(Math.sqrt(torque(0.3) / torque(1)), 1);
// unwound: it stops and stays stopped; winding and a kick start it again
expect(run({ wind: 0 }, 60).running).toBe(false);
// gear ratios: 300 beats turn the fourth wheel once
expect(Math.abs(trainAngles(300).fourth)).toBeCloseTo(TAU, 6);
expect(Math.abs(trainAngles(18000).center)).toBeCloseTo(TAU, 6);
// neighbouring wheels turn opposite ways
expect(Math.sign(a.third)).toBe(-Math.sign(a.fourth));
// the ratchet never runs backwards
crown.drag(-1); expect(crown.wind).toBe(before);
// the ribbon stretches less than 2% while the card is thrown, and settles under gravity
expect(maxStretch).toBeLessThan(0.02);
// waking from sleep simulates at most 0.1 s, and nothing is NaN
stepper(3600); expect(simulated).toBeLessThanOrEqual(0.1001);
```

- [ ] **Step 2:** Run them and see them fail.
- [ ] **Step 3:** Implement. Semi-implicit Euler for the balance, with the impulse applied when `theta` changes sign. Position-based dynamics with 8 substeps for the lanyard; the card is three particles held rigid, and its rotation comes from their frame.
- [ ] **Step 4:** Tests pass, and one simulated second of all systems costs under 4 ms in Node.

### Task 3: Watch engine and scroll story

**Files:** Create `modules/watch/*`, copy assets to `public/watch/`. Test: `modules/watch/quality.test.ts`, `e2e/watch.spec.ts`

**Interfaces:** Consumes Task 2. Produces:
- `createWatch(canvas, { quality, model }): Promise<Watch>`; `Watch = { setProgress(0..1), setStage(1..7), setWind(0..1), tick(dt), resize(), dispose() }`
- `pickQuality(d: { webgl2, reducedMotion, saveData, cores, memory? }): 'high' | 'balanced' | 'still'`
- `<WatchCanvas mode="story" | "team" | "wind" />`

- [ ] **Step 1:** Test `pickQuality`: no WebGL 2, reduced motion or data saver gives `still`; 4 cores or fewer gives `balanced`; otherwise `high`. Fail, implement, pass.
- [ ] **Step 2:** Port studio light, materials, model loading, mesh merging, hairspring and chain from `index.html`. Load `watch.glb` (3 MB) and texture files instead of the base64 scripts. Serve the Draco decoder from `public/`.
- [ ] **Step 3:** Replace the sine-driven movement with `createEscapement` and `trainAngles`. Hands show real time.
- [ ] **Step 4:** Build the story with an anime.js timeline driven by scroll: hero, teardown into parts as the seven tracks, gear train as the schedule, rebuild as the rules, finished watch as prizes and Register now. Frame rate adapts resolution, and ignores a steady 30 fps cap from battery saving.
- [ ] **Step 5:** `watch.spec.ts`: scroll down and back up leaves every part at home (within 1e-3); forced context loss shows the still picture; the hidden tab draws no frames; no page errors.
- [ ] **Step 6:** Compare screenshots at desktop and 360 px by eye, and record frame times at 1440 × 900.

### Task 4: ID card and lanyard

**Files:** Create `modules/card/*`. Test: `modules/card/card.test.ts`, `e2e/card.spec.ts`

**Interfaces:** Consumes `createLanyard`. Produces:
- `traits(p: { name, team }): Traits`; `drawCard(ctx, person: CardPerson, assets): void`, 1080 × 1350 units
- `exportCard(person, kind: 'post' | 'print' | 'team'): Promise<Blob>`

- [ ] **Step 1:** Tests: same person gives equal traits; case and outer spaces don't matter; teammates share a metal; 500 sample names give at least 495 different engraving patterns; the card data type has no email or phone field.
- [ ] **Step 2:** Port the approved mock-up from the design page into typed modules. Pass.
- [ ] **Step 3:** `LanyardCard`: the card as a 3D object on the ribbon, pull and throw it, flip it to the team side, light moves over the metal. Plain picture at `still`.
- [ ] **Step 4:** Downloads: post, print (2×) and 2:1 team picture; caption with Copy; Share where the phone supports files.
- [ ] **Step 5:** `card.spec.ts`: post PNG is 1080 × 1350 and under 5 MB; a 28-letter name and a Tamil name stay inside the card.

### Task 5: Database and its rules

**Files:** Create `supabase/migrations/*`, `supabase/tests/*.sql`

**Interfaces, produces (Postgres):**
- Tables for this milestone: `staff_roles`, `event_settings`, `teams`, `team_contacts`, `team_members`, `check_ins`, `help_requests`, `announcements`, `audit_log`
- `check_in(p_day int, p_work text, p_line text, p_mood text) returns check_ins`
- `confirm_team() returns teams`, `set_card_look(p_look jsonb)`
- `excuse_check_in(p_member uuid, p_day int, p_reason text)`, `import_teams(p_rows jsonb) returns jsonb`

**As built (26 December):** `profiles` was not needed, because staff and students are matched by confirmed email. Phone numbers moved to `team_contacts`, which only admins can read. `team_updates` (the daily screenshot) moves to the second plan with file storage. Tests run on an embedded Postgres (PGlite) instead of a development project.

- [ ] **Step 1:** Write tests, each in a transaction that rolls back: a visitor reads no people, teams or check-ins; a student reads only their own team's; a student cannot insert into `check_ins` directly; two `check_in` calls give one row with the first time; closed and early days are refused; a student cannot call `excuse_check_in` or change roles; a fifth member and a second team are refused; `audit_log` cannot be updated or deleted.
- [ ] **Step 2:** Create the free development project, run the tests and see them fail.
- [ ] **Step 3:** Write migrations. Row-level security on every table. `security definer` functions set an empty `search_path` and check the caller. The time comes from `now()` and `event_settings`.
- [ ] **Step 4:** Tests pass, and Supabase's security advisor shows no errors.

### Task 6: Sign-in

**Files:** Create `lib/supabase/*`, `app/auth/callback`, `app/me`. Test: `e2e/signin.spec.ts`

- [ ] **Step 1:** Google sign-in through Supabase. The callback only redirects to paths inside the site.
- [ ] **Step 2:** `/me` has three states: team found and unconfirmed, confirmed, and not found (shows who to contact, and the email they signed in with).
- [ ] **Step 3:** Tests use accounts created in the development project: `/me` and `/admin` redirect visitors; a student opening `/admin` gets "not found"; `next=https://evil.example` is ignored.

**As built:** check-in is on `/me` itself, not on a page of its own, so the reminder link opens the right place. Accounts can only come from Google; a database trigger refuses any other kind. A one-use code gives a place to a student whose college account is blocked. The preview uses made-up `@example.com` accounts, removed by `supabase/before-launch.sql`.

**Needs the user:** a free Google Cloud sign-in client for the EICON account. Steps go in `web/README.md`.

### Task 7: Bringing teams in from the form

**Files:** Create `modules/teams/{normalize,csv,actions}.ts`, `scripts/sheet-sync.gs`, import route. Test: `modules/teams/import.test.ts`

**Interfaces, produces:** `normalizeEmail(s: string): string`, `rowsFromCsv(text: string): { teams: TeamRow[]; problems: { row: number; message: string }[] }`

- [ ] **Step 1:** Tests: `'  Asha.R@LICET.ac.in '` becomes `asha.r@licet.ac.in`; blank members 3 and 4 are skipped; the same student in two teams is reported, not imported; a missing track is reported; quoted commas and line breaks parse; importing the same file twice changes nothing.
- [ ] **Step 2:** Implement, with a preview for the admin before saving.
- [ ] **Step 3:** The sheet script posts new rows with a shared secret, compared in constant time. **Not built:** adding the same file again already picks up new teams, and the script would need a key that can bypass every rule.

### Task 8: Wind the watch

**Files:** Create `modules/checkin/*`, `app/me/check-in`. Test: `e2e/checkin.spec.ts`

**Interfaces:** Consumes `createCrown`, `Watch.setWind`, `check_in`.

- [ ] **Step 1:** The form: work type, one line (120 characters), On track or Stuck. It works without 3D.
- [ ] **Step 2:** `WindCrown`: drag the crown, ratchet clicks, the torque builds and the balance starts. Reaching full wind sends the check-in. A "Wind" button and the keyboard do the same.
- [ ] **Step 3:** The success state appears only after the server answers. If sending fails, the draft stays on the phone and the page says "Not sent yet" with Try again.
- [ ] **Step 4:** Tests: button path, drag path, double submit gives one check-in, offline then retry, late day is marked Late.

### Task 9: Announcements and admin desk

**Files:** Create `modules/admin/*`, `app/admin`. Test: `e2e/admin.spec.ts`

- [ ] **Step 1:** Teams by day grid with search, filters for missing and stuck, and a Remind button that copies a WhatsApp message.
- [ ] **Step 2:** Import, correct a member's email, excuse with a reason, post an announcement, edit event settings, download CSV. Cells starting with `=`, `+`, `-` or `@` are escaped for spreadsheets.
- [ ] **Step 3:** Student pages refresh announcements each minute. Only the admin desk uses live updates.
- [ ] **Step 4:** Tests: every admin change adds an audit row; an excuse without a reason is refused.

### Task 10: Put it online

- [ ] **Step 1:** `web/README.md`: running it, settings, Google client, sheet script, backup plan.
- [ ] **Step 2:** Security headers and content policy; `pnpm check` and all browser tests pass; keyboard and contrast check.
- [ ] **Step 3:** Create the production Supabase project and deploy from our own Vercel account. **Ask the user before this step.**
- [ ] **Step 4:** On the live address: trial sign-in with one college account, one full check-in, one card download, on a real phone.

Then a second plan covers submissions, team watch milestones, rhythm and the mentor desk (ready by 30 December).
