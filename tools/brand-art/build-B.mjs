import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderStill, closeBrowser } from './lib/render.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = join(root, '.local', 'brand-art', 'B', 'out')
const dests = [join(root, 'velvet_pitch_app/assets/images'), join(root, 'frontend/apps/brand/public/images'), join(root, 'frontend/apps/admin/public/images')]

const list = []
const add = (id, path, scene, variant, w, h, transparent) => list.push({ id, path, scene, variant, w, h, transparent })

for (const [id, p, v] of [['emptyCampaigns', 'empty_campaigns', 'campaigns'], ['emptyApplications', 'empty_applications', 'applications'], ['emptyApplicants', 'empty_applicants', 'applicants'], ['emptyNotifications', 'empty_notifications', 'notifications'], ['emptyPayouts', 'empty_payouts', 'payouts'], ['emptyInvoices', 'empty_invoices', 'invoices'], ['emptyPortfolio', 'empty_portfolio', 'portfolio'], ['emptySearch', 'empty_search', 'search'], ['errorGeneric', 'error_generic', 'error'], ['offline', 'offline', 'offline']]) add(id, `empty/${p}.png`, 'B-empty', v, 800, 800, true)
for (const [id, p, v] of [['kycShield', 'kyc_shield', 'kyc'], ['payoutSuccess', 'payout_success', 'payout'], ['applySuccess', 'apply_success', 'apply'], ['creditsCoins', 'credits_coins', 'credits'], ['socialConnect', 'social_connect', 'social'], ['hashtagIntel', 'hashtag_intel', 'hashtag']]) add(id, `illustrations/${p}.png`, 'B-illus', v, 800, 800, true)
add('avatarCreatorDefault', 'defaults/avatar_creator.png', 'B-defaults', 'avatar', 512, 512, false)
add('avatarBrandDefault', 'defaults/logo_brand.png', 'B-defaults', 'brand', 512, 512, false)
add('coverCreatorDefault', 'defaults/cover_creator.png', 'B-defaults', 'cover', 1500, 500, false)
for (const c of ['fashion', 'beauty', 'tech', 'food', 'fitness', 'travel', 'gaming', 'finance', 'parenting', 'automotive', 'lifestyle', 'education']) add(`coverCategory${c[0].toUpperCase()}${c.slice(1)}`, `covers/${c}.png`, 'B-covers', c, 1600, 900, false)
for (const t of ['minimal', 'bold', 'editorial', 'grid', 'split']) add(`template${t[0].toUpperCase()}${t.slice(1)}`, `templates/${t}.png`, 'B-templates', t, 900, 1200, false)

const only = process.argv[2] ? new RegExp(process.argv[2]) : null
const manifest = []
for (const it of list) {
  if (only && !only.test(it.id) && !only.test(it.scene)) continue
  const file = join(out, it.path)
  mkdirSync(dirname(file), { recursive: true })
  await renderStill({ scene: it.scene, out: file, width: it.w, height: it.h, scale: 1, transparent: it.transparent, params: { variant: it.variant } })
  if (!it.transparent) spawnSync('python3', [join(root, 'tools/brand-art/shrink-B.py'), file])
  for (const d of dests) {
    const t = join(d, it.path)
    mkdirSync(dirname(t), { recursive: true })
    copyFileSync(file, t)
  }
  manifest.push({ id: it.id, path: it.path, px: `${it.w}x${it.h}`, scene: `${it.scene}:${it.variant}` })
  console.log(it.id)
}
await closeBrowser()
if (!only) {
  mkdirSync(join(root, 'branding/generated'), { recursive: true })
  writeFileSync(join(root, 'branding/generated/B.json'), JSON.stringify(manifest, null, 2))
}
