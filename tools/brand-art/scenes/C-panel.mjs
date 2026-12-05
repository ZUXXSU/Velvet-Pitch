import base from './C-hero.mjs'

export default { ...base, id: 'C-panel', width: 1200, height: 1600, duration: 6, build: a => base.build({ ...a, variant: 'panel' }) }
