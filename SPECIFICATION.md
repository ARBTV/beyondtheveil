# The Light of Day — Full Technical Specification

## 1. Project Summary

**The Light of Day** is a 90-minute campus-wide mass game at Nanyang Polytechnic (NYP), Singapore. Groups of participants navigate the campus solving riddles, visiting Oracle and Comm checkpoints, and ultimately racing to decode a final cipher puzzle.

This document specifies the complete web application that powers the game — a mobile-first, real-time, multiplayer game management system built with React/TypeScript, Tailwind CSS, and Supabase.

---

## 2. Game Rules — Complete Specification

### 2.1 Timeline

| Phase | Duration | Description |
|-------|----------|-------------|
| Grace Period | 10 min | Groups familiarise themselves; no Night Cycles |
| Main Game | 80 min | Day/Night cycles active; groups navigate checkpoints |
| Total | 90 min | Hard stop; no new submissions accepted after timer ends |

### 2.2 Roles and Counts (v2 — TWO ROLES ONLY)

The system has exactly **two** user roles. There is no separate Oracle, Game Master, or Administrator role. Comms perform all staff and administrative functions.

| Role | Count | Logs in with | Description |
|------|-------|--------------|-------------|
| Participant | 10 groups | A unique per-group access code | Sees only their own group's data |
| Comms | Several staff | Email + password (secure staff account) | Full control of all 10 groups and all game settings |

**Physical stations on campus** (the people manning checkpoints) are still modelled in the database as `checkpoints` + `staff` rows so routes and the "7 distinct checkpoints" rule keep working. These station records are *not* login accounts — every authorised committee member logs in as a **Comms** user and shares the same full dashboard.

### 2.2.1 Two Logins, One Website

Everyone visits the same URL. The homepage offers two choices:

- **Participant Login** — enter your group access code. Any group member can log in on any phone with the same code. Logging out and back in never resets progress (progress lives in the database, keyed to the group).
- **Comms Login** — enter a staff email and password. All Comms see the same complete dashboard and can select any group.

### 2.2.2 Security Model (enforced, not cosmetic)

- Each participant session is tied to exactly **one** `group_id` through a `group_members` row created server-side when the code is redeemed.
- Group data access is enforced by **Supabase Row Level Security (RLS)**: a participant can read/update only rows belonging to their own group. Editing the URL, the browser request, or local storage cannot reach another group's data, because the database itself rejects it.
- Group codes are redeemed through a server-side `redeem_group_code()` function (SECURITY DEFINER). The `groups` table is never readable by anonymous visitors, so codes cannot be enumerated.
- Codes are generated with a cryptographically secure random source and are long enough that guessing is impractical. Repeated wrong attempts show a clear error and are slowed by a cooldown.
- Comms accounts are standard Supabase Auth accounts; credentials are never stored in frontend code.
- Hidden puzzle answers live only in the database and are only checked server-side; participant accounts can never read them before verification.
- Every scoring/progress change runs through validated server-side logic, and each Comms action is recorded in the audit log with who did it and when.

### 2.3 Checkpoint Types

**Accurate Location**
- Leads to the correct Oracle/Comm
- Staff confirms arrival → group progresses → next clue revealed
- Points: 0 (no bonus/penalty for correct navigation)

**Trapped Location**
- Leads to an incorrect Oracle/Comm
- Staff presents a penalty challenge
- Options:
  - **Pay 15 points** to skip the challenge entirely
  - **Attempt the challenge**:
    - Success: proceed (configurable outcome — admin decides if group gets next clue or returns to route)
    - Failure: lose 10 points, then proceed according to configured route rules
- Challenge content is configurable per checkpoint

**Crossroads**
- Two possible Oracle/Comm destinations presented
- Group chooses one
- Staff verifies the choice
- Correct: proceed normally
- Wrong: consequences are **admin-configurable** (e.g., penalty points, forced challenge, redirect)

### 2.4 Scoring

| Event | Points | Notes |
|-------|--------|-------|
| Regular checkpoint completion | 0 | Progress reward is advancing to next clue |
| Trapped challenge skip | -15 | Group pays to avoid challenge |
| Trapped challenge failure | -10 | Deducted on failed attempt |
| Trapped challenge success | Configurable | Admin sets outcome |
| Crossroads wrong choice | Configurable | Admin sets penalty |
| Night Cycle catch | Configurable | Admin sets penalty amount |
| Hidden location discovery | +20 | One-time award per group |
| Final puzzle (1st place) | +10 | First group to solve |
| Final puzzle (2nd place) | +10 | Second group to solve |
| Final puzzle (3rd place) | +10 | Third group to solve |
| Admin manual adjustment | Variable | Recorded with reason |

**Minimum score: 0** (scores cannot go negative — configurable by admin)

### 2.5 Day/Night Cycles

- **Day Cycle**: Normal gameplay; groups navigate freely
- **Night Cycle**: Comms leave checkpoints and may chase groups; caught groups receive the Night penalty
- Cycles are toggled by admin at any time
- Grace period (first 10 minutes): always Day, no Night possible
- Night penalty amount: admin-configurable (default: -5 points)
- Cycle status is global — all users see the same state simultaneously

### 2.6 Win Condition Progression

1. Complete **7 distinct** Oracle/Comm checkpoint interactions
2. Receive hidden-location clue
3. Find the hidden location → staff/admin verifies → +20 points
4. Receive assigned radio frequency
5. Use simulated radio tuner to find numerical sequence
6. Decode cipher: A=1, B=2, ..., N=14, **O=0**, P=16, ..., Z=26
7. Submit decoded word as final answer
8. First 3 correct submissions → +10 points each

### 2.7 Cipher System

Standard mapping with one exception:

```
A=1  B=2  C=3  D=4  E=5  F=6  G=7  H=8  I=9
J=10 K=11 L=12 M=13 N=14 O=0  P=16 Q=17 R=18
S=19 T=20 U=21 V=22 W=23 X=24 Y=25 Z=26
```

The letter O maps to 0 (zero), not 15. This is a deliberate puzzle element.

---

## 3. Missing Rules — Identified & Defaults

The following rules were not fully specified. I've assigned sensible defaults that the admin can change:

| Rule | Default | Configurable? |
|------|---------|---------------|
| Minimum score (can groups go negative?) | 0 (no negatives) | Yes |
| Trapped challenge success outcome | Group proceeds to next route step | Yes |
| Crossroads wrong-choice penalty | -5 points | Yes |
| Night penalty amount | -5 points | Yes |
| Can groups revisit a checkpoint person they already completed? | No — distinct persons tracked | Enforced |
| Grace period duration | 10 minutes | Yes |
| Game duration | 90 minutes | Yes |
| Max final puzzle winners | 3 | Yes |
| Final puzzle bonus points | 10 | Yes |
| Hidden location bonus points | 20 | Yes |
| Can groups still earn checkpoints after unlocking hidden location? | No — they move to final puzzle | Configurable |
| What happens if time runs out mid-puzzle? | No new submissions accepted | Enforced |
| Can admin extend game time? | Yes | Yes |
| Are checkpoint completion points awarded? | No (progress only) | Configurable |
| Penalty challenge time limit | None (staff discretion) | Configurable |

---

## 4. Architecture

### 4.1 Technology Stack

| Layer | Technology | Reason |
|-------|-----------|--------|
| Frontend | React 18 + TypeScript | Type safety, component reuse, large ecosystem |
| Styling | Tailwind CSS | Rapid styling, mobile-first utilities, theming |
| Routing | React Router v6 | Client-side navigation with route guards |
| State | React Context + Hooks | Simple enough for this scale; no Redux needed |
| Backend/DB | Supabase (PostgreSQL) | Auth, database, real-time subscriptions, RLS, Edge Functions |
| Real-time | Supabase Realtime | WebSocket-based live updates for all clients |
| Hosting | Vercel | Zero-config React deployment, preview URLs, HTTPS |
| Source | GitHub | Version control, CI/CD with Vercel |

### 4.2 Why Supabase Over a Custom Backend

- **Built-in auth** with email/password and magic links
- **Row Level Security (RLS)** enforces permissions at the database level — even if frontend code is bypassed, data stays protected
- **Realtime subscriptions** out of the box — no custom WebSocket server needed
- **Edge Functions** for server-side logic (answer verification, scoring) that must never run on the client
- **Free tier** covers this event's scale comfortably

### 4.3 Security Architecture

```
Browser → Supabase Auth (JWT) → RLS Policies → Database
                                    ↓
                              Edge Functions (server-side only)
                              - Answer verification
                              - Score calculations
                              - Puzzle answer checking
```

- Participants never see other groups' data (RLS enforced)
- Correct answers stored only in DB; never sent to frontend
- Comms-only routes protected by both frontend guards AND RLS (`profiles.role = 'comms'`)
- Group codes redeemed via a SECURITY DEFINER function; `groups` table not readable by anonymous visitors
- All point changes recorded in audit log with the acting Comms user id
- Server-side logic handles sensitive operations (puzzle checking, scoring)

### 4.4 Project Structure

```
the-light-of-day/
├── public/
├── src/
│   ├── components/
│   │   ├── common/           # Shared UI (buttons, cards, modals, timer)
│   │   ├── admin/            # Comms dashboard tab components (groups, clues, routes, etc.)
│   │   ├── participant/      # Participant dashboard components
│   │   └── game/             # Game-specific (radio tuner, cipher, etc.)
│   ├── contexts/             # React contexts (auth, game state, theme)
│   ├── hooks/                # Custom hooks (useGameState, useRealtime, etc.)
│   ├── lib/
│   │   ├── supabase.ts       # Supabase client config
│   │   └── constants.ts      # Game constants and types
│   ├── pages/
│   │   ├── auth/             # Participant login (code) + Comms login (email/password)
│   │   ├── comms/            # Comms dashboard (all admin + verify functions)
│   │   └── participant/      # Participant pages
│   ├── types/                # TypeScript interfaces
│   ├── utils/                # Helper functions
│   ├── App.tsx
│   └── main.tsx
├── supabase/
│   ├── migrations/           # SQL schema migrations
│   ├── functions/            # Edge Functions
│   └── seed.sql              # Sample data
├── .env.example
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── vite.config.ts
```

---

## 5. Database Schema Overview

### Core Tables

- **profiles** — extends Supabase auth.users with role, display name
- **groups** — team data (name, number, access code, points, status)
- **staff** — Oracle and Comm profiles linked to auth users
- **checkpoints** — physical locations with assigned staff
- **clues** — riddle content (text, images, answers)
- **routes** — ordered sequence of route steps per group
- **route_steps** — individual steps: checkpoint + clue + type (accurate/trapped/crossroads)
- **group_progress** — tracks each group's current position and completed steps
- **checkpoint_visits** — records each verified visit (staff_id, group_id, timestamp)
- **challenges** — penalty challenges at trapped locations
- **game_state** — single-row table for global game state (timer, cycle, phase)
- **game_config** — configurable values (penalty amounts, durations, etc.)
- **hidden_location** — hidden location clue and verification status per group
- **frequencies** — assigned radio frequencies and numerical sequences per group
- **puzzle_submissions** — final answer submissions with timestamps
- **audit_log** — immutable record of all point/state changes
- **leaderboard** — materialized view of current standings

### Key Relationships

```
groups ←→ routes (1:many route_steps)
groups ←→ group_progress (1:1 current state)
groups ←→ checkpoint_visits (1:many history)
staff ←→ checkpoints (many:many assignments)
route_steps → checkpoints + clues (references)
checkpoint_visits → staff + groups (foreign keys)
audit_log → groups (tracks all changes)
```

---

## 6. Page Map (v2 — two roles)

### Public
- `/` — Landing page with two choices: Participant Login and Comms Login
- `/join` — Participant login (enter group access code)
- `/login` — Comms login (email + password)

### Participant (requires participant session tied to one group)
- `/play` — Main participant dashboard
- `/play/clue` — Current clue detail
- `/play/progress` — Checkpoint progress tracker
- `/play/hidden` — Hidden location stage (locked until 7 checkpoints)
- `/play/radio` — Radio frequency tuner (locked until hidden location complete)
- `/play/puzzle` — Final cipher puzzle (locked until frequency decoded)

### Comms (requires comms session — full control)
One dashboard at `/comms` with tabbed sections:
- **Verify** — select any group + station, verify arrivals, issue challenges, record Night catches
- **Overview** — live game status and per-group progress
- **Groups** — add/edit/delete groups, generate and reset access codes, adjust points
- **Stations** — manage checkpoint stations/personnel
- **Clues** — add/edit riddles, images, answers
- **Routes** — build each group's custom route and branches
- **Game Control** — timer, grace period, Day/Night cycle, reset
- **Penalties** — configure penalty amounts
- **Freq & Puzzle** — assign frequencies, numerical sequences, final answers
- **Leaderboard** — live standings and final results
- **Audit Log** — every important change with who and when
- **Settings** — game configuration

---

## 7. Real-Time Features

| Event | Who Sees It | Channel |
|-------|------------|---------|
| Checkpoint verified | Participant group, Comms | group:{id} |
| Points changed | Participant group, Comms, Leaderboard | group:{id}, leaderboard |
| Day/Night toggle | Everyone | game_state |
| Timer tick | Everyone | game_state |
| Hidden location unlocked | Participant group | group:{id} |
| Final puzzle solved | Comms, Leaderboard | leaderboard |
| Game start/pause/end | Everyone | game_state |
| Night catch recorded | Participant group, Comms | group:{id} |

---

## 8. MVP Scope (Phase 1–4)

The MVP must support a complete game loop:

1. Comms create groups, stations, clues, and routes
2. Participants join via group code
3. Groups see their first clue
4. Comms verify checkpoint arrivals
5. Groups progress through routes
6. Points are tracked correctly
7. Comms control game state
8. Real-time updates work
9. Hidden location unlocks at 7 checkpoints
10. Final puzzle is solvable

---

## 9. Demo Mode

A demo mode allows the organiser to:
- Create a test group that can self-advance through checkpoints
- Simulate staff verification without logging in as staff
- Fast-forward through the game timeline
- Test all penalty, challenge, and puzzle flows
- Reset to initial state

Demo mode is activated by the admin and only available during non-live game state.

---

## 10. Deployment Checklist

1. Create Supabase project and run migrations
2. Set up environment variables (Supabase URL, anon key, service key)
3. Push to GitHub repository
4. Connect Vercel to GitHub repo
5. Set Vercel environment variables
6. Deploy and test with the public URL
7. Create admin account in Supabase Auth
8. Seed initial game data through admin dashboard
