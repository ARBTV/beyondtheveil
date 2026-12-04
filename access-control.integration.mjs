// ============================================================
// Access Control — End-to-End Integration Test
// ============================================================
// Proves, through the REAL Supabase API (exactly what a browser would do):
//   1. Group 1 logs in with its code and sees only Group 1.
//   2. Group 1 CANNOT read Group 2's row (RLS blocks it).
//   3. Group 1 CANNOT read the secret puzzle answer.
//   4. Comms logs in and can read all 10 groups.
//
// This is the practical counterpart to supabase/tests/rls_access_control.sql.
//
// PREREQUISITES
//   - You have run the migration + seed in Supabase.
//   - Anonymous sign-ins are ENABLED (Supabase Dashboard → Authentication →
//     Providers → Anonymous).
//   - You created a Comms account and set its profile role to 'comms'.
//
// HOW TO RUN (from the the-light-of-day folder):
//   $env:VITE_SUPABASE_URL="https://xxxx.supabase.co"
//   $env:VITE_SUPABASE_ANON_KEY="your-anon-key"
//   $env:TEST_GROUP1_CODE="QF7K-2VX9"
//   $env:TEST_GROUP2_CODE="M3PD-H8RW"
//   $env:TEST_COMMS_EMAIL="comms@lightofday.game"
//   $env:TEST_COMMS_PASSWORD="your-password"
//   node tests/access-control.integration.mjs
// ============================================================

import { createClient } from '@supabase/supabase-js'

const URL = process.env.VITE_SUPABASE_URL
const ANON = process.env.VITE_SUPABASE_ANON_KEY
const CODE1 = process.env.TEST_GROUP1_CODE
const CODE2 = process.env.TEST_GROUP2_CODE
const COMMS_EMAIL = process.env.TEST_COMMS_EMAIL
const COMMS_PASSWORD = process.env.TEST_COMMS_PASSWORD

let passed = 0
let failed = 0

function check(name, condition) {
  if (condition) {
    console.log(`  PASS  ${name}`)
    passed++
  } else {
    console.error(`  FAIL  ${name}`)
    failed++
  }
}

function newClient() {
  return createClient(URL, ANON, { auth: { persistSession: false } })
}

async function run() {
  if (!URL || !ANON) {
    console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. See the header of this file.')
    process.exit(1)
  }

  // --------------------------------------------------------
  // GROUP 1 SESSION
  // --------------------------------------------------------
  console.log('\n[Group 1 participant]')
  const g1 = newClient()
  await g1.auth.signInAnonymously()
  const { data: g1id, error: g1err } = await g1.rpc('redeem_group_code', { p_code: CODE1 })
  check('Group 1 code is accepted', !g1err && !!g1id)

  const { data: g1Groups } = await g1.from('groups').select('*')
  check('Group 1 sees exactly ONE group', Array.isArray(g1Groups) && g1Groups.length === 1)
  check('The one group IS Group 1', g1Groups?.[0]?.id === g1id)

  // Find Group 2's id as Comms later; for now, prove Group 1 cannot read it by number
  const { data: g1PeekG2 } = await g1.from('groups').select('*').eq('group_number', 2)
  check('Group 1 CANNOT see Group 2 by number', Array.isArray(g1PeekG2) && g1PeekG2.length === 0)

  const { data: g1Freq } = await g1.from('frequency_assignments').select('*')
  check('Group 1 CANNOT read any frequency rows (secret answers hidden)',
    Array.isArray(g1Freq) && g1Freq.length === 0)

  // But the safe RPC returns their own frequency WITHOUT the answer
  const { data: myFreq } = await g1.rpc('get_my_frequency')
  const freqRow = Array.isArray(myFreq) ? myFreq[0] : myFreq
  check('Group 1 CAN get its own frequency via safe RPC', !!freqRow?.frequency_display)
  check('Safe RPC does NOT include the correct answer',
    freqRow && !('correct_answer' in freqRow))

  await g1.auth.signOut()

  // --------------------------------------------------------
  // GROUP 2 SESSION
  // --------------------------------------------------------
  console.log('\n[Group 2 participant]')
  const g2 = newClient()
  await g2.auth.signInAnonymously()
  const { data: g2id } = await g2.rpc('redeem_group_code', { p_code: CODE2 })
  const { data: g2Groups } = await g2.from('groups').select('*')
  check('Group 2 sees exactly ONE group', Array.isArray(g2Groups) && g2Groups.length === 1)
  check('The one group IS Group 2', g2Groups?.[0]?.id === g2id)
  check('Group 2 is a DIFFERENT group than Group 1', g2id && g2id !== g1id)
  await g2.auth.signOut()

  // --------------------------------------------------------
  // WRONG CODE
  // --------------------------------------------------------
  console.log('\n[Wrong code]')
  const gx = newClient()
  await gx.auth.signInAnonymously()
  const { data: badId } = await gx.rpc('redeem_group_code', { p_code: 'TOTALLY-WRONG' })
  check('A wrong code returns no group', badId === null)
  await gx.auth.signOut()

  // --------------------------------------------------------
  // COMMS SESSION
  // --------------------------------------------------------
  if (COMMS_EMAIL && COMMS_PASSWORD) {
    console.log('\n[Comms]')
    const c = newClient()
    const { error: cErr } = await c.auth.signInWithPassword({ email: COMMS_EMAIL, password: COMMS_PASSWORD })
    check('Comms can sign in', !cErr)
    const { data: allGroups } = await c.from('groups').select('*')
    check('Comms can read ALL groups (expect 10)', Array.isArray(allGroups) && allGroups.length >= 10)
    const { data: freqs } = await c.from('frequency_assignments').select('*')
    check('Comms CAN read frequency answers (they manage puzzles)', Array.isArray(freqs) && freqs.length > 0)
    await c.auth.signOut()
  } else {
    console.log('\n[Comms] skipped (set TEST_COMMS_EMAIL / TEST_COMMS_PASSWORD to include)')
  }

  // --------------------------------------------------------
  console.log(`\n==============================`)
  console.log(`RESULT: ${passed} passed, ${failed} failed`)
  console.log(`==============================`)
  process.exit(failed === 0 ? 0 : 1)
}

run().catch((e) => {
  console.error('Test run crashed:', e)
  process.exit(1)
})
