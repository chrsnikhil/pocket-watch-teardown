# Web Works

The website for EICON's Web Works hackathon, 29 to 31 December 2026. The 3D watch comes from the teardown page at the root of this repository, by chrsnikhil.

It is one codebase that builds **two sites**:

| Site             | For                     | Built from                   | On this computer      |
| ---------------- | ----------------------- | ---------------------------- | --------------------- |
| Public site      | Visitors and students   | `*.tsx` pages in `app/`      | http://127.0.0.1:3210 |
| Organisers' site | Admins and mentors only | `*.desk.tsx` pages in `app/` | http://localhost:3211 |

The public site holds no page, link or code of the organisers' site. `e2e/confidential.spec.ts` checks that.

## Run it

```bash
pnpm install
pnpm dev                                 # the public site
pnpm dev:desk                            # the organisers' site
pnpm format                              # tidies the layout of every file
pnpm check                               # layout, types, lint, unit and database tests, both builds
pnpm build && pnpm build:desk && pnpm e2e   # browser tests, on a desktop and a 360 px phone
```

The database tests run the real migrations on an embedded Postgres, so they need neither Docker nor an account.

**Both sites on your computer use the same database as the sites online.** What you change here, everybody sees.

Browser tests that sign in need made-up accounts, which were removed before launch, so they are skipped. To run them again, make a second free Supabase project, apply the migrations to it, and point `.env.local` there.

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
| `modules/mentoring`   | Asking for help, and the mentors' list                                                                         |
| `modules/admin`       | The organisers' site: teams, projects, adding teams, event                                                     |
| `modules/ui`          | Shared pieces, and the high-contrast theme in `theme.ts`                                                       |
| `lib/supabase`        | The database clients. `types.ts` describes the live tables.                                                    |
| `supabase/migrations` | Tables, rules and permissions                                                                                  |
| `supabase/tests`      | Who can read and change what, tested for every role                                                            |

The browser reads and writes the database directly. What a person may do is decided by the database's own rules, not by the pages, so hiding a button is never the protection.

Two places hold the event times: `modules/event/config.ts` for what people read, and the Event page of the organisers' site for what is accepted. If you move the deadline, change both.

The pictures in `public/tracks` stand in for the machines while they load and on devices without 3D. After changing a machine, start the public site and run `node scripts/track-stills.mjs`.

## Rules for this repository

It is public. Never commit student data, a response sheet, a team code or a key. Settings go in `.env.local`, which git ignores.

## Settings

| Name                                   | Where                  | What                                                                                       |
| -------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | both sites             | The database's address                                                                     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | both sites             | Its public key                                                                             |
| `SITE`                                 | organisers' site only  | `desk`. Without it, the public site is built.                                              |
| `NEXT_PUBLIC_SITE_URL`                 | organisers' site       | The public site's address, used in the messages that carry team codes                      |
| `DEMO_PASSWORD`, `DEMO_CODE`           | **your computer only** | Turn on "Preview on this computer" on both sign-in pages. The sites ignore them on Vercel. |

After changing the tables, add a new file in `supabase/migrations`, apply it, and generate `lib/supabase/types.ts` again. The database runs in the Supabase project `web-works`.

## How people sign in

**Students** open the public site with their team's code, choose their own name, and set their own password the first time. The code belongs to the team, the password to the person, so attendance stays personal. No email is needed.

**Organisers** are invited from the Event page of their site. The invitation is a link that works once, for seven days. Mentors see only the Help page.

**Forgot a password?** Open the team, then **Forgot password, or wrong person**. The student uses the team code again. For an organiser, make a new invitation with the same email.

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
- Keep a copy each evening with **Download attendance** and **Download projects**.
