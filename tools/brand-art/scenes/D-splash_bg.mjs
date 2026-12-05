import { doc } from '../lib/layout.mjs'
import { splashDecor } from '../lib/ext-D.mjs'

export default {
  id: 'D-splash_bg',
  width: 1290,
  height: 2796,
  duration: 1,
  build({ theme, width, height }) {
    return doc({ width, height, theme, body: splashDecor({ theme, width, height }) })
  }
}
