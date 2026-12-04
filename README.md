# Access Control Tests

Two tests prove that group data is truly isolated and that Comms can see everything.

## 1. Database-level test (recommended, no setup)

`../supabase/tests/rls_access_control.sql`

Paste it into the **Supabase SQL Editor** and click **Run**. It creates two
temporary groups + users, checks the Row Level Security rules directly inside
the database, then cleans up. You should see `ALL RLS TESTS PASSED`.

This is the strongest proof because RLS is enforced by PostgreSQL itself — it
cannot be bypassed from the browser, the URL, or local storage.

It verifies:
- Group A sees only Group A (not Group B)
- A participant cannot insert themselves into another group
- A participant cannot read the secret puzzle answers
- Comms can read every group and the answers

## 2. End-to-end API test (acts like a real browser)

`access-control.integration.mjs`

This logs in through the real Supabase API exactly like the website does.

Set the environment variables shown at the top of the file, then run:

```powershell
node tests/access-control.integration.mjs
```

It checks:
- Group 1's code logs in and sees only Group 1
- Group 1 cannot see Group 2
- Group 1 cannot read any secret answers, but can get its own frequency
  (without the answer) via the safe `get_my_frequency` function
- Group 2's code logs in to a different group
- A wrong code is rejected
- Comms logs in and can read all 10 groups

> Requires: migration + seed applied, Anonymous sign-ins enabled in Supabase,
> and a Comms account whose profile role is `comms`.
