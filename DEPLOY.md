# The Light of Day — Deployment Guide

This guide walks you through deploying the game from scratch. No prior DevOps experience needed.

---

## Prerequisites

- A GitHub account (free): https://github.com
- A Supabase account (free tier works): https://supabase.com
- A Vercel account (free tier works): https://vercel.com
- Node.js 18+ installed locally (for testing): https://nodejs.org

---

## Step 1: Push Code to GitHub

1. Create a new repository on GitHub (e.g., `the-light-of-day`)
2. In your terminal, inside the `the-light-of-day` folder:

```bash
git init
git add .
git commit -m "Initial commit — The Light of Day"
git remote add origin https://github.com/YOUR_USERNAME/the-light-of-day.git
git branch -M main
git push -u origin main
```

---

## Step 2: Create a Supabase Project

1. Go to https://supabase.com/dashboard and click **New Project**
2. Choose a name (e.g., `light-of-day`), set a **database password** (save this), pick a region close to Singapore
3. Wait for the project to finish setting up (~2 minutes)

### 2a: Run the Database Migration

1. In your Supabase dashboard, go to **SQL Editor**
2. Click **New Query**
3. Open the file `supabase/migrations/001_initial_schema.sql` from this project
4. Copy and paste the entire contents into the SQL Editor
5. Click **Run** — this creates all tables, indexes, security policies, and default config
6. You should see "Success. No rows returned."

### 2b: Seed Sample Data

1. Still in SQL Editor, click **New Query**
2. Open `supabase/seed.sql` and paste the contents
3. Click **Run**
4. This creates 10 sample groups (with unpredictable codes), 10 stations, checkpoints, clues, challenges, and frequency assignments

> Already set up the old 4-role database? Run `supabase/migrations/002_two_roles_upgrade.sql`
> instead of 001 to convert it to the two-role model in place.

### 2c: Enable Anonymous Sign-ins (needed for participant codes)

Participants don't create accounts — they just enter a group code. To make this
work securely, the app signs them in anonymously and then verifies the code on
the server.

1. Go to **Authentication** > **Providers** (or **Sign In / Providers**)
2. Enable **Anonymous sign-ins**
3. Save

### 2d: Create Comms Accounts

There is only ONE staff role: **Comms**. Every committee member who needs the
dashboard gets a Comms account.

1. Go to **Authentication** > **Users** > **Add User** > **Create New User**
2. Enter an email (e.g., `comms@lightofday.game`) and a strong password
3. Click **Create User**
4. Go to **SQL Editor** and run (repeat for each Comms account):

```sql
UPDATE profiles
SET role = 'comms', display_name = 'Comms Team'
WHERE email = 'comms@lightofday.game';
```

That is all a Comms account needs — they can now log in and manage everything.

### 2e: Participant Codes

You do **not** create accounts for participants. Each of the 10 groups has a
unique access code (see the Groups tab in the Comms dashboard). Before the real
event, open **Groups**, click **Generate** on each group to create fresh
unpredictable codes, and hand each group only its own code.

### 2f: Verify Your Access Control (optional but recommended)

Paste `supabase/tests/rls_access_control.sql` into the SQL Editor and Run it.
You should see `ALL RLS TESTS PASSED`. This proves Group 1 cannot read Group 2's
data and Comms can read everything. See `tests/README.md` for an end-to-end
version too.

### 2g: Get Your API Keys

1. Go to **Settings** > **API** in the Supabase dashboard
2. Copy:
   - **Project URL** (looks like `https://xxxx.supabase.co`)
   - **anon public** key (the long string under "Project API keys")

---

## Step 3: Deploy to Vercel

1. Go to https://vercel.com and click **Add New** > **Project**
2. Import your GitHub repository
3. Set the **Framework Preset** to **Vite**
4. Set the **Root Directory** to `.` (or leave blank)
5. Under **Environment Variables**, add:

| Variable | Value |
|----------|-------|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon key |

6. Click **Deploy**
7. Wait about 1 minute — your site will be live at a `.vercel.app` URL

### Custom Domain (Optional)

In Vercel project settings > Domains, you can add your own domain name.

---

## Step 4: Verify Everything Works

1. Open your deployed URL
2. You should see the "The Light of Day" landing page with two buttons
3. Click **Comms Login** and sign in with the Comms account you created
4. You should see the Comms dashboard with all tabs, starting on **Verify**
5. Go to **Game Control** and verify the timer and cycle controls work
6. Open a new tab/incognito window
7. Click **Participant Login** and enter a group code (find it in the Comms
   dashboard's **Groups** tab, e.g. the seeded `QF7K-2VX9` for Group 1)
8. You should see the Participant Dashboard with 0 points and the first clue

---

## Step 5: Configure the Game

Using the Comms dashboard:

1. **Groups tab**: Edit the 10 teams, click **Generate** to make fresh unpredictable codes, then share each code privately with its group.
2. **Stations tab**: Add/rename the checkpoint stations on campus.
3. **Clues tab**: Replace the sample riddles with your real clues.
4. **Routes tab**: Build a unique route for each group (sequence of checkpoints with types: accurate, trapped, crossroads).
5. **Freq & Puzzle tab**: Assign unique radio frequencies and cipher sequences to each group.
6. **Settings tab**: Adjust game duration, grace period, checkpoint requirements, etc.
7. **Penalties tab**: Set penalty amounts for traps, wrong choices, and night catches.

---

## Step 6: Game Day

### Before the Event
1. A Comms member logs in and verifies all routes, clues, and settings are correct
2. Every Comms member logs in on their phone to confirm they see the dashboard
3. Consider a quick dry run with one test group

### Starting the Game
1. In **Game Control**, click **Start Game**
2. A 10-minute grace period begins (Day cycle, no Night possible)
3. After grace period, the game is fully active
4. Comms can toggle Day/Night cycles at any time
5. Comms can Pause/Resume if needed

### During the Game
- Comms verify group arrivals using the **Verify** tab (pick group + station + outcome)
- Comms monitor the **Overview** and **Leaderboard** tabs
- Points and progress update in real time on participant phones
- Comms can manually adjust points with a reason (recorded in the Audit Log, with who did it)

### Ending the Game
1. When time expires (or a Comms clicks **End Game**), no more submissions are accepted
2. The final leaderboard shows rankings
3. All data is preserved in the Audit Log

---

## Resetting for Another Event

1. In **Game Control** > **Reset Game**
2. This clears all progress, scores, and visit records
3. Groups, stations, routes, and clues remain — only game progress resets
4. Modify groups/clues/routes as needed through the Comms dashboard

---

## Troubleshooting

### "Supabase not configured" / Demo mode showing
- Make sure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Vercel environment variables
- Redeploy after adding environment variables

### "Incorrect code" when a participant tries to join
- Check that the group exists and `is_active` is true in the Groups tab
- Codes are case-insensitive (auto-converted to uppercase)
- Make sure **Anonymous sign-ins** are enabled in Supabase (Step 2c)

### Comms login says "not authorised"
- Make sure the account's profile `role` is exactly `comms` (see Step 2d)

### Real-time updates not working
- Supabase Realtime is enabled by default for the tables in the migration
- Check the Supabase dashboard under **Realtime** to verify the tables are listed
- Ensure the browser isn't blocking WebSocket connections

### Build fails on Vercel
- Make sure the Root Directory is set correctly
- Check that the Vite framework preset is selected
- Verify environment variables don't have extra whitespace

---

## Architecture Quick Reference

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| Styling | Tailwind CSS |
| Routing | React Router v6 |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth + RLS |
| Real-time | Supabase Realtime (WebSockets) |
| Hosting | Vercel |

### Key Files
- `src/App.tsx` — Route definitions and guards
- `src/contexts/AuthContext.tsx` — Authentication state
- `src/contexts/GameContext.tsx` — Game timer and cycle state
- `src/lib/supabase.ts` — Supabase client setup
- `src/lib/supabase-admin.ts` — Admin CRUD operations
- `src/lib/constants.ts` — Cipher mapping, game defaults
- `supabase/migrations/001_initial_schema.sql` — Full database schema
- `supabase/seed.sql` — Sample data
