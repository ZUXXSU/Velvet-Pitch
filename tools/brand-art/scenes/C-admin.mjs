import base from './C-hero.mjs'

export default { ...base, id: 'C-admin', build: a => base.build({ ...a, variant: 'admin' }) }
