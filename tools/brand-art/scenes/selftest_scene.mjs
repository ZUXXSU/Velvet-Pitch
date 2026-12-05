import { doc, text, backdrop } from '../lib/layout.mjs'
import { ornamentEl } from '../lib/ornaments.mjs'

export default {
  id: 'selftest_scene',
  width: 640,
  height: 360,
  duration: 1,
  build({ theme }) {
    const body = backdrop({ theme, width: 640, height: 360, glitter: 8 }) + ornamentEl('heart', { x: 320, y: 120, size: 120, clay: true, cls: 'h' }) + text('Velvet', { font: 'script', size: 90, x: 0, y: 190, w: 640, align: 'center', color: '#A818A8' })
    return doc({ width: 640, height: 360, theme, body })
  },
  timeline(VP, tl) {
    VP.popIn(tl, document.querySelector('.h'), { at: 0.1, dur: 0.6 })
  }
}
