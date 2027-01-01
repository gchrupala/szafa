// Short hair that grows straight out of the skin: stubble, beards, a buzz cut. The skin is drawn again a few times,
// each time a little further out, and noise cuts every layer into hairs. Where hair grows is painted in the
// coordinates of the in-between body (x: side, y: up, z: front; the lips are at y 6.7, z 1.5).
import * as THREE from '../vendor/three.module.js';
import { arr, normalsOf } from './body.js';

// every style gives vec2(how dense, how long in dm) at a point p; a is |p.x|
const MOUTH = 'smoothstep(.92,1.12,length(vec2(a/.3,(p.y-6.685)/.1)))';
const STACHE = 'smoothstep(.34,.29,a)*smoothstep(6.9,6.87,p.y+a*a*.4)*smoothstep(6.755,6.785,p.y+.9*max(0.,a-.2))*step(1.2,p.z)';
const CORNERS = 'smoothstep(.27,.3,a)*smoothstep(.39,.35,a)*smoothstep(6.84,6.79,p.y)*smoothstep(6.4,6.45,p.y)*step(1.15,p.z)';
const CHIN = (w, t) => `smoothstep(1.08,.92,length(vec2(a/${w},(p.y-${t}+.2)/.2)))*smoothstep(.95,1.05,p.z)`;
const SOUL = 'smoothstep(.06,.045,a)*smoothstep(6.6,6.57,p.y)*smoothstep(6.4,6.45,p.y)*step(1.2,p.z)';
const LINE = 'mix(mix(7.4,6.9,smoothstep(.92,1.08,p.z)),6.8,smoothstep(1.05,1.25,p.z))'; // the top edge of a beard over the cheek
const EAR = 'smoothstep(mix(.66,.75,smoothstep(6.8,6.9,p.y)),mix(.74,.8,smoothstep(6.8,6.9,p.y)),p.z)'; // nothing on the ear or behind it
const NECK = 'smoothstep(mix(6.42,6.2,smoothstep(.75,1.,p.z)),mix(6.52,6.3,smoothstep(.75,1.,p.z)),p.y)';
const BURNS = `${EAR}*smoothstep(7.46,7.25,p.y)`;
const BEARD = `max(smoothstep(${LINE}+.05,${LINE}-.05,p.y)*${BURNS}*${NECK},${STACHE})*${MOUTH}`;
const HAIRLINE = 'mix(mix(mix(6.9,7.3,smoothstep(-.3,.2,p.z)),7.52,smoothstep(.25,.42,p.z)),mix(7.32,mix(7.78,7.95,smoothstep(1.12,1.28,p.z)),smoothstep(.97,1.08,p.z)),smoothstep(.72,.79,p.z))';
const SCALP = `smoothstep(-.02,.07,p.y-${HAIRLINE})`;
export const GROWN = {
  stubble: { at: `vec2(${BEARD}*.62,.016)`, n: 2, fine: 1 },
  pencil: { at: `vec2(smoothstep(.27,.24,a)*smoothstep(.01,.016,a)*smoothstep(.026,.016,abs(p.y-6.808+a*.1))*step(1.2,p.z),.025)`, n: 5 },
  moustache: { at: `vec2(${STACHE}*${MOUTH},.075*smoothstep(.36,.12,a)+.015)`, n: 12 },
  goatee: { at: `vec2(max(${CHIN('.2', '6.53')},${SOUL})*${MOUTH},.13*smoothstep(6.55,6.4,p.y)+.02)`, n: 14 },
  circle: { at: `vec2(max(max(${CHIN('.33', '6.56')},${CORNERS}),${STACHE})*${MOUTH},mix(.045,.1,smoothstep(6.55,6.4,p.y)))`, n: 12 },
  sideburns: { at: `vec2(${BURNS}*smoothstep(6.6,6.68,p.y)*smoothstep(1.,.95,p.z-max(0.,7.1-p.y)*.55),.055)`, n: 9 },
  chinstrap: { at: `vec2(${BURNS}*${NECK}*max(smoothstep(.97,.93,p.z),smoothstep(mix(6.66,6.44,smoothstep(.8,1.2,p.z)),mix(6.62,6.4,smoothstep(.8,1.2,p.z)),p.y)),.035)`, n: 7 },
  short: { at: `vec2(${BEARD},.045)`, n: 9 },
  full: { at: `vec2(${BEARD},mix(.06,.24,smoothstep(6.8,6.4,p.y)*smoothstep(.75,1.1,p.z)))`, n: 20 },
  buzz: { at: `vec2(${SCALP},.035)`, n: 5, head: 1 },
  fade: { at: `vec2(${SCALP}*mix(.3,1.,smoothstep(7.25,7.75,p.y)),mix(.012,.17,smoothstep(7.65,8.2,p.y)))`, n: 14, head: 1 },
};

const geos = {}; // which skin triangles each kind needs: the lower face, or the scalp
function patch(head) {
  return geos[head] ||= (() => {
    const v = arr('body.v'), f = arr('body.f'), R = arr('ref'), ok = i => {
      const x = Math.abs(R[i * 3]), y = R[i * 3 + 1], z = R[i * 3 + 2];
      return head ? y > 6.7 && z < 1.4 && !(z > .4 && y < 7.1) : y > 6.05 && y < 7.5 && z > .6 && !(x < .36 && y > 6.58 && y < 6.9 && z < 1.335 - 2.2 * Math.max(0, x - .25)); // not the inside of the mouth
    };
    const ix = []; for (let i = 0; i < f.length; i += 3) if (ok(v[f[i]]) && ok(v[f[i + 1]]) && ok(v[f[i + 2]])) ix.push(v[f[i]], v[f[i + 1]], v[f[i + 2]]);
    const id = new Map(), pts = [], out = ix.map(i => { if (!id.has(i)) { id.set(i, pts.length); pts.push(i); } return id.get(i); });
    return { pts, ix: out, rest: Float32Array.from(pts.flatMap(i => [R[i * 3], R[i * 3 + 1], R[i * 3 + 2]])) };
  })();
}

export function fuzz(doll, body, style, color, plane) {
  const S = GROWN[style], { pts, ix, rest } = patch(S.head || 0), g = new THREE.BufferGeometry(), P = new Float32Array(pts.length * 3);
  pts.forEach((i, k) => { for (let c = 0; c < 3; c++) P[k * 3 + c] = body.Q[i * 3 + c]; });
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(normalsOf(P, ix), 3)); g.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); g.setIndex(ix);
  const grow = `vec2 grow(vec3 p){float a=abs(p.x);return ${S.at};}\n`;
  for (let k = 0; k <= S.n; k++) {
    const t = k / S.n, m = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(.6 + .6 * t), roughness: .85, transparent: k === 0, depthWrite: k > 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, clippingPlanes: plane ? [plane] : null });
    m.onBeforeCompile = s => {
      s.uniforms.layer = { value: t };
      s.vertexShader = 'uniform float layer;attribute vec3 rest;varying vec3 vR;\n' + grow + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vR=rest;float len=grow(rest).y;transformed+=(normal*${S.head ? '1.' : '.75'}+vec3(0.,${S.head ? '0.' : '-.75*layer'},0.))*len*layer+normal*.002;`);
      s.fragmentShader = `uniform float layer;varying vec3 vR;
        float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float nz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
        ` + grow + s.fragmentShader.replace('#include <map_fragment>', `float d=grow(vR).x,c=nz(vR*vec3(75.,${S.head || S.fine ? '75.' : '30.'},75.)${S.fine ? '*1.3' : ''})*.7+nz(vR*vec3(150.,60.,150.)+5.)*.3;
        if(layer<.001){if(d<.02)discard;diffuseColor.a*=d*.6;}else if(c<1.-d*(.78-.42*layer))discard;diffuseColor.rgb*=.55+.8*c;`);
    };
    m.customProgramCacheKey = () => 'fuzz-' + style; const q = doll.add(g, m, 'hair.' + style, false); q.renderOrder = k ? 0 : 1;
  }
}
