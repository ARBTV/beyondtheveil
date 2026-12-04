import { createClient } from '@supabase/supabase-js'

const url = 'https://ozvwardwduttkufuhoqb.supabase.co'
const key = 'sb_publishable_U-dcynzn3E6gFaEmtGrFiA_W69DUCmW'
const supabase = createClient(url, key)

console.log('1) Testing public read (game_state)...')
const { data: gs, error: gsErr } = await supabase.from('game_state').select('*').limit(1)
if (gsErr) console.log('   ERROR:', gsErr.message)
else console.log('   OK — game_state rows:', gs?.length, gs?.[0]?.phase ? `(phase: ${gs[0].phase})` : '')

console.log('2) Testing anonymous sign-in...')
const { data: anon, error: anonErr } = await supabase.auth.signInAnonymously()
if (anonErr) console.log('   ERROR:', anonErr.message)
else console.log('   OK — anon user id:', anon.user?.id?.slice(0, 8) + '...')

console.log('3) Testing a group code redemption (first seeded code)...')
const { data: gid, error: rpcErr } = await supabase.rpc('redeem_group_code', { p_code: 'QF7K-2VX9' })
if (rpcErr) console.log('   ERROR:', rpcErr.message)
else console.log('   OK — redeemed group id:', gid ? String(gid).slice(0, 8) + '...' : '(null = code not found)')

console.log('4) Testing comms login (amazingrace)...')
const { data: c, error: cErr } = await supabase.auth.signInWithPassword({ email: 'ngjiamin0904@gmail.com', password: 'amazingrace' })
if (cErr) console.log('   ERROR:', cErr.message)
else console.log('   OK — comms signed in:', c.user?.email)

process.exit(0)
