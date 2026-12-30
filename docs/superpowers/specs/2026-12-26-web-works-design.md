# Web Works site: design

Status: approved by the user on 26 December 2026, with the changes in section 15. Revised the same day after the user asked for team codes in place of Google sign-in, a confidential organisers' site, submissions, a mentors' page, a tracks page and a high-contrast theme (section 16).
Visual version, with a working ID card: https://claude.ai/artifact/GNk1WiLZFeAGwDfLPbm8z7 (private to its owner)

## 1. What this is for

EICON (CSE department club, LICET Chennai) runs Web Works, an online hackathon for 1st and 2nd year CSE students in teams of 2 to 4, planned for 29 to 31 December 2026. The site must inform the public, run the three days without depending on Google Meet, collect complete projects, and give students something they are proud to share.

**Goals**
- Every event detail in one place, with a Register now button to the Google Form.
- Daily check-in per student, visible to organisers in one grid.
- Complete, versioned submissions that lock at the deadline.
- A personal ID card worth posting on LinkedIn.
- Running cost of zero.

**Not goals:** registration on the site, chat, AI judging, a mobile app, video hosting.

**It has failed if** a student cannot check in or submit on time because of the site, another team's private data is visible, or someone gets a bill.

## 2. Constraints

- Everything runs on free plans.
- All code lives in this repository, in a new `web/` folder on its own branch. The watch page and its assets stay unchanged. The watch is credited to `chrsnikhil`.
- The repository is public. Secrets and student data never go in it.
- Registration stays on the Google Form.
- Look: the watch site's style. Background `#121110`, ink `#f3efe9`, gold `#e2b56a`, Space Grotesk, Cormorant Garamond italic for accents.

## 3. Approaches considered

| Approach | Trade-off | Outcome |
|---|---|---|
| Next.js on Vercel with Supabase | One app; sign-in, database, files and access rules come together, free | **Chosen by the user** |
| Next.js with MongoDB Atlas | Good database, but sign-in, file storage and access rules must be built separately | Rejected |
| Static site with Google Forms and Sheets | Fastest, but no real sign-in, no locked submissions, weak privacy | Kept only as the emergency backup |

## 4. System

```
Students ─────► Public site (Vercel) ───────┐
                                            ├─► Supabase: Auth, Database, Storage
Organisers ───► Organisers' site (Vercel) ──┘     row-level security and functions decide everything
Response sheet ── pasted or uploaded by an admin ─► Organisers' site
```

- **One codebase, two sites.** `SITE=desk` builds the organisers' site from files named `*.desk.tsx`. The public build does not contain them, and a browser test checks it.
- **One modular app.** Modules: `event`, `tracks`, `teams`, `checkin`, `submissions`, `mentoring`, `card`, `watch`, `physics`, `session`, `admin`, `ui`.
- **The database is the authority.** Row-level security decides who reads and writes. Rules involving time or several tables are Postgres functions that use the server's clock.
- **Files go directly from the browser to Storage**, because Vercel functions reject bodies over 4.5 MB. Paths are `{team_id}/slides/...` and `{team_id}/zip/...`; type and size limits are set on the bucket.
- **Live updates** are used on the organisers' site, and by teams with an open question. Other student pages ask the database every 60 seconds, and when the student comes back, whether anything has changed. Only then is the page built again on the server, so waiting pages cost no server time and a failed check never replaces a page.
- **Public pages** are prepared ahead of time, so public traffic does not reach the database.
- **Later, if wanted:** a scheduled function for GitHub push times and link checks. The rules below apply to it.

### Checking team links safely

The function fetches addresses typed by students. It accepts only `https`, refuses private and local addresses after DNS lookup, refuses redirects to them, times out after 8 seconds, reads only the status and never stores the body. Repository links must match `github.com/{owner}/{repo}`. The rules also allow GitLab: those teams can submit, but the push rhythm shows "not available" in version one.

## 5. Sign-in and joining a team

**Question:** should a team sign in, or each member? **Answer: both, in two steps.** The team code opens the team, then each person picks their name and uses their own password.

| Option | Why not alone |
|---|---|
| One login per team | Anyone could check in for everyone, so attendance would mean nothing. One leaked password opens everything, and nobody can say who changed what. |
| Individual accounts with email | The free plan sends two sign-in emails an hour. Students would also have to find each other and form the team again, which the form has already done. |
| Google sign-in | Needs setting up in Google Cloud, and a college can block it. The user asked for a normal sign-in. |

1. The team registers on the Google Form.
2. Before the event an admin pastes the response sheet, or uploads the CSV. Each team gets an ID (`WW-07`), a code (`K7QM-4TXP`) and its page. Rows are matched on the leader's email, so importing twice changes nothing.
3. The admin sends each team its code by WhatsApp, email or a downloaded list. The link carries the code after `#`, which browsers never send to servers.
4. A student opens the link or types the code, picks their name and sets a password. That place is then taken.
5. A forgotten password, or a place taken by the wrong person: an admin resets that one place. A code that got out: an admin replaces it, and members already in stay in.

Codes use 31 letters and digits that cannot be confused. There are about 850 billion of them for some fifty teams, so guessing does not work. Accounts have made-up internal addresses, so no email is ever sent.

## 6. Features

### 6.1 ID card
- Waits on the team page from the first sign-in. It carries the team ID.
- Avatar: a pocket watch whose dial is a face. Eyes, mouth and numerals can be chosen. The engraved pattern and brows come from a seed of name and team, so the same student always gets the same card.
- Meaning: dial colour is the track, case metal is the team, and the outer gear fills by a third per check-in.
- Teammates' cards share a wheel at the card edge: 54 teeth on each main gear, 36 on the shared wheel. Side by side they form one gear train.
- Text: name, "Developer", team, track, year, teammates, event, dates, EICON logo. Never email or phone.
- Editions: first day; "Developer, built {project}" after a valid submission; winners.
- Exports: 1080 × 1350 PNG (2.0 MB measured, LinkedIn limit 5 MB); double size for print (7.1 MB measured); a team picture padded to 2:1; a caption to copy. Phones with a share sheet also get Share.
- Drawn in the browser with canvas. Nothing is uploaded; only the chosen expression is saved.
- Very long names shrink to fit. Names in Tamil and other scripts need a font fallback and a test.
- "Developer" as the title is our reading of "mentioned developer"; to be confirmed.

### 6.2 Wind the watch (daily check-in)
- Each student picks Code, Design, Research or Slides, writes one line, and marks On track or Stuck. "Stuck" opens a help request.
- On time from 9:00 AM to 11:59 PM, late until 10:00 AM next day, then only an admin can excuse it, with a reason. Times are India time.
- One per student per day. Editing keeps the first time.
- Offline: the draft stays on the phone and the student is told clearly that it is not sent.
- Organisers see teams by day, with filters for missing and stuck, and a button that opens a WhatsApp reminder.

### 6.3 Team watch (not built; optional)
| Milestone | Part fitted |
|---|---|
| Team confirmed | Main plate |
| Day 1 check-in by all members | Mainspring |
| Repository linked, first push | Gear train |
| Live link opens | Bridges |
| Day 2 check-in by all members | Winding wheels |
| Project submitted | Balance, starts ticking |
| Submission valid | Cased |

Milestones can arrive in any order, so parts already earned are listed, and the picture shows the last step with everything before it complete. An excused check-in counts. Lists use still pictures. The team page shows the live 3D watch (see section 15), with the still as fallback.

### 6.4 Rhythm (not built; optional)
Push times from GitHub's `/repos/{owner}/{repo}/activity`, never commit dates, drawn on a three-day line. Teams with a single push, or most work in the last hour, are marked for a person to look at. The site never disqualifies a team.

### 6.5 Submission
- Required: project name, one line, the problem, live link, public repository, and slides (PDF or PowerPoint, up to 5 MB). Optional: demo video link and project ZIP (up to 10 MB), because the rules page asks only for the repository.
- Words are saved while typing, field by field, so teammates can write at the same time. Without a connection they wait on the device.
- Files are checked before they are sent: the real type, the size, `node_modules`, and `.env` files with secret keys.
- Any member can hand in, as often as they like. Every version's details are kept; only the newest files are stored. The last version before the deadline counts.
- An admin can give one team more time, with a reason, or fill in and hand in for a team.

### 6.6 Mentors, judging, results
- Mentors' page: open questions, longest wait first. Taking one marks it as that mentor's and shows the team's phone number to that mentor only. "Stuck" in a check-in arrives in the same list.
- A question is a conversation. Both sides write until the mentor finishes it or the team says it is solved. A team that is still stuck asks again: the question returns to the list with everything said so far, and its wait starts afresh.
- The waiting dial shows an hour of waiting as the scale of a watch. Each waiting question is a jewel with its team's number, and turns red after 30 minutes.
- The chime, off until a mentor switches it on, strikes once for each waiting question, as a minute repeater strikes the hours. A lower note means a team wrote back. The sound is calculated from the shapes of a steel wire clamped at one end; no recording is used.
- Teams that asked for a mentor in the form are listed until one looks after them. That mentor sees their phone number at any time.
- Removing a mentor puts their questions back in the list and frees their teams.
- Mentors see nothing else of the organisers' site.
- Judges see the newest version of every project handed in, its files, the track's problem and the daily check-ins, and nothing private. They give whole marks for the five published criteria: working product 30, idea 25, code and steady progress 20, design 15, presentation 10. They may add a note for the organisers.
- Marks remember the version they were given for. When a team hands in again, its judges are told to look again.
- Judges see only their own marks. Admins see everybody's, and a ranking by the average of the judges' totals.
- Not built yet: publishing results, and certificates.

### 6.7 Tracks page
One tall cabinet with a single drive shaft. Scrolling travels down it, past one machine per track that the reader can work. All of them are calculated, not played back:

| Track | Machine | What is calculated |
|---|---|---|
| EdTech | Orrery | Kepler's equation for six planets |
| HealthTech | Beating heart and its signal | An electrocardiogram model; it takes on the pulse the reader taps |
| FinTech | Galton board | Falling coins, collisions, and the bell curve they make |
| E-Commerce | Shop scale | A beam with inertia, balanced by weights |
| Productivity | Split-flap board | Leaves falling about a hinge; shows the reader's words |
| Sustainability | Sunflower | Seeds at 137.5 degrees; the reader can spoil the angle |
| Student Innovation | Seven double pendulums | Chaos: almost the same start, different paths |

Only machines in view are worked and drawn. Devices without 3D, and readers who ask for less motion, get pictures.

### 6.8 High contrast ("Lume")
Named after the paint that makes a watch glow. Pure black, a green glow, and at least 7:1 contrast for all text, checked by a browser test. In 3D the studio lights go down and the dial glows. The choice is remembered and is there from the first paint.

## 7. Data

| Table | Key rule enforced by the database |
|---|---|
| `staff_roles` | Changed only by admins; an admin cannot remove themselves, so one always remains |
| `teams`, `team_members` | 2 to 4 members, one team per student |
| `team_contacts` | Phone numbers and team codes. Read by admins; a team gets its own code, and a mentor the phone number of a team they are helping or look after |
| `private.staff_invites` | Fingerprints of invitation codes. No browser can read them |
| `event_settings`, `track_briefs` | Changed only by admins; a team sees its own problem, only after the start |
| `check_ins` | One per member and day |
| `projects`, `submissions` | Written only by the team or an admin, never after that team's deadline |
| `help_requests`, `help_messages` | Read by that team, mentors and admins. Written only through functions, by the team and the mentor who took the question. A team sees the mentor's name, never the email |
| `team_mentors` | One mentor a team. Read by mentors and admins; the team sees the name |
| `announcements` | Written by admins |
| `audit_log` | Append only |

Personal data is kept to what the form already collects. Suggested retention: delete phone numbers 30 days after results.

## 8. Who can do what

| Action | Public | Student | Mentor | Admin |
|---|---|---|---|---|
| Event and tracks pages | Yes | Yes | Yes | Yes |
| Check in | No | Themselves | No | Can excuse |
| Project | No | Own team | Links only | See, edit, hand in for a team, give more time |
| Help requests | No | Ask, reply, ask again | Take, reply, finish | Yes |
| Look after a team | No | No | Yes | Yes, and can free any team |
| Team codes and sign-ins | No | Own code | No | See, send, replace, reset |
| Teams, times, problems, news, organisers | No | No | No | Yes |
| Record of changes | No | No | No | Read |

## 9. Free-plan budget (50 teams, largest files)

| Limit | Use | Allowed |
|---|---|---|
| Supabase files | 795 MB | 1 GB |
| Supabase downloads | about 2 GB | 5 GB a month |
| Vercel traffic | about 13 GB | 100 GB a month |
| GitHub checks | 300 an hour | 5,000 an hour with a token |
| Live connections | about 40: organisers, and teams with an open question | 200 |

Usage figures are estimates. File storage runs out first, at about 62 teams; above 60, lower the ZIP limit. Vercel's free plan allows personal or non-commercial use only.

## 10. What could go wrong

| Risk | Answer |
|---|---|
| A team code spreads outside the team | Places already taken need their own password. An admin replaces the code and resets a wrong place |
| Somebody finds the organisers' address | It shows only a sign-in form; the database refuses everyone who is not invited |
| Collaborators cannot connect this repository to Vercel | Deploy from our own Vercel account with the Vercel CLI |
| No automatic backups | Nightly export of data and files to a private place during the event |
| Database pauses after a quiet week | Results and certificates are exported as static pages |
| Rush at the deadline | Direct uploads, a checklist from Day 2, reminders at 24 hours, 3 hours and 30 minutes |
| Site down during the event | Google Form for check-ins and a second form for submissions, prepared in advance |

## 11. Quality

- TypeScript strict mode; input validated with one shared schema in browser and server.
- Tests: rules for time windows and milestones; database permission tests for every role; browser tests for sign-in, check-in and submit. Permission tests run in GitHub Actions, since the development Mac has no Docker.
- Accessibility: keyboard use, visible focus, readable contrast, reduced motion respected, no meaning by colour alone.
- Works at 360 px wide and on a mid-range Android phone. Forms work before 3D has loaded, and without it.
- Secrets are stored only in Vercel and Supabase settings.

## 12. Build order

| Ready by | What |
|---|---|
| Built, 28 December | Conversations with mentors, waiting dial, chime, teams to look after, invitations that explain themselves, a preview with its own database |
| Built, 26 December | Event and tracks pages, team codes, check-in, ID card, submissions, mentors' page, organisers' site, high contrast |
| Before 29 December | Both sites online, real teams added, codes sent |
| After 31 December | Published results, certificates, winner cards. Team watch and rhythm if wanted |

## 13. Still open

1. New registration closing date. The site shows 29 to 31 December, 9 AM start and 6 PM deadline until told otherwise; all are settings.
2. Meaning of "mentioned developer". The card says "Developer" for now.
3. The first admin's name and email, and the problem statement for each track.

Also to correct outside the site: "Student Innovation" is missing from the form's track list, and the rules PDF still says check-ins use a Google Form.

## 14. Left to the builder

Component structure, exact page layouts within the style above, library choices beyond Next.js and Supabase, and animation details.

## 15. Decisions made at approval

- **Dates and times** are shown as planned and stored in `event_settings`.
- **Scoring** stays 30/25/20/15/10 and is editable by admins in `event_settings`.
- **Hosting** is done by us, on our own free Vercel account. The repository owner does not need to act.
- **three.js and anime.js are a core part of the product**, pushed as far as devices allow, with simulated physics:
  - *Escapement:* the balance is a damped oscillator that receives an impulse at each centre crossing. The impulse depends on mainspring torque, so amplitude falls as the spring runs down and the watch stops below the angle needed to unlock it.
  - *Gear train:* every wheel angle follows from the real tooth counts, driven by counted beats.
  - *Winding:* the student drags the crown. A ratchet holds each click and resistance grows with torque.
  - *Lanyard:* the ID card hangs on a simulated ribbon and can be pulled and swung.
  - *Pendulum:* the watch swings on its chain from pointer and scroll.
- **anime.js** owns choreography: scroll-driven teardown, page transitions, text, number and drawing animation. **Physics** owns anything the user can touch.
- **Quality levels:** `high`, `balanced` and `still`. Weak devices and reduced-motion settings get `still`, and every action also works with a plain button.

## 16. Keeping the organisers' site confidential

| Option | Verdict |
|---|---|
| Hidden pages on the public site | Rejected. Their code reaches every visitor's browser, and an address like `/admin` is the first one people try |
| Vercel's password protection | Rejected. It is a paid add-on |
| **A separate site at its own address, by invitation** | **Chosen.** Free, and the public site holds no trace of it |

Four layers, each enough by itself to keep data in: an address that is published nowhere, no link and no search indexing, an account that only an admin can invite, and database rules that check every read. The address is not a secret to rely on: the code is public, so people can know that such a site exists.
