# Mise

A studio for writers and directors, from first idea to shoot day. Everything links by scene:
characters, storyboard frames, sets, shots, music cues and shoot days all point at the same scenes.

| Area | What it's for |
|---|---|
| **Story** | Logline, theme, beat board (Save the Cat, three-act…), outline you can drag, timeline, who's in which scene |
| **Characters** | A page per character: look, personality, wants, needs, flaw, backstory, voice, arc, relationships, photo |
| **Script** | Write as a **story** (prose per scene), **dialogue only**, a formatted **screenplay**, the Indian **split page**, or an **A/V** script for ads. Same scenes underneath, so switching loses nothing |
| **Board** | Storyboard frames drawn per scene; a frame is flagged when the line it covers changes |
| **Sets** | Locations: floor plan drawing (walls, doors, furniture, cameras, actors), photos, and every scene shot there |
| **Shots** | Shot list by camera setup, lens, angle, movement; top-down blocking |
| **Schedule** | Shoot days with dates and call times; scenes by act, by episode (series) or by set; CSV export |
| **Look** | Mood board of reference images with colour palettes |
| **Treatment** | Pitch deck built from the project's frames and references |
| **Review** | Share a link; reviewers leave notes and approve, without an account |

Music, songs, dance, fight and stunt sequences, camera moves, sound and VFX are added per scene
(Script → scene panel, or Story mode).

## Run

    pnpm install
    pnpm dev              # http://localhost:5173
    pnpm test             # unit tests
    pnpm typecheck
    pnpm build
    node scripts/smoke.mjs http://localhost:5173   # browser walk-through (uses installed Edge)

Without Supabase settings the app runs **local-only**: no sign-in, demo projects, everything
saved in this browser.

## Sign-in and sync with Supabase

1. Create a project at https://supabase.com (free tier is fine). Pick a region near you.
2. **SQL Editor → New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql), **Run**.
   This creates the `projects` table, row-level security (people only see their own projects),
   realtime, and the review-link functions.
3. **Authentication → Sign In / Providers → Email**: keep it on. For quick testing you can turn
   off *Confirm email*; leave it on for real users.
4. **Authentication → URL Configuration**: set *Site URL* to where the app runs
   (`http://localhost:5173` while developing) and add it under *Redirect URLs*.
5. **Project Settings → API**: copy the *Project URL* and the *anon public* key into a new file
   `.env.local` (see `.env.example`):

       VITE_SUPABASE_URL=https://xxxx.supabase.co
       VITE_SUPABASE_ANON_KEY=eyJ...

6. Restart `pnpm dev`. `/app` now asks people to sign in or make an account.

The anon key is meant to be public (it ships in the browser); row-level security is what protects
data. Never put the `service_role` key in this app.

### How sync works

- Projects are saved on the device first (IndexedDB) and pushed to Supabase a moment later;
  offline edits are pushed when the connection returns.
- Other devices signed in to the same account get changes live (Supabase Realtime).
- **Review links**: Share → *Anyone with the link can review*. Reviewers can read, add notes,
  resolve notes and approve or request changes, through database functions that allow nothing else.
- Images are scaled down and stored inside the project. Very image-heavy projects should move
  to Supabase Storage later.
