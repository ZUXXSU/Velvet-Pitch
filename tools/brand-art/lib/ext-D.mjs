import { theme as getTheme, bgGradientCss } from './tokens.mjs'
import { rng } from './motion.mjs'
import { ornamentSvg, ornamentEl, scatter } from './ornaments.mjs'

const f = n => Math.round(n * 100) / 100

export function glitterField({ theme = 'light', width, height, n = 60, seed = 21, avoid = null, cls = 'glit' }) {
  const p = getTheme(theme)
  const r = rng(seed)
  let out = ''
  let i = 0
  let guard = 0
  while (i < n && guard++ < n * 30) {
    const x = r() * width
    const y = r() * height
    const s = 8 + r() * 22
    const col = r() > 0.5 ? '#FFFFFF' : p.gold
    if (avoid && x > avoid.x && x < avoid.x + avoid.w && y > avoid.y && y < avoid.y + avoid.h) continue
    out += `<div class="abs ${cls}" style="left:${f(x)}px;top:${f(y)}px;width:${f(s)}px;height:${f(s)}px">${ornamentSvg('glitter', { size: s, color: col, seed: i + 1 })}</div>`
    i++
  }
  return out
}

export function splashDecor({ theme = 'light', width = 1290, height = 2796, withOrnaments = true }) {
  const p = getTheme(theme)
  const avoid = { x: 90, y: 880, w: width - 180, h: 940 }
  const back = `<div class="abs" style="inset:0;background:${bgGradientCss(p)}"></div><div class="abs" style="left:${-width * 0.3}px;top:${-height * 0.05}px;width:${width * 1.3}px;height:${width * 1.3}px;background:radial-gradient(circle at center,${p.glow},transparent 62%)"></div><div class="abs" style="left:${width * 0.25}px;top:${height * 0.62}px;width:${width * 1.1}px;height:${width * 1.1}px;background:radial-gradient(circle at center,${p.mode === 'light' ? 'rgba(183,156,255,0.32)' : 'rgba(107,79,208,0.28)'},transparent 62%)"></div>`
  const glit = glitterField({ theme, width, height, n: 90, seed: 31, avoid: { x: 150, y: 1000, w: width - 300, h: 760 } })
  const specs = scatter({ seed: 17, n: 16, width, height, min: 90, max: 190, margin: 80, avoid })
  const orn = withOrnaments ? specs.map((o, i) => ornamentEl(o.name, { x: o.x, y: o.y, size: o.size, rot: o.rot, seed: o.seed, clay: o.name !== 'glitter' && o.name !== 'ribbonCurl', cls: 'spo', style: `--i:${i}` })).join('') : ''
  return back + glit + orn
}

export function pinkBurstSpecs({ seed = 5, n = 12 }) {
  const r = rng(seed)
  const names = ['coin', 'coin', 'heart', 'sparkle4', 'coin', 'pearl', 'sparkle4', 'coin', 'heart', 'coin', 'sparkle4', 'coin', 'pearl', 'coin']
  return Array.from({ length: n }, (_, i) => ({ name: names[i % names.length], a: (i / n) * Math.PI * 2 + r() * 0.3, d: 250 + r() * 130, size: 70 + r() * 40, seed: i + 2 }))
}

export const runtimeHelpers = `window.D=(function(){
const clamp=function(v,a,b){return Math.max(a,Math.min(b,v))};
function typed(tl,el,str,o){el.textContent='';tl.tick(function(t){const p=clamp((t-o.at)/o.dur,0,1);const n=Math.round(p*str.length);el.textContent=str.slice(0,n)+(p>0&&p<1?'|':'')})}
function swap(tl,el,o){tl.tick(function(t){const s=t>=o.at?o.to:o.from;if(el.dataset.s!==s){el.dataset.s=s;el.innerHTML=s}})}
function press(tl,el,o){return tl.add(el,[{scale:1},{scale:0.92,offset:0.35},{scale:1}],{at:o.at,dur:o.dur||0.4,easing:VP.css.soft})}
function pulse(tl,el,o){return tl.add(el,[{scale:1},{scale:o.s||1.12,offset:0.4},{scale:1}],{at:o.at,dur:o.dur||0.45,easing:VP.css.soft})}
function ring(tl,el,o){return tl.add(el,[{scale:o.from||0.3,opacity:0,offset:0},{scale:o.from||0.3,opacity:0.8,offset:0.02},{scale:o.to||2.2,opacity:0,offset:1}],{at:o.at,dur:o.dur||0.8,easing:VP.css.out})}
function arc(tl,el,o){const n=18,kf=[];for(let k=0;k<=n;k++){const p=k/n,t=p*o.dur;kf.push({translate:(o.vx*t).toFixed(1)+'px '+(o.vy*t+0.5*o.g*t*t).toFixed(1)+'px',rotate:(o.spin*p).toFixed(0)+'deg',scale:p<0.12?0.2+p/0.12*0.8:1,opacity:p<0.05?p/0.05:p>0.8?Math.max(0,1-(p-0.8)/0.2):1,offset:p})}return tl.add(el,kf,{at:o.at,dur:o.dur,easing:'linear'})}
function wipe(tl,el,o){return VP.reveal(tl,el,{at:o.at,dur:o.dur||0.8,dir:o.dir||'left'})}
function band(tl,el,o){return tl.add(el,[{translate:'-360px 0',opacity:0.9},{translate:'1920px 0',opacity:0.9}],{at:o.at,dur:o.dur||0.8,easing:VP.css.inOut})}
return {typed:typed,swap:swap,press:press,pulse:pulse,ring:ring,arc:arc,wipe:wipe,band:band}
})();`
