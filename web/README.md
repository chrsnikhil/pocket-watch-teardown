# Web Works

The website for EICON's Web Works hackathon, 29 to 31 December 2026. The 3D watch comes from the teardown page at the root of this repository, by chrsnikhil.

It is one codebase that builds **two sites**:

| Site             | For                        | Built from                   | On this computer      |
| ---------------- | -------------------------- | ---------------------------- | --------------------- |
| Public site      | Visitors and students      | `*.tsx` pages in `app/`      | http://127.0.0.1:3210 |
| Organisers' site | Admins, mentors and judges | `*.desk.tsx` pages in `app/` | http://localhost:3211 |

The public site holds no page, link or code of the organisers' site. `e2e/confidential.spec.ts` checks that.

## Run it

```bash
pnpm install
pnpm preview    # both sites with made-up people and a database of their own
pnpm e2e        # browser tests on that preview, on a desktop and a 360 px phone
pnpm format     # tidies the layout of every file
pnpm check      # layout, types, lint, unit and database tests, both builds
pnpm dev        # the public site, with the real database
pnpm dev:desk   # the organisers' site, with the real database
```

**`pnpm preview` is the safe way to try things.** It opens the public site at http://127.0.0.1:3310 and the organisers' site at http://localhost:3311. Both sign-in pages then offer made-up people. The database runs inside the same program, from the real migrations, and is gone when you stop it with Ctrl+C. It needs neither Docker nor an account. `pnpm preview --as-built` skips building.

**`pnpm dev` and `pnpm start` use the same database as the sites online.** What you change there, everybody sees.

## Where things are

| Folder                | What it holds                                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `modules/event`       | Dates, tracks, prizes, scoring and check-in times. **Change event facts in `config.ts` only.**                 |
| `modules/watch`       | The 3D watch on the home page                                                                                  |
| `modules/tracks`      | The tracks page. Words and example ideas are in `tracks.ts`, and there is one file per machine in `machines/`. |
| `modules/physics`     | How everything moves. No drawing code, so every part is tested on its own.                                     |
| `modules/card`        | The ID card and its downloads                                                                                  |
| `modules/session`     | Team codes, passwords, signing in and out                                                                      |
| `modules/teams`       | The team page, team codes, and reading the registration sheet                                                  |
| `modules/checkin`     | Winding the watch                                                                                              |
| `modules/submissions` | The project form, its files, and handing in                                                                    |
| `modules/mentoring`   | Questions to mentors and their conversations, the waiting dial, the chime                                      |
| `modules/judging`     | What judges read, their marks, and the ranking                                                                 |
| `modules/admin`       | The organisers' site: teams, projects, adding teams, event                                                     |
| `modules/ui`          | Shared pieces, and the high-contrast theme in `theme.ts`                                                       |
| `lib/supabase`        | The database clients. `types.ts` describes the live tables.                                                    |
| `supabase/migrations` | Tables, rules and permissions                                                                                  |
| `supabase/tests`      | Who can read and change what, tested for every role                                                            |
| `supabase/local`      | The database of `pnpm preview`, and its made-up people. Never part of either site.                             |

The browser reads and writes the database directly. What a person may do is decided by the database's own rules, not by the pages, so hiding a button is never the protection.

Two places hold the event times: `modules/event/config.ts` for what people read, and the Event page of the organisers' site for what is accepted. If you move the deadline, change both.

The pictures in `public/tracks` stand in for the machines while they load and on devices without 3D. After changing a machine, start the public site and run `node scripts/track-stills.mjs`.

## Rules for this repository

It is public. Never commit student data, a response sheet, a team code or a key. Settings go in `.env.local`, which git ignores.

## Settings

| Name                                   | Where                   | What                                                                            |
| -------------------------------------- | ----------------------- | ------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | both sites              | The database's address                                                          |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | both sites              | Its public key                                                                  |
| `SITE`                                 | organisers' site only   | `desk`. Without it, the public site is built.                                   |
| `NEXT_PUBLIC_SITE_URL`                 | organisers' site        | The public site's address, used in the messages that carry team codes           |
| `DEMO_PASSWORD`, `DEMO_CODE`           | **`pnpm preview` only** | Set by the preview itself. They work only with a database on the same computer. |

After changing the tables, add a new file in `supabase/migrations`, apply it, and generate `lib/supabase/types.ts` again. The database runs in the Supabase project `web-works`.

## How people sign in

**Students** open the public site with their team's code, choose their own name, and set their own password the first time. The code belongs to the team, the password to the person, so attendance stays personal. No email is needed.

**Organisers** are invited from the Event page of their site. The invitation is a link that works once, for seven days. Opened again later, it leads to the desk or to the sign-in page. Mentors see only the Help page, and judges only the Judging page.

**Forgot a password?** Open the team, then **Forgot password, or wrong person**. The student uses the team code again. For an organiser, make a new invitation with the same email. To change your own, use **Change my password** on the Event page. A new password signs out that person's other devices.

## Put it online

Both sites are free projects on one Vercel account: `eicon-web-works` for the public site, and a second project for the organisers' site. The second one's name is its address, so it says nothing about the hackathon and is written nowhere in this repository. Look it up in the Vercel dashboard.

To put a change online, run this in the `web` folder with Node 22 or newer:

```bash
npx vercel deploy --prod --project eicon-web-works
npx vercel deploy --prod --project the-organisers-project
```

Neither project is connected to GitHub, so pushing changes nothing online. If something goes wrong, `npx vercel ls eicon-web-works --environment production` lists the earlier versions, and `npx vercel rollback` followed by the address of the one before brings it back.

To set the projects up from nothing, make two with the framework Next.js. Give both the two `NEXT_PUBLIC_SUPABASE_` settings, and the organisers' one also `SITE=desk` and `NEXT_PUBLIC_SITE_URL`. `vercel.json` keeps the servers in Mumbai, beside the database.

The code is public, so anyone can learn that an organisers' site exists. Its address appears nowhere, search engines are told to stay away, and without an invited account it shows only a sign-in form.

## Many people at once

- **Public pages** are prepared ahead of time and come from Vercel's network, so visitors never reach the database.
- **An open team page** asks the database every minute if anything has changed (`modules/teams/news.ts`) and is built again only then. Without an answer it stays as it is, with everything typed in it. Do not go back to a plain `router.refresh()` on a timer: it uses up the free plan's CPU time, and a failed one replaces the page.
- **Reading on the server** has a time limit and is tried again after a stumble (`lib/supabase/fetch.ts`). A page that still cannot be read tries again by itself.
- **Signing in** waits in line when the service is busy, and a busy service never signs anybody out.
- **Organisers' pages** read at most every four seconds, however many check-ins arrive.

| Free plan limit                     | What happens beyond it                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Vercel: 4 hours of CPU time a month | Vercel can pause the whole account, **both sites together**, often for 30 days             |
| Supabase: 150 sign-ins in 5 minutes | Per network address, 30 of them at once. Raise it under **Authentication, Rate Limits**    |
| Supabase: 200 live connections      | Organisers' pages and teams with an open question. Beyond it, pages look once a minute     |
| Supabase: 5 GB sent out a month     | A warning first, then the database stops answering. Large downloads of project files count |
| Supabase: 1 GB of files             | About 60 teams with the largest files allowed                                              |

## Before launch

1. **Done on 27 December 2026:** `supabase/before-launch.sql` removed the made-up teams and accounts and set the planned times. It stops if real students are in the database, so it cannot harm them.
2. In the Supabase SQL editor, make the first admin's invitation: `select private.invite('name@example.com', 'Their Name', 'admin');`. It answers with a code. Open `/invite` on the organisers' site, enter it and choose a password. Invite everyone else on the Event page.
3. In Supabase, under **Authentication, Sign In / Providers**, switch off **Allow new users to sign up**. Leave **Email** on, because all passwords use it.
4. Write the problem statements on the Event page. Teams see their own at the start time and not before.
5. Add the teams on the Add teams page: copy the whole response sheet and paste it. Then send each team its code from the Teams page, or use **Download team codes**.

## During the event

- New registrations: paste the sheet again. Teams that are already in stay as they are.
- A missed day with a good reason: open the team, then **Excuse**. The reason is kept in the record.
- A team that needs longer: Projects, open the team, **Give this team more time**.
- A team that cannot upload: Projects, open the team, **Fill in or hand in for this team**.
- A team code that reached the wrong people: open the team, **Replace the code**.
- Mentors keep the Help page open with **Chime when a team asks** switched on. A question older than 30 minutes turns red on the dial.
- A mentor who has to leave: they use **Give it back** on their questions. If they are already gone, an admin uses **Take it away** on the Help page, or removes them on the Event page, which frees all their questions and teams.
- Judges: invite them on the Event page with the role **Judge**. They see every project that was handed in, with its files and daily check-ins, but no phone numbers, email addresses or team codes. Nobody but an admin sees another judge's marks.
- An admin who also judges adds the role Judge to their own email on the Event page. It works at once, and the new invitation can be ignored.
- The ranking is on the Judging page, with **Download results**. It is the average of the judges' totals, so it is fair only when every judge has scored every project. Removing a judge takes their marks out; inviting them again brings the marks back.
- Keep a copy each evening with **Download attendance** and **Download projects**.
