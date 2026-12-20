import * as THREE from 'three';
import { EffectComposer } from './jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './jsm/postprocessing/RenderPass.js';
import { ShaderPass } from './jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from './jsm/postprocessing/UnrealBloomPass.js';
{
'use strict';
/* ============ helpers ============ */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const show = (id, on = true) => $(id).classList.toggle('on', on);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;

/* ============ world constants ============ */
const W = 4200, H = 3200;                 // world size in meters (x east, z north)
const GW = 105, GH = 80;                  // predictor grid (40 m cells)
let NIGHT = 480, MODE = 'practice'; const ALERT_T = 60, NSYS = 10;
const WORLD_SPEED = 1.52, VMAX_ROAD = 55.9, VMAX_BOAT_GRASS = 55.9, VMAX_BOAT_WATER = 55.9; const VEGS = [];
// Trap-with-python art: size in meters, ground anchor (trap center between its legs) and the python head position for aiming.
let TRAPI = Math.floor(Math.random() * 3); const TRAPV = [{ k: 'a2', w: 1.979, h: 2.45, cx: .666, hx: -.449, hy: 1.63 }, { k: 'b2', w: 1.569, h: 2.45, cx: .579, hx: -.40, hy: 1.78 }, { k: 'c2', w: 1.656, h: 2.45, cx: .615, hx: .007, hy: .44 }];
const LEV_X = 2125, LEV_TOP = 2300;
const RAMPS = [360, LEV_X - 60, 3700];
const LOCS = [ // north to south
  { id: 8, name: 'Loxahatchee Refuge', sub: 'Refuge levee by Parkland · truck or airboat', road: true, rz: 222, map: 'loc8-map', risk: 'loc8-risk', trails: [[[3022,3159],[2019,3297],[1392,2837],[1100,1963],[1141,951],[1601,353],[2103,399],[2688,951],[3106,1871],[3022,3159]],[[1082,178],[1082,916],[1090,2427],[1066,3289]],[[1858,178],[1833,400]]], marks: [[2100,1867,"Loxahatchee Refuge"],[1373,44,"Parkland"],[1131,1689,"Lee Road boat ramp"],[3473,1689,"Farm fields"]] },
  { id: 2, name: 'Alligator Alley', sub: 'Highway & canals · truck or airboat', road: true, levee: false, map: 'loc2-map', risk: 'loc2-risk' },
  { id: 7, name: 'Everglades Holiday Park', sub: 'Griffin Rd & US-27 · truck or airboat', road: true, canal: true, rz: 2582, map: 'loc7-map', risk: 'loc7-risk', trails: [[[2047,3491],[2008,2575],[1969,1309],[1929,-291]],[[1969,1338],[1181,1338],[-263,1338]],[[2008,2575],[1444,2444],[1050,2182],[932,1964],[932,1178],[722,291],[722,-291]]], marks: [[2126,1367,"Everglades Holiday Park"],[1444,1891,"Weston"],[3500,1809,"Water Conservation Area 3"],[2008,2575,"I-75 & US-27"]] },
  { id: 3, name: 'Big Cypress', sub: 'Cypress swamp · truck or airboat', road: true, levee: false, map: 'loc3-map', risk: 'loc3-risk' },
  { id: 4, name: 'Ten Thousand Islands', sub: 'Remote · airboat only', road: false, levee: false, boatOnly: true, map: 'loc4-map', risk: 'loc4-risk' },
  { id: 1, name: 'Tamiami Trail', sub: 'Dirt roads & levee · truck or airboat', road: true, levee: true, map: 'predictor-map', risk: 'risk' },
  { id: 6, name: 'Shark Valley', sub: 'Tamiami Trail & the park loop · truck or airboat', road: true, canal: true, rz: 1936, loop: true, map: 'loc6-map', risk: 'loc6-risk' },
  { id: 5, name: 'Everglades National Park', sub: 'Flamingo & Florida Bay · airboat only', road: false, boatOnly: true, map: 'loc5-map', risk: 'loc5-risk', marks: [[1563,981,"Flamingo"],[2867,2347,"Whitewater Bay"],[949,213,"Florida Bay"]] }];
const LOC = LOCS.find(l => l.id === +(new URLSearchParams(location.search).get('loc') || (() => { try { return localStorage.getItem('mpr-loc'); } catch (e) { return 1; } })() || 1)) || LOCS.find(l => l.id === 1);
const roadZ = x => (LOC.rz || 700) + 28 * Math.sin(x / 520 + .4) + 14 * Math.sin(x / 190);
const roadDZ = x => 28 / 520 * Math.cos(x / 520 + .4) + 14 / 190 * Math.cos(x / 190);
const LANDMARKS = [{ x: 360, z: roadZ(360) - 40, name: 'Rewyld Home Base' }, { x: 1250, z: roadZ(1250) - 30, name: 'Shark Valley' }, { x: LEV_X, z: 1700, name: 'Levee road' }, { x: 3300, z: roadZ(3300) - 30, name: 'Fifty Mile Bend' }]; (LOC.marks || []).forEach(([x, z, name]) => LANDMARKS.push({ x, z, name })); if (LOC.loop) LANDMARKS.push({ x: 2200, z: (LOC.rz || 700) - 1240, name: 'Observation Tower' }, { x: 2520, z: (LOC.rz || 700) - 650, name: 'Shark Valley Loop' }, { x: 1890, z: (LOC.rz || 700) - 650, name: 'Shark Valley Loop' });
let RISK = null; const OBST = []; let MAPSRC = null, MAPBASE = null; // Uint8 grid

/* ============ terrain queries ============ */
function cell(x, z) { const i = clamp(Math.floor((1 - x / W) * GW), 0, GW - 1), j = clamp(Math.floor((1 - z / H) * GH), 0, GH - 1); return RISK[j * GW + i]; }
function riskAt(x, z) { const fx = clamp((1 - x / W) * GW - .5, 0, GW - 1.001), fz = clamp((1 - z / H) * GH - .5, 0, GH - 1.001); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j; const g = (a, b) => RISK[b * GW + a] / 255; return lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v); }
const isWater = (x, z) => cell(x, z) === 0;
// extra drivable trails (polylines in world meters): the Shark Valley tram-road loop
const TRAILS = (LOC.trails || []).map(P => P.map(([x, z]) => [clamp(x, -5, W + 5), clamp(z, -5, H + 5)])); if (LOC.loop) { const ex = 2226, top = (LOC.rz || 700), pts = [[ex, roadZ(ex) - 4], [2330, top - 70], [2470, top - 190], [2520, top - 380], [2520, top - 700], [2500, top - 1000], [2430, top - 1180], [2310, top - 1280], [2200, top - 1300], [2080, top - 1270], [1960, top - 1170], [1895, top - 1000], [1890, top - 700], [1900, top - 400], [1960, top - 200], [2080, top - 70], [ex, roadZ(ex) - 4]];
  const sm = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; sm.push([0, 1].map(c => .5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3))); } } sm.push(pts[pts.length - 1]); TRAILS.push(sm); }
const TOWER = LOC.loop ? { x: 2200, z: (LOC.rz || 700) - 1240 } : null;
function trailDist(x, z) { let best = 1e9; for (const P of TRAILS) for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d; } return best; }
const onRoad = (x, z) => LOC.road && ((Math.abs(z - roadZ(x)) < 6.5 && x > -5 && x < W + 5) || (TRAILS.length && trailDist(x, z) < 6));
const onLevee = (x, z) => LOC.levee && Math.abs(x - LEV_X) < 10.5 && z > roadZ(LEV_X) && z < LEV_TOP;
const inCanal = (x, z) => { if (!LOC.levee && !LOC.canal) return false; const d = z - roadZ(x); return d > 11 && d < 25; };
const onStation = (x, z) => !LOC.boatOnly && x < 430 && x > 250 && z < roadZ(x) - 6 && z > roadZ(x) - 80;
const snorkelOK = (x, z) => !LOC.boatOnly && x > 8 && x < W - 8 && z > 8 && z < H - 8 && (inCanal(x, z) || (isWater(x, z) && [[40, 0], [-40, 0], [0, 40], [0, -40]].some(([a, b]) => !isWater(x + a, z + b))));
const truckOK = (x, z) => !LOC.boatOnly && x > 8 && x < W - 8 && z > 8 && z < H - 8 && (onRoad(x, z) || onLevee(x, z) || onStation(x, z) || (!isWater(x, z) && !inCanal(x, z)));
const boatOK = (x, z) => x > 15 && x < W - 15 && z > 15 && z < H - 15;
function validSpot(x, z) { if (x < 60 || x > W - 60 || z < 60 || z > H - 60) return 'Too close to the Edge of Assigned Territory'; if (isWater(x, z)) return 'Open water is too deep for a system'; if (Math.abs(z - roadZ(x)) < 28 || Math.abs(x - LEV_X) < 19 && z < LEV_TOP + 10) return 'Too close to the road or canal'; if (onStation(x, z)) return 'That is the field station'; return null; }
function zoneName(x, z) { const c = cell(x, z); return c >= 250 ? 'top 10% zone' : c >= 170 ? 'next 15% zone' : c >= 100 ? 'next 25% zone' : 'lower 25% zone'; }
function nearWater(x, z, r) { for (let a = 0; a < 8; a++) { const ang = a / 8 * Math.PI * 2; if (isWater(x + Math.cos(ang) * r, z + Math.sin(ang) * r)) return true; } return false; }
const nearestLandmark = (x, z) => LANDMARKS.reduce((b, l) => Math.hypot(l.x - x, l.z - z) < Math.hypot(b.x - x, b.z - z) ? l : b).name;
const distToRoad = (x, z) => Math.min(Math.abs(z - roadZ(x)), TRAILS.length ? trailDist(x, z) : 1e9, (z > roadZ(LEV_X) && z < LEV_TOP) ? Math.abs(x - LEV_X) : 1e9);

/* ============ audio ============ */
const AU = { on: true, ctx: null };
function audioInit() {
  if (AU.ctx) return; try { AU.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const c = AU.ctx; AU.master = c.createGain(); AU.master.gain.value = AU.on ? .7 : 0; AU.master.connect(c.destination);
  AU.eng = c.createOscillator(); AU.eng.type = 'sawtooth'; AU.engF = c.createBiquadFilter(); AU.engF.type = 'lowpass'; AU.engF.frequency.value = 420; AU.engG = c.createGain(); AU.engG.gain.value = 0; AU.eng.connect(AU.engF).connect(AU.engG).connect(AU.master); AU.eng.start(); AU.engF.frequency.value = 1500;
  AU.tr = c.createOscillator(); AU.tr.type = 'square'; AU.tr2 = c.createOscillator(); AU.tr2.type = 'sawtooth'; AU.trF = c.createBiquadFilter(); AU.trF.type = 'lowpass'; AU.trF.frequency.value = 230; AU.trF.Q.value = 4; AU.trG = c.createGain(); AU.trG.gain.value = 0; AU.tr.connect(AU.trF); AU.tr2.connect(AU.trF); AU.trF.connect(AU.trG).connect(AU.master); AU.tr.start(); AU.tr2.start();
  const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0); for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1; AU.noise = b;
  AU.rain = c.createBufferSource(); AU.rain.buffer = b; AU.rain.loop = true; const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1200; AU.rainG = c.createGain(); AU.rainG.gain.value = 0; AU.rain.connect(rf).connect(AU.rainG).connect(AU.master); AU.rain.start();
  AU.fan = c.createBufferSource(); AU.fan.buffer = b; AU.fan.loop = true; AU.fanF = c.createBiquadFilter(); AU.fanF.type = 'bandpass'; AU.fanF.frequency.value = 300; AU.fanF.Q.value = .9; AU.fanG = c.createGain(); AU.fanG.gain.value = 0; AU.fan.connect(AU.fanF).connect(AU.fanG).connect(AU.master); AU.fan.start();
}
function tone(f, dur, type = 'square', vol = .12, when = 0) { if (!AU.ctx) return; const c = AU.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(AU.master); o.start(t); o.stop(t + dur + .02); }
const sfx = {
  alert() { tone(880, .14, 'square', .1); tone(660, .14, 'square', .1, .16); tone(880, .14, 'square', .1, .32); },
  good() { tone(523, .12, 'triangle', .14); tone(659, .12, 'triangle', .14, .1); tone(784, .22, 'triangle', .14, .2); },
  bad() { tone(200, .3, 'sawtooth', .12); }, shutter() { tone(2400, .025, 'square', .12); tone(1100, .05, 'square', .12, .07); }, tick() { tone(1200, .04, 'square', .05); }, thud() { tone(70, .35, 'sine', .3); },
  thunder() { if (!AU.ctx) return; const c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = AU.noise; f.type = 'lowpass'; f.frequency.value = 180; g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + 2.6); s.connect(f).connect(g).connect(AU.master); s.start(t); s.stop(t + 2.7); },
  hiss() { if (!AU.ctx) return; const c = AU.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = AU.noise; f.type = 'highpass'; f.frequency.value = 3600; g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.22, t + .08); g.gain.exponentialRampToValueAtTime(.001, t + .75); s.connect(f).connect(g).connect(AU.master); s.start(t); s.stop(t + .8); },
  flap() { if (!AU.ctx) return; const c = AU.ctx, t = c.currentTime; for (let i = 0; i < 6; i++) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = t + i * .07; s.buffer = AU.noise; f.type = 'bandpass'; f.frequency.value = 700 + Math.random() * 500; f.Q.value = .8; g.gain.setValueAtTime(.001, t0); g.gain.exponentialRampToValueAtTime(.16, t0 + .015); g.gain.exponentialRampToValueAtTime(.001, t0 + .06); s.connect(f).connect(g).connect(AU.master); s.start(t0, Math.random()); s.stop(t0 + .07); } tone(1800, .08, 'triangle', .03, .05); tone(1500, .1, 'triangle', .03, .14); },
  fanfare() { [[523, 0], [659, .11], [784, .22], [1047, .34], [784, .5], [1047, .62]].forEach(([f, w]) => { tone(f, .2, 'triangle', .15, w); tone(f / 2, .2, 'square', .04, w); }); tone(1319, .5, 'triangle', .12, .76); },
  trophy() { [[196, 0], [262, .16], [330, .32], [392, .48]].forEach(([f, w]) => tone(f, .3, 'sawtooth', .09, w)); tone(523, .7, 'triangle', .15, .66); },
  pop() { tone(700 + Math.random() * 500, .07, 'sine', .16); tone(1500, .04, 'triangle', .05, .03); },
  frog() { const f = 1800 + Math.random() * 900; tone(f, .05, 'square', .02); tone(f * .9, .05, 'square', .02, .08); }
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
function setMute(on) { AU.on = on; if (AU.master) AU.master.gain.value = on ? .7 : 0; $('bMute').textContent = on ? '🔊' : '🔇'; if ($('bMute2')) $('bMute2').textContent = on ? '🔊' : '🔇'; $('bMute').setAttribute('aria-label', on ? 'Sound on' : 'Sound off'); }

/* ============ three setup ============ */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const MOBILE = TOUCH && Math.min(innerWidth, innerHeight) < 900;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.6)); renderer.outputEncoding = THREE.LinearEncoding;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b18);
const FOG0 = .0012; scene.fog = new THREE.FogExp2(0x0b1226, FOG0);
const camera = new THREE.PerspectiveCamera(62, 1, .1, 3000);
const hemi = new THREE.HemisphereLight(0x5a6aa8, 0x101808, .9); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9fb4ff, .45); scene.add(moon); scene.add(moon.target);
const head = new THREE.SpotLight(0xfff1d6, 5.5, 130, .5, .45, 1); scene.add(head); scene.add(head.target);
const barL = new THREE.PointLight(0xdfe9ff, 1.1, 36, 1.5); scene.add(barL);
let state = 'load';
const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .85, .55, .62); composer.addPass(bloom);
const GRADE = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFlash: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uFlash; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
  void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; c += uFlash * vec3(.55,.65,.9);
    float l = dot(c, vec3(.299,.587,.114)); vec3 shadowT = vec3(.75,.9,1.15), hiT = vec3(1.12,1.0,.86); c *= mix(shadowT, hiT, smoothstep(.05,.6,l));
    c = c / (1.0 + c * .35) * 1.18;
    c = pow(max(c, 0.0), vec3(1.0/2.2));
    vec2 d = vUv - .5; c *= 1.0 - dot(d, d) * .9;
    c += (h(vUv * 900.0 + uTime) - .5) * .035;
    gl_FragColor = vec4(c, 1.0); }` }); composer.addPass(GRADE);
function render() { GRADE.uniforms.uTime.value = performance.now() * .001 % 100; composer.render(); }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(Math.round(w / (MOBILE ? 3 : 2)), Math.round(h / (MOBILE ? 3 : 2))); camera.aspect = w / h; camera.fov = w / h < 1 ? 78 : 62; camera.updateProjectionMatrix(); $('rot').style.display = (TOUCH && h > w && state === 'race') ? 'block' : 'none'; if (state === 'title') setTitleBg(); }
addEventListener('resize', resize);
const IS_TOUCH = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || 'ontouchstart' in window;
function needRotate() { return IS_TOUCH && innerHeight > innerWidth && ['race', 'capture', 'liftoff'].includes(state); }
function updRot() { document.body.classList.toggle('portrait', innerHeight > innerWidth); const o = document.getElementById('rotOv'); if (o) o.classList.toggle('on', needRotate()); }
function setTitleBg() { $('title').style.backgroundImage = innerWidth > innerHeight ? 'url(img/title-hopper.jpg?v=2), url(img/title-hopper-blur.jpg?v=1)' : 'url(img/title-hopper.jpg?v=2)'; }

const loader = new THREE.TextureLoader(); const TEX = {};
const ASSETS = ['truck-rear', 'truck-rear-turn-left', 'truck-rear-turn-right', 'truck-rear-three-quarter', 'truck-side-driver', 'truck-side-passenger', 'truck-front', 'truck-front-three-quarter',
  'py-crossing', 'py-crossing-diagonal', 'py-warming-coiled', 'drone-carrying-side', 'drone-carrying-from-below', 'system',
  'wl-alligator', 'wl-black-bear', 'wl-florida-panther', 'wl-snapping-turtle', 'wl-river-otter', 'wl-tree-frog', 'sc-cabbage-palm', 'sc-cypress', 'sc-sawgrass', 'sc-processing-station',
  'boat-rear', 'boat-rear-spray', 'boat-rear-turn-left', 'boat-rear-turn-right', 'boat-rear-three-quarter-left', 'boat-side-left', 'boat-side-right', 'boat-front', 'boat-front-three-quarter-left', 'mascot', 'wordmark', 'py-full', 'py-at-system', 'drone-empty', 'drone-bag', 'bb-law', 'bb-gators', 'bb-uf', 'bb-bball', 'bb-hire', 'bb-sfwmd', 'bb-btb', 'trap-py-a2', 'trap-py-b2', 'trap-py-c2', 'logo-white', 'logo-new', 'stk-rear', 'stk-rear-turn-left', 'stk-rear-turn-right', 'stk-rear-three-quarter', 'stk-side-driver', 'stk-side-passenger', 'stk-front', 'stk-front-three-quarter', 'stk-front-three-quarter-bb', 'ape-1', 'ape-2', 'ape-3', 'ape-4', 'wl-gator-head', 'wl-gator-eyes', 'wl-flamingos', 'wl-deer', 'bd-anhinga', 'bd-woodstork', 'bd-gallinule', 'bd-snowyegret', 'bd-ibis', 'bd-greategret', 'bd-heron', 'bd-spoonbill', 'canoe-1', 'canoe-3', 'canoe-4', 'canoe-5', 'blimp-rear', 'blimp-front', 'blimp-qrear', 'blimp-side', 'blimp-side-m', 'blimp-qfront', 'blimp-qfront-m'];
const PRELOAD_IMG = ['cap-ready', 'cap-neck', 'cap-grab', 'py-bagged', 'py-bagged-boat'];
const MAPIMG = new Image();
function canvasTex(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }

/* ============ world build ============ */
function stripAlongX(dz0, dz1, y, step, vlen) { // ribbon following the road
  const n = Math.ceil((W + 200) / step) + 1, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
  for (let i = 0; i < n; i++) { const x = -100 + i * step, z = roadZ(x); pos.set([x, y, z + dz0, x, y, z + dz1], i * 6); uv.set([0, x / vlen, 1, x / vlen], i * 4); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
let ROADMAT; const WATERS = []; const GRASSGEO = {}; const SWAY = { value: 0 };
function swayMat(tex, amt) { const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .45, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { sh.uniforms.uTime = SWAY; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  float ph = instanceMatrix[3].x * .17 + instanceMatrix[3].z * .13; float k = position.y * ${amt.toFixed(3)};
  transformed.x += sin(uTime * 1.6 + ph) * k + sin(uTime * 3.7 + ph * 2.0) * k * .3; transformed.z += cos(uTime * 1.3 + ph) * k * .7;
  #endif`); }; return m; }
const waterNormal = canvasTex(256, 256, (g, w, h) => { const im = g.createImageData(w, h), d = im.data, f = (x, y) => Math.sin(x * .098 + Math.sin(y * .061) * 2.1) + Math.sin(y * .11 + Math.cos(x * .047) * 1.7) + .5 * Math.sin((x + y) * .21);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = f(x + 1, y) - f(x - 1, y), dy = f(x, y + 1) - f(x, y - 1), o = (y * w + x) * 4; d[o] = 128 + dx * 60; d[o + 1] = 128 + dy * 60; d[o + 2] = 255; d[o + 3] = 255; } g.putImageData(im, 0, 0); }, true);
waterNormal.encoding = THREE.LinearEncoding; waterNormal.repeat.set(60, 60);
const WATER_MAT = new THREE.MeshStandardMaterial({ color: 0x0a1626, roughness: .12, metalness: .1, normalMap: waterNormal, normalScale: new THREE.Vector2(.35, .35), envMapIntensity: 1.4 });
const grassOK = (x, z) => x > 0 && x < W && z > 0 && z < H && !isWater(x, z) && Math.abs(z - roadZ(x)) > 8.5 && !inCanal(x, z) && Math.abs(x - LEV_X) > 12.5 && !onStation(x, z);
/* ---- effects ---- */
const FX = {};
function buildFX() {
  // dense near-field sawgrass that follows the player
  const per = MOBILE ? 110 : 180, n = 5; FX.near = new THREE.InstancedMesh(GRASSGEO[TEX['sc-sawgrass'].uuid], swayMat(TEX['sc-sawgrass'], .16), n * n * per); FX.near.frustumCulled = false; FX.nearCell = null; FX.nearPer = per; FX.nearP = []; FX.flat = []; scene.add(FX.near);
  // mist banks
  const mt = canvasTex(256, 256, (g, w) => { for (let i = 0; i < 40; i++) { const x = 70 + Math.random() * 116, y = 90 + Math.random() * 76, r = Math.min(20 + Math.random() * 50, x - 2, 254 - x, y - 2, 254 - y), gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(200,215,240,.22)'); gr.addColorStop(1, 'rgba(200,215,240,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); } });
  FX.mist = []; for (let i = 0; i < 28; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, depthWrite: false, opacity: .5, color: 0x8a9cc0 })); sp.scale.set(60, 16, 1); sp.center.set(.5, .3); scene.add(sp); FX.mist.push(sp); sp.userData.reset = true; }
  // fireflies
  const fn = 260, fp = new Float32Array(fn * 3), fc = new Float32Array(fn * 3); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  FX.flies = new THREE.Points(fg, new THREE.PointsMaterial({ size: .35, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTex, fog: true })); FX.flies.frustumCulled = false; scene.add(FX.flies); FX.flyReset = true;
  // headlight beam
  const cg = new THREE.ConeGeometry(7, 38, 28, 1, true); cg.translate(0, -19, 0); cg.rotateX(-Math.PI / 2);
  FX.beam = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: .11 } },
    vertexShader: 'varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = position.z / 38.0; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uA; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float a = uA * pow(1.0 - vT, 1.6) * edge; gl_FragColor = vec4(vec3(1.0,.95,.82) * a, a); }' }));
  scene.add(FX.beam);
  // rain splashes
  const rt = canvasTex(64, 64, (g, w) => { g.strokeStyle = 'rgba(200,220,255,.9)'; g.lineWidth = 3; g.beginPath(); g.ellipse(32, 32, 26, 26, 0, 0, 7); g.stroke(); });
  FX.splash = []; for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rt, transparent: true, depthWrite: false, opacity: 0 })); m.rotation.x = -Math.PI / 2; scene.add(m); FX.splash.push({ m, t: Math.random() }); }
}
const hash2 = (i, j) => { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return (h ^ (h >>> 16)) >>> 0; };
function updateFX(dt, now) {
  const cx = camera.position.x, cz = camera.position.z, t = now * .001; SWAY.value = t;
  if (SKY.dome) { SKY.dome.position.copy(camera.position); SKY.dome.material.uniforms.uStorm.value = stormLevel; }
  BILLS.forEach(b => { b.im.opacity = Math.sin(t * 6) > -.2 ? 1 : .15; });
  waterNormal.offset.x = t * .012; waterNormal.offset.y = t * .007; WATERS.forEach(m => { m.roughness = .12 + stormLevel * .2; });
  if (ROADMAT) { ROADMAT.roughness = .95 - stormLevel * .6; ROADMAT.color.setScalar(1 - stormLevel * .35); }
  // near grass
  const C = 60, ci = Math.floor(veh.x / C), cj = Math.floor(veh.z / C), key = ci + ',' + cj;
  if (FX.near && FX.nearCell !== key) { FX.nearCell = key; const o = new THREE.Object3D(); let k = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const r = rng(hash2(ci + a, cj + b)); for (let q = 0; q < FX.nearPer; q++) { const x = (ci + a + r()) * C, z = (cj + b + r()) * C, ok = grassOK(x, z), sc = ok ? .55 + r() * .9 : 0;
      const ry = r() * 3, sy = sc * (.8 + r() * .5); FX.nearP[k] = [x, z, ry, sc, sy]; o.position.set(x, 0, z); o.rotation.y = ry; o.scale.set(sc, sy, sc); o.updateMatrix(); FX.near.setMatrixAt(k++, o.matrix); } }
    FX.flat = [];
    FX.near.instanceMatrix.needsUpdate = true; }
  if (FX.near && FX.nearP.length) { const o = new THREE.Object3D(), R2 = 15 * 15, keep = []; let dirty = false;
    const put = (k, f) => { const p = FX.nearP[k]; o.position.set(p[0], 0, p[1]); o.rotation.y = p[2]; o.scale.set(p[3], p[4] * f, p[3]); o.updateMatrix(); FX.near.setMatrixAt(k, o.matrix); dirty = true; };
    const rif = state === 'capture' && rifleOn(), cxp = rif ? CAP.rifle.base.x : state === 'capture' && CAP ? CAP.cam.p.x : veh.x, czp = rif ? CAP.rifle.base.z : state === 'capture' && CAP ? CAP.cam.p.z : veh.z;
    for (const k of FX.flat) { const p = FX.nearP[k], d2 = (p[0] - cxp) ** 2 + (p[1] - czp) ** 2; if (d2 > R2) put(k, 1); }
    for (let k = 0; k < FX.nearP.length; k++) { const p = FX.nearP[k]; if (!p[3]) continue; const d2 = (p[0] - cxp) ** 2 + (p[1] - czp) ** 2; if (d2 < R2) { keep.push(k); put(k, .12 + .88 * (d2 / R2)); } }
    FX.flat = keep; if (dirty) FX.near.instanceMatrix.needsUpdate = true; }
  // mist
  for (const sp of FX.mist) { const d = Math.hypot(sp.position.x - cx, sp.position.z - cz); if (sp.userData.reset || d > 190) { const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 150; sp.position.set(cx + Math.cos(a) * r, 1.4 + Math.random() * 1.5, cz + Math.sin(a) * r); const k = 40 + Math.random() * 50; sp.scale.set(k, k * .25, 1); sp.userData.reset = false; }
    sp.position.x += dt * .8; sp.material.opacity = stormLevel * .25; }
  // fireflies
  const fp = FX.flies.geometry.attributes.position.array, fc = FX.flies.geometry.attributes.color.array; FX.flies.visible = stormLevel < .4;
  for (let i = 0; i < fp.length; i += 3) { if (FX.flyReset || Math.hypot(fp[i] - cx, fp[i + 2] - cz) > 80) { const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 70; fp[i] = cx + Math.cos(a) * r; fp[i + 1] = .4 + Math.random() * 2.2; fp[i + 2] = cz + Math.sin(a) * r; }
    fp[i] += Math.sin(t * .7 + i) * dt * .3; fp[i + 1] += Math.cos(t * .9 + i) * dt * .15; const f = Math.max(0, Math.sin(t * (1.5 + (i % 7) * .3) + i)) ** 4; fc[i] = f * .9; fc[i + 1] = f; fc[i + 2] = f * .35; }
  FX.flyReset = false; FX.flies.geometry.attributes.position.needsUpdate = true; FX.flies.geometry.attributes.color.needsUpdate = true;
  // headlight beam
  const fx = Math.sin(veh.h), fz = Math.cos(veh.h), isT = veh === truck; FX.beam.visible = state !== 'capture'; FX.beam.position.set(veh.x + fx * (isT ? 2.2 : 2.8), isT ? 1.5 : 1.1, veh.z + fz * (isT ? 2.2 : 2.8)); FX.beam.rotation.set(.06, veh.h, 0, 'YXZ'); FX.beam.scale.setScalar(isT ? 1 : .75); FX.beam.material.uniforms.uA.value = .09 + stormLevel * .08;
  // splashes
  for (const p of FX.splash) { p.t += dt * 2.6; if (p.t >= 1) { p.t = 0; const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 26; p.m.position.set(veh.x + Math.cos(a) * r + fx * 10, .12, veh.z + Math.sin(a) * r + fz * 10); }
    const k = .15 + p.t * .7; p.m.scale.set(k, k, 1); p.m.material.opacity = stormLevel > .25 ? (1 - p.t) * .7 * stormLevel : 0; }
}
const BILLS = [];
function buildBillboards() {
  const m = TEX['mascot'].image, wm = TEX['wordmark'].image;
  const face = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f5a623'; g.lineWidth = 10; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.roundRect ? g.roundRect(112, 70, 800, 270, 30) : g.rect(112, 70, 800, 270); g.fill(); try { g.drawImage(wm, 132, 92, 760, 225); } catch (e) { }
    g.fillStyle = '#ffffff'; g.font = '900 64px Inter,Arial'; g.textAlign = 'center'; g.fillText('www.rewyld.ai', w / 2, 436); });
  const info = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#3ddc84'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, w - 8, h - 8, 40) : g.rect(4, 4, w - 8, h - 8); g.fill(); g.fillStyle = '#062'; g.font = '900 44px Inter,Arial'; g.textAlign = 'center'; g.fillText('👆 TAP FOR MORE INFO', w / 2, 64); });
  const post = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: .6, metalness: .5 });
  const ad = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.strokeStyle = '#13020c'; g.lineWidth = 14; g.strokeRect(12, 12, w - 24, h - 24); g.textAlign = 'center';
    g.fillStyle = '#13020c'; g.font = '900 128px Inter,Arial'; g.fillText('ADVERTISE', w / 2, 200); g.fillText('HERE', w / 2, 330); g.fillStyle = '#e8741e'; g.font = '800 34px Inter,Arial'; g.fillText('Reach every player in Agent Hopper’s Python Run', w / 2, 410); });
  const fsu = canvasTex(1024, 512, (g, w, h) => { g.drawImage(ad.image, 0, 0); g.save(); g.translate(560, 300); g.rotate(-.16); g.font = '900 150px "Marker Felt","Comic Sans MS",Impact,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
    g.shadowColor = 'rgba(255,120,20,.8)'; g.shadowBlur = 22; g.fillStyle = '#ff7a12'; g.fillText('FSU Who?', 0, 0); g.shadowBlur = 0; g.fillStyle = '#ff8a24'; for (let i = 0; i < 26; i++) { const x = -330 + i * 26 + Math.random() * 10, l = 20 + Math.random() * 90; g.fillRect(x, 8, 4 + Math.random() * 4, l); g.beginPath(); g.arc(x + 3, 8 + l, 5, 0, 7); g.fill(); }
    for (let i = 0; i < 260; i++) { g.globalAlpha = .5; g.fillRect(-400 + Math.random() * 800, -150 + Math.random() * 230, 2, 2); } g.restore(); });
  const gators = canvasTex(1024, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0021a5'); gr.addColorStop(1, '#00125c'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#fa4616'; g.fillRect(0, 380, w, 132); g.strokeStyle = '#fa4616'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '900 150px Inter,Arial'; g.fillText('GO GATORS!', w / 2, 210); g.fillStyle = '#fa4616'; g.font = '900 54px Inter,Arial'; g.fillText('UNIVERSITY OF FLORIDA', w / 2, 300); g.fillStyle = '#fff'; g.font = '800 46px Inter,Arial'; g.fillText('Chomp the pythons 🐊', w / 2, 462); });
  const partners = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); const pw = (w - 80) / 3; g.textAlign = 'center';
    ['spc', 'The McCleery Lab', 'The Dutton Lab'].forEach((t, i) => { const x = 20 + i * (pw + 20); g.fillStyle = '#f4f1ea'; g.beginPath(); g.roundRect ? g.roundRect(x, 40, pw, 380, 22) : g.rect(x, 40, pw, 380); g.fill();
      if (t === 'spc') { try { const im = TEX['spc-logo'].image, k = Math.min((pw - 16) / im.width, 340 / im.height); g.drawImage(im, x + pw / 2 - im.width * k / 2, 230 - im.height * k / 2, im.width * k, im.height * k); } catch (e) { } }
      else { g.fillStyle = '#1b2a4a'; g.font = '700 30px Georgia,serif'; g.fillText('The', x + pw / 2, 170); g.font = '800 46px Georgia,serif'; g.fillText(t.split(' ')[1], x + pw / 2, 230); g.font = '700 36px Georgia,serif'; g.fillText('Lab', x + pw / 2, 285); g.fillStyle = '#e8741e'; g.fillRect(x + pw / 2 - 50, 312, 100, 6); } });
    g.fillStyle = '#f5a623'; g.font = '900 40px Inter,Arial'; g.fillText('Proud Rewyld partners · www.rewyld.ai', w / 2, 482); });
  const law = canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#fff36b'; g.fillRect(0, 0, w, h); g.fillStyle = '#c40000'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16);
    const E = (x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
    E(185, 520, 190, 190, '#3a3f58'); g.fillStyle = '#e8d9c4'; for (let i = -7; i <= 7; i++) g.fillRect(185 + i * 24 - 2, 345, 4, 200);
    g.fillStyle = '#fffbe8'; g.beginPath(); g.moveTo(140, 345); g.lineTo(185, 430); g.lineTo(230, 345); g.fill();
    g.fillStyle = '#7a2a8a'; g.beginPath(); g.moveTo(175, 360); g.lineTo(195, 360); g.lineTo(204, 470); g.lineTo(185, 490); g.lineTo(166, 470); g.fill();
    E(185, 335, 120, 46, '#e9a888'); E(185, 318, 128, 44, '#f0b494'); // double chin
    E(185, 225, 135, 128, '#f2b896'); E(72, 238, 20, 34, '#e9a888'); E(298, 238, 20, 34, '#e9a888');
    g.fillStyle = 'rgba(70,50,40,.35)'; for (let i = 0; i < 140; i++) { const t = Math.random() * Math.PI, r = 95 + Math.random() * 30; g.fillRect(185 + Math.cos(t) * r * .9, 250 + Math.sin(t) * r * .55, 2, 2); }
    g.strokeStyle = '#3a2412'; g.lineWidth = 5; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(80 + i * 8, 150 - i * 4); g.quadraticCurveTo(185, 92 - i * 2, 285 - i * 6, 150 - i * 5); g.stroke(); }
    E(140, 215, 26, 17, '#fff'); E(230, 215, 26, 17, '#fff'); E(147, 218, 9, 9, '#000'); E(223, 218, 9, 9, '#000');
    g.fillStyle = '#e9a888'; g.fillRect(112, 200, 56, 9); g.fillRect(202, 200, 56, 9);
    g.strokeStyle = '#2a1a0e'; g.lineWidth = 8; g.beginPath(); g.moveTo(110, 186); g.lineTo(168, 198); g.moveTo(260, 186); g.lineTo(202, 198); g.stroke();
    E(185, 255, 30, 24, '#e58f78'); E(118, 268, 26, 16, 'rgba(230,110,110,.45)'); E(252, 268, 26, 16, 'rgba(230,110,110,.45)');
    g.fillStyle = '#6a1010'; g.beginPath(); g.ellipse(185, 298, 62, 28, 0, 0, Math.PI); g.fill(); g.fillStyle = '#f4e38a'; g.fillRect(140, 298, 90, 10); g.fillStyle = '#d4b84a'; g.fillRect(200, 298, 14, 10);
    g.fillStyle = '#f2b896'; g.beginPath(); g.ellipse(282, 300, 9, 13, 0, 0, 7); g.fill();
    E(300, 160, 9, 15, '#7fd4ff'); E(78, 190, 7, 12, '#7fd4ff'); E(312, 196, 6, 10, '#7fd4ff');
    g.fillStyle = 'rgba(120,150,60,.55)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(320 + i * 6, 60 + i * 30); g.bezierCurveTo(345, 40 + i * 30, 330, 20 + i * 30, 352, i * 30); g.lineWidth = 3; g.strokeStyle = 'rgba(120,150,60,.6)'; g.stroke(); }
    g.textAlign = 'left'; const X = 380, M = w - X - 26;
    g.fillStyle = '#c40000'; g.font = '900 56px Impact,"Arial Black",Arial'; g.fillText('INJURED BY A PYTHON?', X, 100, M);
    g.fillStyle = '#111'; g.font = '900 72px Impact,"Arial Black",Arial'; g.fillText('GET PAID TODAY!', X, 185, M);
    g.font = '800 30px Arial'; g.fillText('CALL US AT', X, 250, M); g.fillStyle = '#c40000'; g.font = '900 92px Impact,"Arial Black",Arial'; g.fillText('867-5309', X, 335, M);
    g.fillStyle = '#111'; g.font = 'italic 700 36px Georgia,serif'; g.fillText('Law Offices of', X, 400, M); g.font = '900 56px Georgia,serif'; g.fillText('Dumb & Dumber', X, 460, M); });
  const FACES = { btb: TEX['bb-btb'], sfwmd: TEX['bb-sfwmd'], hire: TEX['bb-hire'], bball: TEX['bb-bball'], uf: TEX['bb-uf'], r: face, gators: TEX['bb-gators'] || gators, law: TEX['bb-law'] || law, a: ad };
  const SPOTS = [[520, 'sfwmd'], [950, 'law'], [1480, 'uf'], [1900, 'gators'], [2360, 'bball'], [2750, 'a'], [3150, 'hire'], [3500, 'a'], [3820, 'btb'], [4080, 'r']];
  const PLACES = [], BR = rng(311 + LOC.id * 7), dryAt = (x, z) => [-13, 0, 13].every(dx => [-6, 0, 6].every(dz => !inCanal(x + dx, z + dz) && !isWater(x + dx, z + dz)));
  SPOTS.forEach(([x0, kind], i) => { let x = x0, z, rot;
    if (LOC.road && i % 3 === 0) { let side = (i / 3 | 0) % 2 ? 1 : -1; z = roadZ(x) + side * 22; for (const [sd, dz] of [[side, 22], [side, 34], [-side, 22], [-side, 34], [side, 46], [-side, 46]]) { if (dryAt(x, roadZ(x) + sd * dz)) { side = sd; z = roadZ(x) + sd * dz; break; } } rot = -Math.PI / 2 + side * .35; PLACES.push({ x, z, rot, kind }); return; }
    let best = null; for (let t = 0; t < 900; t++) { const cx = 220 + BR() * (W - 440), cz = 220 + BR() * (H - 440); if (LOC.road && Math.abs(cz - roadZ(cx)) < 120) continue; if (PLACES.some(q => Math.hypot(q.x - cx, q.z - cz) < 650) || (TOWER && Math.hypot(TOWER.x - cx, TOWER.z - cz) < 80)) continue; const ok = dryAt(cx, cz); if (ok || (!best && t > 600)) { best = { x: cx, z: cz }; if (ok) break; } }
    if (!best) return; x = best.x; z = best.z; rot = Math.atan2(W / 2 - x, H / 2 - z) + (BR() - .5) * .8; PLACES.push({ x, z, rot, kind }); });
  PLACES.forEach(({ x, z, rot, kind }, i) => { const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rot; grp.scale.setScalar(1.45);
    const fm = new THREE.MeshBasicMaterial({ map: FACES[kind], toneMapped: false, color: kind === 'a' || kind === 'law' || kind === 'fsu' ? 0xb8b8b8 : 0xd8d8d8 });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), fm); p1.position.y = 9; const p2 = p1.clone(); p2.rotation.y = Math.PI; p2.position.z = -.15;
    const back = new THREE.Mesh(new THREE.BoxGeometry(16.6, 8.6, .12), post); back.position.set(0, 9, -.08);
    const im = new THREE.MeshBasicMaterial({ map: info, transparent: true, toneMapped: false }); const i1 = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), im); i1.position.set(0, 3.9, .05); const i2 = i1.clone(); i2.rotation.y = Math.PI; i2.position.z = -.2;
    [-5, 5].forEach(px => { const pp = new THREE.Mesh(new THREE.BoxGeometry(.5, 9, .5), post); pp.position.set(px, 4.5, -.3); grp.add(pp); });
    const lamp = glow(0xfff1d0, 2.2); lamp.position.set(0, 13.4, 1.6); grp.add(p1, p2, back, i1, i2, lamp); scene.add(grp); if (kind !== 'r' && kind !== 'a' && kind !== 'partners') { i1.visible = i2.visible = false; } grp.updateMatrixWorld(true); BILLS.push({ grp, kind, hit: [p1, p2, i1, i2], info: [i1, i2], im }); });
  window.__billScreen = i => { const v = new THREE.Vector3(); BILLS[i].hit[0].getWorldPosition(v); v.project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; };
}
(() => { const rc = new THREE.Raycaster(), v = new THREE.Vector2();
  canvas.addEventListener('pointerdown', e => { if (state !== 'race' && state !== 'liftoff') return; const r = canvas.getBoundingClientRect(); v.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); rc.setFromCamera(v, camera);
    const hits = rc.intersectObjects(BILLS.flatMap(b => b.hit)); if (hits.length && hits[0].distance < 400) { const b = BILLS.find(q => q.hit.includes(hits[0].object)); if (b && (b.kind === 'a' || b.kind === 'fsu')) location.href = 'mailto:jpd@rewyld.ai?subject=' + encodeURIComponent('Advertising in Agent Hopper’s Python Run'); else if (b && (b.kind === 'r' || b.kind === 'hire' || b.kind === 'sfwmd' || b.kind === 'btb' || b.kind === 'partners')) window.open('https://www.rewyld.ai', '_blank', 'noopener'); } }); })();
const ITEMS = [];
function buildItems() {
  const logo = TEX['mascot'].image, mk = (bg, edge) => canvasTex(256, 256, (g, w) => { g.fillStyle = bg; g.fillRect(0, 0, w, w); g.strokeStyle = edge; g.lineWidth = 16; g.strokeRect(8, 8, w - 16, w - 16); g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, w / 2, 92, 0, 7); g.fill(); try { g.drawImage(logo, 40, 40, 176, 176); } catch (e) { } });
  const texB = mk('#0134ab', '#4f7cff'), texO = mk('#e8741e', '#ffb35c');
  const mat = new THREE.MeshBasicMaterial({ map: texB, transparent: true, opacity: .95, toneMapped: false }), matO = new THREE.MeshBasicMaterial({ map: texO, transparent: true, opacity: .95, toneMapped: false }); ITEMS.mats = [mat, matO]; const geo = new THREE.BoxGeometry(3.4, 3.4, 3.4);
  // 25 orange + 25 blue cubes, the same spots for every player on this map: some on the roads, the rest spread over land and water
  const spots = [], R = rng(77 + LOC.id * 13), far = (x, z) => spots.every(([a, b]) => Math.hypot(a - x, b - z) > 230);
  for (let x = 520; LOC.road && x < W - 100 && spots.length < 8; x += 470) spots.push([x, roadZ(x)]);
  for (let tries = 0; spots.length < 50 && tries < 40000; tries++) { const x = 160 + R() * (W - 320), z = 160 + R() * (H - 320), wet = isWater(x, z); if ((LOC.boatOnly ? !boatOK(x, z) : !(wet ? boatOK(x, z) : truckOK(x, z))) || !far(x, z) || onStation(x, z)) continue; if (!LOC.boatOnly && wet && spots.filter(p => isWater(p[0], p[1])).length > 18) continue; spots.push([x, z]); }
  for (let k = spots.length - 1; k > 0; k--) { const r = R() * (k + 1) | 0; [spots[k], spots[r]] = [spots[r], spots[k]]; }
  spots.slice(0, 50).forEach(([x, z], i) => { const kind = i % 2 ? 'turbo' : 'pts', m = new THREE.Mesh(geo, kind === 'pts' ? matO : mat); m.position.set(x, 3.4, z); const g = glow(kind === 'pts' ? 0xff9a3a : 0x3d72ff, 7); g.position.set(x, 3.4, z); scene.add(m, g); ITEMS.push({ m, g, x, z, off: 0, kind }); });
  if (GARAGE) buildBlackCubes();
}
function updateItems(dt, now) { if (!G) return; if (G.boostT > 0) { G.boostT -= dt; } const t = now * .001, fl = Math.sin(t * 9) > 0; if (ITEMS.mats) ITEMS.mats.forEach(m => m.color.setHex(fl ? 0xffffff : 0xaaaaaa));
  const fovT = 60; if (state === 'race' && Math.abs(camera.fov - fovT) > .1) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
  for (const it of ITEMS) { if (it.got) { it.m.visible = it.g.visible = false; continue; }
    it.m.rotation.set(t * .7, t * 1.3, 0); it.m.position.y = 3.4 + Math.sin(t * 2 + it.x) * .4; it.g.position.y = it.m.position.y;
    if (state === 'race' && Math.hypot(veh.x - it.x, veh.z - it.z) < 7) { it.got = true; it.m.visible = it.g.visible = false; sfx.good();
      if (it.kind === 'pts') { G.score += 25; G.cubesO = (G.cubesO || 0) + 1; flashMsg('🟧 +25 points · ' + G.cubesO + ' / 25', 1.4, '#ffb35c'); } else { G.score += 35; G.cubesB = (G.cubesB || 0) + 1; G.boostT = has('nitro') ? 4.8 : 3.2; flashMsg('🟦 +35 points · turbo · ' + G.cubesB + ' / 25', 1.4, '#4da3ff'); } if ((G.cubesO || 0) + (G.cubesB || 0) === 50) { G.score += 250; flashMsg('🏆 All 50 cubes! +250 bonus', 3, '#ffd54a'); sfx.fanfare(); } } } }
function resetCubes() { ITEMS.forEach(it => { it.got = false; }); if (G) { G.cubesO = 0; G.cubesB = 0; } }
function buildSky() {
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uStorm: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uStorm; varying vec3 vP; void main(){ float y = max(vP.y, 0.0); vec3 hor = mix(vec3(.10,.13,.26), vec3(.07,.08,.12), uStorm); vec3 zen = vec3(.006,.008,.02);
      vec3 c = mix(hor, zen, pow(y, .45)); vec3 md = normalize(vec3(-.55,.33,.77)); float m = max(dot(vP, md), 0.0); c += vec3(.25,.3,.5) * pow(m, 40.0) * (1.0 - uStorm) + vec3(.05,.06,.1) * pow(m, 4.0);
      c += vec3(.03,.025,.02) * smoothstep(.12, 0.0, y); gl_FragColor = vec4(c, 1.0); }` });
  SKY.dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), skyMat); SKY.dome.renderOrder = -1; scene.add(SKY.dome);
  // reflections for water and wet road
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat.clone()));
  const ms = new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 8), new THREE.MeshBasicMaterial({ color: 0xfff6e0 })); ms.position.set(-27, 16, 38); envScene.add(ms);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, .02).texture; pm.dispose();
  scene.background = null;
}
function buildWorld() {
  const R = rng(11); buildSky();
  // marsh ground
  const gtex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#323d1e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 14000; i++) { const v = R(); g.fillStyle = v < .4 ? 'rgba(40,52,24,.8)' : v < .7 ? 'rgba(84,90,44,.7)' : v < .85 ? 'rgba(100,92,52,.6)' : 'rgba(40,60,70,.5)'; g.fillRect(R() * w, R() * h, 1, 1 + R() * 3); } }, true);
  gtex.repeat.set(W / 6, H / 6);
  const gg = new THREE.PlaneGeometry(W + 2000, H + 2000, 220, 170), gp = gg.attributes.position, gcol = new Float32Array(gp.count * 3);
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i) + W / 2, z = -gp.getY(i) + H / 2; const n = .5 + .25 * Math.sin(x * .011 + Math.cos(z * .007) * 2) + .25 * Math.sin(z * .013 + Math.sin(x * .006) * 2); const wet = (x > 0 && x < W && z > 0 && z < H && nearWater(x, z, 60)) ? .25 : 0;
    gcol.set([lerp(.7, 1.12, n) - wet * .3, lerp(.78, 1.08, n) - wet * .15, lerp(.62, .9, n) + wet * .1], i * 3); }
  gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ map: gtex, vertexColors: true })); ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2); scene.add(ground);
  // open water from the predictor's dark cells
  const wm = document.createElement('canvas'); wm.width = GW * 8; wm.height = GH * 8; const wg = wm.getContext('2d'); wg.fillStyle = '#000'; wg.fillRect(0, 0, wm.width, wm.height); { const cell = document.createElement('canvas'); cell.width = GW * 8; cell.height = GH * 8; const cg = cell.getContext('2d'); cg.fillStyle = '#fff'; for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (RISK[j * GW + i] === 0) cg.fillRect((GW - 1 - i) * 8, j * 8, 8, 8); wg.filter = 'blur(1.5px)'; wg.drawImage(cell, 0, 0); wg.filter = 'none'; }
  const amap = new THREE.CanvasTexture(wm); amap.flipY = false;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W, H), WATER_MAT.clone()); water.material.alphaMap = amap; water.material.transparent = true; water.material.alphaTest = .5; water.material.depthWrite = false; WATERS.push(water.material);
  // three r149 samples every map of a material with ONE uv transform (here the ripple normal map, repeated 60x).
  // Sample the water mask with the untiled uv so the 3D water lands exactly where the map grid says water.
  { const rep = WATER_MAT.normalMap.repeat.x; water.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', '#ifdef USE_ALPHAMAP\n\tdiffuseColor.a *= texture2D( alphaMap, vUv / ' + rep.toFixed(1) + ' ).g;\n#endif'); }; water.material.customProgramCacheKey = () => 'water-mask-untiled'; amap.minFilter = THREE.LinearFilter; amap.generateMipmaps = false; }
  water.rotation.x = -Math.PI / 2; water.position.set(W / 2, .12, H / 2); scene.add(water);
  // canal north of the road
  if (LOC.levee || LOC.canal) scene.add(new THREE.Mesh(stripAlongX(10, 12, .06, 8, 8), new THREE.MeshLambertMaterial({ color: 0x2a2616, side: THREE.DoubleSide })));
  if (LOC.levee || LOC.canal) { const cm = WATER_MAT.clone(); cm.side = THREE.DoubleSide; WATERS.push(cm); scene.add(new THREE.Mesh(stripAlongX(12, 25, .1, 8, 30), cm)); }
  // dirt road + levee
  const dirt = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#5b4a33'; g.fillRect(0, 0, w, h); for (let i = 0; i < 12000; i++) { g.fillStyle = R() < .5 ? 'rgba(120,98,68,.6)' : 'rgba(50,40,28,.6)'; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
    g.fillStyle = 'rgba(40,30,20,.45)'; g.fillRect(w * .22, 0, w * .12, h); g.fillRect(w * .66, 0, w * .12, h); g.fillStyle = 'rgba(70,80,40,.5)'; for (let i = 0; i < 300; i++) g.fillRect(w * .46 + R() * w * .08, R() * h, 2, 4); }, true);
  ROADMAT = new THREE.MeshStandardMaterial({ map: dirt, side: THREE.DoubleSide, roughness: .95, metalness: 0, envMapIntensity: .6 }); if (LOC.road) scene.add(new THREE.Mesh(stripAlongX(-6, 6, .16, 4, 18), ROADMAT));
  TRAILS.forEach(P => { const pos = [], uv = [], idx = []; let acc = 0; P.forEach(([x, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L * 5.5, nz = dx / L * 5.5; if (i) acc += Math.hypot(x - P[i - 1][0], z - P[i - 1][1]); pos.push(x + nx, .165, z + nz, x - nx, .165, z - nz); uv.push(0, acc / 18, 1, acc / 18); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, ROADMAT)); });
  if (TOWER) { const cm = new THREE.MeshLambertMaterial({ color: 0x9a968c }), col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 16, 14), cm); col.position.set(TOWER.x, 8, TOWER.z); const deck = new THREE.Mesh(new THREE.CylinderGeometry(9, 7, 2, 24), cm); deck.position.set(TOWER.x, 16.5, TOWER.z); const ramp = new THREE.Mesh(new THREE.BoxGeometry(3, 1, 26), cm); ramp.position.set(TOWER.x + 8, 8, TOWER.z); ramp.rotation.x = -.6; const rail = new THREE.Mesh(new THREE.TorusGeometry(9, .25, 6, 30), new THREE.MeshLambertMaterial({ color: 0xd8d4c8 })); rail.rotation.x = Math.PI / 2; rail.position.set(TOWER.x, 18.2, TOWER.z); scene.add(col, deck, ramp, rail); const tg = glow(0xfff1c0, 5); tg.position.set(TOWER.x, 19, TOWER.z); scene.add(tg); OBST.push({ x: TOWER.x, z: TOWER.z, r: 9, what: 'the observation tower' }); }
  const lv = new THREE.Mesh(new THREE.PlaneGeometry(20, LEV_TOP - roadZ(LEV_X)), new THREE.MeshLambertMaterial({ map: dirt.clone(), side: THREE.DoubleSide })); lv.material.map.repeat.set(2, (LEV_TOP - roadZ(LEV_X)) / 18); lv.material.map.needsUpdate = true;
  lv.rotation.x = -Math.PI / 2; lv.position.set(LEV_X, .17, (LEV_TOP + roadZ(LEV_X)) / 2); if (LOC.levee) scene.add(lv);
  // scenery
  function crossed(tex, w, h, list) {
    const g1 = new THREE.PlaneGeometry(w, h); g1.translate(0, h / 2, 0); const g2 = g1.clone(); g2.rotateY(Math.PI / 2);
    const m = new THREE.BufferGeometry(); const p = new Float32Array([...g1.attributes.position.array, ...g2.attributes.position.array]); const uv = new Float32Array([...g1.attributes.uv.array, ...g2.attributes.uv.array]); const nm = new Float32Array(p.length); for (let i = 0; i < nm.length; i += 3) nm[i + 1] = 1;
    m.setAttribute('position', new THREE.BufferAttribute(p, 3)); m.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m.setAttribute('normal', new THREE.BufferAttribute(nm, 3)); m.setIndex([...g1.index.array, ...g2.index.array.map(v => v + 4)]);
    const im = new THREE.InstancedMesh(m, swayMat(tex, h > 5 ? .04 : .14), list.length); const o = new THREE.Object3D(); GRASSGEO[tex.uuid] = m;
    list.forEach((it, i) => { o.position.set(it.x, 0, it.z); o.rotation.y = it.r; o.scale.setScalar(it.k); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); scene.add(im); VEGS.push({ im, list, hw: w / 2 });
  }
  const grass = [], palms = [], cyp = [];
  const ok = grassOK;
  for (let i = 0; i < 9000; i++) { const x = R() * W, z = R() * H; if (ok(x, z)) grass.push({ x, z, r: R() * 3, k: .7 + R() * .9 }); }
  for (let i = 0; i < (LOC.road ? 2500 : 0); i++) { const x = R() * W, z = roadZ(x) + (R() < .5 ? -1 : 1) * (9 + R() * 60); if (ok(x, z)) grass.push({ x, z, r: R() * 3, k: .7 + R() * .8 }); }
  for (const t of HAMMOCKS) { const it = { x: t.x, z: t.z, r: t.r, k: t.k }; (t.palm ? palms : cyp).push(it); if (!t.palm && it.k >= .95) OBST.push({ x: t.x, z: t.z, r: 1.4 * it.k, what: 'a cypress tree' }); }
  crossed(TEX['sc-sawgrass'], 2.6, 1.7, grass); crossed(TEX['sc-cabbage-palm'], 5.2, 8.4, palms); crossed(TEX['sc-cypress'], 8, 10.5, cyp);
  // station
  const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['sc-processing-station'], color: 0xb8b0c0 })); st.position.set(340, 0, roadZ(340) - 45); if (LOC.boatOnly) st.visible = false; st.center.set(.5, .05); st.scale.set(19, 12.4, 1); scene.add(st);
  // signs and ramps
  function sign(x, z, text, rot, col = '#0d6b3a') { const tex = canvasTex(512, 160, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#fff'; g.font = '800 50px Inter,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.7), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide })); m.position.set(x, 3.4, z); m.rotation.y = rot; scene.add(m);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2.8), new THREE.MeshLambertMaterial({ color: 0x777777 })); post.position.set(x, 1.4, z); scene.add(post); }
  if (LOC.road) { sign(200, roadZ(200) - 9, 'Rewyld Home Base', Math.PI / 2); sign(1120, roadZ(1120) - 9, 'Shark Valley', Math.PI / 2); sign(3180, roadZ(3180) - 9, 'Fifty Mile Bend', Math.PI / 2); if (LOC.levee) sign(LEV_X + 14, roadZ(LEV_X) + 30, 'Levee road', 0); (LOC.marks || []).forEach(([x, z, n]) => { if (!LOC.boatOnly && onRoad(x, z) === false && distToRoad(x, z) < 400) sign(x, z, n, Math.PI / 2, '#6b4a1e'); }); if (TOWER) { sign(2226 + 22, roadZ(2226) - 14, 'Shark Valley Loop', Math.PI / 2, '#6b4a1e'); sign(TOWER.x - 22, TOWER.z + 20, 'Observation Tower', 0, '#6b4a1e'); } }
  // sky
  const sg = new THREE.BufferGeometry(), sp = []; for (let i = 0; i < 900; i++) { const th = R() * Math.PI * 2, ph = R() * Math.PI * .45; sp.push(Math.cos(th) * Math.cos(ph) * 2000, Math.sin(ph) * 2000 + 40, Math.sin(th) * Math.cos(ph) * 2000); }
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); SKY.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 2.2, sizeAttenuation: false, fog: false })); scene.add(SKY.stars);
  const mt = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(.35, 'rgba(240,240,255,.9)'); gr.addColorStop(.42, 'rgba(160,180,255,.25)'); gr.addColorStop(1, 'rgba(120,140,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  SKY.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, fog: false, depthWrite: false })); SKY.moon.scale.set(170, 170, 1); scene.add(SKY.moon);
}
const SKY = {}, RAMPGLOW = [];
const glowTex = canvasTex(64, 64, (g, w) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
const beamTex = canvasTex(32, 256, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; const hg = g.createLinearGradient(0, 0, w, 0); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(.5, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hg; g.fillRect(0, 0, w, h); });
function glow(color, size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.set(size, size, 1); scene.add(s); return s; }
function label(text) { const t = canvasTex(128, 64, (g, w, h) => { g.fillStyle = 'rgba(19,2,12,.85)'; g.beginPath(); g.roundRect ? g.roundRect(8, 6, w - 16, h - 12, 14) : g.rect(8, 6, w - 16, h - 12); g.fill(); g.fillStyle = '#fff'; g.font = '900 38px Inter,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false, transparent: true })); scene.add(s); return s; }

/* ============ game state ============ */
let G = null;
const input = { l: 0, r: 0, axis: 0, brake: 0, go: 0, gear: 'D' };
function newNight(seed) {
  const R = rng(seed); const noise = []; for (let i = 0; i < 5; i++) noise.push({ fx: .0008 + R() * .003, fz: .0008 + R() * .003, p: R() * 6, a: .1 + R() * .12 });
  const storm = (R(), { t0: (R(), MODE === 'challenge' ? 1200 : 180), dur: NIGHT * (.2 + R() * .08) });
  return { drones: 0, seed, R, noise, storm, t: 0, systems: [], alerts: [], score: 0, caught: 0, looseCaught: 0, lost: 0, reloc: 2, relocs: [], loose: null, nextLoose: 22, wild: [], nextWild: 12, cars: [], nextCar: 20, frogs: [], penaltyT: 0, msgT: 0, lastAlertT: -10, firstForced: false };
}
function nightNoise(x, z) { let n = 1; for (const q of G.noise) n += q.a * Math.sin(x * q.fx + q.p) * Math.cos(z * q.fz - q.p); return n; }
const trueA = (x, z) => (.08 + riskAt(x, z)) * nightNoise(x, z);

/* ============ vehicles ============ */
const truck = { kind: 'truck', x: 0, z: 0, h: Math.PI / 2, v: 0, steer: 0 };
const boat = { kind: 'boat', x: 0, z: 0, h: 0, v: 0, steer: 0 };
let veh = truck;
let truckSprite, tGlows, boatObj;
const TV = { 'rear': [[.09, .38, 0xff2a2a, .75], [.9, .38, 0xff2a2a, .75]], 'rear-turn-left': [[.23, .5, 0xff2a2a, .75], [.9, .43, 0xff2a2a, .75]], 'rear-turn-right': [[.14, .39, 0xff2a2a, .75], [.78, .42, 0xff2a2a, .75]],
  'front': [[.15, .51, 0xfff4d8, 1.6], [.85, .51, 0xfff4d8, 1.6]], 'front-three-quarter': [[.03, .39, 0xfff4d8, 1.4], [.39, .39, 0xfff4d8, 1.4]], 'rear-three-quarter': [[.04, .38, 0xff2a2a, .7], [.46, .36, 0xff2a2a, .7]],
  'side-driver': [[.08, .39, 0xfff4d8, 1], [.98, .38, 0xff2a2a, .6]], 'side-passenger': [[.94, .39, 0xfff4d8, 1], [.03, .38, 0xff2a2a, .6]] };
const TV_LEGACY = { 'rear': [[.16, .56, 0xff2a2a, .75], [.84, .56, 0xff2a2a, .75]], 'rear-turn-left': [[.22, .56, 0xff2a2a, .75], [.86, .52, 0xff2a2a, .75]], 'rear-turn-right': [[.14, .52, 0xff2a2a, .75], [.78, .56, 0xff2a2a, .75]], 'front': [[.2, .52, 0xfff4d8, 1.6], [.8, .52, 0xfff4d8, 1.6]], 'front-three-quarter': [[.07, .58, 0xfff4d8, 1.4], [.48, .58, 0xfff4d8, 1.4]], 'rear-three-quarter': [[.05, .58, 0xff2a2a, .7], [.46, .55, 0xff2a2a, .7]], 'side-driver': [[.1, .55, 0xfff4d8, 1], [.98, .55, 0xff2a2a, .6]], 'side-passenger': [[.9, .55, 0xfff4d8, 1], [.02, .55, 0xff2a2a, .6]] };
const TVBB = [[.07, .46, 0xfff4d8, 1.4], [.51, .46, 0xfff4d8, 1.4]];
const TRUCK_H = 12;
function buildVehicles() {
  truckSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['truck-rear'], color: 0xc8c4d0 })); truckSprite.center.set(.5, .03); scene.add(truckSprite);
  tGlows = [glow(0xff2a2a, 1), glow(0xff2a2a, 1), glow(0xdfe9ff, 2.2)]; tGlows.forEach(g => g.material.opacity = .8);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .45, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.8, 4.2, 1); scene.add(sh); truck.shadow = sh;
  // airboat from JP's images
  boatObj = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['boat-rear'], color: 0xc8c4d0 })); boatObj.center.set(.5, .08); scene.add(boatObj);
  const bsh = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .35, depthWrite: false })); bsh.rotation.x = -Math.PI / 2; bsh.scale.set(1.7, 3.6, 1); scene.add(bsh); boatObj.shadow = bsh;
  boatObj.lamp = glow(0xfff4d8, 1.6); boatObj.tails = [glow(0xff2a2a, .9), glow(0xff2a2a, .9)];
}
function rampPos(i) { const x = RAMPS[i]; return { tx: x, tz: roadZ(x) + 2.5, bx: x, bz: roadZ(x) + 18 }; }
const WHEELF = {}, WHEELSPEC = { 'side-driver': { disks: [[155, 350], [627, 350]], r: 50, n: 6 }, 'side-passenger': { disks: [[138, 350], [613, 350]], r: 50, n: 6 }, rear: { bands: [[15, 55], [322, 365]], y0: 350, y1: 418, n: 4 } };
const WHEELSPEC_LEGACY = { 'side-driver': { disks: [[170, 328], [653, 328]], r: 80, n: 6 }, 'side-passenger': { disks: [[141, 330], [617, 330]], r: 80, n: 6 }, rear: { bands: [[2, 58], [334, 390]], y0: 296, y1: 418, n: 4 } };
function wheelFrames(view) { const ck = view + paintKey('truck') + truckAcc().join(','); if (WHEELF[ck] !== undefined) return WHEELF[ck]; const sp = (GARAGE ? WHEELSPEC : WHEELSPEC_LEGACY)[view], img = vehImg('truck', view); if (!sp || !img || img.complete === false || !img.width) return null; const out = [];
  for (let f = 0; f < sp.n; f++) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    if (sp.disks) sp.disks.forEach(([cx, cy]) => { g.save(); g.beginPath(); g.arc(cx, cy, sp.r, 0, 7); g.clip(); g.clearRect(cx - sp.r, cy - sp.r, sp.r * 2, sp.r * 2); g.translate(cx, cy); g.rotate(f * Math.PI * 2 / 36); g.drawImage(img, -cx, -cy); g.restore(); });
    else sp.bands.forEach(([x0, x1]) => { const h = sp.y1 - sp.y0, sh = Math.round(f * 24 / sp.n); if (!sh) return; const band = document.createElement('canvas'); band.width = x1 - x0; band.height = h; band.getContext('2d').drawImage(img, x0, sp.y0, x1 - x0, h, 0, 0, x1 - x0, h); g.clearRect(x0, sp.y0, x1 - x0, h); g.drawImage(band, 0, 0, x1 - x0, h - sh, x0, sp.y0 + sh, x1 - x0, h - sh); g.drawImage(band, 0, h - sh, x1 - x0, sh, x0, sp.y0, x1 - x0, sh); });
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; out.push(t); }
  return (WHEELF[ck] = out); }
function updateTruckSprite() {
  const fx = Math.sin(truck.h), fz = Math.cos(truck.h), rx = -fz, rz = fx, vx = camera.position.x - truck.x, vz = camera.position.z - truck.z;
  const th = Math.atan2(vx * rx + vz * rz, -(vx * fx + vz * fz)) * 180 / Math.PI, a = Math.abs(th); let view, mir = 1;
  if (a < 22.5) view = truck.steer > .35 && veh === truck ? 'rear-turn-left' : truck.steer < -.35 && veh === truck ? 'rear-turn-right' : 'rear';
  else if (a < 67.5) { view = 'rear-three-quarter'; mir = th > 0 ? 1 : -1; } else if (a < 112.5) view = th > 0 ? 'side-passenger' : 'side-driver'; else if (a < 157.5) { view = 'front-three-quarter'; mir = th > 0 ? -1 : 1; } else view = 'front';
  let tex = vehTex('truck', view); const img = tex.image; { const fr = Math.abs(truck.v) > .4 && wheelFrames(view); if (fr) tex = fr[Math.floor(truck.wph || 0) % fr.length]; } truckSprite.material.map = tex; const TH = TRUCK_H * (has('lift') ? 1.08 : 1), w = TH * img.width / img.height; truckSprite.scale.set(w * mir, TH, 1); truckSprite.position.set(truck.x, 0, truck.z);
  const cr = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), toCam = new THREE.Vector3(vx, 0, vz).normalize(), on = veh === truck;
  (!GARAGE ? TV_LEGACY[view] : view === 'front-three-quarter' && truckAcc().includes('bullbar') ? TVBB : TV[view]).forEach((gl, i) => { const u = mir > 0 ? gl[0] : 1 - gl[0], s = tGlows[i]; s.visible = on || gl[2] !== 0xfff4d8; s.material.color.setHex(gl[2]); const k = gl[3] * 1.5 * (truck.brakeLight && gl[2] === 0xff2a2a ? 1.7 : 1); s.scale.set(k, k, 1); s.position.set(truck.x + cr.x * (u - .5) * w + toCam.x * .8, gl[1] * TRUCK_H, truck.z + cr.z * (u - .5) * w + toCam.z * .8); });
  tGlows[2].visible = on; tGlows[2].position.set(truck.x + toCam.x * .5, TRUCK_H * .95, truck.z + toCam.z * .5);
  truck.shadow.position.set(truck.x, .08, truck.z); truck.shadow.rotation.z = -truck.h;
}
const BOAT_H = 12.3;
function updateBoat(dt) {
  const fx = Math.sin(boat.h), fz = Math.cos(boat.h), rx = -fz, rz = fx, vx = camera.position.x - boat.x, vz = camera.position.z - boat.z;
  const th = Math.atan2(vx * rx + vz * rz, -(vx * fx + vz * fz)) * 180 / Math.PI, a = Math.abs(th), on = veh === boat; let view, mir = 1;
  if (a < 22.5) view = on && boat.steer > .35 ? 'rear-turn-left' : on && boat.steer < -.35 ? 'rear-turn-right' : (on && Math.abs(boat.v) > 8 ? 'rear-spray' : 'rear');
  else if (a < 67.5) { view = 'rear-three-quarter-left'; mir = th < 0 ? 1 : -1; } else if (a < 112.5) view = th > 0 ? 'side-right' : 'side-left'; else if (a < 157.5) { view = 'front-three-quarter-left'; mir = th < 0 ? 1 : -1; } else view = 'front';
  const tex0 = vehTex('boat', view), img = tex0.image, tex = (Math.abs(boat.v) > .6 || (veh === boat && input.go)) ? fanFrame(view, tex0) : tex0; boatObj.material.map = tex; const w = BOAT_H * img.width / img.height, bob = Math.sin(performance.now() * .003) * .05;
  boatObj.scale.set(w * mir, BOAT_H, 1); boatObj.position.set(boat.x, .1 + bob, boat.z); boatObj.shadow.position.set(boat.x, .14, boat.z); boatObj.shadow.rotation.z = -boat.h;
  const cr = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), toCam = new THREE.Vector3(vx, 0, vz).normalize(), rear = view.startsWith('rear');
  boatObj.lamp.visible = on && !rear; boatObj.lamp.position.set(boat.x + fx * 2.8, 1.1, boat.z + fz * 2.8);
  boatObj.tails.forEach((g, i) => { g.visible = rear && a < 30; g.position.set(boat.x + cr.x * (i ? .28 : -.28) * w + toCam.x * .8, BOAT_H * .2, boat.z + cr.z * (i ? .28 : -.28) * w + toCam.z * .8); });
}

/* ============ systems ============ */
let BATTEX = null;
function batTex() { if (BATTEX) return BATTEX; const m = TEX['mascot'].image; BATTEX = canvasTex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(160,255,190,.5)'); gr.addColorStop(.7, 'rgba(61,220,132,.45)'); gr.addColorStop(1, 'rgba(61,220,132,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); try { x.drawImage(m, 34, 34, 188, 188); x.globalCompositeOperation = 'color'; x.fillStyle = '#3ddc84'; x.fillRect(0, 0, 256, 256); x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 34, 34, 188, 188); } catch (e) { } g.globalAlpha = .95; g.drawImage(c, 0, 0); }); return BATTEX; }
function makeSystem(x, z, n) {
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['system'], color: 0xb0aab8 })); spr.center.set(.5, 0); spr.scale.set(1.25, 2.3, 1); spr.position.set(x, 0, z); scene.add(spr);
  const led = glow(0x3a7bff, 1.1), beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: beamTex, color: 0x3ddc84, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); beam.center.set(.5, 0); beam.scale.set(6, 80, 1); beam.visible = false; scene.add(beam);
  const pyS = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['py-full'], color: 0xc8c0b8 })); pyS.center.set(.5, 0); pyS.scale.set(1.5 * 1360 / 838, 1.5, 1); pyS.position.set(x + 1.6, .02, z + 1.2); pyS.visible = false; scene.add(pyS);
  const tufts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + Math.random(), r = 1.3 + Math.random() * 3.2, t = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['sc-sawgrass'], color: 0x9aa48a })); t.center.set(.5, 0); const k = .8 + Math.random() * .9; t.scale.set(2.4 * k, 1.6 * k, 1); t.position.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r); scene.add(t); tufts.push(t); }
  const bat = new THREE.Sprite(new THREE.SpriteMaterial({ map: batTex(), transparent: true, depthWrite: false, fog: false, toneMapped: false })); bat.scale.set(150, 150, 1); bat.position.set(x, 125, z); bat.visible = false; scene.add(bat);
  return { pyS, bat, tufts, n, x, z, spr, led, beam, lab: label(String(n)), online: true, flooded: false, caps: 0, lostN: 0, alerts: 0, everFlooded: false, near: 0, low: cell(x, z) < 100 || nearWater(x, z, 70) };
}
function computeSpacing() { for (const a of G.systems) { a.near = 0; for (const b of G.systems) if (a !== b && Math.hypot(a.x - b.x, a.z - b.z) < 200) a.near++; } }
function sysRate(sy, t) { if (!sy.online) return 0; const st = G.storm; let sf = 1; if (st) { if (t > st.t0 - NIGHT * .1 && t < st.t0) sf = 1.35; if (t >= st.t0 && t < st.t0 + st.dur) sf = sy.low ? 0 : .8; }
  const ph = t / NIGHT, pace = ph < .3 ? .9 : ph < .75 ? 1.35 : .9; return .0036 * trueA(sy.x, sy.z) / (1 + .6 * sy.near) * pace * sf; }
const MEGA_PTS = 500;
function newAlert(sy) { if (G.alerts.length >= 3 || !sy.online) return; { const a = { sy, rem: ALERT_T, len: pyLen(G.R), pre: (G.R(), .05) }; if (!G.megaAt) { const k = MODE === 'challenge' ? 3 : 1; G.megaAt = []; for (let i = 0; i < k; i++) G.megaAt.push(NIGHT * (k === 1 ? .2 + G.R() * .3 : .1 + i * .28 + G.R() * .16)); G.megaI = 0; } if ((G.forceTrophy || G.megaI < G.megaAt.length && G.t >= G.megaAt[G.megaI]) && !G.alerts.some(q => q.trophy)) { if (G.forceTrophy) G.forceTrophy = false; else G.megaI++; a.trophy = true; a.len = +(17 + G.R() * 2).toFixed(1); } G.alerts.push(a); } sy.alerts++; G.lastAlertT = G.t; }


/* ============ garage: upgrades, black cubes, paint ============ */
const GARAGE = window.MPR_GARAGE !== false;
const UPGRADES = [['engine', 'Big Block Engine', '⚙️', '20% faster acceleration'], ['nitro', 'Nitro Booster', '🔥', 'Turbo lasts longer and hits harder'], ['tires', 'Mud-Terrain Tires', '🛞', 'No slowdown on wet ground'], ['lift', 'Lift Kit', '⬆️', 'Full speed off-road, taller truck'], ['lights', 'LED Light Bar', '💡', 'See much farther at night'], ['snorkel', 'Snorkel', '🤿', 'Truck crosses the canal and shallow water'], ['prop', 'Big Prop', '🌀', 'Airboat accelerates 25% faster'], ['steer', 'Sport Steering', '🎯', 'Sharper turns'], ['bullbar', 'Bull Bar', '🐂', 'Hit a gator, bear or panther and keep half your speed'], ['rack', 'Bed Rack & Toolbox', '🧰', 'Carry 1 extra system replacement']];
let GAR = { color: { truck: null, boat: null }, accent: { truck: null, boat: null }, start: 'engine' }; try { const g = JSON.parse(localStorage.getItem('mpr-garage') || 'null'); if (g) { GAR = Object.assign(GAR, g); GAR.color = Object.assign({ truck: null, boat: null }, g.color || {}); GAR.accent = Object.assign({ truck: null, boat: null }, g.accent || {}); } } catch (e) { }
if (window.MPR_GARAGE === false) { GAR.color = { truck: null, boat: null }; GAR.accent = { truck: null, boat: null }; }
function saveGar() { try { localStorage.setItem('mpr-garage', JSON.stringify(GAR)); } catch (e) { } }
const UPV = { truck: ['lights', 'snorkel', 'bullbar', 'rack', 'tires', 'lift', 'engine', 'nitro'], boat: ['prop', 'steer', 'engine', 'nitro', 'lights'] };
const has = k => !!(G && G.up && G.up.has(k));
const LOGOC = { 'truck-rear': [194.5, 207.5, 46], 'truck-rear-turn-left': [200.5, 217.5, 46], 'truck-rear-turn-right': [232.5, 218, 46], 'truck-rear-three-quarter': [132.5, 211, 40], 'boat-rear': [182, 155.5, 44], 'boat-rear-turn-left': [256.5, 147.5, 42], 'boat-rear-turn-right': [162.5, 144, 42], 'boat-rear-spray': [205, 155.5, 44], 'boat-rear-three-quarter-left': [125.5, 153, 36] };
const LOGOR = {"truck-side-driver": [300, 201, 222, 58], "truck-side-passenger": [268, 205, 222, 58], "boat-side-left": [252, 350, 138, 37], "boat-side-right": [247, 350, 147, 39], "boat-side-left-plain": [249, 350, 147, 39]};
const RECOL = {};
function recolorCanvas(img, key, c, ac) { const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const id = g.getImageData(0, 0, cv.width, cv.height), d = id.data, lg = LOGOC[key], lr = LOGOR[key];
  for (let i = 0, n = 0; i < d.length; i += 4, n++) { if (d[i + 3] < 8) continue; const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dl = mx - mn; if (mx < .15 || dl / mx < .4) continue; let h = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4; h *= 60; if (h < 0) h += 360;
    let t = null, base = 0; if (c && h >= 6 && h <= 50 && mx >= .2) { t = c; base = 25; } else if (ac && h >= 195 && h <= 260) { t = ac; base = 228; } if (!t) continue;
    const x = n % cv.width, y = n / cv.width | 0; if (lg && (x - lg[0]) ** 2 + (y - lg[1]) ** 2 < lg[2] * lg[2]) continue; 
    const S = Math.min(1, dl / mx * t.s), V = Math.min(1, mx * t.l), H = ((t.h + (h - base)) % 360 + 360) % 360, C = V * S, X = C * (1 - Math.abs((H / 60) % 2 - 1)), m = V - C; let rr, g2, bb; [rr, g2, bb] = H < 60 ? [C, X, 0] : H < 120 ? [X, C, 0] : H < 180 ? [0, C, X] : H < 240 ? [0, X, C] : H < 300 ? [X, 0, C] : [C, 0, X]; d[i] = (rr + m) * 255; d[i + 1] = (g2 + m) * 255; d[i + 2] = (bb + m) * 255; }
  g.putImageData(id, 0, 0); drawSideLogo(g, key); return cv; }
const SIDELOGO_T = { 'side-driver': ['logo-white', 306, 207, 210, 46.5], 'side-passenger': ['logo-white', 274, 211, 210, 46.5] };
const SIDELOGO = { 'boat-side-left': ['logo-new', 252, 350, 138, 36.8], 'boat-side-right': ['logo-new', 246.7, 349.7, 147.6, 39.3], 'boat-side-left-plain': ['logo-new', 248.7, 349.7, 147.6, 39.3] };
function drawSideLogo(g, key) { const L = SIDELOGO[key], t = L && TEX[L[0]]; if (t && t.image && t.image.width) g.drawImage(t.image, L[1], L[2], L[3], L[4]); }
const paintKey = kind => JSON.stringify([GAR.color[kind], GAR.accent[kind]]);
const STK = { 'rear': 'stk-rear', 'rear-turn-left': 'stk-rear-turn-left', 'rear-turn-right': 'stk-rear-turn-right', 'rear-three-quarter': 'stk-rear-three-quarter', 'side-driver': 'stk-side-driver', 'side-passenger': 'stk-side-passenger', 'front': 'stk-front' };
LOGOC['stk-side-driver'] = [297, 283, 46]; LOGOC['stk-side-passenger'] = [477, 283, 46]; LOGOC['stk-front-three-quarter-bb'] = [428, 255, 40]; LOGOC['stk-rear-three-quarter'] = [435, 235, 40];
function truckAcc() { const inGame = G && G.up && ['race', 'capture', 'liftoff', 'paused', 'report'].includes(state); return [...(inGame ? G.up : new Set([GAR.start]))].filter(k => ['lights', 'snorkel', 'bullbar', 'rack', 'lift', 'tires'].includes(k)).sort(); }
function stkName(view, acc) { return view === 'front-three-quarter' ? (acc.includes('bullbar') ? 'stk-front-three-quarter-bb' : 'stk-front-three-quarter') : STK[view]; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const ACC = {
  lights: { 'stk-side-driver': [300, 113, 195], 'stk-side-passenger': [270, 119, 200], 'stk-rear': [85, 71, 210], 'stk-rear-turn-left': [95, 38, 215], 'stk-rear-turn-right': [110, 86, 175], 'stk-rear-three-quarter': [165, 91, 175], 'stk-front': [110, 54, 190], 'stk-front-three-quarter': [170, 112, 270], 'stk-front-three-quarter-bb': [215, 83, 190] },
  snorkel: { 'stk-side-driver': [[226, 268], [238, 205], [262, 146], [276, 128]], 'stk-side-passenger': [[560, 262], [548, 202], [515, 146], [498, 132]], 'stk-front': [[338, 195], [342, 150], [336, 88]], 'stk-front-three-quarter': [[452, 250], [466, 196], [468, 128]], 'stk-front-three-quarter-bb': [[400, 205], [392, 160], [378, 104]] },
  rack: { 'stk-side-driver': [522, 745, 205, 158], 'stk-side-passenger': [25, 250, 210, 163], 'stk-rear': [58, 322, 176, 122], 'stk-rear-turn-left': [110, 370, 150, 98], 'stk-rear-turn-right': [95, 330, 190, 140], 'stk-rear-three-quarter': [30, 300, 205, 150] } };
const TAILLOGO = { 'stk-rear': [190, 255, 36], 'stk-rear-turn-left': [239, 234, 34], 'stk-rear-turn-right': [190, 261, 32], 'stk-rear-three-quarter': [128, 263, 30] };
const DRIVER = { 'stk-rear': [124, 134, 13, 166, .93], 'stk-rear-turn-left': [168, 106, 13, 134, .93], 'stk-rear-turn-right': [170, 150, 11, 176, .93], 'stk-rear-three-quarter': [196, 150, 12, 186, .93],
  'truck-rear': [142, 88, 11, 110, .93], 'truck-rear-turn-left': [178, 88, 11, 110, .93], 'truck-rear-turn-right': [152, 92, 11, 112, .93], 'truck-rear-three-quarter': [246, 98, 11, 126, .93],
  'boat-rear': [182, 84, 16, 112, .95], 'boat-rear-spray': [205, 84, 16, 112, .95], 'boat-rear-turn-left': [182, 98, 15, 150, .95], 'boat-rear-turn-right': [258, 94, 15, 148, .95], 'boat-rear-three-quarter-left': [350, 92, 14, 178, .95] };
function addDriver(t, n) { const d = DRIVER[n], im = t.image; if (!d || !im || !im.width) return; const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const [x, y, r, yb, a] = d;
  g.save(); g.beginPath(); g.rect(0, 0, cv.width, yb); g.clip(); { const gl = g.createRadialGradient(x, y + r, r * .5, x, y + r, r * 3.4); gl.addColorStop(0, 'rgba(150,185,235,.5)'); gl.addColorStop(1, 'rgba(150,185,235,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = gl; g.fillRect(x - r * 3.4, y - r * 2.4, r * 6.8, r * 6.8); g.globalCompositeOperation = 'source-over'; } g.globalAlpha = a; g.fillStyle = '#07080b'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillRect(x - r * .38, y + r * .7, r * .76, r * .7); g.beginPath(); g.ellipse(x, y + r * 2.75, r * 2.05, r * 1.6, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(x, y - r * .55, r * 1.12, r * .62, 0, Math.PI, 0); g.fill(); g.fillRect(x - r * 1.5, y - r * .62, r * 3, r * .2); g.globalAlpha = .6; g.strokeStyle = '#aebcd6'; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.beginPath(); g.ellipse(x, y + r * 2.75, r * 2.05, r * 1.6, 0, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.restore(); t.image = cv; t.needsUpdate = true; }
function drawAcc(g, key, acc, ac) { const blue = ac ? `hsl(${ac.h},${Math.round(ac.s * 85)}%,${Math.round(Math.min(.9, ac.l * .5) * 100)}%)` : '#1f4fc4';
  if (acc.includes('rack') && ACC.rack[key]) { const [x0, x1, yb, yt] = ACC.rack[key]; g.fillStyle = '#16171b'; g.strokeStyle = '#0c0d10'; g.lineWidth = 2; if (key !== 'stk-rear') { rrect(g, x0 + (x1 - x0) * .18, yb - 26, (x1 - x0) * .55, 26, 4); g.fill(); g.fillStyle = '#2a2c33'; g.fillRect(x0 + (x1 - x0) * .2, yb - 22, (x1 - x0) * .51, 3); }
    g.strokeStyle = '#111215'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + 8, yb); g.lineTo(x0 + 8, yt); g.lineTo(x1 - 8, yt); g.lineTo(x1 - 8, yb); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(x0 + 8, (yb + yt) / 2); g.lineTo(x1 - 8, (yb + yt) / 2); g.stroke(); g.strokeStyle = 'rgba(190,200,215,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0 + 6, yb); g.lineTo(x0 + 6, yt - 2); g.lineTo(x1 - 6, yt - 2); g.lineTo(x1 - 6, yb); g.moveTo(x0 + 8, (yb + yt) / 2 - 2); g.lineTo(x1 - 8, (yb + yt) / 2 - 2); g.stroke();
    g.fillStyle = blue; [x0 + 8, x1 - 8].forEach(x => { rrect(g, x - 7, yt - 7, 14, 14, 3); g.fill(); }); }
  if (acc.includes('snorkel') && ACC.snorkel[key]) { const p = ACC.snorkel[key]; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0d0e11'; g.lineWidth = 11; g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.stroke(); g.strokeStyle = 'rgba(200,210,225,.4)'; g.lineWidth = 2; g.stroke(); const e = p[p.length - 1]; g.fillStyle = '#0d0e11'; rrect(g, e[0] - 11, e[1] - 12, 22, 16, 4); g.fill(); g.fillStyle = '#2a2c33'; g.fillRect(e[0] - 8, e[1] - 9, 16, 3); g.fillRect(e[0] - 8, e[1] - 4, 16, 3); }
  if (acc.includes('lights') && ACC.lights[key]) { const [x, y, w] = ACC.lights[key]; g.fillStyle = '#0d0e11'; g.fillRect(x + w * .12, y + 10, 5, 8); g.fillRect(x + w * .85, y + 10, 5, 8); rrect(g, x, y, w, 12, 4); g.fill(); const n = Math.max(6, Math.round(w / 22)); for (let i = 0; i < n; i++) { const lx = x + 6 + i * (w - 12) / n; g.fillStyle = '#e9f6ff'; g.shadowColor = '#bfe6ff'; g.shadowBlur = 8; g.fillRect(lx + 1, y + 3, (w - 12) / n - 3, 6); } g.shadowBlur = 0;
    [[x - 8, y - 2], [x + w + 8, y - 2]].forEach(([cx, cy]) => { g.fillStyle = '#0d0e11'; g.beginPath(); g.arc(cx, cy + 6, 9, 0, 7); g.fill(); g.fillStyle = '#f4fbff'; g.shadowColor = '#cfeaff'; g.shadowBlur = 10; g.beginPath(); g.arc(cx, cy + 6, 6, 0, 7); g.fill(); g.shadowBlur = 0; }); }
  const TL = TAILLOGO[key]; if (TL) { const t = TEX['mascot'], im = t && t.image; if (im && im.width) { const [cx, cy, r] = TL; g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = '#fff'; g.fill(); g.clip(); g.drawImage(im, cx - r, cy - r, r * 2, r * 2); g.restore(); g.strokeStyle = '#1b3a8f'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); } } }
const paintKeyX = 0;
const paintKey2 = kind => JSON.stringify([GAR.color[kind], GAR.accent[kind]]);
function vehImg(kind, view) { if (kind === 'truck' && !GARAGE) { const L = SIDELOGO_T[view], o = TEX['truck-' + view], im = o && o.image; if (!L || !im || !im.width) return im; const k = 'L' + view; if (!RECOL[k]) { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const t2 = TEX[L[0]]; if (t2 && t2.image && t2.image.width) g.drawImage(t2.image, L[1], L[2], L[3], L[4]); const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; RECOL[k] = { cv, t }; } RECOL.last = k; return RECOL[k].cv; }
  if (kind === 'truck') { const acc = truckAcc(), nm = stkName(view, acc), base = TEX[nm]; if (!base || !base.image || !base.image.width) { const o = TEX['truck-' + view]; return o && o.image; } const k = 'T' + nm + paintKey2('truck') + acc.join(','); if (!RECOL[k]) { const c = GAR.color.truck, ac = GAR.accent.truck; let cv; if (c || ac) cv = recolorCanvas(base.image, nm, c, ac); else { cv = document.createElement('canvas'); cv.width = base.image.width; cv.height = base.image.height; cv.getContext('2d').drawImage(base.image, 0, 0); } drawAcc(cv.getContext('2d'), nm, acc, ac); const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; RECOL[k] = { cv, t, k }; } RECOL.last = k; return RECOL[k].cv; }
  const base = TEX[kind + '-' + view], c = GAR.color[kind], ac = GAR.accent[kind]; if (!base) return null; const img = base.image; if ((!c && !ac && !SIDELOGO[kind + '-' + view]) || !img || !img.width) return img; const k = kind + view + paintKey(kind); if (!RECOL[k]) { const cv = recolorCanvas(img, kind + '-' + view, c, ac), t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; RECOL[k] = { cv, t }; } return RECOL[k].cv; }
// Spinning airboat propeller: a few pre-drawn frames per view with the blades blurred at different angles; rudders and logo are redrawn on top.
const FANV = { 'rear': { c: [182, 155], r: [138, 132], rud: [[122, 50, 142, 50, 142, 330, 122, 330], [222, 50, 242, 50, 242, 330, 222, 330]], logo: [182, 155, 38, 38] },
  'rear-spray': { c: [205, 155], r: [112, 108], rud: [[153, 52, 172, 52, 172, 322, 153, 322], [250, 52, 270, 52, 270, 322, 250, 322]], logo: [205, 155, 38, 38] },
  'rear-turn-left': { c: [257, 152], r: [96, 132], rud: [[234, 48, 248, 50, 212, 292, 196, 290], [316, 60, 330, 64, 298, 306, 282, 304]], logo: [257, 151, 35, 39] },
  'rear-turn-right': { c: [164, 152], r: [96, 130], rud: [[104, 58, 119, 58, 106, 292, 90, 292], [194, 50, 208, 50, 237, 300, 222, 300]], logo: [164, 153, 35, 39] },
  'rear-three-quarter-left': { c: [126, 160], r: [58, 125], rud: [[70, 52, 98, 52, 98, 302, 70, 302], [146, 52, 168, 52, 168, 302, 146, 302]], logo: [126, 160, 25, 38] } };
const FANC = new Map(), FAN_N = 8;
function fanFrame(view, tex) { const S = FANV[view], im = tex && tex.image; if (!S || !im || !im.width) return tex; let fr = FANC.get(tex.uuid);
  if (!fr) { fr = []; for (let k = 0; k < FAN_N; k++) { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
      g.save(); g.beginPath(); g.ellipse(S.c[0], S.c[1], S.r[0], S.r[1], 0, 0, 7); g.clip(); g.translate(S.c[0], S.c[1]); g.scale(1, S.r[1] / S.r[0]); const R = S.r[0];
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(34,37,45,.9)'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      for (let q = 1; q <= 4; q++) { g.strokeStyle = 'rgba(120,145,200,.22)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, R * q / 4.2, 0, 7); g.stroke(); }
      const a0 = k / FAN_N * Math.PI / 2; for (let b = 0; b < 4; b++) { const a = a0 + b * Math.PI / 2; for (let s = 0; s < 6; s++) { g.fillStyle = 'rgba(3,3,6,' + (.14 + s * .13) + ')'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * .96, a - .62 + s * .1, a + .16); g.closePath(); g.fill(); } g.fillStyle = 'rgba(225,232,250,.3)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * .96, a + .16, a + .24); g.closePath(); g.fill(); }
      g.restore();
      for (const p of S.rud) { g.save(); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.clip(); g.drawImage(im, 0, 0); g.restore(); }
      g.save(); g.beginPath(); g.ellipse(S.logo[0], S.logo[1], S.logo[2], S.logo[3], 0, 0, 7); g.clip(); g.drawImage(im, 0, 0); g.restore();
      const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; fr.push(t); } FANC.set(tex.uuid, fr); }
  return fr[Math.floor(performance.now() / 30) % FAN_N]; }
function vehTex(kind, view) { if (kind === 'truck') { if (!GARAGE && !SIDELOGO_T[view]) return TEX['truck-' + view]; const cv = vehImg('truck', view); if (cv && cv.getContext) return RECOL[RECOL.last].t; return TEX['truck-' + view]; } const base = TEX[kind + '-' + view]; if ((!GAR.color[kind] && !GAR.accent[kind] && !SIDELOGO[kind + '-' + view]) || !base || !base.image || !base.image.width) return base; vehImg(kind, view); return RECOL[kind + view + paintKey(kind)].t; }
let PAINTT = 'color'; const curPaint = () => GAR[PAINTT];
const SWATCH = [['Rewyld orange', null, '#e8741e'], ['Gator green', { h: 120, s: .85, l: .8 }, '#2f8a3a'], ['Gator blue', { h: 222, s: .95, l: .85 }, '#1f4fc4'], ['Blood red', { h: 358, s: .95, l: .85 }, '#c41f1f'], ['Midnight black', { h: 220, s: .15, l: .28 }, '#2a2c33'], ['Bone white', { h: 40, s: .08, l: 1.25 }, '#e6e2da'], ['Sawgrass tan', { h: 38, s: .45, l: .85 }, '#b79a5e'], ['Glades purple', { h: 280, s: .7, l: .8 }, '#7d3cc4']];
const HUNTERS = [['hopper', 'Agent Hopper', 'Rewyld Ringleader. Small Paws, Big Gambit.'], ['rose', 'Rosie', 'Herpetologist. Loves Long Walks in the Swamp.'], ['keisha', 'Keisha', 'Veterinarian by Day. Swamp Girl by Night.'], ['jackie', 'Jackie', 'SoFla Born & Bred. Prom Queen of the Glades.'], ['maria', 'Maria', 'Hairdresser by Day. Python Heartbreaker by Night.'], ['jeanpaul', 'Jean Paul', 'CEO by Day. Python Hunter by Night.'], ['rashad', 'Rashad', 'MMA Legend. Python Hunting Champion.'], ['chase', 'Chase', 'Surfer by Day. Conservationist for Life.'], ['jose', 'Jose', 'UF Grad Student by Day. Everglades Conservationist by Night.'], ['chris', 'Professor Chris', 'Ecologist. Robotics Engineer.'], ['lily', 'Lily', 'School Girl by Day. Python Huntress by Night (But Not Past Bedtime).'], ['bob', 'Professor Bob', 'Ecologist. Godfather of the Everglades.']];
let GTAB = 'truck', GSTEP = 0, GMODE = 'practice', HSEL = Math.max(0, HUNTERS.findIndex(h => h[0] === GAR.hunter));
function buildHunters() { const box = $('garCar'); if (box.childElementCount) return; HUNTERS.forEach(([k, n]) => { const im = document.createElement('img'); im.src = 'img/hunter-' + k + '.webp?v=19'; im.alt = n; im.draggable = false; box.appendChild(im); }); }
function layoutHunters() { const box = $('garCar'), N = HUNTERS.length, R = Math.min(box.clientWidth * .34, 220), IH = Math.min(box.clientHeight, box.clientWidth * 1.2); [...box.children].forEach((im, i) => { im.style.height = IH + 'px'; im.style.bottom = Math.max(0, (box.clientHeight - IH) / 2) + 'px'; let d = ((i - HSEL) % N + N) % N; if (d > N / 2) d -= N; const a = d * 2 * Math.PI / N, x = Math.sin(a) * R, z = Math.cos(a), sc = .45 + .55 * (z + 1) / 2; im.style.transform = `translate(-50%,0) translateX(${x}px) scale(${sc})`; im.style.zIndex = Math.round(z * 10) + 20; im.style.opacity = z < -.2 ? .25 : .45 + .55 * (z + 1) / 2; im.style.filter = d === 0 ? 'none' : 'brightness(.55)'; });
  const h = HUNTERS[(HSEL % N + N) % N]; $('garHName').textContent = h[1]; $('garHDesc').textContent = h[2]; GAR.hunter = h[0]; saveGar(); }
const GRING = { truck: [['front', 0], ['front-three-quarter', 0], ['side-driver', 0], ['rear-three-quarter', 1], ['rear', 0], ['rear-three-quarter', 0], ['side-passenger', 0], ['front-three-quarter', 1]], boat: [['front', 0], ['front-three-quarter-left', 0], ['side-left', 0], ['rear-three-quarter-left', 1], ['rear', 0], ['rear-three-quarter-left', 0], ['side-right', 0], ['front-three-quarter-left', 1]] }; let GVIEW = 2;
function drawGaragePreview() { const cv = $('garPrev'), g = cv.getContext('2d'), w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2); cv.width = w * dpr; cv.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const [vw, mir] = GRING[GTAB][(GVIEW % 8 + 8) % 8], img = vehImg(GTAB, vw); if (img && img.width) { const k = Math.min(w / img.width, h / img.height) * .92, dw = img.width * k, dh = img.height * k; g.save(); g.translate(w / 2, h / 2); if (mir) g.scale(-1, 1); g.drawImage(img, -dw / 2, -dh / 2, dw, dh); g.restore(); } }
function drawWheel() { const cv = $('garWheel'), g = cv.getContext('2d'), S = cv.width = cv.height = 220, R = S / 2; for (let a = 0; a < 360; a += 1) { const gr = g.createRadialGradient(R, R, 0, R, R, R); gr.addColorStop(0, '#fff'); gr.addColorStop(1, `hsl(${a},100%,50%)`); g.fillStyle = gr; g.beginPath(); g.moveTo(R, R); g.arc(R, R, R, (a - 1) * Math.PI / 180, (a + 1) * Math.PI / 180); g.fill(); }
  const c = curPaint()[GTAB]; if (c) { const ang = c.h * Math.PI / 180, rr = Math.min(1, c.s) * R; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(R + Math.cos(ang) * rr, R + Math.sin(ang) * rr, 9, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); } }
function renderGarage() { if (!GARAGE) GSTEP = 0; const steps = [[GARAGE ? 'Step 1 of 3' : '', 'Pick Your Python Hunter'], ['Step 2 of 3', 'Build Your Truck'], ['Step 3 of 3', 'Build Your Airboat']]; $('garStep').textContent = steps[GSTEP][0]; $('garTitle').textContent = steps[GSTEP][1]; GTAB = GSTEP === 2 ? 'boat' : 'truck';
  const hm = GSTEP === 0; $('garHunt').classList.toggle('hidden', !hm); $('garVeh').classList.toggle('hidden', hm); $('garGo').textContent = 'Next'; $('garBack').textContent = GSTEP === 0 ? 'Back' : '◀ Back';
  if (hm) { buildHunters(); requestAnimationFrame(layoutHunters); return; }
  document.querySelectorAll('#garPT button').forEach(b => b.classList.toggle('on', b.dataset.t === PAINTT)); const c = curPaint()[GTAB]; $('garLight').value = c ? Math.round(c.l * 100) : 85;
  $('garSw').innerHTML = ''; SWATCH.forEach(([n, col, css], si) => { const b = document.createElement('button'); b.title = si === 0 && PAINTT === 'accent' ? 'Rewyld blue' : n; b.style.background = si === 0 && PAINTT === 'accent' ? '#1f4fc4' : css; b.onclick = () => { curPaint()[GTAB] = col && !(si === 0) ? Object.assign({}, col) : null; saveGar(); renderGarage(); }; $('garSw').appendChild(b); });
  $('garUp').innerHTML = ''; UPGRADES.filter(u => UPV[GTAB].includes(u[0])).forEach(([k, n, ic, d]) => { const b = document.createElement('button'); b.className = 'gup' + (GAR.start === k ? ' on' : ''); b.innerHTML = `<i>${ic}</i><b>${n}</b><small>${d}</small>`; b.onclick = () => { GAR.start = k; saveGar(); renderGarage(); }; $('garUp').appendChild(b); });
  { const u = UPGRADES.find(q => q[0] === GAR.start); $('garSel').textContent = u ? 'Selected: ' + u[2] + ' ' + u[1] : ''; }
  requestAnimationFrame(() => { drawWheel(); drawGaragePreview(); }); }
function openGarage(mode) { GMODE = mode; GSTEP = 0; HSEL = 0; GVIEW = 2; show('garage'); requestAnimationFrame(renderGarage); }
(() => { const wh = $('garWheel'); const pick = e => { const r = wh.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, s = Math.min(1, Math.hypot(x, y)); if (s > 1.05) return; let h = Math.atan2(y, x) * 180 / Math.PI; if (h < 0) h += 360; const old = curPaint()[GTAB]; curPaint()[GTAB] = { h: Math.round(h), s: Math.round(s * 100) / 100, l: old ? old.l : .85 }; saveGar(); drawWheel(); drawGaragePreview(); };
  { const pv = $('garPrev'); let sx = null; pv.addEventListener('pointerdown', e => { sx = e.clientX; pv.setPointerCapture(e.pointerId); }); pv.addEventListener('pointermove', e => { if (sx === null) return; const d = e.clientX - sx; if (Math.abs(d) > 38) { GVIEW += d < 0 ? 1 : -1; sx = e.clientX; drawGaragePreview(); } }); const end = () => { sx = null; }; pv.addEventListener('pointerup', end); pv.addEventListener('pointercancel', end);
    { const hb = $('garHunt'); let hx = null; hb.addEventListener('pointerdown', e => { hx = e.clientX; hb.setPointerCapture(e.pointerId); }); hb.addEventListener('pointermove', e => { if (hx === null) return; const d = e.clientX - hx; if (Math.abs(d) > 40) { HSEL += d < 0 ? 1 : -1; hx = e.clientX; layoutHunters(); } }); hb.addEventListener('pointerup', () => hx = null); hb.addEventListener('pointercancel', () => hx = null); $('garHL').onclick = () => { HSEL--; layoutHunters(); }; $('garHR').onclick = () => { HSEL++; layoutHunters(); }; }
    document.querySelectorAll('#garPT button').forEach(b => b.onclick = () => { PAINTT = b.dataset.t; renderGarage(); });
    $('garL').onclick = () => { GVIEW--; drawGaragePreview(); }; $('garR').onclick = () => { GVIEW++; drawGaragePreview(); }; }
  let down = false; wh.addEventListener('pointerdown', e => { down = true; wh.setPointerCapture(e.pointerId); pick(e); }); wh.addEventListener('pointermove', e => { if (down) pick(e); }); wh.addEventListener('pointerup', () => { down = false; renderGarage(); });
  $('garLight').oninput = e => { const c = curPaint()[GTAB] || (PAINTT === 'accent' ? { h: 228, s: 1, l: .85 } : { h: 25, s: 1, l: .85 }); c.l = e.target.value / 100; curPaint()[GTAB] = c; saveGar(); drawGaragePreview(); };
  const finish = () => { show('garage', false); for (const k in WHEELF) delete WHEELF[k]; if (!GAR.start) GAR.start = 'engine'; saveGar(); pickLocation(GMODE); };
  $('garGo').onclick = () => { if (GARAGE && GSTEP < 2) { GSTEP++; GVIEW = 2; renderGarage(); } else finish(); }; $('garBack').onclick = () => { if (GSTEP > 0) { GSTEP--; GVIEW = 2; renderGarage(); } else show('garage', false); }; })();
// black bunny cubes: same spots for every player
const BCUBES = [];
function buildBlackCubes() { const R = rng(91), spots = []; let tries = 0; while (spots.length < 0 && tries++ < 20000) { let x, z; if (LOC.road) { x = 300 + R() * (W - 600); z = roadZ(x) + (R() < .5 ? -1 : 1) * (35 + R() * 140); if (!truckOK(x, z)) continue; } else { x = 200 + R() * (W - 400); z = 200 + R() * (H - 400); if (!isWater(x, z)) continue; } if (spots.some(p => Math.hypot(p[0] - x, p[1] - z) < 300)) continue; spots.push([x, z]); }
  const tex = canvasTex(256, 256, (g, w) => { g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, w, w); g.strokeStyle = '#3ddc84'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, w - 10); try { g.save(); g.beginPath(); g.arc(w / 2, w / 2, 92, 0, 7); g.fillStyle = '#fff'; g.fill(); g.clip(); g.drawImage(TEX['mascot'].image, w / 2 - 92, w / 2 - 92, 184, 184); g.restore(); } catch (e) { } });
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), geo = new THREE.BoxGeometry(3.6, 3.6, 3.6);
  spots.forEach(([x, z]) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, 3.6, z); const gl = glow(0x3ddc84, 8); gl.position.set(x, 3.6, z); scene.add(m, gl); BCUBES.push({ m, gl, x, z }); }); }
function resetBlackCubes() { BCUBES.forEach(c => { c.taken = false; c.m.visible = c.gl.visible = true; }); }
function updateBlackCubes(dt, now) { const t = now * .001; for (const c of BCUBES) { if (c.taken) continue; c.m.rotation.set(t * .5, t * 1.1, 0); c.m.position.y = 3.6 + Math.sin(t * 2 + c.x) * .4; c.gl.position.y = c.m.position.y;
    if (state === 'race' && Math.hypot(veh.x - c.x, veh.z - c.z) < 7) { c.taken = true; c.m.visible = c.gl.visible = false; const k = G.unlockOrder.find(u => !G.up.has(u)); if (k) { G.up.add(k); if (k === 'rack') { G.reps++; } const u = UPGRADES.find(q => q[0] === k); flashMsg('🔓 Unlocked: ' + u[1] + ' · ' + u[3], 2.4, '#3ddc84'); } else { G.score += 50; flashMsg('+50 points · fully upgraded!', 1.6, '#3ddc84'); } sfx.good(); } } }

/* ============ map art: forest & swamp with probability pockets ============ */
// blend each land cell with its land neighbors so hot and cold areas form big solid clumps, like the live predictor map
// remove one-cell islands and one-cell ponds so the map, the 3D water and the driving rules all agree
function despeckle() { for (let pass = 0; pass < 2; pass++) { const src = RISK.slice(); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; let wn = 0, n = 0, ls = 0, lc = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; n++; const v = src[b * GW + a]; if (v === 0) wn++; else { ls += v; lc++; } } if (src[k] !== 0 && wn >= n - 2) RISK[k] = 0; else if (src[k] === 0 && wn <= 2 && lc) RISK[k] = Math.max(1, Math.round(ls / lc)); } } }
// tree hammocks: one list used by both the map and the 3D world, so every clump you see on the map stands in the field
let HAMMOCKS = [];
function buildHammocks() { const R = rng(4242 + LOC.id * 101); HAMMOCKS = []; for (let c = 0; c < 300; c++) { const x = 60 + R() * (W - 120), z = 60 + R() * (H - 120); if (!grassOK(x, z)) continue; const n = 3 + R() * 7 | 0; for (let j = 0; j < n; j++) { const px = x + (R() - .5) * 46, pz = z + (R() - .5) * 46; if (grassOK(px, pz)) HAMMOCKS.push({ x: px, z: pz, r: R() * 3, k: .75 + R() * .6, palm: R() < .5 }); } } }
function clumpRisk() { const out = new Float32Array(GW * GH), R = 3; for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; if (!RISK[k]) continue; let s = 0, w = 0; for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; const v = RISK[b * GW + a]; if (!v) continue; const wt = Math.exp(-(di * di + dj * dj) / 5); s += v * wt; w += wt; } out[k] = s / w + (((i * 73856093) ^ (j * 19349663)) % 7) * .4; }
  const idx = []; for (let k = 0; k < GW * GH; k++) if (RISK[k]) idx.push(k); idx.sort((a, b) => out[a] - out[b]); idx.forEach((k, r) => { RISK[k] = 40 + Math.round(r / idx.length * 215); }); }
function buildTerrainMap() { const S = 8, w = GW * S, h = GH * S, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const small = (fn) => { const m = document.createElement('canvas'); m.width = GW; m.height = GH; const mg = m.getContext('2d'), id = mg.createImageData(GW, GH); for (let i = 0; i < GW * GH; i++) { const [r, gg, b, a] = fn(RISK[i], i); id.data.set([r, gg, b, a], i * 4); } mg.putImageData(id, 0, 0); return m; };
  // land base
  g.fillStyle = '#34482a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h, r = 6 + rnd() * 22; g.fillStyle = ['rgba(70,92,48,.35)', 'rgba(38,58,32,.4)', 'rgba(96,98,60,.28)', 'rgba(52,76,44,.35)'][i % 4]; g.beginPath(); g.ellipse(x, y, r, r * (.6 + rnd() * .5), rnd() * 3, 0, 7); g.fill(); }
  // sawgrass streaks
  g.strokeStyle = 'rgba(150,150,90,.16)'; g.lineWidth = 1; for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4 + rnd() * 8, y - 1 + rnd() * 2); g.stroke(); }
  // hammocks: dark tree canopy clusters
  for (const t of HAMMOCKS) { { const x = (1 - t.x / W) * w, y = (1 - t.z / H) * h, r = (t.palm ? 3.2 : 4.4) * t.k + 1; g.fillStyle = 'rgba(14,30,16,.55)'; g.beginPath(); g.arc(x + 1.5, y + 2, r, 0, 7); g.fill(); g.fillStyle = rnd() < .5 ? '#2c5a2a' : '#3c6b30'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(140,180,90,.35)'; g.beginPath(); g.arc(x - r * .3, y - r * .3, r * .45, 0, 7); g.fill(); } }
  // water: smooth shoreline from the risk grid
  const wm = small(v => v === 0 ? [255, 255, 255, 255] : [0, 0, 0, 0]); const wl = document.createElement('canvas'); wl.width = w; wl.height = h; const wg = wl.getContext('2d'); wg.imageSmoothingEnabled = false; wg.drawImage(wm, 0, 0, w, h); wg.imageSmoothingEnabled = true; { const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; const tg = tmp.getContext('2d'); tg.filter = 'blur(1.5px)'; tg.drawImage(wl, 0, 0); wg.clearRect(0, 0, w, h); wg.drawImage(tmp, 0, 0); }
  const wd = wg.getImageData(0, 0, w, h), D = wd.data; for (let i = 0; i < D.length; i += 4) { const a = D[i + 3]; if (a > 127) { const n = (Math.sin(i * .0007) + Math.sin(i * .00013)) * 6; D[i] = 24 + n; D[i + 1] = 66 + n; D[i + 2] = 84 + n; D[i + 3] = 255; } else D[i + 3] = 0; } wg.putImageData(wd, 0, 0); g.drawImage(wl, 0, 0);
  g.strokeStyle = 'rgba(160,210,220,.12)'; for (let i = 0; i < 900; i++) { const x = rnd() * w, y = rnd() * h, k = ((y / S | 0) * GW + (x / S | 0)); if (RISK[k] !== 0) continue; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + rnd() * 10, y); g.stroke(); }
  // lily pads / marsh flecks near water
  for (let i = 0; i < 700; i++) { const x = rnd() * w, y = rnd() * h, k = ((y / S | 0) * GW + (x / S | 0)); if (RISK[k] !== 0) continue; g.fillStyle = 'rgba(90,130,70,.55)'; g.beginPath(); g.arc(x, y, 1.5 + rnd() * 2, 0, 7); g.fill(); }
  MAPBASE = document.createElement('canvas'); MAPBASE.width = w; MAPBASE.height = h; MAPBASE.getContext('2d').drawImage(c, 0, 0);
  // probability pockets (top tiers only)
  const land = []; for (let i = 0; i < GW * GH; i++) if (RISK[i] > 0) land.push(RISK[i]); land.sort((a, b) => b - a); const q = f => land[Math.min(land.length - 1, Math.floor(land.length * f))] || 255, t1 = q(.10), t2 = q(.25), t3 = q(.50), t4 = q(.75);
  const idx = []; for (let i = 0; i < GW * GH; i++) if (RISK[i] > 0) idx.push(i); idx.sort((a, b) => RISK[b] - RISK[a] || ((a * 7919) % 101) - ((b * 7919) % 101)); const TIER = new Uint8Array(GW * GH); idx.forEach((ci, r) => { const f = r / idx.length; TIER[ci] = f < .10 ? 1 : f < .30 ? 2 : f < .50 ? 3 : f < .75 ? 4 : 5; });
  const hm = small((v, i) => [[0, 0, 0, 0], [138, 30, 200, 245], [214, 28, 28, 240], [232, 118, 30, 225], [214, 196, 60, 200], [60, 128, 228, 170]][TIER[i]]);
  const hl = document.createElement('canvas'); hl.width = w; hl.height = h; const hg = hl.getContext('2d'); hg.imageSmoothingEnabled = false; hg.filter = 'blur(2px)'; hg.drawImage(hm, 0, 0, w, h); hg.filter = 'none';
  g.globalAlpha = .9; g.drawImage(hl, 0, 0); g.globalAlpha = 1;
  return c; }

/* ============ map screen ============ */
const mapc = $('mapc'), mctx = mapc.getContext('2d');
const MAP = { mode: 'pick', spots: [], timer: 90, sel: null, target: null, toast: '', toastT: 0, anim: null };
function mapGeom() { const w = mapc.clientWidth, h = mapc.clientHeight, ar = W / H, port = h > w; let top0 = 0, bot = 40; if (port) { const mc = document.querySelector('#map .mcard'), r0 = mapc.getBoundingClientRect(); if (mc && r0.height) top0 = Math.max(0, mc.getBoundingClientRect().bottom - r0.top + 8); const L = $('mapLegend'); bot = (L ? L.offsetHeight : 60) + 16; } const hh = h - top0 - bot; let mw = Math.min(w, hh * ar), mh = Math.min(hh, mw / ar * 1.18); const ox = (w - mw) / 2, oy = top0 + (port ? 0 : Math.max(0, (hh - mh) / 2));
  return { w, h, ox, oy, mw, mh, X: x => ox + (1 - x / W) * mw, Y: z => oy + (1 - z / H) * mh, x: px => (1 - (px - ox) / mw) * W, z: py => (1 - (py - oy) / mh) * H }; }
function drawMap() {
  const dpr = Math.min(devicePixelRatio || 1, 2), w = mapc.clientWidth, h = mapc.clientHeight; if (mapc.width !== (w * dpr | 0) || mapc.height !== (h * dpr | 0)) { mapc.width = w * dpr | 0; mapc.height = h * dpr | 0; }
  const g = mctx, M = mapGeom(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingEnabled = !!MAPSRC; { const pr = MAP.mode !== 'pick' || !MAPBASE ? 1 : MAP.pred; if (pr < 1) g.drawImage(MAPBASE, M.ox, M.oy, M.mw, M.mh); if (pr > 0) { const hh = M.mh * pr; g.save(); g.beginPath(); g.rect(M.ox, M.oy, M.mw, hh); g.clip(); g.drawImage(MAPSRC || MAPIMG, M.ox, M.oy, M.mw, M.mh); g.restore(); if (pr < 1) { const y = M.oy + hh, gr = g.createLinearGradient(0, y - 26, 0, y + 4); gr.addColorStop(0, 'rgba(61,220,132,0)'); gr.addColorStop(1, 'rgba(61,220,132,.75)'); g.fillStyle = gr; g.fillRect(M.ox, y - 26, M.mw, 30); g.fillStyle = '#7dffb0'; g.fillRect(M.ox, y - 1.5, M.mw, 3); } } } g.imageSmoothingEnabled = true;
  // road, canal, levee
  if (LOC.levee || LOC.canal) { g.lineCap = 'round'; g.strokeStyle = 'rgba(60,110,170,.95)'; g.lineWidth = Math.max(2, M.mh / H * 14); g.beginPath(); for (let x = 0; x <= W; x += 40) { const y = M.Y(roadZ(x) + 18); x ? g.lineTo(M.X(x), y) : g.moveTo(M.X(x), y); } g.stroke(); }
  TRAILS.forEach(P => { g.strokeStyle = '#c9a66b'; g.lineWidth = 2.5; g.beginPath(); P.forEach(([x, z], i) => i ? g.lineTo(M.X(x), M.Y(z)) : g.moveTo(M.X(x), M.Y(z))); g.stroke(); });
  if (LOC.road) { g.strokeStyle = '#c9a66b'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= W; x += 40) { const y = M.Y(roadZ(x)); x ? g.lineTo(M.X(x), y) : g.moveTo(M.X(x), y); } g.stroke(); }
  if (LOC.levee) { g.setLineDash([6, 4]); g.beginPath(); g.moveTo(M.X(LEV_X), M.Y(roadZ(LEV_X))); g.lineTo(M.X(LEV_X), M.Y(LEV_TOP)); g.stroke(); g.setLineDash([]); }
  g.font = '800 11px Inter'; g.textAlign = 'center';
  const tag = (t, x, y, c = '#fff') => { const tw = g.measureText(t).width + 10; g.fillStyle = 'rgba(10,2,8,.75)'; g.fillRect(x - tw / 2, y - 9, tw, 16); g.fillStyle = c; g.fillText(t, x, y + 3); };
  if (LOC.road) tag(LOC.id === 1 ? 'Dirt road' : LOC.id === 2 ? 'Alligator Alley' : LOC.id === 6 ? 'Tamiami Trail' : LOC.id === 7 ? 'I-75 · Alligator Alley' : LOC.id === 8 ? 'Loxahatchee Road' : 'Loop road', M.X(LOC.id === 6 ? 900 : LOC.id === 8 ? 2900 : 1500), M.Y(roadZ(LOC.id === 6 ? 900 : LOC.id === 8 ? 2900 : 1500)) + 18, '#e8cf9a'); (LOC.marks || []).forEach(([x, z, n]) => tag(n, M.X(x), M.Y(z), '#e8cf9a')); if (TOWER) { tag('Shark Valley Loop', M.X(2600), M.Y((LOC.rz || 700) - 600), '#e8cf9a'); tag('Observation Tower', M.X(TOWER.x), M.Y(TOWER.z) + 16, '#e8cf9a'); } if (LOC.levee) tag('Levee road', M.X(LEV_X), M.Y(1900), '#e8cf9a');
  { const sx = M.X(360), sy = M.Y(roadZ(360) - 45), r = 15; g.fillStyle = '#fff'; g.strokeStyle = '#e8741e'; g.lineWidth = 3; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); g.stroke(); try { g.save(); g.beginPath(); g.arc(sx, sy, r - 1.5, 0, 7); g.clip(); g.drawImage(TEX['mascot'].image, sx - r, sy - r, r * 2, r * 2); g.restore(); } catch (e) { } }
  g.font = '800 11px Inter'; tag('Rewyld Home Base', M.X(360) - 24, M.Y(roadZ(360) - 45) - 26, '#f5a623'); { let wx = 2500, wz = 2700; if (!isWater(wx, wz)) { wx = -1; for (let z = H - 300; z > 300 && wx < 0; z -= 100) for (let x = 600; x < W - 600; x += 100) if (isWater(x, z) && isWater(x + 150, z) && isWater(x - 150, z)) { wx = x; wz = z; break; } } if (wx > 0 && !(LOC.id >= 6)) tag('Open water · airboat only', M.X(wx), M.Y(wz), '#9fc6ff'); } 
  
  { const L = $('mapLegend'); L.style.left = (M.ox + M.mw / 2) + 'px'; L.style.top = (M.oy + M.mh + 5) + 'px';
    const pb = $('bPredict'), ph = 50, below = M.oy + M.mh + 5 + L.offsetHeight + 12; pb.classList.toggle('hidden', MAP.mode !== 'pick' || state === 'deploying');
    if (below + ph + 8 <= mapc.clientHeight) { const pw = Math.min(440, mapc.clientWidth - 32); pb.style.width = pw + 'px'; pb.style.left = (mapc.clientWidth - pw) / 2 + 'px'; pb.style.top = below + 'px'; }
    else { const mc = document.querySelector('#map .mcard').getBoundingClientRect(), pw = Math.max(170, Math.min(mc.width, M.ox - 20)); pb.style.width = pw + 'px'; pb.style.left = Math.max(10, mc.left) + 'px'; pb.style.top = Math.max(mc.bottom + 10, M.oy + M.mh - ph - 6) + 'px'; } }
  { const band = M.ox, side = band >= 150, mc = document.querySelector('#map .mcard'), mb = document.querySelector('#map .mbtns'), lg = $('mapLegend'); document.getElementById('map').classList.toggle('bands', side);
    if (side) { const bw = Math.min(band - 16, 360) + 'px'; mc.style.width = bw; mb.style.width = bw; } else { mc.style.width = mb.style.width = ''; } }
  const list = MAP.mode === 'pick' ? MAP.spots : G.systems;
  list.forEach((p, i) => { const x = M.X(p.x), y = M.Y(p.z), sel = MAP.mode === 'reloc' && MAP.sel === p; g.beginPath(); g.arc(x, y, sel ? 12 : 10, 0, 7); g.fillStyle = sel ? '#3ddc84' : '#13020c'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = sel ? '#fff' : '#f5f5f5'; g.stroke(); g.fillStyle = sel ? '#03210f' : '#fff'; g.font = '900 11px Inter'; g.textBaseline = 'middle'; g.fillText(String(p.n || i + 1), x, y + .5); g.textBaseline = 'alphabetic'; });
  if (MAP.mode === 'reloc' && MAP.sel && MAP.target) { const x = M.X(MAP.target.x), y = M.Y(MAP.target.z); g.strokeStyle = '#3ddc84'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(M.X(MAP.sel.x), M.Y(MAP.sel.z)); g.lineTo(x, y); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(x, y, 10, 0, 7); g.lineWidth = 3; g.stroke(); }
  if (MAP.mode === 'reloc') drawVeh(g, M.X(veh.x), M.Y(veh.z), veh.h, 1.2);
  if (MAP.anim) MAP.anim.forEach(d => { if (d.k <= 0 || d.k >= 1) return; const x = lerp(M.X(360), M.X(d.x), d.k), y = lerp(M.Y(roadZ(360) - 45), M.Y(d.z), d.k); g.fillStyle = '#f5a623'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.strokeStyle = '#1f4fb4'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke(); });
  if (MAP.toastT > 0) { g.font = '800 13px Inter'; tag(MAP.toast, w / 2, 22, '#ffb4a8'); }
  g.textAlign = 'start';
}
function drawVeh(g, x, y, h, s) { g.save(); g.translate(x, y); g.rotate(-h); g.scale(s, s); g.lineWidth = 1.4; g.strokeStyle = '#000';
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
  if (veh === boat) { // top-down airboat: pointed hull, orange stripe, fan cage at the back
    g.fillStyle = '#9aa3ad'; g.beginPath(); g.moveTo(0, -11); g.quadraticCurveTo(6, -6, 5.5, 8); g.lineTo(-5.5, 8); g.quadraticCurveTo(-6, -6, 0, -11); g.fill(); g.stroke();
    g.fillStyle = '#e8741e'; g.fillRect(-5, -1, 10, 2.2); g.fillStyle = '#1a1a1e'; g.fillRect(-2.5, -6, 5, 4);
    g.strokeStyle = '#0134ab'; g.lineWidth = 1.8; g.beginPath(); g.arc(0, 8, 5.8, 0, 7); g.stroke(); g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(-5, 8); g.lineTo(5, 8); g.moveTo(0, 3); g.lineTo(0, 13); g.stroke(); }
  else { // top-down truck: orange body, dark cab glass, bed
    g.fillStyle = '#f08a1e'; g.beginPath(); g.roundRect ? g.roundRect(-5.5, -11, 11, 22, 3) : g.rect(-5.5, -11, 11, 22); g.fill(); g.stroke();
    g.fillStyle = '#16161a'; g.fillRect(-4.2, -7, 8.4, 4); g.fillStyle = '#2a2a30'; g.fillRect(-4.2, 1, 8.4, 8); g.fillStyle = '#fff6c0'; g.fillRect(-4.5, -11.2, 2.4, 1.4); g.fillRect(2.1, -11.2, 2.4, 1.4); }
  g.restore(); }
(() => { let d = null; mapc.addEventListener('pointerdown', e => { d = { x: e.clientX, y: e.clientY, px: MAP.px || 0, py: MAP.py || 0, moved: false, id: e.pointerId }; try { mapc.setPointerCapture(e.pointerId); } catch (_) { } });
  mapc.addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14) d.moved = true; });
  mapc.addEventListener('pointerup', e => { if (!d || e.pointerId !== d.id) return; const t = d; d = null; if (!t.moved) mapTap(e); }); mapc.addEventListener('pointercancel', () => d = null); })();
function mapTap(e) {
  if (MAP.anim) return; const r = mapc.getBoundingClientRect(), M = mapGeom(), px = e.clientX - r.left, py = e.clientY - r.top, x = M.x(px), z = M.z(py);
  if (px < M.ox || px > M.ox + M.mw || py < M.oy || py > M.oy + M.mh) return;
  if (MAP.mode === 'pick') { const hit = MAP.spots.findIndex(p => Math.hypot(M.X(p.x) - px, M.Y(p.z) - py) < 14);
    if (hit >= 0) MAP.spots.splice(hit, 1); else if (MAP.spots.length < NSYS) { const bad = validSpot(x, z); if (bad) { MAP.toast = bad; MAP.toastT = 1.6; } else MAP.spots.push({ x, z }); } MAP.spots.forEach((p, i) => p.n = i + 1); }
  else { const hit = G.systems.find(p => Math.hypot(M.X(p.x) - px, M.Y(p.z) - py) < 14 && p.online); if (hit) { MAP.sel = hit; MAP.target = null; } else if (MAP.sel) { const bad = validSpot(x, z); if (bad) { MAP.toast = bad; MAP.toastT = 1.6; } else MAP.target = { x, z }; } }
  updMapUI(); drawMap(); sfx.tick();
}
function updMapUI() {
  if (MAP.mode === 'pick') { $('mapStat').textContent = MAP.spots.length + ' / ' + NSYS; $('bDeploy').disabled = MAP.spots.length < NSYS || !!MAP.anim; $('bDeploy').textContent = 'Deploy Systems'; }
  else { $('mapStat').textContent = G.reloc + ' left'; $('bDeploy').disabled = !(MAP.sel && MAP.target); $('bDeploy').textContent = 'Send drone'; $('mapSub').textContent = MAP.sel ? (MAP.target ? 'Send the drone, or tap somewhere else.' : 'Now tap the new spot for System ' + MAP.sel.n + '.') : 'Tap the system you want to move.'; }
}
function autoPlace() {
  const c = []; for (let x = 120; x < W - 100; x += 60) for (let z = 120; z < H - 100; z += 60) if (!validSpot(x, z)) { const reach = Math.min(1, 160 / (distToRoad(x, z) + 60)); c.push({ x, z, v: riskAt(x, z) * (.55 + .45 * reach) + G.R() * .05 }); }
  c.sort((a, b) => b.v - a.v);
  while (MAP.spots.length < NSYS && c.length) { const p = c.shift(); if (MAP.spots.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 380)) MAP.spots.push({ x: p.x, z: p.z }); }
  MAP.spots.forEach((p, i) => p.n = i + 1); updMapUI(); drawMap();
}
$('bAuto').onclick = () => { audioInit(); autoPlace(); };
const PRED_HTML = '<span class="pz">⚡</span><b>PREDICT NOW</b><i>LIVE R MODEL</i>';
$('bPredict').onclick = () => { if (MAP.mode !== 'pick' || MAP.pred > 0) return; audioInit(); const b = $('bPredict'); b.disabled = true; b.innerHTML = '<span class="pz">⚡</span><b>RUNNING MODEL…</b>'; sfx.tick(); const t0 = performance.now();
  const step = () => { const k = Math.min(1, (performance.now() - t0) / 1500); MAP.pred = Math.max(.001, k * k * (3 - 2 * k)); drawMap(); if (k < 1) requestAnimationFrame(step); else { MAP.pred = 1; b.classList.add('done'); b.innerHTML = '<span class="pz">✓</span><b>PREDICTION LIVE</b>'; sfx.good(); drawMap(); } }; requestAnimationFrame(step); };

/* ============ flow ============ */
function clockStr(t) { const m = 20 * 60 + t / NIGHT * 9 * 60, hh = Math.floor(m / 60) % 24, mm = Math.floor(m % 60), h12 = ((hh + 11) % 12) + 1; return h12 + ':' + String(mm).padStart(2, '0') + (hh >= 12 ? ' PM' : ' AM'); }
let PENDING = null;
function pickLocation(mode) { PENDING = mode; const box = $('locGrid'); box.innerHTML = ''; LOCS.forEach(l => { const b = document.createElement('button'); b.className = 'loctile' + (l.id === LOC.id ? ' cur' : ''); b.style.backgroundImage = `url(img/loc${l.id}-topo.webp?v=19)`;
    b.innerHTML = `<span class="ln"></span><span class="ls"></span>${l.boatOnly ? '<span class="lb">Airboat only</span>' : ''}`; b.querySelector('.ln').textContent = l.name; b.querySelector('.ls').textContent = l.sub;
    b.onclick = () => { try { localStorage.setItem('mpr-loc', l.id); } catch (e) { } show('locs', false); if (l.id === LOC.id) return mode === 'challenge' ? startChallenge() : startPractice(); location.href = location.pathname + '?loc=' + l.id + '&start=' + mode; }; box.appendChild(b); }); show('locs'); }
function startPractice() { MODE = 'practice'; NIGHT = 480; beginNight((Math.random() * 1e9) | 0); }
let PICK_NEXT = null; const pickedNow = () => { try { return sessionStorage.getItem('mpr-picked') === '1'; } catch (e) { return false; } }, setPicked = v => { try { v ? sessionStorage.setItem('mpr-picked', '1') : sessionStorage.removeItem('mpr-picked'); } catch (e) { } };
function afterPick() { setPicked(true); const f = PICK_NEXT; PICK_NEXT = null; f ? f() : startChallenge(true); }
function startChallenge(picked) { if (!getProfile()) { PICK_NEXT = null; return openSignup(); } if (!picked && !pickedNow()) { PICK_NEXT = null; return openPlayers(); } MODE = 'challenge'; NIGHT = 3600; const d = new Date(); beginNight(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()); }
function beginNight(seed) {
  audioInit(); if (DRONE) { scene.remove(DRONE.sp, DRONE.lamp); DRONE = null; } if (REP) { scene.remove(REP.sp, REP.lamp); REP = null; } G = newNight(seed); G.up = new Set(GARAGE ? [GAR.start] : []); G.repBonus = 0; { const rr = rng(seed + 5), rest = UPGRADES.map(u => u[0]).filter(k => k !== GAR.start); for (let i = rest.length - 1; i > 0; i--) { const j = rr() * (i + 1) | 0; [rest[i], rest[j]] = [rest[j], rest[i]]; } G.unlockOrder = rest; } resetBlackCubes(); G.drones = 2; G.reps = (MODE === 'challenge' ? 4 : 2) + (GARAGE && GAR.start === 'rack' ? 1 : 0); G.failAt = NIGHT * (.25 + G.R() * .4); G.failed = false; MAP.mode = 'pick'; MAP.spots = []; MAP.timer = 90; MAP.pred = 0; { const b = $('bPredict'); b.disabled = false; b.classList.remove('done'); b.innerHTML = PRED_HTML; } MAP.anim = null;
  $('mapTitle').textContent = 'Python Predictor Map'; document.querySelector('#map .kick').textContent = LOC.name.toUpperCase() + ', FL'; $('mapSub').innerHTML = 'Tap the map to place your ' + NSYS + ' Smart Decoy Bunny systems (tap one again to remove it), or tap <b>Auto-place</b>. Drones launch from Rewyld Home Base.'; $('bAuto').classList.remove('hidden'); $('bMapCancel').classList.add('hidden'); $('mapTimer').classList.add('hidden');
  $('forecast').textContent = G.storm ? 'Forecast: storm around ' + clockStr(G.storm.t0) : 'Forecast: clear night';
  show('title', false); show('map'); state = 'pick'; requestAnimationFrame(() => { drawMap(); updMapUI(); });
}
$('bPractice').onclick = () => openGarage('practice'); $('bChallenge').onclick = () => { PICK_NEXT = () => openGarage('challenge'); getAccount() ? openPlayers() : openSignup(); }; $('bLocBack').onclick = () => show('locs', false); $('bMapBack').onclick = () => { if (state !== 'pick') return; show('map', false); try { cleanup(); } catch (e) { } state = 'title'; show('title'); pickLocation(MODE === 'challenge' ? 'challenge' : 'practice'); }; $('bBoard').onclick = () => { show('lb'); renderBoard($('lbList')); }; $('bLbClose').onclick = () => show('lb', false); $('bHow').onclick = () => show('how');
/* ---------- Wildlife guide: who lives in the Everglades and what the invasive python is doing to them ---------- */
const WL_GROUPS = [
  { h: '🚫 The Invader', cls: 'inv', list: [['py-full', 'Burmese Python', 'Python bivittatus · invasive', 'Not from here. Burmese pythons come from Southeast Asia. Escaped and released pets took hold in Everglades National Park, where a breeding population was confirmed in 2000. They now live across much of South Florida, can grow past 18 feet, lay dozens of eggs at a time and have no natural enemy big enough to keep them in check.', 'impact']] },
  { h: '🦌 Mammals', list: [
    [null, 'Marsh Rabbit', 'Sylvilagus palustris', 'A small, dark rabbit that swims well and lives in wet grassland. In one Everglades study, pythons caused 77% of marsh rabbit deaths.', 'down', 'None were seen on Everglades National Park night road surveys from 2003 to 2011.'],
    [null, 'Gray Fox', 'Urocyon cinereoargenteus', 'The only American fox that can climb trees. It was once a regular sight along the park roads at night.', 'down', 'Not one fox was seen on Everglades National Park night road surveys from 2003 to 2011.'],
    ['wl-florida-panther', 'Florida Panther', 'Puma concolor coryi', 'Florida’s state animal and one of the most endangered mammals in the United States. Only about 120 to 230 adults are left, all in South Florida. Pythons compete with it for the deer and raccoons it hunts.'],
    ['wl-black-bear', 'Florida Black Bear', 'Ursus americanus floridanus', 'Florida’s largest land mammal. It eats mostly plants, insects and nuts and roams huge stretches of swamp and forest.'],
    ['wl-deer', 'White-tailed Deer', 'Odocoileus virginianus', 'The panther’s main prey. Pythons in the Everglades have swallowed full-grown deer.'],
    ['wl-river-otter', 'River Otter', 'Lontra canadensis', 'A playful swimmer that hunts fish, crayfish and frogs in the sloughs and canals.']] },
  { h: '🐊 Reptiles & Amphibians', list: [
    ['wl-alligator', 'American Alligator', 'Alligator mississippiensis', 'The keystone of the Everglades. In the dry season its “gator holes” hold water that fish, birds and turtles need to survive. Pythons and gators prey on each other: pythons have been found with whole alligators inside.'],
    ['wl-snapping-turtle', 'Florida Snapping Turtle', 'Chelydra serpentina osceola', 'A big, prehistoric-looking turtle that waits on the bottom of ponds and canals for fish to swim by.'],
    ['wl-tree-frog', 'Green Tree Frog', 'Hyla cinerea', 'A small, bright-green frog whose honking calls fill the swamp on summer nights.']] },
  { h: '🪶 Birds', note: 'Pythons have eaten at least 25 kinds of birds in Everglades National Park, including the wood stork.', list: [
    ['bd-heron', 'Great Blue Heron', 'Ardea herodias', 'The tallest wader in the swamp. It stands perfectly still, then spears fish with its dagger bill.'],
    ['bd-greategret', 'Great Egret', 'Ardea alba', 'All white with black legs. Hunted almost to extinction for hat feathers a century ago, it became the symbol of bird protection.'],
    ['bd-snowyegret', 'Snowy Egret', 'Egretta thula', 'A small white egret with black legs and bright yellow “golden slippers” it uses to stir up prey.'],
    ['bd-ibis', 'White Ibis', 'Eudocimus albus', 'Probes the mud with its curved red bill for crayfish. Flocks of hundreds cross the sky at dusk.'],
    ['bd-spoonbill', 'Roseate Spoonbill', 'Platalea ajaja', 'Pink from the shrimp and crustaceans it eats. It sweeps its flat, spoon-shaped bill side to side to feel for food.'],
    ['bd-woodstork', 'Wood Stork', 'Mycteria americana', 'North America’s only native stork and a federally threatened species. It has been found inside python stomachs in the Everglades.'],
    ['bd-anhinga', 'Anhinga', 'Anhinga anhinga', 'The “snake bird” swims with only its neck above water, spears fish, then spreads its wings to dry in the sun.'],
    ['bd-gallinule', 'Purple Gallinule', 'Porphyrio martinica', 'Purple, blue and green, with long toes that let it walk across lily pads.'],
    ['wl-flamingos', 'American Flamingo', 'Phoenicopterus ruber', 'A rare and treasured sight in Florida Bay and the southern Everglades. Seeing one is as lucky as seeing a panther.']] },
  { h: '🦶 Legend', cls: 'leg', list: [['ape-front', 'Skunk Ape', 'Cryptid · Florida legend', 'Florida’s own Bigfoot. Stories of a tall, hairy, foul-smelling ape in the Big Cypress swamp go back decades. Science has never confirmed one, but in this game you can get the photos.']] }];
function wildHtml() { const card = ([img, nm, sci, d, flag, note]) => `<div class="wl-card${flag === 'impact' ? ' wl-py' : ''}">${img ? `<img src="img/${img}.webp?v=19" alt="${nm}" loading="lazy">` : `<div class="wl-ph">📷<span>Photo coming soon</span></div>`}<div class="wl-tx"><b>${nm}</b><i>${sci}</i>${flag === 'down' ? `<span class="wl-down">▼ Population down 95%+</span>` : ''}<p>${d}</p>${note ? `<p class="wl-note">${note}</p>` : ''}</div></div>${flag === 'impact' ? `<div class="wl-impact"><b>Everything below is on its menu.</b><p>Scientists have found 76 different species inside the stomachs of pythons caught in South Florida: mammals, birds and even alligators. Some native animals are being wiped out.</p><div class="wl-stats"><span><b>−99.3%</b>raccoons</span><span><b>−98.9%</b>opossums</span><span><b>−87.5%</b>bobcats</span><span><b>0 seen</b>marsh rabbits, cottontails &amp; foxes</span></div><p class="wl-note">Night road surveys in Everglades National Park, 2003–2011 compared with the 1990s. Sources: USGS; Dorcas et al., PNAS 2012. Every python removed gives these animals a better chance.</p></div>` : ''}`;
  return `<div class="wl-head"><h2>🌿 Everglades Wildlife</h2><button id="wlClose" class="btn-or">Close</button></div><p class="wl-lead">The animals you meet on your night in the swamp, and the invader that threatens them.</p>` + WL_GROUPS.map(g => `<section class="wl-g ${g.cls || ''}"><h3>${g.h}</h3>${g.note ? `<p class="wl-gnote">${g.note}</p>` : ''}${g.list.map(card).join('')}</section>`).join(''); }
function openWild() { const w = $('wildIn'); if (!w.dataset.built) { w.innerHTML = wildHtml(); w.dataset.built = 1; $('wlClose').onclick = () => show('wild', false); } w.scrollTop = 0; show('wild'); }
$('bWild').onclick = openWild;
 $('bHowClose').onclick = () => show('how', false); if (window.MPR_GARAGE === false) document.querySelectorAll('.r-garage').forEach(e => e.remove());
$('bMute').onclick = () => { audioInit(); setMute(!AU.on); };
const SPOTIFY_URL = 'https://open.spotify.com/'; // TODO: set to the Agent Hopper’s Python Run playlist link

// Shrink text until it fits on one line, so the layout holds at any phone width or text zoom.
function fitOne(el, max, min) { if (!el || !el.offsetParent) return; el.style.fontSize = max + 'px'; let f = max; while (f > min && el.scrollWidth > el.clientWidth + 1) { f -= .5; el.style.fontSize = f + 'px'; } }
function fitUI() { if (!$('map').classList.contains('on')) return; const port = document.body.classList.contains('portrait');
  const mt = document.querySelector('#map .mt'); if (mt) { fitOne(mt, port ? 22 : (innerHeight < 520 ? 16 : 22), 9.5); }
  const bs = [...document.querySelectorAll('#map .mbtn')].filter(b => b.offsetParent); let f = port ? 15 : (innerHeight < 520 ? 13 : 15); bs.forEach(b => b.style.fontSize = '');
  const over = () => bs.some(b => b.scrollWidth > b.clientWidth + 1); bs.forEach(b => b.style.fontSize = f + 'px'); while (f > 10 && over()) { f -= .5; bs.forEach(b => b.style.fontSize = f + 'px'); } }
addEventListener('resize', () => setTimeout(fitUI, 60)); addEventListener('orientationchange', () => setTimeout(fitUI, 300));
new MutationObserver(() => requestAnimationFrame(fitUI)).observe($('map'), { attributes: true, attributeFilter: ['class'] });
new MutationObserver(() => requestAnimationFrame(fitUI)).observe($('mapStat'), { childList: true, characterData: true, subtree: true });
function openSpotify() { const m = SPOTIFY_URL.match(/(playlist|album|track)\/([A-Za-z0-9]+)/), app = m ? 'spotify:' + m[1] + ':' + m[2] : 'spotify:';
  if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) { let left = false; const off = () => { left = true; }; document.addEventListener('visibilitychange', off, { once: true }); addEventListener('blur', off, { once: true });
    try { const w = window.open(app, '_blank'); if (!w) location.href = app; } catch (e) { location.href = app; }
    setTimeout(() => { if (!left && !document.hidden) window.open(SPOTIFY_URL, '_blank', 'noopener'); }, 1600); }
  else window.open(SPOTIFY_URL, '_blank', 'noopener'); }
$('bMusic').onclick = openSpotify; $('bMusic2').onclick = openSpotify; $('bMute2').onclick = () => { audioInit(); setMute(!AU.on); };
$('bDeploy').onclick = () => { if (MAP.mode === 'pick') beginDeploy(); else confirmReloc(); };
$('bMapCancel').onclick = () => { show('map', false); state = 'race'; };

function beginDeploy() { // drones fly out on the map, then the night starts
  state = 'deploying'; MAP.anim = MAP.spots.map((p, i) => ({ x: p.x, z: p.z, k: -(i >> 1) * .45 })); $('bDeploy').disabled = true; $('bAuto').disabled = true; $('mapSub').textContent = 'Ten Rewyld drones are dropping off your Smart Decoy Bunny systems…'; sfx.tick();
}
function finishDeploy() {
  MAP.anim = null; $('bAuto').disabled = false; show('map', false);
  G.systems = MAP.spots.map((p, i) => makeSystem(p.x, p.z, i + 1)); computeSpacing();
  const r = rampPos(0); truck.visible = !LOC.boatOnly; truck.x = 300; truck.z = roadZ(300); truck.h = Math.PI / 2 - Math.atan(roadDZ(300)); truck.v = 0; boat.x = r.bx; boat.z = r.bz; boat.h = Math.PI / 2; boat.v = 0; veh = truck;
  // opening python on the road ahead
  if (LOC.boatOnly) { const p = nearestBoatPoint(340, roadZ(340) - 45); boat.x = p.x; boat.z = p.z; boat.h = Math.PI / 2; veh = boat; truck.x = -9999; truck.z = -9999; let q = null; for (let k = 0; k < 80 && !q; k++) { const x = boat.x + 60 + k * 6, z = boat.z + (k % 7 - 3) * 8; if (isWater(x, z)) q = { x, z }; } q && spawnLoose(q.x, q.z, true); }
  else spawnLoose(420, roadZ(420) + 1, true);
  $('speed').classList.remove('hidden'); window.__steerMode && __steerMode(); startLiftoff(); resize();
}
let LIFT = null;
const LIFT_T = 6.2;
function startLiftoff() {
  const sx = 340, sz = roadZ(340) - 45; LIFT = { t: 0, skip: false, sx, sz, a0: Math.atan2(G.systems.reduce((a, s) => a + s.x - sx, 0), G.systems.reduce((a, s) => a + s.z - sz, 0)), drones: G.systems.map((sy, i) => { const d = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['drone-carrying-side'], color: 0xd8d4e0, fog: false, transparent: true })); d.scale.set(4.6, 4.2, 1); const ox = (i % 5 - 2) * 4.2, oz = ((i / 5 | 0) - .5) * 5; d.position.set(sx + ox, 1.5, sz + oz); scene.add(d); const lamp = glow(0xff2a2a, 1.5); scene.add(lamp); return { spr: d, lamp, sy, x0: sx + ox, z0: sz + oz, delay: (i >> 1) * 1.0, ph: i * 1.7 }; }) };
  state = 'liftoff'; show('hud', false); $('msg').style.opacity = 0; $('touch').style.display = 'none'; $('hudBtns').classList.add('hidden'); $('liftUI').classList.remove('hidden'); $('liftBar').style.width = '0%';
  try { tone(140, 1.6, 'sawtooth', .035); tone(210, 1.4, 'sawtooth', .03, .5); tone(320, 1.2, 'triangle', .04, 1.2); } catch (e) {}
}
function updateLiftoff(dt) {
  LIFT.t += dt * (LIFT.skip ? 6 : 1); const t = LIFT.t, sx = LIFT.sx, sz = LIFT.sz, now = performance.now() * .001; let cx = 0, cy = 0, cz = 0;
  for (const d of LIFT.drones) { const k = Math.max(0, t - d.delay), rise = Math.min(k / 1.3, 1), ease = rise * rise * (3 - 2 * rise), out = Math.max(0, k - 1.5), dx = d.sy.x - d.x0, dz = d.sy.z - d.z0, L = Math.hypot(dx, dz) || 1, go = out * out * 26 + out * 18, wob = Math.sin(now * 7 + d.ph) * .35 * (1 - Math.min(out, 1));
    const x = d.x0 + dx / L * go + wob, y = 1.5 + ease * 15 + out * 9 + Math.sin(now * 5 + d.ph) * .3, z = d.z0 + dz / L * go; d.spr.position.set(x, y, z); d.spr.material.rotation = wob * .12; d.spr.material.opacity = clamp(1.6 - out / 1.6, 0, 1);
    d.lamp.position.set(x, y - 1.6, z); d.lamp.visible = ((now * 4 + d.ph) % 1) < .5 && d.spr.material.opacity > .2; cx += x; cy += y; cz += z; }
  const n = LIFT.drones.length; cx /= n; cy /= n; cz /= n;
  // camera: low orbit around Home Base while they lift, then pull up behind the swarm as it heads out
  const a = LIFT.a0 + Math.PI * .8 - Math.min(t, 3.6) * .38, r = 30 - Math.min(t, 3.6) * 1.4, k2 = clamp((t - 3.4) / 2.8, 0, 1), e2 = k2 * k2 * (3 - 2 * k2);
  const p1x = sx + Math.sin(a) * r, p1z = sz + Math.cos(a) * r, p1y = 4 + Math.min(t, 3.6) * 2.8, bx = sx - Math.sin(LIFT.a0) * 40, bz = sz - Math.cos(LIFT.a0) * 40;
  camera.position.set(lerp(p1x, bx, e2), lerp(p1y, 34, e2), lerp(p1z, bz, e2)); camera.lookAt(lerp(sx, cx, .5 + e2 * .5), lerp(8 + Math.min(t, 2) * 3, cy, e2 * .8), lerp(sz, cz, .5 + e2 * .5));
  $('liftBar').style.width = clamp(t / LIFT_T * 100, 0, 100) + '%';
  if (t > LIFT_T) { LIFT.drones.forEach(d => scene.remove(d.spr, d.lamp)); LIFT = null; $('liftUI').classList.add('hidden'); show('hud'); $('touch').style.display = 'flex'; $('hudBtns').classList.remove('hidden'); setGear('D'); updateCamera(0, true); state = 'race'; track('start'); layNests(); apeInit(); seedGators(); seedFlamingos(); seedDeer(); seedWaders(); seedBlimp(); resetCubes(); resize(); }
}
canvas.addEventListener('pointerdown', () => { if (state === 'liftoff' && LIFT) LIFT.skip = true; });
function flashMsg(t, dur = 1.8, color = '#fff') { $('msg').textContent = t; $('msg').style.color = color; $('msg').style.opacity = 1; if (G) G.msgT = dur; }

/* relocation */
if ($('bReloc')) $('bReloc').onclick = () => { if (state !== 'race' || G.reloc <= 0) return; state = 'relocmap'; MAP.mode = 'reloc'; MAP.sel = null; MAP.target = null; $('mapTitle').textContent = 'Relocation drone'; $('bAuto').classList.add('hidden'); $('bMapCancel').classList.remove('hidden'); $('mapTimer').classList.add('hidden'); $('forecast').textContent = 'The night is paused while you choose.'; show('map'); requestAnimationFrame(() => { drawMap(); updMapUI(); }); };
function confirmReloc() {
  const sy = MAP.sel, to = MAP.target; G.reloc--; sy.online = false; G.alerts = G.alerts.filter(a => { if (a.sy === sy) { sy.lostN++; G.lost++; return false; } return true; });
  const d = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['drone-carrying-side'], color: 0xd0ccd8, fog: false })); d.scale.set(4.6, 4.2, 1); scene.add(d);
  G.relocs.push({ sy, from: { x: sy.x, z: sy.z }, to, t: 0, dur: 30, spr: d }); $('bReloc').textContent = 'Move (' + G.reloc + ')'; show('map', false); state = 'race'; flashMsg('Drone moving System ' + sy.n + ' · offline 30 s', 2);
}
function updateRelocs(dt) {
  for (const r of G.relocs) { r.t += dt; const k = clamp(r.t / r.dur, 0, 1), x = lerp(r.from.x, r.to.x, k), z = lerp(r.from.z, r.to.z, k), y = 2.6 + Math.sin(k * Math.PI) * 30; r.spr.position.set(x, y, z); r.sy.spr.position.set(x, y - 2.5, z); r.sy.led.visible = r.sy.lab.visible = false; if (!r.movedTufts) { r.movedTufts = 1; r.sy.tufts.forEach(t => t.visible = false); }
    if (k >= 1) { Object.assign(r.sy, { x: r.to.x, z: r.to.z, low: cell(r.to.x, r.to.z) < 100 || nearWater(r.to.x, r.to.z, 70) }); r.sy.spr.position.set(r.sy.x, 0, r.sy.z); r.sy.tufts.forEach((t, i) => { const a = i / 9 * Math.PI * 2, rr = 1.3 + (i % 3) * 1.2; t.position.set(r.sy.x + Math.cos(a) * rr, 0, r.sy.z + Math.sin(a) * rr); t.visible = true; }); r.sy.online = true; scene.remove(r.spr); r.done = true; computeSpacing(); flashMsg('System ' + r.sy.n + ' back online', 1.6, '#3ddc84'); } }
  G.relocs = G.relocs.filter(r => !r.done);
}

/* switching vehicles */
function nearestRoadPoint(x, z) { const cx = clamp(x, 20, W - 20), rz = roadZ(cx), dRoad = Math.abs(z - rz); const lz0 = roadZ(LEV_X) + 6, lz = clamp(z, lz0, LEV_TOP - 5), dLev = Math.hypot(x - LEV_X, z - lz);
  return dLev < dRoad ? { x: LEV_X, z: lz, h: z > lz0 + 20 ? 0 : (x < LEV_X ? -Math.PI / 2 : Math.PI / 2) } : { x: cx, z: rz + (z > rz ? 2.5 : -2.5), h: Math.PI / 2 - Math.atan(roadDZ(cx)) }; }
function nearestLandPoint(x, z) { if (truckOK(x, z)) return { x, z }; for (let r = 6; r < 600; r += 6) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (truckOK(px, pz)) return { x: px, z: pz, far: r > 40 }; } const p = nearestRoadPoint(x, z); p.far = true; return p; }
function nearestBoatPoint(x, z, h) { for (let r = 10; r < 200; r += 6) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (boatOK(px, pz)) return { x: px, z: pz }; } return { x, z: z + 18 }; }
let switchCool = 0;
function doSwitch() { if (LOC.boatOnly) { flashMsg('Remote area · airboat only', 1.4, '#9fc6ff'); return; }
  if (state !== 'race' || switchCool > 0) return; switchCool = 1.2; setGear('D');
  if (veh === truck) { boat.x = truck.x; boat.z = truck.z; boat.h = truck.h; boat.v = 0; truck.v = 0; veh = boat; void ('Airboat · go anywhere in the marsh', 1.6, '#9fc6ff'); }
  else { const p = nearestLandPoint(boat.x, boat.z); truck.x = p.x; truck.z = p.z; truck.h = boat.h; if (p.far) void ('Nearest dry land for the truck', 1.4); truck.v = 0; boat.v = 0; veh = truck; if (!p.far) void ('Truck · fastest on the dirt roads, stays out of the water', 1.6); }
  window.__steerMode && __steerMode(); updateCamera(0, true); sfx.tick();
}
$('bSwitch').onclick = doSwitch;

/* ============ race update ============ */
const pyLen = R => +(6 + Math.pow(R(), 1.6) * 12).toFixed(1);
function drive(v, dt, vmax, grip, steerRate) {
  if (has('steer')) steerRate *= 1.25; const acc = (v === boat && has('prop') ? 1.25 : 1) * (has('engine') ? 1.2 : 1);
  if (G.boostT > 0) { if (input.go && input.gear === 'D') v.v += (has('nitro') ? 38 : 24) * dt; }
  const locked = G.penaltyT > 0, steerIn = locked ? 0 : clamp(input.l - input.r + (isFinite(input.axis) ? input.axis : 0), -1, 1); v.steer = lerp(v.steer, steerIn, clamp(dt * (Math.abs(steerIn) < Math.abs(v.steer) ? 22 : 16), 0, 1));
  if (!locked && input.brake) v.v -= Math.sign(v.v) * Math.min(Math.abs(v.v), 30 * dt); else if (!locked && input.go && input.gear === 'D') v.v += (v.v < 0 ? 30 : 46.5) * acc * dt; else if (!locked && input.go && input.gear === 'R') v.v -= (v.v > 0 ? 26 : 7) * dt; else v.v -= Math.sign(v.v) * Math.min(Math.abs(v.v), (input.go ? 3 : 30) * dt);
  if (v.v > vmax * 1.25) v.v = vmax * 1.25; if (v.v > vmax) v.v = Math.max(vmax, v.v - 70 * dt); v.v = Math.max(v.v, -8);
  const sp = Math.abs(v.v), rate = steerRate * 1.35 * Math.max(.55, clamp(sp / 6, 0, 1)) * (1 - .42 * Math.min(sp / 55.9, 1)) * grip; v.h += v.steer * rate * dt * (v.v < -.5 ? -1 : 1);
  if (!isFinite(v.h)) v.h = 0; if (!isFinite(v.v)) v.v = 0; if (!isFinite(v.steer)) v.steer = 0; const nx = v.x + Math.sin(v.h) * v.v * dt * WORLD_SPEED, nz = v.z + Math.cos(v.h) * v.v * dt * WORLD_SPEED; return { nx, nz };
}
function updateRace(dt) {
  G.t += dt; const t = G.t, st = G.storm, storming = st && t >= st.t0 && t < st.t0 + st.dur;
  if (G.penaltyT > 0) G.penaltyT -= dt; const grip = storming ? .8 : 1;
  if (veh === truck) { const paved = onRoad(truck.x, truck.z) || onLevee(truck.x, truck.z) || onStation(truck.x, truck.z), wet = !paved && nearWater(truck.x, truck.z, 14), tmax = paved ? (storming ? 46.8 : VMAX_ROAD) : wet ? (has('tires') ? VMAX_ROAD * .95 : 39.4) : (storming ? 44.8 : has('lift') ? VMAX_ROAD : 49.9);
    if (wet && !paved && Math.abs(truck.v) > 6 && (!G.wetT || t - G.wetT > 4)) { G.wetT = t; void ('Soft wet ground · the truck bogs down here', 1.4, '#9fc6ff'); }
    const { nx, nz } = drive(truck, dt, tmax, paved ? grip : grip * .85, 1.9); truck.wph = ((truck.wph || 0) + Math.sign(truck.v) * Math.min(Math.abs(truck.v) * 1.2, 26) * dt + 60) % 60; truck.brakeLight = input.brake && Math.abs(truck.v) > .5;
    if (hitObstacle(truck, nx, nz)) { } else if (truckOK(nx, nz) || (has('snorkel') && snorkelOK(nx, nz))) { truck.x = nx; truck.z = nz; } else blocked(truck, nx, nz, (x, z) => truckOK(x, z) || (has('snorkel') && snorkelOK(x, z))); }
  else { const water = isWater(boat.x, boat.z) || inCanal(boat.x, boat.z); const hard = onRoad(boat.x, boat.z) || onLevee(boat.x, boat.z) || onStation(boat.x, boat.z); const { nx, nz } = drive(boat, dt, VMAX_BOAT_WATER, grip * .9, 1.6);
    if (hitObstacle(boat, nx, nz)) { } else if (boatOK(nx, nz)) { boat.x = nx; boat.z = nz; } else blocked(boat, nx, nz, boatOK); }
  nestScan(); apeScan(dt);
  if (switchCool > 0) switchCool -= dt; $('bSwitch').classList.toggle('hidden', !!LOC.boatOnly);
  // alerts
  if (t - G.lastAlertT > 14) for (const sy of G.systems) { if (G.alerts.some(a => a.sy === sy)) continue; if (G.R() < sysRate(sy, t) * dt) { newAlert(sy); break; } }
  if (!G.firstForced && t > 16) { G.firstForced = true; if (!G.alerts.length) forceBestAlert(); }
  if (t - G.lastAlertT > 40 && G.alerts.length === 0) forceBestAlert();
  const lockedNow = G.penaltyT > 0;
  { let near = null; for (const a of G.alerts) { if (a.drone || a.pre > 0) continue; const d = Math.hypot(veh.x - a.sy.x, veh.z - a.sy.z); if (d < 26 + veh.v * veh.v / 60 && (!near || d < near.d)) near = { a, d }; }
    if (near && !lockedNow) { veh.v -= Math.sign(veh.v) * Math.min(Math.abs(veh.v), 60 * dt); if (!G.autoT || G.t - G.autoT > 3) { G.autoT = G.t; flashMsg('Python confirmed · stopping at System ' + near.a.sy.n, 1.2, '#3ddc84'); } } }
  for (const a of G.alerts) { if (a.pre > 0) { a.pre -= dt; if (a.pre <= 0) { if (a.trophy) { sfx.trophy(); flashMsg('🚨 MEGA PYTHON at System ' + a.sy.n + '! +500 points', 4, '#ffd54a'); } else { sfx.alert(); flashMsg('Python confirmed at System ' + a.sy.n + '!', 1.4, '#3ddc84'); } } a.dist = Math.hypot(veh.x - a.sy.x, veh.z - a.sy.z); continue; } a.rem -= dt; a.dist = Math.hypot(veh.x - a.sy.x, veh.z - a.sy.z); if (!a.drone && a.dist < 32 && Math.abs(veh.v) < 4.5 && !lockedNow) { startCapture({ kind: 'sys', a }); return; } }
  G.alerts = G.alerts.filter(a => { if (a.rem <= 0) { a.sy.lostN++; G.lost++; logEvt(false, 'System ' + a.sy.n, a.len, 0, '', 'Not reached in time'); flashMsg('System ' + a.sy.n + ': python got away', 1.6, '#ff8a8a'); sfx.bad(); return false; } return true; });
  for (const sy of G.systems) { sy.flooded = !!storming && sy.low; if (sy.flooded) sy.everFlooded = true; }
  // loose pythons (road for truck, water for airboat)
  G.nextLoose -= dt;
  if (!G.loose && G.nextLoose <= 0 && G.alerts.length < 2) { const fx = Math.sin(veh.h), fz = Math.cos(veh.h); for (let k = 0; k < 6; k++) { const d = 110 + G.R() * 70; let x = veh.x + fx * d, z = veh.z + fz * d; if (veh === truck) { if (onRoad(veh.x, veh.z)) z = roadZ(x) + (G.R() - .5) * 5; if (x > 40 && x < W - 40 && truckOK(x, z)) { spawnLoose(x, z); break; } } else if (boatOK(x, z)) { spawnLoose(x, z); break; } } G.nextLoose = 15 + G.R() * 16.7; }
  if (G.loose) { const p = G.loose, dist = Math.hypot(veh.x - p.x, veh.z - p.z); if (dist < 8 && !p.seen) { p.seen = true; flashMsg('🐍 Loose python right here!', 1.6, '#ffcf8a'); sfx.tick(); } if (p.seen) p.life -= dt; else p.life2 -= dt;
    p.x += p.dx * dt; p.z += p.dz * dt; p.mesh.position.set(p.x, .16, p.z);
    if (dist < 8 && Math.abs(veh.v) < 4.5 && !lockedNow) { startCapture({ kind: 'loose', p }); return; }
    if (p.life <= 0 || p.life2 <= 0) { scene.remove(p.mesh); G.loose = null; if (p.seen) flashMsg('It slithered into the sawgrass', 1.3, '#ffcf8a'); } }
  // wildlife and cars
  G.nextWild -= dt; if (G.nextWild <= 0) { const fx = Math.sin(veh.h), fz = Math.cos(veh.h), x = veh.x + fx * (130 + G.R() * 80), z = veh.z + fz * (130 + G.R() * 80); if (veh === truck && x > 40 && x < W - 40) { if (truckOK(x, z)) spawnWild(x, z, false); } else if (veh === boat && boatOK(x, z)) spawnWild(x, z, true); G.nextWild = 14; }
  G.nextGator = (G.nextGator === undefined ? 20 : G.nextGator) - dt; if (G.nextGator <= 0) { const fx = Math.sin(veh.h), fz = Math.cos(veh.h), x = veh.x + fx * (120 + G.R() * 90), z = veh.z + fz * (120 + G.R() * 90), water = veh === boat; if (x > 40 && x < W - 40 && (water ? boatOK(x, z) : truckOK(x, z))) { spawnWild(x, z, water, true); G.nextGator = water ? 30 : 75; } else G.nextGator = 6; }
  updateWild(dt);
  G.wild = G.wild.filter(w => { if (w.dead) scene.remove(w.spr); return !w.dead; }); updateDeer(dt); updateBirds(dt); updateWaders(dt); updateBlimp(dt);
  if ((G.headNear = (G.headNear === undefined ? 6 : G.headNear) - dt) <= 0) { G.headNear = 9 + G.R() * 6; const fx = Math.sin(veh.h), fz = Math.cos(veh.h); for (let t = 0; t < 14; t++) { const d = 70 + G.R() * 110, a = (G.R() - .5) * 1.1, x = veh.x + Math.sin(veh.h + a) * d, z = veh.z + Math.cos(veh.h + a) * d; if (x > 60 && x < W - 60 && z > 60 && z < H - 60 && deepWet(x, z)) { spawnWild(x, z, true, true, true); break; } } }
  if (G.heads && (G.headT = (G.headT || 0) - dt) <= 0) { G.headT = 4; if (G.wild.filter(w => w.still).length < G.heads + 6) for (let t = 0; t < 60; t++) { const x = 80 + G.R() * (W - 160), z = 80 + G.R() * (H - 160); if (deepWet(x, z) && Math.hypot(x - veh.x, z - veh.z) > 350) { spawnWild(x, z, true, true, true); break; } } }
  if (false) { const dir = Math.sin(truck.h) >= 0 ? 1 : -1, x = truck.x + dir * (420 + G.R() * 150); if (x > 30 && x < W - 30) spawnCar(x, -dir); G.nextCar = 20 + G.R() * 24; }
  for (const c of G.cars) { c.x += c.dir * 18 * dt; const z = roadZ(c.x) + (c.dir > 0 ? -2.4 : 2.4), hd = Math.atan2(c.dir, c.dir * roadDZ(c.x)); c.z = z; c.body.position.set(c.x, .8, z); c.body.rotation.y = hd;
    const fx = Math.sin(hd), fz = Math.cos(hd); c.g1.position.set(c.x + fx * 2.3 + fz * .8, .8, z + fz * 2.3 - fx * .8); c.g2.position.set(c.x + fx * 2.3 - fz * .8, .8, z + fz * 2.3 + fx * .8);
    if (veh === truck && Math.hypot(truck.x - c.x, truck.z - z) < 3.2) { c.dead = true; } if (c.x < -60 || c.x > W + 60 || Math.abs(c.x - truck.x) > 800) c.dead = true; }
  G.cars = G.cars.filter(c => { if (c.dead) scene.remove(c.body, c.g1, c.g2); return !c.dead; });
  if (veh === truck && G.frogs.length < 10 && G.R() < dt * 2) { const dir = Math.sin(truck.h) >= 0 ? 1 : -1, x = truck.x + dir * (40 + G.R() * 110), f = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['wl-tree-frog'], color: 0xa8b0a0 })); f.center.set(.5, 0); f.scale.set(.32, .25, 1); f.position.set(x, .06, roadZ(x) + (G.R() - .5) * 8); scene.add(f); G.frogs.push(f); }
  G.frogs = G.frogs.filter(f => { if (Math.hypot(veh.x - f.position.x, veh.z - f.position.z) > 220 || Math.hypot(veh.x - f.position.x, veh.z - f.position.z) < 1.8) { scene.remove(f); return false; } return true; });
  if (G.R() < dt * .35) sfx.frog();
  updateRelocs(dt); updateStorm(dt, storming); if (t >= NIGHT) endNight();
}
function forceBestAlert() { const free = G.systems.filter(s => s.online && !s.flooded && !G.alerts.some(a => a.sy === s)); if (!free.length) return; let tot = 0; free.forEach(s => tot += trueA(s.x, s.z)); let r = G.R() * tot; for (const s of free) { r -= trueA(s.x, s.z); if (r <= 0) return newAlert(s); } newAlert(free[0]); }
// Blocked by water or the map edge: slide along it instead of spinning the vehicle around. Only the true edge of the map turns you back.
function blocked(v, nx, nz, ok) { const say = m => { if (!G.edgeT || G.t - G.edgeT > 4) { G.edgeT = G.t; flashMsg(m, 1.5, '#9fc6ff'); } }; if (v.x < 90 || v.x > W - 90 || v.z < 90 || v.z > H - 90) { say('Edge of Assigned Territory'); return turnAround(v); } if (v === truck) say('Water ahead · switch to the airboat'); if (ok(nx, v.z)) { v.x = nx; v.v *= .97; } else if (ok(v.x, nz)) { v.z = nz; v.v *= .97; } else v.v = Math.abs(v.v) > 4 ? v.v * .5 : 0; }
function turnAround(v) { const edge = v.x < 90 || v.x > W - 90 || v.z < 90 || v.z > H - 90; let h = edge ? Math.atan2(W / 2 - v.x, H / 2 - v.z) : v.h + Math.PI; v.h = h; v.steer = 0; v.v = Math.min(Math.abs(v.v), 10) * .6; const ok = v === boat ? boatOK : truckOK; for (let k = 1; k <= 6; k++) { const x = v.x + Math.sin(h) * k * 3, z = v.z + Math.cos(h) * k * 3; if (ok(x, z)) { v.x = x; v.z = z; break; } } }
function hitObstacle(v, nx, nz) { for (const o of OBST) { const dx = nx - o.x, dz = nz - o.z; if (Math.abs(dx) > o.r + 1.5 || Math.abs(dz) > o.r + 1.5) continue; const d = Math.hypot(dx, dz); if (d < o.r + 1.2) { const d0 = Math.hypot(v.x - o.x, v.z - o.z); if (d0 > d || d0 < .01) { if (Math.abs(v.v) > 4 && (!G.treeT || G.t - G.treeT > 1)) { G.treeT = G.t; hitPenalty(0, o.what); } else v.v = 0; const ux = (v.x - o.x) / (d0 || 1), uz = (v.z - o.z) / (d0 || 1); v.x = o.x + ux * (o.r + 2.4); v.z = o.z + uz * (o.r + 2.4); return true; } } } return false; }
function hitPenalty(sec, what) { G.penaltyT = .6; veh.v = has('bullbar') && veh === truck ? veh.v * .5 : 0; setGear('D'); sfx.thud(); }
const BIGWILD = ['alligator', 'black-bear', 'florida-panther'];
/* how each animal moves: walk bob height (m), running speed when startled (m/s), and how close you get before it bolts */
const WILD_GAIT = { 'alligator': [.05, 6, 18], 'black-bear': [.2, 10, 24], 'florida-panther': [.15, 14, 34], 'snapping-turtle': [.02, 1.2, 10], 'river-otter': [.12, 8, 22] };
function updateWild(dt) { const e = camera.matrixWorld.elements, ok = w => (x, z) => w.head ? deepWet(x, z) : w.water ? wetNear(x, z, 6) : !wetNear(x, z);
  for (const w of G.wild) { const dvx = w.x - veh.x, dvz = w.z - veh.z, dv = Math.hypot(dvx, dvz) || 1, g = WILD_GAIT[w.kind] || [.08, 6, 20];
    if (w.sink !== undefined) { w.sink += dt; w.spr.position.y = .05 - w.sink * 1.2; w.spr.material.opacity = Math.max(0, 1 - w.sink / .8); if (w.sink > .8) w.dead = true; continue; } /* gator heads quietly slip under when you come close */
    if (w.head) { if (dv < 16) { w.sink = 0; continue; } const nx = w.x + w.dx * dt, nz = w.z + w.dz * dt; if (deepWet(nx, nz)) { w.x = nx; w.z = nz; } else { w.dx = -w.dx; w.dz = -w.dz; } w.spr.position.set(w.x, .05 + Math.sin(G.t * 1.3 + w.x) * .03, w.z); w.t -= dt; if (w.t <= 0) w.sink = 0; continue; }
    /* startled: bolt away from the vehicle, then wander off */
    const near = dv < g[2] && Math.abs(veh.v) > 2; if (!w.flee && (near || dv < w.r + 1.5)) { w.flee = 3.2; const sp = g[1]; w.dx = dvx / dv * sp; w.dz = dvz / dv * sp; }
    if (BIGWILD.includes(w.kind) && dv < w.r && Math.abs(veh.v) > 4 && !w.hit) { w.hit = true; hitPenalty(0, w.name); }
    if (!w.flee && (w.turnT = (w.turnT === undefined ? 2 + G.R() * 3 : w.turnT) - dt) <= 0) { w.turnT = 2 + G.R() * 4; const a = (G.R() - .5) * .9, c = Math.cos(a), sn = Math.sin(a), dx = w.dx * c - w.dz * sn, dz = w.dx * sn + w.dz * c; w.dx = dx; w.dz = dz; } /* wander a little */
    { const nx = w.x + w.dx * dt, nz = w.z + w.dz * dt, good = ok(w); if (!good(nx, nz) && good(w.x, w.z)) { if (w.flee) { const dx = -w.dz, dz = w.dx; if (good(w.x + dx * dt, w.z + dz * dt)) { w.dx = dx; w.dz = dz; } else { w.dx = -w.dx; w.dz = -w.dz; } } else { w.dx = -w.dx; w.dz = -w.dz; } } else { w.x = nx; w.z = nz; } }
    const sp = Math.hypot(w.dx, w.dz); w.ph = (w.ph || G.R() * 6) + dt * (3 + sp * 1.6); const right = w.dx * e[0] + w.dz * e[2] >= 0; if (w.sx === undefined) w.sx = Math.abs(w.spr.scale.x); w.spr.scale.x = w.sx * (right ? 1 : -1); w.spr.material.rotation = Math.sin(w.ph) * (w.flee ? .05 : .025);
    w.spr.position.set(w.x, (w.water ? .05 : 0) + Math.abs(Math.sin(w.ph)) * g[0] * (w.flee ? 1.6 : 1), w.z);
    if (w.flee) { w.flee -= dt; if (w.flee <= 0) { w.flee = 0; w.hit = false; const L = Math.hypot(w.dx, w.dz) || 1, v = Math.max(.6, (WILD.find(k => k[0] === w.kind) || [0, 0, 0, 1])[3]); w.dx = w.dx / L * v; w.dz = w.dz / L * v; if (dv > 70) w.t = Math.min(w.t, .01); } }
    w.t -= dt; if (w.t <= 0) { w.fade = (w.fade || 0) + dt; w.spr.material.opacity = Math.max(0, 1 - w.fade); if (w.fade >= 1) w.dead = true; } } }
const WILD = [['alligator', 'an alligator', 4.2, .9, 3], ['black-bear', 'a black bear', 2.6, 2.2, 2.6], ['florida-panther', 'a Florida panther', 2.6, 3.2, 2.5], ['snapping-turtle', 'a snapping turtle', .9, .45, 1.6], ['river-otter', 'a river otter', 1.4, 1.8, 1.8]];
const WILD_ICON = { 'alligator': '🐊', 'black-bear': '🐻', 'florida-panther': '🐆', 'snapping-turtle': '🐢', 'river-otter': '🦦' };
const wetAt = (x, z) => isWater(x, z) || inCanal(x, z);
const wetNear = (x, z, r = 14) => wetAt(x, z) || wetAt(x + r, z) || wetAt(x - r, z) || wetAt(x, z + r) || wetAt(x, z - r);
/* open water all around: where a gator head may float (never on the bank) */ const deepWet = (x, z, r = 9) => wetAt(x, z) && [[r, 0], [-r, 0], [0, r], [0, -r], [r * .7, r * .7], [-r * .7, r * .7], [r * .7, -r * .7], [-r * .7, -r * .7]].every(([a, b]) => wetAt(x + a, z + b));
function spawnWild(x, z, water, gator, still) {
  water = wetNear(x, z); const k = gator ? WILD[0] : water ? WILD[[0, 0, 4, 3][G.R() * 4 | 0]] : WILD[[0, 1, 2, 3, 4][G.R() * 5 | 0]]; if (water && k[0] === 'alligator' && !deepWet(x, z)) water = false; /* too close to the bank for a floating head: a whole gator walks the shore instead */ const head = water && k[0] === 'alligator', tex = TEX[head ? 'wl-gator-eyes' : 'wl-' + k[0]], img = tex.image, w = head ? 4.5 : k[2] * 4.3;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffffff })); spr.center.set(.5, head ? .1 : water ? .3 : 0); spr.scale.set(w, w * img.height / img.width, 1); scene.add(spr);
  const dir = G.R() < .5 ? 1 : -1, px = Math.cos(veh.h) * dir, pz = -Math.sin(veh.h) * dir, sp = Math.max(k[3], 1.4) * (water ? .8 : 1), sx = x - px * 14, sz = z - pz * 14;
  if (still) { const a = G.R() * Math.PI * 2, v = .25 + G.R() * .5; G.wild.push({ kind: k[0], name: k[1], x, z, dx: Math.cos(a) * v, dz: Math.sin(a) * v, r: 4.5, spr, water: true, head: true, still: true, t: 1e9, warned: true }); return; }
  G.wild.push({ kind: k[0], name: k[1], x: (wetNear(sx, sz) === water ? sx : x), z: (wetNear(sx, sz) === water ? sz : z), dx: px * sp * (head ? .45 : 1), dz: pz * sp * (head ? .45 : 1), r: head ? 4.5 : k[4] * 2.4, spr, water, head, t: 40 + G.R() * 30, warned: false });
}
// flamingo flocks wading in the shallows (water next to land); scenery only
function seedFlamingos() { if (!G) return; (G.birds || []).forEach(b => scene.remove(b)); G.birds = []; const want = LOC.boatOnly ? 3 : 2, tex = TEX['wl-flamingos'], im = tex.image; for (let t = 0; t < 6000 && G.birds.length < want; t++) { const x = 100 + G.R() * (W - 200), z = 100 + G.R() * (H - 200); if (!isWater(x, z) || ![[60, 0], [-60, 0], [0, 60], [0, -60]].some(([a, b]) => !wetAt(x + a, z + b)) || onRoad(x, z) || G.birds.some(b => Math.hypot(b.position.x - x, b.position.z - z) < 300) || G.systems.some(s => Math.hypot(s.x - x, s.z - z) < 40)) continue;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xf0e8f0 })), w = 26 + G.R() * 8; sp.center.set(.5, .16); sp.scale.set(w * (G.R() < .5 ? -1 : 1), w * im.height / im.width, 1); sp.position.set(x, .1, z); scene.add(sp); G.birds.push(sp); } }
// white-tailed deer: small groups wading at the marsh edge (shallow water right next to dry ground); they bolt when you get close
function seedDeer() { if (!G) return; (G.deer || []).forEach(d => scene.remove(d.spr)); G.deer = []; const groups = LOC.boatOnly ? 2 : 4, tex = TEX['wl-deer'], im = tex.image; let made = 0;
  for (let t = 0; t < 8000 && made < groups; t++) { const x = 120 + G.R() * (W - 240), z = 120 + G.R() * (H - 240); if (!isWater(x, z) || ![[30, 0], [-30, 0], [0, 30], [0, -30]].some(([a, b]) => !wetAt(x + a, z + b)) || onRoad(x, z) || Math.hypot(x - veh.x, z - veh.z) < 250 || G.deer.some(d => Math.hypot(d.x - x, d.z - z) < 500) || G.systems.some(s => Math.hypot(s.x - x, s.z - z) < 40)) continue;
    made++; const n = 1 + (G.R() * 3 | 0); for (let k = 0; k < n; k++) { const dx = (G.R() - .5) * 18, dz = (G.R() - .5) * 18, w = 9 + G.R() * 2.5, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xe8e2dc })); sp.center.set(.5, .1); sp.scale.set(w * (G.R() < .5 ? -1 : 1), w * im.height / im.width, 1); sp.position.set(x + dx, .1, z + dz); scene.add(sp); G.deer.push({ spr: sp, x: x + dx, z: z + dz, flee: 0 }); } } }
function updateDeer(dt) { if (!G.deer) return; for (const d of G.deer) { if (d.gone) continue; const dx = d.x - veh.x, dz = d.z - veh.z, L = Math.hypot(dx, dz) || 1; if (!d.flee && L < 48) { d.flee = 2.6; d.vx = dx / L * 16; d.vz = dz / L * 16; d.spr.scale.x = Math.abs(d.spr.scale.x) * (Math.sign((d.vx * camera.matrixWorld.elements[0] + d.vz * camera.matrixWorld.elements[2])) || 1); }
    if (d.flee) { d.flee -= dt; d.x += d.vx * dt; d.z += d.vz * dt; d.spr.position.set(d.x, .1 + Math.abs(Math.sin(d.flee * 9)) * .9, d.z); if (d.flee < .7) { d.spr.material.transparent = true; d.spr.material.opacity = Math.max(0, d.flee / .7); } if (d.flee <= 0) { d.gone = true; scene.remove(d.spr); } } } }
// wading birds flying over: white egrets and pink spoonbills in loose flocks, wings flapping
const BIRDTEX = {}; function birdTex(col, up) { const k = col + up; if (BIRDTEX[k]) return BIRDTEX[k]; BIRDTEX[k] = canvasTex(128, 64, (g, w, h) => { g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.beginPath(); g.ellipse(64, 34, 22, 7, -.08, 0, 7); g.fill(); g.lineWidth = 3; g.beginPath(); g.moveTo(84, 31); g.quadraticCurveTo(96, 22, 104, 26); g.stroke(); g.fillStyle = '#e0b020'; g.beginPath(); g.moveTo(104, 24); g.lineTo(122, 28); g.lineTo(104, 29); g.fill(); g.strokeStyle = '#333'; g.lineWidth = 2; g.beginPath(); g.moveTo(44, 36); g.lineTo(8, 40); g.stroke(); g.fillStyle = col; g.beginPath(); if (up) { g.moveTo(52, 30); g.quadraticCurveTo(46, 4, 30, 2); g.quadraticCurveTo(62, 12, 74, 30); } else { g.moveTo(52, 36); g.quadraticCurveTo(46, 58, 30, 62); g.quadraticCurveTo(62, 52, 74, 36); } g.fill(); }); return BIRDTEX[k]; }
/* Back the Bunnies blimp: one per night, slowly circling the whole map; the picture shown depends on which side of it the camera sees */
function seedBlimp() { if (!G) return; if (G.blimp) scene.remove(G.blimp.spr); const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['blimp-side'], color: 0xdfe3ec, fog: false, depthWrite: false })); spr.renderOrder = 2; scene.add(spr); G.blimp = { spr, t: G.R() * Math.PI * 2, dir: G.R() < .5 ? 1 : -1, cx: veh.x, cz: veh.z, r: 520, y: 38 + G.R() * 8, nm: '' }; updateBlimp(0); }
function updateBlimp(dt) { const b = G && G.blimp; if (!b) return; /* it circles a point that drifts after the player, so it stays in the sky overhead */ { const dx = veh.x - b.cx, dz = veh.z - b.cz, L = Math.hypot(dx, dz); if (L > 150) { const m = Math.min(L - 150, 9 * dt); b.cx += dx / L * m; b.cz += dz / L * m; } } b.t += b.dir * 14 * dt / b.r; const x = b.cx + Math.cos(b.t) * b.r, z = b.cz + Math.sin(b.t) * b.r, tx = -Math.sin(b.t) * b.dir, tz = Math.cos(b.t) * b.dir, tl = Math.hypot(tx, tz) || 1, hx = tx / tl, hz = tz / tl; b.spr.position.set(x, b.y + Math.sin(G.t * .3) * 2, z); b.x = x; b.z = z;
  const cx = camera.position.x - x, cz = camera.position.z - z, c = (hx * cx + hz * cz) / (Math.hypot(cx, cz) || 1), e = camera.matrixWorld.elements, noseRight = hx * e[0] + hz * e[2] > 0, v = c > .87 ? 'front' : c > .35 ? 'qfront' : c > -.35 ? 'side' : c > -.87 ? 'qrear' : 'rear';
  let nm = 'blimp-' + v; if (noseRight && (v === 'side' || v === 'qfront')) nm += '-m'; if (noseRight && v === 'qrear') nm = 'blimp-side-m';
  if (nm !== b.nm && TEX[nm] && TEX[nm].image) { b.nm = nm; b.spr.material.map = TEX[nm]; b.spr.material.needsUpdate = true; const im = TEX[nm].image, k = 80 / 887; b.spr.scale.set(im.width * k, im.height * k, 1); } }
function updateBirds(dt) { if (!G) return; G.flocks = G.flocks || []; if ((G.nextFlock = (G.nextFlock === undefined ? 8 : G.nextFlock) - dt) <= 0) { G.nextFlock = 16 + G.R() * 14; const pink = G.R() < .3, col = pink ? '#f2a0b8' : '#f4f4ee', n = 3 + (G.R() * 6 | 0), a = veh.h + (G.R() - .5) * 1.4, d = 160 + G.R() * 80, cx = veh.x + Math.sin(a) * d, cz = veh.z + Math.cos(a) * d, dir = veh.h + (G.R() < .5 ? 1 : -1) * Math.PI / 2 + (G.R() - .5) * .6, vx = Math.sin(dir) * 13, vz = Math.cos(dir) * 13, y = 26 + G.R() * 18, birds = [];
    for (let i = 0; i < n; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: birdTex(col, 1), fog: false, color: 0xdddddd })); sp.scale.set(4.2, 2.1, 1); scene.add(sp); birds.push({ sp, ox: -vx / 13 * i * 5 + (G.R() - .5) * 6, oz: -vz / 13 * i * 5 + (G.R() - .5) * 6, oy: (G.R() - .5) * 3, ph: G.R() * 6, col }); } G.flocks.push({ birds, x: cx - vx * 7, z: cz - vz * 7, y, vx, vz, t: 15 }); }
  const now = performance.now() * .001, e = camera.matrixWorld.elements; for (const f of G.flocks) { f.t -= dt; f.x += f.vx * dt; f.z += f.vz * dt; const right = f.vx * e[0] + f.vz * e[2] >= 0; for (const b of f.birds) { b.sp.position.set(f.x + b.ox, f.y + b.oy + Math.sin(now * 2 + b.ph) * .6, f.z + b.oz); const up = Math.sin(now * 9 + b.ph) > 0; b.sp.material.map = birdTex(b.col, up ? 1 : 0); b.sp.scale.x = 4.2 * (right ? 1 : -1); } if (f.t <= 0) f.birds.forEach(b => scene.remove(b.sp)); } G.flocks = G.flocks.filter(f => f.t > 0); }
// wading birds: anhinga, wood stork, purple gallinule, snowy egret, white ibis, great egret, great blue heron, roseate spoonbill
const WADERS = [['anhinga', 8.5], ['woodstork', 10], ['gallinule', 5.2], ['snowyegret', 7.6], ['ibis', 7], ['greategret', 10.5], ['heron', 11.5], ['spoonbill', 8.8]];
function seedWaders() { if (!G) return; (G.waders || []).forEach(b => scene.remove(b.spr)); G.waders = []; const want = LOC.boatOnly ? 90 : 70;
  for (let t = 0; t < 20000 && G.waders.length < want; t++) { const x = 90 + G.R() * (W - 180), z = 90 + G.R() * (H - 180), wet = wetAt(x, z), edge = [[24, 0], [-24, 0], [0, 24], [0, -24]].some(([a, b]) => wetAt(x + a, z + b) !== wet); if (!(edge || (wet && G.R() < .35))) continue; if (onRoad(x, z) || Math.hypot(x - veh.x, z - veh.z) < 60 || G.systems.some(s => Math.hypot(s.x - x, s.z - z) < 25)) continue;
    const n = 1 + (G.R() < .4 ? G.R() * 4 | 0 : 0); for (let k = 0; k < n && G.waders.length < want; k++) { const sp = WADERS[G.R() * WADERS.length | 0], tex = TEX['bd-' + sp[0]], im = tex.image, h = sp[1] * (.9 + G.R() * .25), w = h * im.width / im.height, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xe6e2e6 })); s.center.set(.5, .08); s.scale.set(w * (G.R() < .5 ? -1 : 1), h, 1); const px = x + (G.R() - .5) * 14, pz = z + (G.R() - .5) * 14; s.position.set(px, .08, pz); scene.add(s); G.waders.push({ spr: s, x: px, z: pz, up: 0, sp: sp[0] }); } } }
/* wading birds take off when startled: a quick crouch, then they flap away and climb, and nearby birds go up with them */
const WADER_COL = { anhinga: '#2b2b2b', woodstork: '#f1f1ec', gallinule: '#4b3fb0', snowyegret: '#f7f7f2', ibis: '#f7f7f2', greategret: '#f7f7f2', heron: '#8d9caa', spoonbill: '#f2a0b8' };
function flushWader(b, from) { if (b.up || b.gone) return; const dx = b.x - from.x, dz = b.z - from.z, L = Math.hypot(dx, dz) || 1, a = Math.atan2(dx / L, dz / L) + (G.R() - .5) * .8, sp = 9 + G.R() * 4; b.up = .001; b.vx = Math.sin(a) * sp; b.vz = Math.cos(a) * sp; b.top = 9 + G.R() * 8; b.ph = G.R() * 6; }
function updateWaders(dt) { if (!G.waders) return; const e = camera.matrixWorld.elements, now = performance.now() * .001; let squawk = false;
  for (const b of G.waders) { if (b.gone) continue; const dx = b.x - veh.x, dz = b.z - veh.z, L = Math.hypot(dx, dz) || 1;
    if (!b.up && L < (Math.abs(veh.v) > 15 ? 42 : 30)) { flushWader(b, veh); squawk = true; G.waders.forEach(o => { if (!o.up && Math.hypot(o.x - b.x, o.z - b.z) < 22) { o.wait = .15 + G.R() * .5; flushWader(o, veh); } }); }
    if (!b.up) continue; if (b.wait > 0) { b.wait -= dt; continue; } b.up += dt; const s = b.spr;
    if (b.up < .2) { s.scale.y = b.h0 = b.h0 || s.scale.y; s.scale.y = b.h0 * (1 - b.up * .6); continue; } /* crouch before the jump */
    if (!b.fly) { b.fly = true; const sp = b.sp || 'ibis', col = WADER_COL[sp] || '#f4f4ee', span = Math.max(5, (b.h0 || 8) * .9); s.material.map = birdTex(col, 1); s.material.needsUpdate = true; s.center.set(.5, .5); s.scale.set(span, span / 2, 1); b.col = col; b.span = span; s.material.color.setHex(0xe8e8e8); }
    const t = b.up - .2; b.x += b.vx * dt * Math.min(1, .3 + t); b.z += b.vz * dt * Math.min(1, .3 + t); const y = Math.min(b.top, 1.5 + b.top * (1 - Math.exp(-t * .9))); s.position.set(b.x, y + Math.sin(now * 3 + b.ph) * .3, b.z);
    const flapUp = Math.sin(now * (t < 1.2 ? 16 : 10) + b.ph) > 0; s.material.map = birdTex(b.col, flapUp ? 1 : 0); s.scale.x = b.span * ((b.vx * e[0] + b.vz * e[2]) >= 0 ? 1 : -1);
    if (t > 4.5) { s.material.transparent = true; s.material.opacity = Math.max(0, 1 - (t - 4.5) / 1.5); } if (t > 6) { b.gone = true; scene.remove(s); } }
  if (squawk && sfx.flap) sfx.flap(); }
// gator heads resting in the open water and canals all night
function seedGators() { if (!G) return; G.heads = LOC.boatOnly ? 80 : 60; for (let n = 0, t = 0; n < G.heads && t < 4000; t++) { const x = 80 + G.R() * (W - 160), z = 80 + G.R() * (H - 160); if (!deepWet(x, z) || Math.hypot(x - veh.x, z - veh.z) < 120 || G.systems.some(s => Math.hypot(s.x - x, s.z - z) < 30)) continue; spawnWild(x, z, true, true, true); n++; } }
function spawnLoose(x, z, opening) {
  const kind = G.R() < .65 || opening ? (G.R() < .5 ? 'py-crossing' : 'py-crossing-diagonal') : 'py-warming-coiled', tex = TEX[kind], img = tex.image, len = kind === 'py-warming-coiled' ? 7.6 : 10.8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len * img.height / img.width * (kind === 'py-warming-coiled' ? 1.8 : 2.4)), new THREE.MeshBasicMaterial({ map: tex, color: 0xd8ccb8, transparent: true, alphaTest: .3, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; const crossing = kind !== 'py-warming-coiled'; m.rotation.z = crossing ? 0 : G.R() * 6; scene.add(m);
  const dir = G.R() < .5 ? 1 : -1; G.loose = { x, z, mesh: m, dx: 0, dz: crossing ? dir * .6 : 0, life: opening ? 25 : 12, life2: 40, seen: false, len: pyLen(G.R) };
  if (crossing) m.rotation.z = 0; // body lies east-west, slithers north/south across the road
}
function spawnCar(x, dir) { const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.3, 4.5), new THREE.MeshLambertMaterial({ color: [0x3a3f4a, 0x6b1d1d, 0x1d2f55, 0x5a5040][G.R() * 4 | 0] })); scene.add(body); G.cars.push({ x, z: 0, dir, body, g1: glow(0xfff4d8, 2.6), g2: glow(0xfff4d8, 2.6) }); }

/* storm */
let rain, stormLevel = 0, nextBolt = 0;
function buildRain() { const n = 1600, p = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = (Math.random() - .5) * 80, y = Math.random() * 40, z = (Math.random() - .5) * 80; p.set([x, y, z, x + .15, y - 1.1, z], i * 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaac4ff, transparent: true, opacity: 0, fog: false })); rain.frustumCulled = false; scene.add(rain); }
/* keep the storm going on the catch screen: the 3D rain keeps falling and a rain layer streaks over the close-up pictures */
let CRC = null, CRD = null; function capRain(dt) { const cv = $('capRain'); if (!cv) return; const on = stormLevel > .05; cv.style.display = on ? '' : 'none'; if (!on) return;
  if (rain && rain.visible) { rain.position.set(camera.position.x, 0, camera.position.z); const p = rain.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 6) { p[i + 1] -= 34 * dt; p[i + 4] -= 34 * dt; if (p[i + 4] < 0) { p[i + 1] += 40; p[i + 4] += 40; } } rain.geometry.attributes.position.needsUpdate = true; }
  const W = innerWidth, H = innerHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } if (!CRD || CRD.length !== 260) CRD = Array.from({ length: 260 }, () => [Math.random() * W, Math.random() * H, .6 + Math.random() * .8]);
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); g.fillStyle = `rgba(20,30,55,${.16 * stormLevel})`; g.fillRect(0, 0, W, H); g.strokeStyle = `rgba(190,210,255,${.5 * stormLevel})`; g.lineWidth = 1.3; g.beginPath(); const n = Math.round(260 * stormLevel);
  for (let i = 0; i < n; i++) { const d = CRD[i], v = 900 * d[2]; d[1] += v * dt; d[0] -= v * .12 * dt; if (d[1] > H) { d[1] = -20; d[0] = Math.random() * (W + 60); } g.moveTo(d[0], d[1]); g.lineTo(d[0] + 3 * d[2], d[1] - 22 * d[2]); } g.stroke(); }
function updateStorm(dt, on) {
  stormLevel = clamp(stormLevel + (on ? dt / 6 : -dt / 8), 0, 1); scene.fog.density = FOG0 + stormLevel * .005; rain.material.opacity = stormLevel * .45; rain.visible = stormLevel > .01; SKY.stars.visible = stormLevel < .3; SKY.moon.visible = stormLevel < .5;
  if (rain.visible) { rain.position.set(camera.position.x, 0, camera.position.z); const p = rain.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 6) { p[i + 1] -= 34 * dt; p[i + 4] -= 34 * dt; if (p[i + 4] < 0) { p[i + 1] += 40; p[i + 4] += 40; } } rain.geometry.attributes.position.needsUpdate = true; }
  if (AU.rainG) AU.rainG.gain.value = stormLevel * .12;
  if (on && stormLevel > .5) { nextBolt -= dt; if (nextBolt <= 0) { nextBolt = 3 + Math.random() * 6; const fl = $('flash'); fl.style.transition = 'none'; fl.style.opacity = .25; hemi.intensity = 3; GRADE.uniforms.uFlash.value = .35; setTimeout(() => { fl.style.transition = 'opacity .5s'; fl.style.opacity = 0; hemi.intensity = .9; GRADE.uniforms.uFlash.value = 0; }, 110); setTimeout(sfx.thunder, 400 + Math.random() * 1500); } }
  if (G && on && !G.stormMsg) { G.stormMsg = 1; flashMsg('Storm rolling in · low spots are flooding', 2.4, '#9fc6ff'); }
  if (G && !on && G.stormMsg === 1 && G.storm && G.t > G.storm.t0 + G.storm.dur) { G.stormMsg = 2; flashMsg('Storm passing · pythons come out to warm up', 2.4, '#ffcf8a'); }
}

/* ============ capture ============ */
let CAP = null; const capImg = $('capImg'), swipe = $('swipe'), fp = $('fp'), fpSnake = $('fpSnake'), fpBg = $('fpBg'), hands = $('hands'), meter = $('meter'), bull = $('bull');
/* ---- system failure & replacement ---- */
let REP = null;
function failSystem() { const c = G.systems.filter(s => s.online && !G.alerts.some(a => a.sy === s)); if (!c.length) return; const sy = c[G.R() * c.length | 0]; sy.online = false; sy.broken = true; sy.led.visible = false; sy.beam.visible = false; sy.spr.material.color.setHex(0x553333); sfx.bad(); if (G.reps > 0 && !REP && state === 'race') { state = 'paused'; $('dqTitle').textContent = '⚠ Smart Decoy System Down'; $('dqTxt').textContent = 'System ' + sy.n + ' is down. Deploy a new one? You have ' + G.reps + ' left.'; $('dqGo').textContent = 'Yes'; $('dqNo').textContent = 'No'; show('dq'); $('dqGo').onclick = () => { show('dq', false); state = 'race'; $('bRep').onclick(); }; $('dqNo').onclick = () => { show('dq', false); state = 'race'; flashMsg('System ' + sy.n + ' is down · tap Fix anytime to replace it', 2.2, '#ff8a8a'); }; } else flashMsg('⚠ System ' + sy.n + ' went down!' + (G.reps > 0 ? ' Tap Fix to replace it' : ''), 2.4, '#ff8a8a'); }
function bestNewSpot() { let best = null; for (let k = 0; k < 400; k++) { const x = 100 + G.R() * (W - 200), z = 100 + G.R() * (H - 200); if (validSpot(x, z)) continue; if (G.systems.some(s => Math.hypot(s.x - x, s.z - z) < 260)) continue; const v = trueA(x, z); if (!best || v > best.v) best = { x, z, v }; } return best; }
function updRepBtn() { const b = $('bRep'); if (!b || !G) return; const broken = G.systems.some(s => s.broken), txt = '<b>🔧</b>Fix (' + G.reps + ')'; if (b.innerHTML !== txt) b.innerHTML = txt; b.disabled = !(G.reps > 0 && !REP && broken); b.classList.toggle('alert', broken && G.reps > 0); }
$('bRep').onclick = () => { if (!G || G.reps <= 0 || REP || state !== 'race') return; const broken = G.systems.find(s => s.broken); let tgt;
  if (!broken) return; tgt = { x: broken.x, z: broken.z, sy: broken };
  G.reps--; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['drone-carrying-side'], color: 0xe8e4f0, fog: false })); sp.scale.set(9, 8.25, 1); sp.center.set(.5, .3); scene.add(sp);
  REP = { sp, x: veh.x, z: veh.z, y: 2.4, tgt, phase: 'up', lamp: glow(0x3a7bff, 3) }; flashMsg(broken ? '🔧 Replacement drone lifting off with a new system for System ' + broken.n : '🔧 Drone lifting off with a new system', 2, '#7ea2ff'); sfx.tick(); updRepBtn(); };
function updateRep(dt) { const d = REP; if (!d) return; const t = d.tgt;
  if (d.phase === 'up') { d.hov = (d.hov || 0) + dt; const fx = Math.sin(veh.h), fz = Math.cos(veh.h), hx = veh.x + fx * 12 + fz * 11, hz = veh.z + fz * 12 - fx * 11; d.x += (hx - d.x) * Math.min(1, dt * 2); d.z += (hz - d.z) * Math.min(1, dt * 2); d.y += (7.5 - d.y) * Math.min(1, dt * 2); if (d.hov > 3) { d.phase = 'fly'; d.ft = 0; flashMsg('🔧 Replacement drone heading out', 1.2, '#7ea2ff'); } }
  else if (d.phase === 'fly') { d.ft += dt; d.y += (Math.min(40, 7.5 + d.ft * d.ft * 1.2) - d.y) * Math.min(1, dt * 2); const dx = t.x - d.x, dz = t.z - d.z, L = Math.hypot(dx, dz), st = Math.min(L, Math.min(140, 8 + d.ft * d.ft * 9) * dt); if (L > 1) { d.x += dx / L * st; d.z += dz / L * st; } else d.phase = 'down'; }
  else if (d.phase === 'down') { d.y -= 16 * dt; if (d.y <= 2.6) {
      if (t.sy) { t.sy.online = true; t.sy.broken = false; t.sy.spr.material.color.setHex(0xb0aab8); flashMsg('🔧 System ' + t.sy.n + ' is back online!', 2, '#7ea2ff'); }
      else { const n = G.systems.length + 1, sy = makeSystem(t.x, t.z, n); G.systems.push(sy); flashMsg('🔧 New System ' + n + ' deployed!', 2, '#7ea2ff'); }
      sfx.good(); d.sp.material.map = TEX['drone-empty']; d.sp.scale.set(6, 1.37, 1); d.sp.center.set(.5, .5); d.phase = 'home'; } }
  else if (d.phase === 'home') { if (Math.hypot(veh.x - d.x, veh.z - d.z) > 6) d.y += (40 - d.y) * Math.min(1, dt); const hx = veh.x, hz = veh.z, dx = hx - d.x, dz = hz - d.z, L = Math.hypot(dx, dz), st = Math.min(L, 170 * dt); if (L > 3) { d.x += dx / L * st; d.z += dz / L * st; } else { d.y -= 14 * dt; if (d.y < 2.4) { scene.remove(d.sp, d.lamp); REP = null; updRepBtn(); flashMsg('🔧 Drone back in the bed', 1.2, '#7ea2ff'); return; } } }
  d.sp.position.set(d.x, d.y, d.z); d.lamp.position.set(d.x, d.y - 1, d.z); }
/* ---- drone launch: capture the furthest lit system automatically ---- */
let DRONE = null;
function droneTarget() { if (!G) return null; let best = null; for (const a of G.alerts) { if (a.drone || a.pre > 0) continue; const d = Math.hypot(veh.x - a.sy.x, veh.z - a.sy.z); if (!best || d > best.d) best = { a, d }; } const m = G.alerts.find(a => a.trophy && !a.drone && !(a.pre > 0)); if (m) best = { a: m, d: Math.hypot(veh.x - m.sy.x, veh.z - m.sy.z) }; return best; }
function updDroneBtn() { const b = $('bDrone'); if (!b || !G) return; const t = droneTarget(), txt = '<b>🛸</b>Drone (' + G.drones + ')'; if (b.innerHTML !== txt) b.innerHTML = txt; b.disabled = !(G.drones > 0 && t && !DRONE); }
$('bDrone').onclick = () => { const t = droneTarget(); if (!t || G.drones <= 0 || DRONE || state !== 'race') return; launchDrone(t.a); flashMsg('🛸 Capture drone sent to System ' + t.a.sy.n + ' · ' + G.drones + ' left', 2, '#3ddc84'); };
function askDrone(t) { state = 'paused'; $('dqTxt').textContent = '3 systems are lit! Send a drone to System ' + t.a.sy.n + ', ' + MI(t.d) + ' away (the furthest)? It captures the python for maximum points. You have ' + G.drones + ' left.'; show('dq'); $('dqGo').onclick = () => { show('dq', false); state = 'race'; launchDrone(t.a); }; $('dqNo').onclick = () => { show('dq', false); state = 'race'; }; }
function launchDrone(a) { G.drones--; a.drone = true; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['drone-empty'], color: 0xe8e4f0, fog: false })); sp.scale.set(6, 1.37, 1); sp.center.set(.5, .5); scene.add(sp); const fx = Math.sin(veh.h), fz = Math.cos(veh.h);
  DRONE = { a, sp, x: veh.x - fx * 2, z: veh.z - fz * 2, y: veh === truck ? 3.5 : 2.5, t: 0, phase: 'lift', lamp: glow(0x3ddc84, 3), spd: 120 }; sfx.tick(); flashMsg('🛸 Drone lifting off for System ' + a.sy.n, 1.8, '#3ddc84'); updDroneBtn(); }
function droneBox(html) { const b = $('droneBox'); b.innerHTML = html; b.classList.remove('hidden'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('hidden'), 4200); }
function updateDrone(dt) { const d = DRONE; if (!d) return; d.t += dt; const a = d.a, fx = Math.sin(veh.h), fz = Math.cos(veh.h);
  if (d.phase === 'lift' || d.phase === 'hover') { // rise out of the bed and hover ahead of the vehicle where the camera can see it
    const tx = veh.x + fx * 12 + fz * 5, tz = veh.z + fz * 12 - fx * 5, ty = 7 + Math.sin(d.t * 3) * .5; d.x += (tx - d.x) * Math.min(1, dt * 2.5); d.z += (tz - d.z) * Math.min(1, dt * 2.5); d.y += (ty - d.y) * Math.min(1, dt * 2.2);
    if (d.phase === 'lift' && d.t > 1) { d.phase = 'hover'; d.ht = 0; } if (d.phase === 'hover' && (d.ht += dt) > 2.4) { if (!G.alerts.includes(a)) { d.phase = 'back'; } else { const L = Math.hypot(a.sy.x - d.x, a.sy.z - d.z); d.spd = clamp(L / Math.max(4, a.rem - 3), 110, 500); d.phase = 'fly'; flashMsg('🛸 Drone launched!', 1.2, '#3ddc84'); } } }
  else if (d.phase === 'fly') { d.y += (45 - d.y) * Math.min(1, dt * 1.5); if (!G.alerts.includes(a)) { d.phase = 'back'; } else { const dx = a.sy.x - d.x, dz = a.sy.z - d.z, L = Math.hypot(dx, dz), st = Math.min(L, d.spd * dt); if (L > 1) { d.x += dx / L * st; d.z += dz / L * st; } else d.phase = 'down'; } }
  else if (d.phase === 'down') { d.y -= 22 * dt; if (d.y <= 4) { d.pts = 100 + Math.round(ALERT_T * 2) + 25 + 25 + (a.trophy ? MEGA_PTS : 0); d.mega = !!a.trophy; if (a.trophy) G.trophies = (G.trophies || 0) + 1; d.sys = a.sy.n; d.ok = true; G.caught++; a.sy.caps++; G.alerts = G.alerts.filter(q => q !== a); sfx.good(); flashMsg('🛸 Python captured at System ' + a.sy.n + '! Drone returning', 2, '#3ddc84'); d.phase = 'back'; d.spd = 160; d.sp.material.map = TEX['drone-bag']; d.sp.scale.set(6, 4.57, 1); d.sp.center.set(.5, .7); } }
  else if (d.phase === 'back') { const hx = veh.x + fx * 12 + fz * 5, hz = veh.z + fz * 12 - fx * 5; d.y += (8 - d.y) * Math.min(1, dt * .8); const dx = hx - d.x, dz = hz - d.z, L = Math.hypot(dx, dz), st = Math.min(L, Math.max(d.spd, Math.abs(veh.v) + 40) * dt); if (L > 6) { d.x += dx / L * st; d.z += dz / L * st; if (L < 260 && !d.seen) { d.seen = true; flashMsg('🛸 Drone returning', 1.4, '#3ddc84'); } } else { d.phase = 'land'; d.lt = 0; } }
  else if (d.phase === 'land') { d.lt += dt; const bx = veh.x - fx * 2, bz = veh.z - fz * 2, k = Math.min(1, dt * (d.lt < 1.6 ? 1.2 : 3)); const tx = d.lt < 1.6 ? veh.x + fx * 12 + fz * 5 : bx, tz = d.lt < 1.6 ? veh.z + fz * 12 - fx * 5 : bz, ty = d.lt < 1.6 ? 7 + Math.sin(d.t * 3) * .4 : (veh === truck ? 3.5 : 2.5); d.x += (tx - d.x) * k; d.z += (tz - d.z) * k; d.y += (ty - d.y) * k; if (d.lt < 2.6) { d.sp.position.set(d.x, d.y, d.z); d.lamp.position.set(d.x, d.y - 1.5, d.z); return; } else {
      scene.remove(d.sp, d.lamp); DRONE = null; if (d.ok) { logEvt(true, 'System ' + d.sys, (d.a && d.a.len) || null, d.pts, 'Drone', (d.mega ? '🚨 Mega +500 · ' : '') + 'Capture drone'); G.score += d.pts; droneBox('<b>🛸 Drone mission complete</b><span>' + (d.mega ? 'MEGA python' : 'Python') + ' captured at System ' + d.sys + '</span><em>+' + d.pts + ' points</em>'); sfx.good(); } else droneBox('<b>🛸 Drone returned</b><span>That python was already handled.</span>'); updDroneBtn(); return; } }
  d.sp.position.set(d.x, d.y, d.z); d.lamp.position.set(d.x, d.y - 1.5, d.z); d.sp.material.rotation = Math.sin(d.t * 3) * .05; }
const MI = m => { const mi = m / 1609.34; return mi < .1 ? Math.round(m * 3.281 / 10) * 10 + ' ft' : mi.toFixed(1) + ' mi'; };

// Remove scenery standing between the capture camera and the target, so the trap or python is fully visible with brush still around it.
function clearSightLine(sx, sz, dx, dz) { CAP.vegHidden = []; const o = new THREE.Object3D(), M = new THREE.Matrix4();
  for (const v of VEGS) { let dirty = false; v.list.forEach((it, i) => { const ox = it.x - sx, oz = it.z - sz, along = -(ox * dx + oz * dz), lat = Math.abs(ox * dz - oz * dx), w = 1.9 + Math.max(0, along) * .09 + (v.hw > 2 ? v.hw * (it.k || 1) * .9 : 0);
      if ((along > -.9 && along < 27 && lat < w) || Math.hypot(ox, oz) < 1.5) { v.im.getMatrixAt(i, M); CAP.vegHidden.push([v.im, i, M.clone()]); o.position.set(it.x, -50, it.z); o.scale.setScalar(.001); o.updateMatrix(); v.im.setMatrixAt(i, o.matrix); dirty = true; } });
    if (dirty) v.im.instanceMatrix.needsUpdate = true; }
  if (CAP.sy) CAP.sy.tufts.forEach(t => { const ox = t.position.x - sx, oz = t.position.z - sz, along = -(ox * dx + oz * dz); t.visible = !(along > -.6 && Math.abs(ox * dz - oz * dx) < 1.9); }); }
function restoreSightLine() { if (!CAP || !CAP.vegHidden) return; const ims = new Set(); CAP.vegHidden.forEach(([im, i, m]) => { im.setMatrixAt(i, m); ims.add(im); }); ims.forEach(im => im.instanceMatrix.needsUpdate = true); CAP.vegHidden = null; }
function startCapture(target) {
  state = 'capture'; veh.v = 0; Object.assign(input, { l: 0, r: 0, brake: 0, go: 0, axis: 0 }); window.__steerMode && __steerMode(); setGear('D'); document.querySelectorAll('#touch button').forEach(b => b.classList.remove('on'));
  CAP = { target, len: target.kind === 'sys' ? target.a.len : target.p.len, step: 0, t: 12, miss: 0, misses: 0, bites: 0, busy: false, phase: 0, done: false, x: 0 };
  if (target.kind === 'sys') { const sy = target.a.sy; let dx = sy.x - veh.x, dz = sy.z - veh.z, L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; CAP.cam = { p: new THREE.Vector3(sy.x - dx * 3.6 - dz * 1.4, 1.25, sy.z - dz * 3.6 + dx * 1.4), l: new THREE.Vector3(sy.x - dz * 1.5, 1.05, sy.z + dx * 1.5) }; CAP.sy = sy; }
  else { const p = target.p, fx = Math.sin(veh.h), fz = Math.cos(veh.h); CAP.cam = { p: new THREE.Vector3(p.x - fx * 3.5, 1.2, p.z - fz * 3.5), l: new THREE.Vector3(p.x + fx * 10, .9, p.z + fz * 10) }; }
  { let sx, sz, dx, dz; if (target.kind === 'sys') { const sy = target.a.sy; dx = sy.x - veh.x; dz = sy.z - veh.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; sx = sy.x; sz = sy.z; let best = 1e9; for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a); for (let r = 40; r < 420 && r < best; r += 20) { const x = sx + ux * r, z = sz + uz * r; if (isWater(x, z) || inCanal(x, z)) { best = r; dx = ux; dz = uz; break; } } } } else { dx = Math.sin(veh.h); dz = Math.cos(veh.h); sx = target.p.x; sz = target.p.z; }
    const base = new THREE.Vector3(sx, 0, sz), shooter = new THREE.Vector3(sx - dx * 24, 6.5, sz - dz * 24), vd = base.clone().sub(shooter).setY(0).normalize(), R = new THREE.Vector3(vd.z, 0, -vd.x); CAP.rifle = { base, R, dir: vd, shooter, ax: 0, ay: 0, kick: 0, hold: false };
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX['py-full'], color: 0xc8c0b8 })); sp.center.set(.5, 0); sp.scale.set(HW, HS, 1); CAP.rifle.head = { x: HW * BU, y: HS * BV };
    if (CAP.sy) { const V = TRAPV[TRAPI++ % 3]; sp.material.map = TEX['trap-py-' + V.k]; sp.material.color.setHex(0xe2dde6); sp.scale.set(V.w, V.h, 1); sp.center.set(V.cx, 0); CAP.rifle.head = { x: V.hx, y: V.hy }; CAP.sy.spr.visible = false; if (CAP.sy.pyS) CAP.sy.pyS.visible = false; }
    if (target.kind === 'sys' && target.a.trophy) { const k = 1.45; sp.scale.multiplyScalar(k); sp.scale.z = 1; CAP.rifle.head = { x: CAP.rifle.head.x * k, y: CAP.rifle.head.y * k }; sp.material.color.setHex(0xf0e2c8); } /* a mega python is visibly bigger */ sp.material.depthTest = false; sp.material.depthWrite = false; sp.renderOrder = 999; scene.add(sp); CAP.rifle.spr = sp; { const sh = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .45, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.scale.set(CAP.sy ? 1.25 : 1.6, CAP.sy ? .85 : .8, 1); sh.position.set(sx, .03, sz); scene.add(sh); CAP.rifle.shadow = sh; } clearSightLine(sx, sz, dx, dz); }
  if (target.kind === 'sys') G.alerts = G.alerts.filter(a => a !== target.a); else { scene.remove(target.p.mesh); G.loose = null; }
  show('hud', false); $('touch').style.display = 'none'; $('msg').style.opacity = 0; head.intensity = 2.6; show('cap'); $('capRes').innerHTML = ''; setCapStep(0);
}
const IMGXY = (fx, fy) => { const W = innerWidth, H = innerHeight, iw = 1671, ih = 941, k = Math.max(W / iw, H / ih), ox = (W - iw * k) * .5, oy = (H - ih * k) * (CAP && CAP.oy != null ? CAP.oy : CAP && CAP.step >= 2 ? .12 : .55), sc = (CAP && CAP.sc) || 1; const x = ox + fx * iw * k, y = oy + fy * ih * k; return [W * .5 + (x - W * .5) * sc, H * .4 + (y - H * .4) * sc, k * sc]; };
const MEGA_BODY = [[.47, .79], [.36, .62], [.6, .66]], STAGE_T = { 1: 12, 2: 10, 3: 10 }, NECK_READY = [.632, .43], BODY_NECK = [.47, .79], HS = 1.69, HW = HS * 1360 / 838, BU = .1721, BV = .9081, BRAIN_READY = [.503, .295], BRAIN_GRAB = [.468, .175];
const rifleOn = () => CAP && CAP.rifle && CAP.mode !== 'grab' && CAP.step <= 1;
const tgt = $('tgt'), dot = $('dot'), bAct = $('bFire');
function curHunter() { let k = null; try { k = (typeof GAR !== 'undefined' && GAR.hunter) || localStorage.getItem('mpr-hunter'); } catch (e) { } return HUNTERS.find(h => h[0] === k) || HUNTERS[0]; }
function showHunter(on) { const el = $('capHunter'); if (!el) return; if (on) { const h = curHunter(); el.src = 'img/hunter-' + h[0] + '.webp?v=16'; $('capHName').textContent = h[1]; el.classList.remove('in'); $('capHWrap').classList.remove('hidden'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in'))); } else $('capHWrap').classList.add('hidden'); }
function setCapStep(n) {
  $('capStep').classList.remove('win'); $('capBar').parentElement.style.visibility = ''; CAP.step = n; CAP.phase = 0; CAP.inT = 0; CAP.st = STAGE_T[n] || 0; [swipe, bull, $('pithN'), $('hMark'), meter, $('choose'), $('capInfo'), tgt, dot, bAct].forEach(e => e.classList.add('hidden')); capImg.style.display = 'none'; showX(false);
  fp.classList.toggle('mega', !!CAP.trophy); const scope = n === 1 && CAP.mode === 'shoot'; $('scope').classList.toggle('hidden', !scope); fp.classList.toggle('hidden', n === 0 || scope);
  camera.fov = n === 0 ? 15 : scope ? 9 : 62; camera.updateProjectionMatrix();
  $('aimPt').classList.add('hidden'); showHunter(n === 0); if (n === 0) { $('missN').textContent = ''; $('choose').classList.remove('hidden'); CAP.trophy = !!(CAP.target.kind === 'sys' && CAP.target.a.trophy); $('capStep').innerHTML = CAP.trophy ? '🚨 MEGA PYTHON! ' + CAP.len + ' ft<small>+500 bonus · it fights harder: 2 head shots, or grab it in 3 spots by hand (+25)</small>' : 'Python confirmed!<small>Shoot it, or Grab it by hand for +25 points</small>'; $('capBar').style.width = '100%'; let seen = false; try { seen = localStorage.getItem('mpr-capinfo-v2') === '1'; } catch (e) {} if (!seen && !G.capInfo) { G.capInfo = true; $('capInfo').classList.remove('hidden'); } }
  if (n === 1) { tgt.classList.remove('hidden'); dot.classList.remove('hidden'); bAct.classList.remove('hidden'); updMiss(); CAP.shot1 = false;
    if (CAP.mode === 'shoot') { bAct.textContent = 'FIRE'; tgt.className = 'scopering'; $('capStep').innerHTML = CAP.trophy ? 'MEGA python · line up the shot<small>It takes two head shots to stop this one</small>' : 'Line up the shot<small>Tap FIRE when the target is centered on its head</small>'; }
    else { if (CAP.rifle.spr) { scene.remove(CAP.rifle.spr); CAP.rifle.spr = null; } fpBg.className = ''; fpBg.style.objectPosition = '50% 55%'; CAP.oy = .55; fpBg.src = 'img/cap-ready.webp?v=19'; CAP.sc = CAP.trophy ? 1.16 : 1.02; fpBg.style.transform = 'scale(' + CAP.sc + ')'; bAct.textContent = 'GRAB'; tgt.className = ''; sfx.hiss(); $('capStep').innerHTML = 'Grab the neck<small>Tap GRAB when the target is centered on its neck</small>'; } }
  if (n === 2) { tgt.className = ''; tgt.classList.remove('hidden'); dot.classList.remove('hidden'); bAct.classList.remove('hidden'); bAct.textContent = 'GRAB'; updMiss(); CAP.bodyN = 0; if (CAP.trophy) { CAP.st = 18; $('capStep').innerHTML = 'It’s huge! Grab it in 3 spots<small>MEGA python · grab 1 of 3</small>'; } else $('capStep').innerHTML = 'Now grab the body<small>Tap GRAB when the target is centered on its body</small>'; }
  if (n === 3) { if (CAP.rifle.spr) { scene.remove(CAP.rifle.spr); CAP.rifle.spr = null; } fpBg.className = 'grabbed'; fpBg.style.objectPosition = '50% 12%'; CAP.oy = .12; fpBg.src = 'img/cap-grab.webp?v=19'; CAP.sc = CAP.trophy ? 1.16 : 1.02; fpBg.style.transform = 'scale(' + CAP.sc + ')'; tgt.className = ''; tgt.classList.remove('hidden'); dot.classList.remove('hidden'); bAct.classList.remove('hidden'); bAct.textContent = 'PITH'; $('capStep').innerHTML = 'Pith it<small>Tap PITH when the target is centered on its head · 10 s</small>'; }
}
function updMiss() { $('ammo').textContent = ''; $('missN').textContent = CAP.misses ? '✕'.repeat(CAP.misses) + ' (2 = it escapes)' : ''; }
function showX(on) { document.querySelectorAll('.xeye').forEach(x => x.classList.toggle('hidden', !on)); }
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
function brainWorld() { const r = CAP.rifle, sp = r.spr; return _v.set(sp.position.x, sp.position.y + r.head.y, sp.position.z).addScaledVector(r.R, -r.head.x); }
function toScreen(v) { const p = v.clone().project(camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }
function placeEyes() { const r = CAP.rifle, sp = r.spr; if (!sp) return; const pxPerM = innerHeight / (2 * 24 * Math.tan(camera.fov * Math.PI / 360)); [[-.07, .02], [.07, .02]].forEach(([u, v], i) => { const w = _w.set(sp.position.x, sp.position.y + r.head.y + v, sp.position.z).addScaledVector(r.R, -(r.head.x + u)), [x, y] = toScreen(w), el = document.querySelectorAll('.xeye')[i]; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = el.style.height = Math.max(18, .22 * pxPerM) + 'px'; }); }
function dotInRing() { const a = dot.getBoundingClientRect(), b = tgt.getBoundingClientRect(); return Math.hypot(a.left + a.width / 2 - (b.left + b.width / 2), a.top + a.height / 2 - (b.top + b.height / 2)) < b.width / 2 + (CAP && CAP.mode === 'grab' ? 5 : -a.width * .3); }
function flashRed() { const fl = $('flash'); fl.style.background = '#c00'; fl.style.transition = 'none'; fl.style.opacity = .5; setTimeout(() => { fl.style.transition = 'opacity .4s'; fl.style.opacity = 0; setTimeout(() => fl.style.background = '', 400); }, 80); }
function flashWhite(o) { const fl = $('flash'); fl.style.background = '#fff6d0'; fl.style.transition = 'none'; fl.style.opacity = o; setTimeout(() => { fl.style.transition = 'opacity .25s'; fl.style.opacity = 0; setTimeout(() => fl.style.background = '', 260); }, 50); }
function act() {
  if (!CAP || CAP.done || CAP.busy) return; const hit = dotInRing() || (CAP.inT && performance.now() - CAP.inT < 140);
  if (CAP.step === 1 && CAP.mode === 'shoot') { CAP.rifle.kick = 1; sfx.thud(); flashWhite(.55);
    if (hit && CAP.trophy && !CAP.shot1) { CAP.shot1 = true; sfx.good(); flashWhite(.8); $('capStep').innerHTML = 'Hit! It’s still fighting<small>MEGA python · one more head shot</small>'; return; }
    if (hit) { CAP.busy = true; CAP.rifle.dead = true; $('capStep').innerHTML = 'Head shot!'; sfx.good(); showX(true); placeEyes(); setTimeout(() => { if (CAP && !CAP.done) { CAP.busy = false; showX(false); setCapStep(3); } }, 1100); }
    else miss('Missed the shot!'); return; }
  if (CAP.step === 1) { CAP.busy = true; fpBg.className = 'reach';
    if (hit) { sfx.thud(); setTimeout(() => { if (!CAP || CAP.done) return; fpBg.className = ''; fpBg.style.objectPosition = '50% 80%'; CAP.oy = .8; fpBg.src = 'img/cap-neck.webp?v=19'; tgt.classList.add('hidden'); $('aimPt').classList.add('hidden'); setTimeout(() => { if (CAP && !CAP.done) { CAP.busy = false; setCapStep(2); } }, 550); }, 280); }
    else setTimeout(() => { if (!CAP || CAP.done) return; fpBg.className = 'bite'; flashRed(); sfx.bad(); sfx.hiss(); buzz(180); miss('Bitten!'); setTimeout(() => { if (CAP && !CAP.done) { CAP.busy = false; fpBg.className = ''; } }, 700); }, 200); return; }
  if (CAP.step === 2 && CAP.trophy && hit && (CAP.bodyN || 0) < 2) { CAP.bodyN = (CAP.bodyN || 0) + 1; sfx.thud(); buzz(60); tgt.classList.add('hit'); CAP.busy = true; setTimeout(() => { if (CAP && !CAP.done) { CAP.busy = false; tgt.classList.remove('hit'); CAP.phase = 0; $('capStep').innerHTML = 'Got it! Now grab here<small>MEGA python · grab ' + (CAP.bodyN + 1) + ' of 3</small>'; } }, 300); return; }
  if (CAP.step === 2) { if (hit) { CAP.busy = true; sfx.thud(); tgt.classList.add('hit'); setTimeout(() => { if (CAP && !CAP.done) { CAP.busy = false; tgt.classList.remove('hit'); setCapStep(3); } }, 350); } else { flashRed(); sfx.bad(); buzz(120); miss('It slipped your grip!'); } return; }
  if (CAP.step === 3) { if (hit) { CAP.busy = true; sfx.thud(); flashWhite(.35); tgt.classList.add('hit'); setTimeout(() => CAP && !CAP.done && capEnd(true), 300); } else { sfx.bad(); flashCap('Not lined up · wait for the dot'); } }
}
/* ============ skunk apes: two walk the field each game; chase one down and photograph it ============ */
const APE_PTS = { ape: 500 }, APE_FR = { ape: ['ape-1', 'ape-2', 'ape-4', 'ape-3'], canoe: ['canoe-1', 'canoe-3', 'canoe-4', 'canoe-5'] }, APE_SNAP = 5, APE_NEAR = 8, APE_SHOTS = 3, APE_T = 6, APE_SPOOK = 45, APE_RUN = 42, APE_TIRED = 9, APE_CHASE = 20;
let APEV = null; const APE_POL = ['rose', 'keisha', 'jose', 'jeanpaul', 'jackie', 'chase', 'chris', 'lily', 'bob', 'rashad', 'maria']; const APE_SELF = ['rose', 'keisha', 'jackie', 'maria', 'jeanpaul', 'chase', 'jose', 'chris', 'rashad', 'bob', 'lily'];
function apeInit() { G.apes = [{ kind: 'ape', at: MODE === 'challenge' ? 2400 + G.R() * 600 : 300 + G.R() * 120, tries: 0 }]; /* 5-7 min in Practice, 40-50 min in the 1-Hour Challenge */ }
function apeSpawn(a, near) { const canoe = veh === boat, ok = canoe ? boatOK : truckOK; /* in the airboat he paddles a canoe on the water; in the truck he walks on land */ for (let t = 0; t < 50; t++) { const ang = veh.h + (Math.random() - .5) * .8, d = near || 55 + Math.random() * 30, /* close and in front, so the player actually sees him in the dark */ x = veh.x + Math.sin(ang) * d, z = veh.z + Math.cos(ang) * d; if (x < 150 || x > W - 150 || z < 150 || z > H - 150 || !ok(x, z)) continue;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX[(canoe ? APE_FR.canoe : APE_FR[a.kind])[0]].clone(), color: 0xffffff, fog: false })); spr.material.map.needsUpdate = true; if (canoe) { spr.center.set(.5, .16); spr.scale.set(8.4, 5.2, 1); } else { spr.center.set(.5, .02); spr.scale.set(5, 7.5, 1); } spr.position.set(x, 0, z); scene.add(spr); a.tries++; a.live = { x, z, h: ang + 1.5, spr, life: 80, age: 0, chase: 0, flee: false, seed: Math.random() * 9, k: -1, canoe }; flashMsg(canoe ? '🦶 Skunk ape paddling up ahead! Get close for a photo' : '🦶 Skunk ape up ahead! Get close for a photo', 3.2, '#ffcf8a'); sfx.tick(); return true; } a.at = G.t + 12; return false; }
function apeGone(a, again) { const p = a.live; if (p) scene.remove(p.spr); a.live = null; if (again && a.tries < 8) a.at = G.t + 25 + Math.random() * 25; else a.done = true; }
function apeScan(dt) { if (!G.apes || CAP || APEV || NG) return;
  for (const a of G.apes) { if (a.done) continue; const p = a.live; if (!p) { if (G.t >= a.at && !G.apes.some(q => q.live)) apeSpawn(a); continue; }
    const dx = p.x - veh.x, dz = p.z - veh.z, d = Math.hypot(dx, dz) || 1; if (d < APE_SNAP) { veh.v = 0; veh.steer = 0; startApe(a); return; }
    if (d < APE_SPOOK && !p.flee) { p.flee = true; sfx.tick(); } p.age += dt; let sp; const ok = p.canoe ? boatOK : truckOK;
    if (p.flee) { p.chase += dt; sp = d < APE_NEAR ? 2.5 : p.chase < APE_CHASE ? APE_RUN : APE_TIRED; p.h = Math.atan2(dx, dz) + Math.sin(G.t * 1.3 + p.seed) * .45; } else { sp = p.canoe ? 3.2 : 2.6; p.h += Math.sin(G.t * .4 + p.seed) * .3 * dt; p.life -= dt; } if (p.canoe) sp = Math.min(sp, 30);
    for (const off of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) { const hh = p.h + off, lx = p.x + Math.sin(hh) * 9, lz = p.z + Math.cos(hh) * 9; if (lx > 100 && lx < W - 100 && lz > 100 && lz < H - 100 && ok(lx, lz)) { p.x += Math.sin(hh) * sp * dt; p.z += Math.cos(hh) * sp * dt; p.mh = hh; if (!p.flee) p.h = hh; break; } }
    if (p.life <= 0 || p.age > 150 || (p.flee && d > 320)) { apeGone(a, true); continue; }
    p.spr.position.set(p.x, p.canoe ? .12 + Math.sin(p.age * 2.2) * .05 : 0, p.z); const fr = p.canoe ? APE_FR.canoe : APE_FR[a.kind], k = Math.floor(p.age / (p.flee && p.chase < APE_CHASE ? (p.canoe ? .16 : .11) : (p.canoe ? .42 : .26))) % 4; if (k !== p.k) { p.k = k; p.spr.material.map.image = TEX[fr[k]].image; p.spr.material.map.needsUpdate = true; }
    const mh = p.mh ?? p.h, e = camera.matrixWorld.elements, right = Math.sin(mh) * e[0] + Math.cos(mh) * e[2] >= 0, m = p.spr.material.map; m.repeat.x = right ? 1 : -1; m.offset.x = right ? 0 : 1; } }
function startApe(a) { if (APEV) return; const canoe = !!(a.live && a.live.canoe); APEV = { a, on: true, shot: false, n: 0, canoe }; $('apeN').textContent = '📸 0 / ' + APE_SHOTS; state = 'paused'; const fr = canoe ? APE_FR.canoe : APE_FR[a.kind], img = $('apeImg'); img.classList.toggle('canoe', canoe); show('ape'); $('apeView').classList.remove('hidden'); $('apeWin').classList.add('hidden'); img.src = 'img/' + fr[0] + '.webp?v=19'; $('apeTxt').textContent = (a.kind === 'apeuf' ? '🐊 Gator Skunk Ape!' : '🦶 Skunk Ape!') + ' Take ' + APE_SHOTS + ' pictures'; sfx.trophy(); const t0 = performance.now(); let k = 0;
  const tick = () => { if (!APEV || !APEV.on || APEV.shot) return; const el = (performance.now() - t0) / 1000, left = APE_T - el; $('apeBar').style.width = clamp(left / APE_T * 100, 0, 100) + '%'; const f = Math.floor(el / (APEV.canoe ? .35 : .2)) % 4; if (f !== k) { k = f; img.src = 'img/' + fr[f] + '.webp?v=19'; } img.style.transform = 'translateX(' + (Math.sin(el * 1.5) * 16).toFixed(1) + '%)'; if (left <= 0) return endApe(false); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
function endApe(ok) { if (!APEV || APEV.shot) return; APEV.shot = true; const a = APEV.a, back = () => { show('ape', false); APEV = null; if (state === 'paused' && !$('pause').classList.contains('on') && !$('logScr').classList.contains('on')) state = 'race'; };
  if (!ok) { apeGone(a, true); back(); flashMsg('The skunk ape vanished into the swamp', 2.2, '#ffcf8a'); sfx.bad(); return; }
  apeGone(a, false); const pts = APE_PTS[a.kind], uf = a.kind === 'apeuf', h = curHunter(), nm = uf ? 'Gator Skunk Ape' : 'Skunk Ape', pol = (src, cap) => `<figure class="pf"><div class="ph"><img src="${src}" alt=""></div><figcaption>${cap}</figcaption></figure>`, pics = [{ src: APEV.canoe ? 'img/canoe-1.webp?v=19' : 'img/' + a.kind + '-front.webp?v=19', cap: APEV.canoe ? 'Skunk Ape in his canoe' : nm }, APE_POL.includes(h[0]) ? { src: `img/apepol-${h[0]}.webp?v=19`, cap: `${h[1]} &amp; the Skunk Ape`, full: true } : { src: APEV.src || $('apeImg').src, cap: 'Caught on camera' }, APE_SELF.includes(h[0]) ? { src: `img/apeself-${h[0]}.webp?v=19`, cap: `${h[1]}'s Selfie`, full: true } : { src: 'img/hunter-' + h[0] + '.webp?v=19', cap: h[1] }]; G.score += pts; G.apesShot = (G.apesShot || 0) + 1; logEvt(true, 'In the field', null, pts, 'Photo', uf ? 'Gator skunk ape' : 'Skunk ape'); 
  setTimeout(() => { $('apeView').classList.add('hidden'); $('apeWin').classList.remove('hidden'); $('apeWin').innerHTML = `<span class="stamp">Sighting Confirmed</span><span class="stamp stamp2">Field Evidence #${String(1 + (G.apesShot || 1) * 37 % 900).padStart(3, '0')}</span><span class="print" style="left:5%;top:40%;transform:rotate(-20deg)">🦶</span><span class="print" style="left:11%;top:62%;transform:rotate(-8deg)">🦶</span><span class="print" style="left:5%;top:82%;transform:rotate(-24deg)">🦶</span><span class="print" style="right:6%;top:12%;transform:rotate(18deg)">🦶</span><span class="print" style="right:11%;top:74%;transform:rotate(6deg)">🦶</span><div class="ape-ban"><b>CONGRATS!</b><span>You Confirmed Skunk Apes are Real!</span><em>+${pts} points</em></div><div class="ape-frames">${pics.map(p => p.full ? `<figure class="pf full"><img src="${p.src}" alt=""><figcaption>${p.cap}</figcaption></figure>` : pol(p.src, p.cap)).join('')}</div><div class="ape-acts"><button id="apeSave" class="btn-or">📸 Save Photos</button><button id="apeGo" class="btn-ghost">Continue ▶</button></div>`;
    $('apeSave').onclick = e => { e.stopPropagation(); clearTimeout(tm); openSaveCard(() => makeApeCard(pics), '📸 My Skunk Ape Photos', 'I confirmed skunk apes are real in Agent Hopper’s Python Run! https://' + GAME_URL, 'skunk-ape-photos.png'); };
    $('apeGo').onclick = e => { e.stopPropagation(); clearTimeout(tm); show('shareScr', false); back(); }; sfx.fanfare(); }, 220);
  const tm = setTimeout(back, 20000); }
const apeSnap = e => { e.preventDefault(); e.stopPropagation(); if (!APEV || !APEV.on || APEV.shot) return; const fl = $('apeFlash'); APEV.n++; APEV.src = $('apeImg').src; $('apeN').textContent = '📸 ' + APEV.n + ' / ' + APE_SHOTS; sfx.shutter(); buzz(40); fl.style.transition = 'none'; fl.style.opacity = 1; setTimeout(() => { fl.style.transition = 'opacity .35s'; fl.style.opacity = 0; }, 70); if (APEV.n >= APE_SHOTS) endApe(true); }; $('bClick').addEventListener('pointerdown', apeSnap); $('bShut').addEventListener('pointerdown', apeSnap);
/* ============ egg nests hidden in the field ============ */
const NEST_T = 5, EGG_PTS = 50, NEST_N = 8, NEST_SENSE = 9, NEST_HOT = 9, NEST_STOP = 9;
let nestTex = null;
function nestSprite() { if (!nestTex) { const c = document.createElement('canvas'); c.width = 256; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#3a2814'; g.beginPath(); g.ellipse(128, 96, 118, 46, 0, 0, 7); g.fill(); g.strokeStyle = '#6b4c26'; g.lineWidth = 4; for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 70 + (i * 37 % 46); g.beginPath(); g.moveTo(128 + Math.cos(a) * r, 96 + Math.sin(a) * r * .4); g.lineTo(128 + Math.cos(a + .5) * (r + 16), 96 + Math.sin(a + .5) * (r + 16) * .4); g.stroke(); }
    g.fillStyle = '#1d1309'; g.beginPath(); g.ellipse(128, 92, 84, 28, 0, 0, 7); g.fill(); [[92, 84], [120, 76], [150, 80], [176, 90], [108, 96], [138, 98], [162, 102]].forEach(([x, y]) => { const e = g.createRadialGradient(x - 4, y - 8, 2, x, y, 20); e.addColorStop(0, '#fffef6'); e.addColorStop(.6, '#efe5cc'); e.addColorStop(1, '#b9a981'); g.fillStyle = e; g.beginPath(); g.ellipse(x, y - 6, 14, 19, 0, 0, 7); g.fill(); });
    nestTex = new THREE.CanvasTexture(c); nestTex.encoding = THREE.sRGBEncoding; }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nestTex, color: 0xb8b4c0 })); s.center.set(.5, 0); s.scale.set(6.8, 4, 1); return s; }
function layNests() { if (!G || G.nestList) return; G.nestList = []; const ok = LOC.boatOnly ? boatOK : truckOK, sys = G.systems.slice(); for (let i = sys.length - 1; i > 0; i--) { const j = G.R() * (i + 1) | 0; [sys[i], sys[j]] = [sys[j], sys[i]]; }
  for (let pass = 0; pass < 3 && G.nestList.length < NEST_N; pass++) for (const sy of sys) { if (G.nestList.length >= NEST_N) break; if (pass === 0 && G.nestList.some(n => n.sy === sy)) continue;
    for (let t = 0; t < 60; t++) { const a = G.R() * Math.PI * 2, d = 30 + G.R() * (50 + pass * 40), x = sy.x + Math.cos(a) * d, z = sy.z + Math.sin(a) * d; if (x < 120 || x > W - 120 || z < 120 || z > H - 120 || !ok(x, z) || onRoad(x, z) || onLevee(x, z) || onStation(x, z)) continue; if (G.nestList.some(n => Math.hypot(n.x - x, n.z - z) < 60) || G.systems.some(s => Math.hypot(s.x - x, s.z - z) < 16)) continue;
      const spr = nestSprite(); spr.position.set(x, 0, z); scene.add(spr); G.nestList.push({ x, z, sy, spr, N: 25 + Math.floor(G.R() * 26), done: false, sig: false }); break; } } }
// called every race frame: sense a nearby nest, show how far it is, and stop the vehicle when you reach it
function nestScan() { const chip = $('nestChip'); if (!G.nestList || CAP) { chip.classList.add('hidden'); return; } let best = null; for (const n of G.nestList) { if (n.done) continue; const d = Math.hypot(veh.x - n.x, veh.z - n.z); if (!best || d < best.d) best = { n, d }; }
  if (!best || best.d > NEST_SENSE) { chip.classList.add('hidden'); return; } const n = best.n; chip.classList.add('hidden');
  if (best.d < NEST_STOP) { veh.v = 0; veh.steer = 0; chip.classList.add('hidden'); startNest(n); } }
let NG = null;
function startNest(n) { if (NG) return; NG = { n, on: true }; state = 'paused'; const N = n.N, box = $('nestBox'); show('nest'); $('nestIntro').classList.remove('hidden'); $('nestEnd').classList.add('hidden'); $('nestHud').classList.add('hidden'); box.innerHTML = ''; sfx.trophy();
  setTimeout(() => { if (!NG || !NG.on) return; $('nestIntro').classList.add('hidden'); $('nestHud').classList.remove('hidden'); layEggs(N); const t0 = performance.now(); let got = 0;
    const upd = () => { $('nestCount').textContent = got + ' / ' + N + ' eggs · +' + got * EGG_PTS; };
    box.onpointerdown = e => { const el = e.target.closest('.egg'); if (!el || el.classList.contains('got')) return; e.preventDefault(); el.classList.add('got'); got++; sfx.pop(); upd();
      const r = box.getBoundingClientRect(), h = document.createElement('div'); h.className = 'egg-hand'; h.style.left = e.clientX - r.left + 'px'; h.style.top = e.clientY - r.top + 'px'; box.appendChild(h); setTimeout(() => h.remove(), 420);
      const p = document.createElement('div'); p.className = 'egg-pts'; p.textContent = '+' + EGG_PTS; p.style.left = e.clientX - r.left + 'px'; p.style.top = e.clientY - r.top + 'px'; box.appendChild(p); setTimeout(() => p.remove(), 700); setTimeout(() => el.remove(), 260); };
    upd(); const tick = () => { if (!NG || !NG.on) return; const left = NEST_T - (performance.now() - t0) / 1000; $('nestBar').style.width = clamp(left / NEST_T * 100, 0, 100) + '%'; $('nestSec').textContent = Math.max(0, Math.ceil(left)) + ' s'; if (left <= 0 || got >= N) return endNest(got, N); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, 2400); }
function layEggs(N) { const box = $('nestBox'), W = box.clientWidth, H = box.clientHeight, s = clamp(Math.min(W / 11, H / 4.2), 30, 56), pts = []; let tries = 0, gap = s * .78;
  while (pts.length < N && tries++ < 6000) { if (tries % 600 === 0) gap *= .88; const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()), x = W * .49 + Math.cos(a) * r * (W * .36 - s * .5), y = H * .5 + Math.sin(a) * r * (H * .36 - s * .4); if (pts.every(p => Math.hypot(p[0] - x, (p[1] - y) * 1.15) > gap)) pts.push([x, y]); }
  while (pts.length < N) pts.push([W * .49 + (Math.random() - .5) * (W * .6), H * .5 + (Math.random() - .5) * (H * .5)]);
  pts.sort((a, b) => a[1] - b[1]).forEach(([x, y]) => { const e = document.createElement('div'); e.className = 'egg'; e.style.cssText = `left:${x}px;top:${y}px;width:${s * 1.3}px;height:${s * .98}px;--r:${(Math.random() * 110 - 55).toFixed(0)}deg`; box.appendChild(e); }); }
function endNest(got, N) { if (!NG || !NG.on) return; NG.on = false; const n = NG.n; $('nestBox').onpointerdown = null; const pts = got * EGG_PTS; n.done = true; scene.remove(n.spr); if (G) { G.score += pts; G.eggs = (G.eggs || 0) + got; G.nestsFound = (G.nestsFound || 0) + 1; logEvt(true, 'Near System ' + n.sy.n, null, pts, 'Egg nest', got + ' of ' + N + ' eggs'); }
  $('nestHud').classList.add('hidden'); $('nestEnd').classList.remove('hidden'); $('nestEnd').innerHTML = `<b>${got === N ? 'Clean Sweep!' : 'Nest Cleared!'}</b><span>You removed ${got} of ${N} eggs</span><em>+${pts} points</em>`; got ? sfx.fanfare() : sfx.bad();
  setTimeout(() => { show('nest', false); NG = null; if (state === 'paused' && !$('pause').classList.contains('on') && !$('logScr').classList.contains('on')) state = 'race'; }, 2600); }
function miss(t) { CAP.misses++; updMiss(); flashCap(t + (CAP.misses < 2 ? ' One more miss and it escapes.' : '')); if (CAP.misses >= 2) setTimeout(() => CAP && !CAP.done && capEnd(false, CAP.mode === 'grab' ? 'Bitten twice · it got away' : 'Two misses · it got away'), 450); }
function capTap(e) { /* taps on the scene do nothing; use the buttons */ }
function flashCap(t) { $('capRes').innerHTML = '<small>' + t + '</small>'; clearTimeout(CAP.fT); CAP.fT = setTimeout(() => { if (CAP && !CAP.done) $('capRes').innerHTML = ''; }, 1300); }
function chooseMode(m) { if (!CAP || CAP.step !== 0) return; CAP.mode = m; audioInit(); sfx.tick(); setCapStep(1); }
$('bShoot').addEventListener('click', () => chooseMode('shoot')); $('bGrab').addEventListener('click', () => chooseMode('grab')); $('bInfoOk').addEventListener('click', () => { $('capInfo').classList.add('hidden'); try { localStorage.setItem('mpr-capinfo-v2', '1'); } catch (e) {} });
bAct.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); act(); });
function updateCapture(dt) {
  if (CAP.done) { CAP.endT -= dt; if (CAP.endT <= 0) { restoreSightLine(); if (CAP.sy) { CAP.sy.tufts.forEach(t => t.visible = true); CAP.sy.spr.visible = true; } if (CAP.rifle && CAP.rifle.spr) scene.remove(CAP.rifle.spr); if (CAP.rifle && CAP.rifle.shadow) scene.remove(CAP.rifle.shadow); vehVis(true); if (FX.near) FX.near.visible = true; camera.fov = 62; camera.updateProjectionMatrix(); $('scope').classList.add('hidden'); show('cap', false); show('hud'); $('touch').style.display = 'flex'; setGear('D'); head.intensity = 5.5; state = 'race'; CAP = null; G.penaltyT = 0; } return; }
  CAP.phase += dt; const p = CAP.phase, r = CAP.rifle, W = innerWidth, H = innerHeight, ph = (CAP.t0 = (CAP.t0 || 0) + dt);
  if (r && r.spr) { const sp = r.spr; sp.position.copy(r.base); sp.position.y = 0; sp.material.rotation = 0; if (r.dead) placeEyes(); }
  if (CAP.step === 0) return;
  if (CAP.busy && CAP.step <= 2) { if (CAP.mode === 'shoot' && CAP.step === 1) placeDotShoot(); return; }
  CAP.st -= dt; $('capBar').style.width = clamp(CAP.st / (CAP.trophy && CAP.step === 2 ? 18 : STAGE_T[CAP.step]) * 100, 0, 100) + '%';
  if (CAP.st <= 0) return CAP.step === 3 ? capEnd(true, null, true) : capEnd(false, 'Too slow · it got away');
  const sz = Math.max(46, Math.min(W, H) * .14);
  if (CAP.step === 1 && CAP.mode === 'shoot') { tgt.style.width = tgt.style.height = sz + 'px'; tgt.style.left = W / 2 + 'px'; tgt.style.top = H / 2 - ((CAP.rifle && CAP.rifle.offPx) || 0) + 'px'; placeDotShoot(); }
  else { const P = CAP.step === 3 ? BRAIN_GRAB : CAP.step === 2 ? (CAP.trophy ? MEGA_BODY[CAP.bodyN || 0] : BODY_NECK) : NECK_READY, [bx, by] = IMGXY(P[0], P[1]), w = CAP.step === 3 ? 1.25 : CAP.step === 2 ? 1.3 : 1.35, A = Math.min(CAP.step === 3 ? .13 : CAP.step === 2 ? .14 : .16, 125 / W);
    dot.style.left = bx + 'px'; dot.style.top = by + 'px'; { const ap = $('aimPt'), on = CAP.mode === 'grab' && CAP.step <= 2; ap.classList.toggle('hidden', !on); if (on) { ap.style.left = bx + 'px'; ap.style.top = by + 'px'; } } const q = p * w * (CAP.trophy ? 1.25 : 1) + .9;
    // figure-eight that sweeps through the brain dot about every 2.5 s (pith) / 1.6 s (grab)
    tgt.style.width = tgt.style.height = sz + 'px'; tgt.style.left = bx + Math.sin(q) * W * A + Math.sin(p * .7) * sz * .12 + 'px'; tgt.style.top = by + Math.sin(2 * q) * Math.min(H * .12, 48) + Math.cos(p * .9) * sz * .1 + 'px'; }
  if (dotInRing()) CAP.inT = performance.now();
}
function placeDotShoot() { if (!CAP.rifle.spr) return; const [x, y] = toScreen(brainWorld()); dot.style.left = x + 'px'; dot.style.top = y + 'px'; }
function vehVis(on) { [truckSprite, truck.shadow, boatObj, boatObj.shadow, boatObj.lamp, ...boatObj.tails, ...tGlows, FX.beam].forEach(o => { if (o) o.visible = on; }); }
function chooseCamera() { if (camera.near !== 8.5) { camera.near = 8.5; camera.updateProjectionMatrix(); } const r = CAP.rifle, d = r.dir, pos = _w.copy(r.base).addScaledVector(d, -12); pos.y = 2; camera.position.copy(pos); const look = _v.copy(r.base).addScaledVector(r.R, CAP.sy ? (innerWidth / innerHeight > 2.1 ? -1.7 : -1.4) : -.8); look.y = 1.2; camera.lookAt(look); head.position.copy(camera.position); head.target.position.copy(look); if (FX.near) FX.near.visible = false; if (CAP.sy) { CAP.sy.beam.visible = false; CAP.sy.lab.visible = false; } }
function rifleCamera(now) { if (camera.near !== 19) { camera.near = 19; camera.updateProjectionMatrix(); } const r = CAP.rifle, t = now * .001, st = (CAP.step === 0 ? 0 : r.freeze ? 0 : r.hold ? .45 : 1) * (CAP.trophy ? 1.4 : 1); r.kick *= Math.pow(.03, 1 / 60);
  // slow, smooth scope drift: figure-eight plus breathing
  const q = t * .9, sx = (Math.sin(q) * .55 + Math.sin(t * .37) * .06) * st, sy = (Math.sin(2 * q) * .24 + Math.cos(t * .29) * .05) * st + r.kick * .8;
  const sc = CAP.step === 1 && CAP.mode === 'shoot' && r.spr, hh = sc ? r.spr.scale.y : 0, mid = hh / 2, dist = r.shooter.distanceTo(r.base) || 24;
  if (sc) { const fv = Math.min(9, 2 * Math.atan((mid + .36) / dist) * 180 / Math.PI); if (Math.abs(camera.fov - fv) > .01) { camera.fov = fv; camera.updateProjectionMatrix(); } r.offPx = (r.head.y - mid) * innerHeight / (2 * dist * Math.tan(camera.fov * Math.PI / 360)); $('scope').style.transform = 'translateY(' + (-r.offPx).toFixed(1) + 'px)'; } else { r.offPx = 0; $('scope').style.transform = ''; }
  const look = _w.copy(r.base).setY(sc ? mid : r.head.y).addScaledVector(r.R, -r.head.x + r.ax + sx); look.y += r.ay + sy;
  camera.position.copy(r.shooter); camera.lookAt(look); if (FX.near) FX.near.visible = false; head.position.copy(camera.position); head.target.position.copy(look); if (CAP.sy) { CAP.sy.beam.visible = false; CAP.sy.lab.visible = false; } }
(() => { let id = null, lx = 0, ly = 0; const cap = $('cap');
  cap.addEventListener('pointerdown', e => { if (!CAP || CAP.step !== 1 || CAP.mode !== 'shoot' || e.target.closest('button')) return; id = e.pointerId; lx = e.clientX; ly = e.clientY; CAP.rifle.hold = true; });
  addEventListener('pointermove', e => { if (e.pointerId !== id || !CAP || !CAP.rifle) return; const k = 2 * 24 * Math.tan(camera.fov * Math.PI / 360) / innerHeight; CAP.rifle.ax = clamp(CAP.rifle.ax + (e.clientX - lx) * k, -3, 3); CAP.rifle.ay = clamp(CAP.rifle.ay - (e.clientY - ly) * k, -1.5, 1.5); lx = e.clientX; ly = e.clientY; });
  const up = e => { if (e.pointerId !== id) return; id = null; if (CAP && CAP.rifle) CAP.rifle.hold = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', up); })();
function capEnd(ok, why, half) {
  $('aimPt').classList.add('hidden'); CAP.done = true; CAP.endT = ok ? 5 : 1.6; [swipe, bull, $('pithN'), $('hMark'), $('scope'), bAct, tgt, dot, $('choose'), $('capInfo')].forEach(e => e.classList.add('hidden')); showX(false); fp.classList.add('hidden'); camera.fov = 62; camera.updateProjectionMatrix(); if (CAP.rifle && CAP.rifle.spr) scene.remove(CAP.rifle.spr); capImg.style.display = ''; const tg = CAP.target, sys = tg.kind === 'sys';
  if (ok) { const speed = sys ? Math.round(tg.a.rem * 2) : 0, clean = CAP.misses === 0 ? 25 : 0, hand = CAP.mode === 'grab' ? 25 : 0, trophy = !!CAP.trophy, pts = Math.round((100 + speed + clean + hand) * (half ? .5 : 1)) + (trophy ? MEGA_PTS : 0); G.score += pts; G.caught++; if (trophy) G.trophies = (G.trophies || 0) + 1; if (sys) tg.a.sy.caps++; else G.looseCaught++; logEvt(true, sys ? 'System ' + tg.a.sy.n : 'Loose python', CAP.len, pts, CAP.mode === 'grab' ? 'Grab' : 'Shot', (trophy ? '🚨 Mega +500 · ' : '') + (clean ? 'Clean' : CAP.misses + ' miss') + (half ? ' · half points' : ''));
    capImg.src = veh === boat ? 'img/py-bagged-boat.webp?v=19' : 'img/py-bagged.webp?v=19'; capImg.style.transform = 'translate(-50%,-50%)'; $('capStep').classList.add('win'); $('capBar').parentElement.style.visibility = 'hidden'; $('capStep').innerHTML = '<b>CONGRATS!</b><span>You Ethically &amp; Humanely Removed a Python from the Everglades</span><img class="rlogo" src="img/logo-new.webp?v=19" alt="Rewyld">'; $('capRes').innerHTML = `+${pts} points<small>${curHunter()[1]} bagged a ${CAP.len} ft Burmese python${sys ? ' · speed bonus ' + speed : ' · loose python'}${hand ? ' · by hand +25' : ''}${clean ? ' · clean capture +25' : ''}${half ? ' · half points (pith ran out of time)' : ''}${trophy ? ' · 🚨 MEGA PYTHON +500' : ''}</small>`; sfx.fanfare(); }
  else { if (sys) tg.a.sy.lostN++; G.lost++; logEvt(false, sys ? 'System ' + tg.a.sy.n : 'Loose python', CAP.len, 0, CAP.mode === 'grab' ? 'Grab' : CAP.mode ? 'Shot' : '', String(why || 'Got away').replace(/<[^>]+>/g, '')); $('capStep').innerHTML = why; $('capRes').innerHTML = '<small>No points this time</small>'; sfx.bad(); }
}
$('cap').addEventListener('pointerdown', e => { if (!CAP) return; capTap(e); });
addEventListener('pointermove', e => { if (!CAP || CAP.step !== 2 || !CAP.swOn || CAP.done) return; const r = swipe.getBoundingClientRect(), dx = clamp(e.clientX - CAP.swX, 0, r.width - 48); swipe.firstChild.style.left = 4 + dx + 'px'; if (dx > (r.width - 48) * .85) capEnd(true); });
addEventListener('pointerup', () => { if (CAP && CAP.step === 2 && !CAP.done) { CAP.swOn = false; swipe.firstChild.style.left = '4px'; } });

/* ============ report ============ */
function endNight() {
  state = 'report'; try { ['engG', 'trG', 'fanG', 'rainG'].forEach(k => AU[k] && (AU[k].gain.value = 0)); } catch (e) { } ['dq', 'nest', 'ape', 'logScr', 'fbScr', 'shareScr'].forEach(id => { try { show(id, false); } catch (e) {} }); $('capInfo') && $('capInfo').classList.add('hidden'); NG = null; APEV = null; show('hud', false); $('touch').style.display = 'none'; show('cap', false); show('pause', false);
  let best = 0; try { best = +localStorage.getItem('mpr-best') || 0; if (G.score > best) localStorage.setItem('mpr-best', G.score); } catch (e) { }
  const maxA = Math.max(...G.systems.map(s => trueA(s.x, s.z)));
  const rows = G.systems.map(sy => { const heat = trueA(sy.x, sy.z) / maxA, dr = Math.round(distToRoad(sy.x, sy.z)); let hint;
    if (sy.caps >= 3) hint = 'Strong spot. Keep it.'; else if (sy.lostN > sy.caps) hint = dr > 60 ? 'Pythons came but it’s far from the road. Switch to the airboat sooner.' : 'Pythons came, but you couldn’t get there in 60 seconds.';
    else if (sy.everFlooded && sy.caps === 0) hint = 'Low spot near open water. It flooded in the storm.'; else if (heat < .4) hint = 'Cool spot tonight. Try a red or orange zone.'; else if (sy.near >= 2) hint = 'Too close to other systems, so they shared pythons.'; else hint = 'Average night here.';
    return `<tr><td><b>${sy.n}</b></td><td>${nearestLandmark(sy.x, sy.z)}<br><span style="color:var(--dim)">${zoneName(sy.x, sy.z)}, ${dr} m from a road</span></td><td><span class="heat"><i style="width:${Math.round(heat * 100)}%"></i></span></td><td>${sy.caps}</td><td>${sy.lostN}</td><td class="hint">${hint}</td></tr>`; }).join('');
  const ch = MODE === 'challenge'; $('repWrap').innerHTML = `<div class="rep-top"><button class="btn-or" id="bHomeTop">🏠 Home</button></div><div style="color:var(--dim);font-size:13px">${ch ? '1-Hour Challenge complete' : 'Practice night complete'} · 5:00 AM</div><h2>${G.caught} python${G.caught === 1 ? '' : 's'} removed</h2>
  <div class="big"><div><b>${G.score}</b><span>Score${G.score >= best && G.score > 0 ? ' · new best' : ' · best ' + best}</span></div><div><b>${G.caught - G.looseCaught}</b><span>At your systems</span></div><div><b>${G.looseCaught}</b><span>Loose pythons</span></div><div><b>${G.lost}</b><span>Got away</span></div></div>
  <h3 style="margin:18px 0 6px">System report card</h3><p style="margin:0 0 8px;color:var(--dim);font-size:13px">Heat is how many pythons actually moved past each spot tonight. ${ch ? '' : 'Practice scores are not posted to the leaderboard.'}</p>${ch ? '<h3 style="margin:18px 0 6px">Leaderboard</h3><div id="repLb" class="lbwrap">Posting your score…</div>' : ''}
  <table><thead><tr><th>#</th><th>Spot</th><th>Heat</th><th>Caught</th><th>Lost</th><th class="hint">Tip</th></tr></thead><tbody>${rows}</tbody></table>
  <div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap"><button class="btn-or" id="bAgain">${ch ? 'Play the Challenge again' : 'Play another practice night'}</button><button class="btn-ghost" id="bHome">Title screen</button><button class="btn-ghost fb-btn" id="bShare">📣 Share My Score</button><button class="btn-ghost" id="bWildRep">🦩 Wildlife</button><button class="btn-ghost fb-btn" id="bFbRep">💬 Give Feedback</button></div>`;
  show('report'); setPicked(false); track('end', { score: G.score, caught: G.caught }); $('bFbRep').onclick = openFeedback; $('bShare').onclick = openShare; $('bWildRep').onclick = openWild; $('bAgain').onclick = () => { cleanup(); show('report', false); ch ? startChallenge() : startPractice(); }; if (ch) submitScore(G.score, G.caught).then(() => renderBoard($('repLb'))); $('bHome').onclick = $('bHomeTop').onclick = () => { cleanup(); show('report', false); show('title'); state = 'title'; setTitleBg(); };
}
/* ============ 1-hour challenge: sign-up and leaderboard ============ */
const LB = { db: null, uid: null, ready: null };
LB.ready = (async () => { try { if (!window.claude || !window.claude.use) return; LB.db = await window.claude.use('db'); const u = await window.claude.use('user'); if (u) LB.uid = await u.id(); } catch (e) { } })();
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function getAccount() { try { return JSON.parse(localStorage.getItem('mpr-profile') || 'null'); } catch (e) { return null; } }
// One sign-up per phone, with up to MAXP player handles under it (so kids can play on a parent's phone with their own handle and scores).
const MAXP = 4;
function getPlayers() { const a = getAccount(); if (!a) return []; let l = []; try { l = JSON.parse(localStorage.getItem('mpr-players') || '[]'); } catch (e) { } l = l.filter(h => typeof h === 'string' && h); if (a.handle && !l.includes(a.handle)) l.unshift(a.handle); return l.slice(0, MAXP); }
function savePlayers(l) { try { localStorage.setItem('mpr-players', JSON.stringify(l.slice(0, MAXP))); } catch (e) { } }
function curHandle() { const l = getPlayers(); let c = ''; try { c = localStorage.getItem('mpr-cur') || ''; } catch (e) { } return l.includes(c) ? c : (l[0] || ''); }
function setCur(h) { try { localStorage.setItem('mpr-cur', h); } catch (e) { } }
function getProfile() { const a = getAccount(); return a ? Object.assign({}, a, { handle: curHandle() || a.handle }) : null; }
function openPlayers() { const l = getPlayers(), cur = curHandle(), a = getAccount() || {}; $('plList').innerHTML = l.map((h, i) => `<div class="pl-row"><button type="button" class="pl-pick${h === cur ? ' cur' : ''}" data-h="${esc(h)}"><b>${esc(h)}</b><small>${h === cur ? 'Last played' : 'Tap to play'}</small></button>${i > 0 ? `<button type="button" class="pl-del" data-h="${esc(h)}" aria-label="Remove ${esc(h)}">✕</button>` : ''}</div>`).join('');
  $('plNew').style.display = l.length < MAXP ? '' : 'none'; $('plAdd').classList.add('hidden'); $('plErr').textContent = ''; $('plNote').textContent = 'Signed up as ' + ((a.first ? (a.first + ' ' + (a.last || '')).trim() : a.name) || 'you') + ' · up to ' + MAXP + ' players on this phone';
  $('plList').querySelectorAll('.pl-pick').forEach(b => b.onclick = () => { setCur(b.dataset.h); show('players', false); afterPick(); });
  $('plList').querySelectorAll('.pl-del').forEach(b => b.onclick = () => { savePlayers(getPlayers().filter(h => h !== b.dataset.h)); relayPost('/players', { players: getPlayers() }); openPlayers(); }); show('players'); }
$('plNew').onclick = () => { $('plAdd').classList.remove('hidden'); $('plHandle').value = ''; $('plErr').textContent = ''; $('plHandle').focus(); };
$('plCancel').onclick = () => { PICK_NEXT = null; show('players', false); }; $('plEdit').onclick = () => { show('players', false); openSignup(); };
$('plForm').onsubmit = e => { e.preventDefault(); const h = $('plHandle').value.trim(), l = getPlayers(); const err = !/^[A-Za-z0-9_ .-]{3,30}$/.test(h) ? 'Handle: 3–30 letters, numbers, spaces or _ . -' : l.some(x => x.toLowerCase() === h.toLowerCase()) ? 'That handle is already on this phone.' : l.length >= MAXP ? 'This phone already has ' + MAXP + ' players.' : ''; if (err) { $('plErr').textContent = err; return; }
  l.push(h); savePlayers(l); setCur(h); relayPost('/players', { players: l }); show('players', false); afterPick(); };
function openSignup() { show('signup'); const p = getAccount() || {}; ['first', 'last', 'email', 'phone', 'zip', 'handle', 'agebr', 'src', 'out'].forEach(k => { $('su_' + k).value = p[k] || (k === 'first' && p.name ? p.name.split(' ')[0] : k === 'last' && p.name ? p.name.split(' ').slice(1).join(' ') : ''); }); document.querySelectorAll('#signup .intr input').forEach(c => c.checked = (p.interests || []).includes(c.value)); $('suErr').textContent = ''; }
$('bSuCancel').onclick = () => show('signup', false);
$('suForm').onsubmit = async e => { e.preventDefault(); const v = k => $('su_' + k).value.trim(), p = { first: v('first'), last: v('last'), name: (v('first') + ' ' + v('last')).trim(), email: v('email'), phone: v('phone').replace(/\D/g, ''), zip: v('zip'), handle: v('handle'), agebr: v('agebr'), src: v('src'), out: v('out'), interests: [...document.querySelectorAll('#signup .intr input:checked')].map(c => c.value) };
  const err = !p.first ? 'Enter your first name.' : !p.last ? 'Enter your last name.' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email) ? 'Enter a valid email.' : p.phone.length < 10 ? 'Enter a 10-digit phone number.' : !/^\d{5}(-?\d{4})?$/.test(p.zip) ? 'Enter a 5-digit ZIP code.' : !/^[A-Za-z0-9_ .-]{3,30}$/.test(p.handle) ? 'Handle: 3–30 letters, numbers, spaces or _ . -' : !$('su_age').checked ? 'Please confirm you are 13 or older.' : !$('su_ok').checked ? 'Please agree to the terms to play.' : '';
  if (err) { $('suErr').textContent = err; return; }
  { const old = getAccount(), l0 = getPlayers(); try { localStorage.setItem('mpr-profile', JSON.stringify(p)); } catch (e) { } let l = l0.filter(h => h !== p.handle); if (old && old.handle && l.includes(old.handle)) l[l.indexOf(old.handle)] = p.handle; else l.unshift(p.handle); savePlayers(l); setCur(p.handle); }
  $('bSuGo').disabled = true; await LB.ready; try { if (LB.db && LB.uid) await LB.db.doc('signups/' + LB.uid).set({ ...p, marketingOk: !!$('su_mk').checked, at: Date.now() }); } catch (e) { } await relayPost('/signup', { ...p, marketingOk: !!$('su_mk').checked, players: getPlayers() });
  $('bSuGo').disabled = false; show('signup', false); afterPick(); };
const relayPost = (path, o) => RELAY ? fetch(RELAY + path, { method: 'POST', keepalive: true, headers: { 'content-type': 'text/plain' }, body: JSON.stringify(Object.assign({ id: PID }, o)) }).then(r => r.json()).catch(() => null) : Promise.resolve(null);
async function relayBoard(ms) { if (!RELAY) return null; try { const r = await Promise.race([fetch(RELAY + '/scores').then(r => r.json()), new Promise((_, x) => setTimeout(() => x(0), ms))]); return r && r.ok ? r.rows : null; } catch (e) { return null; } }
function localBoard() { try { return JSON.parse(localStorage.getItem('mpr-lb') || '[]'); } catch (e) { return []; } }
async function submitScore(score, caught) { const p = getProfile() || { handle: 'Player' }, row = { handle: p.handle, score, caught, day: new Date().toISOString().slice(0, 10), at: Date.now() };
  try { const b = localBoard(); b.push(row); b.sort((a, c) => c.score - a.score); localStorage.setItem('mpr-lb', JSON.stringify(b.slice(0, 20))); } catch (e) { }
  await LB.ready; LB.posted = false; try { if (LB.db && LB.uid) { const ref = LB.db.doc('scores/' + LB.uid), snap = await ref.get(); if (!snap.exists || (snap.data().score || 0) < score) await ref.set(row); LB.posted = true; } } catch (e) { LB.posted = false; } if (!LB.posted) { const r = await relayPost('/score', { handle: p.handle, score, caught }); LB.posted = !!(r && r.ok); } }
async function renderBoard(el) { if (!el) return; el.textContent = 'Loading…'; await LB.ready; let rows = null, online = false;
  try { if (LB.db) { const snap = await Promise.race([LB.db.collection('scores').orderBy('score', 'desc').limit(20).get(), new Promise((_, r) => setTimeout(() => r(0), 10000))]); rows = snap.docs.map(d => d.data()); online = true; } } catch (e) { rows = null; }
  if (!rows) { rows = await relayBoard(10000); online = !!rows; } if (!rows) rows = localBoard(); const me = (getProfile() || {}).handle;
  el.innerHTML = rows.length ? `<table class="lb"><thead><tr><th>#</th><th>Handle</th><th>Pythons</th><th>Score</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${r.handle === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.handle || 'Player')}</td><td>${+r.caught || 0}</td><td><b>${+r.score || 0}</b></td></tr>`).join('')}</tbody></table>` : '<p style="color:var(--dim)">No scores yet. Be the first!</p>';
  const note = document.createElement('p'); note.style.cssText = 'color:var(--dim);font-size:12px;margin:6px 0 0'; note.textContent = online ? 'Online leaderboard · best score per player' : 'Saved on this device (the online leaderboard isn’t available here)'; el.appendChild(note); }
/* ============ capture log ============ */
function logEvt(ok, where, len, pts, how, note) { if (!G) return; (G.log = G.log || []).push({ t: G.t, ok, where, len, pts, how, note }); }
const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function openLog() { if (!G || state !== 'race') return; state = 'paused'; const L = G.log || [], ch = MODE === 'challenge', left = Math.max(0, NIGHT - G.t), got = L.filter(e => e.ok), miss = L.filter(e => !e.ok), longest = got.reduce((m, e) => Math.max(m, +e.len || 0), 0), feet = got.reduce((m, e) => m + (+e.len || 0), 0);
  const tile = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
  const rows = L.length ? L.slice().reverse().map(e => `<tr class="${e.ok ? 'ok' : 'no'}"><td>${clock(e.t)}</td><td>${e.ok ? '✔ Captured' : '✕ Missed'}</td><td>${esc(e.where)}</td><td>${e.len ? e.len + ' ft' : ''}</td><td>${esc(e.how || '')}</td><td>${esc(e.note || '')}</td><td><b>${e.ok ? '+' + e.pts : '0'}</b></td></tr>`).join('') : '<tr><td colspan="7" class="empty">Nothing yet. Your captures and misses will be listed here.</td></tr>';
  $('logBody').innerHTML = `<div class="lg-sub">${ch ? '1-Hour Challenge' : 'Practice night'} · ${clock(left)} left</div>
  <div class="lg-tiles">${tile(G.score, 'Score')}${tile(G.caught, 'Pythons removed')}${tile(G.caught - G.looseCaught, 'At your systems')}${tile(G.looseCaught, 'Loose pythons')}${tile(G.lost, 'Got away')}${tile(longest ? longest + ' ft' : '0', 'Longest python')}${tile(Math.round(feet) + ' ft', 'Total length')}${tile(G.eggs || 0, 'Eggs removed')}${tile(G.apesShot || 0, 'Skunk apes')}${tile((G.cubesO || 0) + ' / 25', 'Orange cubes')}${tile((G.cubesB || 0) + ' / 25', 'Blue cubes')}${tile(G.trophies || 0, 'Mega pythons')}${tile(G.drones + ' / ' + G.reps, 'Drones / fixes left')}</div>
  ${ch ? '<h3>Your place on the leaderboard</h3><div id="logLb" class="lbwrap">Loading…</div>' : '<p class="lg-note">Practice nights are not posted to the leaderboard.</p>'}
  <h3>Capture log</h3><table class="lg"><thead><tr><th>Time</th><th>Result</th><th>Where</th><th>Length</th><th>How</th><th>Notes</th><th>Points</th></tr></thead><tbody>${rows}</tbody></table>`;
  show('logScr'); document.querySelector('.lg-card').scrollTop = 0; if (ch) liveRank($('logLb')); }
function closeLog() { show('logScr', false); if (state === 'paused') state = 'race'; }
async function liveRank(el) { await LB.ready; let rows = null, online = false; try { if (LB.db) { const snap = await Promise.race([LB.db.collection('scores').orderBy('score', 'desc').limit(20).get(), new Promise((_, r) => setTimeout(() => r(0), 8000))]); rows = snap.docs.map(d => d.data()); online = true; } } catch (e) { rows = null; }
  if (!rows) { rows = await relayBoard(8000); online = !!rows; } if (!rows) rows = localBoard(); if (!el.isConnected || !G) return; const me = (getProfile() || {}).handle || 'You', others = rows.filter(r => r.handle !== me), mine = rows.find(r => r.handle === me), now = { handle: me, score: G.score, caught: G.caught, now: true }, all = others.concat([now]).sort((a, b) => b.score - a.score), rank = all.indexOf(now) + 1;
  el.innerHTML = `<p class="lg-rank">Right now you are <b>#${rank}</b> of ${all.length}${mine && mine.score > G.score ? ' · your best posted score is ' + mine.score : ''}</p><table class="lb"><thead><tr><th>#</th><th>Handle</th><th>Pythons</th><th>Score</th></tr></thead><tbody>${all.slice(0, 20).map((r, i) => `<tr class="${r.now ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.handle || 'Player')}${r.now ? ' (this game)' : ''}</td><td>${+r.caught || 0}</td><td><b>${+r.score || 0}</b></td></tr>`).join('')}</tbody></table><p class="lg-note">${online ? 'Online leaderboard · your score posts when the game ends' : 'Saved on this device (the online leaderboard isn’t available here)'}</p>`; }
$('bLog').onclick = openLog; $('bLogClose').onclick = closeLog;
/* ============ play tracker and feedback (stored on Railway; only the live GitHub game reports) ============ */
const BUILD = '188', RELAY = (() => { const q = new URLSearchParams(location.search).get('relay'); if (q && /^https?:\/\/localhost[:/]/.test(q)) return q.replace(/\/$/, ''); return /(^|\.)github\.io$/.test(location.hostname) ? 'https://relay-production-1887bad0.up.railway.app' : ''; })();
const PID = (() => { try { let v = localStorage.getItem('mpr-pid'); if (!v) { v = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('mpr-pid', v); } return v; } catch (e) { return 'x' + Math.random().toString(36).slice(2, 12); } })();
function track(ev, extra) { if (!RELAY) return; try { fetch(RELAY + '/hit', { method: 'POST', keepalive: true, headers: { 'content-type': 'text/plain' }, body: JSON.stringify(Object.assign({ id: PID, ev, mode: MODE, loc: LOC.name, hunter: GAR.hunter, build: BUILD }, extra || {})) }).catch(() => { }); } catch (e) { } }
const FBQ = [['rating', 'Overall, how would you rate the game?', ['1', '2', '3', '4', '5']], ['driving', 'Driving and steering', ['Too loose', 'Just right', 'Too stiff']], ['speed', 'Vehicle speed', ['Too slow', 'Just right', 'Too fast']], ['capture', 'Capturing pythons', ['Too easy', 'Just right', 'Too hard']], ['clear', 'Was it clear what to do?', ['Yes', 'Mostly', 'No']], ['again', 'Would you play again?', ['Yes', 'Maybe', 'No']]];
function openFeedback() { const b = $('fbBody'); let nm = ''; try { nm = (getProfile() || {}).handle || localStorage.getItem('mpr-fbname') || ''; } catch (e) { }
  b.innerHTML = `<label class="fb-l">Your name<input id="fbName" maxlength="60" autocomplete="name" value="${esc(nm)}"></label>` + FBQ.map(([k, q, o]) => `<div class="fb-q"><span>${q}</span><div class="fb-o" data-k="${k}">${o.map(v => `<button type="button" data-v="${v}">${k === 'rating' ? v + ' ★' : v}</button>`).join('')}</div></div>`).join('') + `<label class="fb-l">Favorite part<textarea id="fbBest" maxlength="800" rows="2"></textarea></label><label class="fb-l">What should we fix or add?<textarea id="fbFix" maxlength="800" rows="2"></textarea></label><p id="fbNote" class="fb-note"></p>`;
  b.querySelectorAll('.fb-o button').forEach(x => x.onclick = () => { x.parentElement.querySelectorAll('button').forEach(y => y.classList.toggle('on', y === x)); });
  $('fbSend').disabled = false; $('fbSend').style.display = ''; $('fbSend').textContent = 'Send Feedback'; show('fbScr'); document.querySelector('#fbScr .lg-card').scrollTop = 0;
  if (!RELAY) { $('fbNote').textContent = 'This preview copy does not collect answers. Feedback is sent from the live game.'; $('fbSend').disabled = true; } }
async function sendFeedback() { const a = {}; document.querySelectorAll('#fbBody .fb-o').forEach(o => { const s = o.querySelector('button.on'); if (s) a[o.dataset.k] = s.dataset.v; }); const best = $('fbBest').value.trim(), fix = $('fbFix').value.trim(), name = $('fbName').value.trim(), note = $('fbNote'); if (best) a.best = best; if (fix) a.fix = fix;
  if (!name) { note.textContent = 'Please add your name.'; return; } if (!Object.keys(a).length) { note.textContent = 'Please answer at least one question.'; return; } if (!RELAY) return;
  $('fbSend').disabled = true; $('fbSend').textContent = 'Sending…'; note.textContent = ''; try { localStorage.setItem('mpr-fbname', name); } catch (e) { }
  try { const r = await fetch(RELAY + '/feedback', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ id: PID, name, mode: MODE, build: BUILD, score: G ? G.score : 0, caught: G ? G.caught : 0, a }) }), j = await r.json(); if (!j.ok) throw new Error(j.error || 'failed');
    $('fbBody').innerHTML = '<div class="fb-thanks"><b>Thank you!</b><span>Your feedback was sent to the Rewyld team.</span></div>'; $('fbSend').style.display = 'none'; }
  catch (e) { $('fbSend').disabled = false; $('fbSend').textContent = 'Send Feedback'; note.textContent = 'Could not send right now. Please check your connection and try again.'; } }
$('fbSend').onclick = sendFeedback; $('fbClose').onclick = () => show('fbScr', false); $('bFbPause').onclick = openFeedback; track('visit');
/* ============ share card ============ */
const GAME_URL = 'jpd-coder.github.io/Midnight-Python-Run';
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
async function makeShareCard() { const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), ff = getComputedStyle(document.body).fontFamily || 'sans-serif', F = (px, w = 900) => `${w} ${px}px ${ff}`;
  const hunter = curHunter(), [hi, logo] = await Promise.all([loadImg('img/hunter-' + hunter[0] + '.webp?v=19'), loadImg('img/logo-new.webp?v=19')]); try { await document.fonts.ready; } catch (e) { }
  const L = (G && G.log) || [], got = L.filter(e => e.ok && e.len), longest = got.reduce((m, e) => Math.max(m, +e.len || 0), 0), ch = MODE === 'challenge', who = ch ? ((getProfile() || {}).handle || 'Player') : hunter[1];
  let bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#070b24'); bg.addColorStop(.55, '#16224f'); bg.addColorStop(.8, '#1b2a2a'); bg.addColorStop(1, '#0a0d0a'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = '#fff'; for (let i = 0; i < 110; i++) { g.globalAlpha = .25 + rnd() * .7; const r = rnd() * 2.2 + .6; g.beginPath(); g.arc(rnd() * W, rnd() * H * .55, r, 0, 7); g.fill(); } g.globalAlpha = 1;
  const mg = g.createRadialGradient(880, 190, 20, 880, 190, 260); mg.addColorStop(0, 'rgba(230,238,255,.55)'); mg.addColorStop(1, 'rgba(230,238,255,0)'); g.fillStyle = mg; g.fillRect(560, 0, 520, 520); g.fillStyle = '#eef2fb'; g.beginPath(); g.arc(880, 190, 84, 0, 7); g.fill();
  if (hi) { const hh = 900, hw = hh * hi.width / hi.height; g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40; g.drawImage(hi, W - hw - 40, H - 250 - hh, hw, hh); g.restore(); }
  const gr = g.createLinearGradient(0, H - 420, 0, H); gr.addColorStop(0, 'rgba(8,10,8,0)'); gr.addColorStop(.45, 'rgba(8,10,8,.85)'); gr.addColorStop(1, '#070807'); g.fillStyle = gr; g.fillRect(0, H - 420, W, 420);
  g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.fillStyle = '#fff3dc'; g.font = F(52); g.fillText('AGENT HOPPER’S', 62, 104); g.fillStyle = '#f5a623'; g.font = F(104); g.fillText('PYTHON', 60, 200); { const w = g.measureText('PYTHON ').width; g.fillStyle = '#3c9cf0'; g.fillText('RUN', 60 + w, 200); }
  g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = '#9fc6ff'; g.font = F(34, 800); g.fillText(ch ? '1-HOUR CHALLENGE' : 'PRACTICE NIGHT', 62, 320);
  g.fillStyle = '#fff'; g.font = F(58); let nm = who; while (g.measureText(nm).width > 560 && nm.length > 4) nm = nm.slice(0, -2) + '…'; g.fillText(nm, 60, 420);
  g.fillStyle = '#cfc9d6'; g.font = F(34, 800); g.fillText('SCORE', 62, 500); g.fillStyle = '#f5a623'; g.font = F(190); g.fillText(String(G ? G.score : 0), 52, 670);
  const rows = [['🐍', (G ? G.caught : 0) + ' pythons removed'], ['📏', (longest ? longest + ' ft' : '—') + ' longest python'], ['🥚', ((G && G.eggs) || 0) + ' eggs removed']]; if (G && G.trophies) rows.push(['🚨', G.trophies + ' mega python' + (G.trophies > 1 ? 's' : '')]);
  rows.forEach(([ic, t], i) => { const y = 770 + i * 78; g.font = F(48, 700); g.fillStyle = '#fff'; g.fillText(ic, 60, y); g.font = F(42, 800); g.fillText(t, 140, y); });
  g.shadowBlur = 0; g.shadowOffsetY = 0; g.fillStyle = '#fff'; g.font = F(56); g.fillText('Can you beat me?', 60, H - 150); g.fillStyle = '#3ddc84'; g.font = F(34, 800); g.fillText(GAME_URL, 60, H - 92);
  g.fillStyle = '#a9a6b0'; g.font = F(24, 700); g.fillText('Ethically & humanely removing invasive pythons from the Everglades', 60, H - 44);
  if (logo) { const lw = 270, lh = lw * logo.height / logo.width; g.drawImage(logo, W - lw - 56, H - 172 - lh / 2, lw, lh); }
  return c; }
/* one save/share sheet for the score card and the skunk ape photos. On a phone, Save Image opens the share sheet, whose "Save Image" puts it in the Photos app */
async function openSaveCard(make, title, text, fname) { show('shareScr'); $('shTitle').textContent = title; const im = $('shImg'); im.removeAttribute('src'); $('shNote').textContent = 'Building your picture…'; let c; try { c = await make(); } catch (e) { $('shNote').textContent = 'Could not build the picture.'; return; }
  const url = c.toDataURL('image/png'); im.src = url; const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = blob && typeof File === 'function' ? new File([blob], fname, { type: 'image/png' }) : null;
  const can = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); $('shGo').style.display = can ? '' : 'none'; $('shNote').textContent = can ? 'Tap Save Image, then "Save Image" to put it in your Photos.' : 'Press and hold the picture, then tap "Save to Photos".';
  $('shGo').onclick = async () => { try { await navigator.share({ files: [file], text }); } catch (e) { } };
  $('shSave').onclick = async () => { if (can) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } const a = document.createElement('a'); a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove(); $('shNote').textContent = 'If it did not land in Photos: press and hold the picture, then tap "Save to Photos".'; }; }
function openShare() { return openSaveCard(makeShareCard, '📣 Share My Score', 'I scored ' + (G ? G.score : 0) + ' on Agent Hopper’s Python Run. Can you beat me? https://' + GAME_URL, 'agent-hoppers-python-run.png'); }
/* the three skunk ape polaroids as one picture for the camera roll */
async function makeApeCard(pics) { const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), ff = getComputedStyle(document.body).fontFamily || 'sans-serif', F = (px, w = 900) => `${w} ${px}px ${ff}`; try { await document.fonts.ready; } catch (e) { }
  const ims = await Promise.all(pics.map(p => loadImg(p.src).catch(() => null))), logo = await loadImg('img/logo-new.webp?v=19').catch(() => null);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2b1d12'); bg.addColorStop(1, '#120c07'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.globalAlpha = .07; for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); } g.globalAlpha = 1;
  g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 12; g.fillStyle = '#f5a623'; g.font = F(92); g.fillText('CONGRATS!', W / 2, 170); g.fillStyle = '#fff'; g.font = F(50, 800); g.fillText('I Confirmed Skunk Apes are Real!', W / 2, 245); g.fillStyle = '#ffcf8a'; g.font = F(30, 700); g.fillText('Field evidence from the Everglades · ' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), W / 2, 300); g.shadowBlur = 0;
  const slots = [[190, 690, -.08], [540, 650, .03], [890, 700, .08]];
  pics.forEach((p, i) => { const im = ims[i]; if (!im) return; const [cx, cy, rot] = slots[i]; g.save(); g.translate(cx, cy); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 30; g.shadowOffsetY = 12;
    if (p.full) { const w = 330, h = w * im.height / im.width; g.drawImage(im, -w / 2, -h / 2, w, h); }
    else { const w = 330, h = 392, ph = 300; g.fillStyle = '#f4f1ea'; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent'; const iw = w - 30; g.fillStyle = '#0d1420'; g.fillRect(-iw / 2, -h / 2 + 15, iw, ph); const k = Math.min(iw / im.width, ph / im.height), dw = im.width * k, dh = im.height * k; g.drawImage(im, -dw / 2, -h / 2 + 15 + (ph - dh) / 2, dw, dh); g.fillStyle = '#2a2a2a'; g.font = F(26, 800); g.fillText(p.cap, 0, h / 2 - 32); }
    g.restore(); g.fillStyle = 'rgba(230,220,180,.75)'; g.save(); g.translate(cx + Math.sin(rot) * 190, cy - 200); g.rotate(rot * 2 - .1); g.fillRect(-55, -15, 110, 30); g.restore(); });
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = F(40, 800); g.fillText('Spotted by ' + curHunter()[1], W / 2, 1010); g.fillStyle = '#3ddc84'; g.font = F(52); g.fillText('+' + APE_PTS.ape + ' points', W / 2, 1075);
  g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = F(40, 900); g.fillText('Agent Hopper’s Python Run', 56, H - 70); g.fillStyle = '#a9a6b0'; g.font = F(24, 700); g.fillText(GAME_URL, 56, H - 32);
  if (logo) { const lw = 230, lh = lw * logo.height / logo.width; g.drawImage(logo, W - lw - 50, H - 60 - lh / 2, lw, lh); }
  return c; }
$('shClose').onclick = () => show('shareScr', false);
function cleanup() { if (!G) return; G.systems.forEach(s => { scene.remove(s.spr, s.led, s.beam, s.lab, s.bat); s.tufts.forEach(t => scene.remove(t)); }); G.wild.forEach(w => scene.remove(w.spr)); (G.birds || []).forEach(b => scene.remove(b)); (G.deer || []).forEach(d => scene.remove(d.spr)); (G.waders || []).forEach(b => scene.remove(b.spr)); (G.flocks || []).forEach(f => f.birds.forEach(b => scene.remove(b.sp))); G.flocks = []; (G.nestList || []).forEach(n => scene.remove(n.spr)); (G.apes || []).forEach(a => a.live && scene.remove(a.live.spr)); $('nestChip').classList.add('hidden'); G.cars.forEach(c => scene.remove(c.body, c.g1, c.g2)); G.frogs.forEach(f => scene.remove(f)); G.relocs.forEach(r => scene.remove(r.spr)); if (G.loose) scene.remove(G.loose.mesh); stormLevel = 0; }

/* ============ HUD ============ */
const mini = $('mini'), mx = mini.getContext('2d'), arrow = $('nav').querySelector('svg');
function drawHUD(dt) {

  { const left = Math.max(0, NIGHT - G.t), mm = Math.floor(left / 60), ss = String(Math.floor(left % 60)).padStart(2, '0'); $('score').innerHTML = G.score + `<small>${G.caught} python${G.caught === 1 ? '' : 's'} · ${mm}:${ss} left</small>`; const o = (G.cubesO || 0) + ' / 25', b = (G.cubesB || 0) + ' / 25'; if ($('cubeO').textContent !== o) $('cubeO').textContent = o; if ($('cubeB').textContent !== b) $('cubeB').textContent = b; { const r = $('score').getBoundingClientRect(), co = $('cubeOw'), cb = $('cubeBw'); co.style.top = cb.style.top = (r.top + r.height / 2) + 'px'; co.style.right = (innerWidth - r.left + 8) + 'px'; cb.style.left = (r.right + 8) + 'px'; } } $('speed').innerHTML = Math.min(120, Math.round(Math.abs(veh.v) / VMAX_ROAD * 120)) + '<br><small>mph</small>';
  const al = G.alerts.slice().sort((a, b) => (a.pre > 0) - (b.pre > 0) || a.rem - b.rem);
  $('alerts').innerHTML = al.map(a => a.pre > 0 ? `<div class="al pre"><span class="t">…</span><b>System ${a.sy.n}</b> <span class="d">something near</span></div>` : `<div class="al${a.trophy ? ' mega' : ''}"><span class="t">${Math.ceil(a.rem)}s</span><svg class="ar" viewBox="0 0 40 40" style="transform:rotate(${-(Math.atan2(a.sy.x - veh.x, a.sy.z - veh.z) - veh.h)}rad)"><path d="M20 3 L33 34 L20 27 L7 34 Z" fill="${a.trophy ? '#ffd54a' : '#3ddc84'}" stroke="#062" stroke-width="2"/></svg><b>${a.trophy ? 'MEGA #' + a.sy.n : 'System ' + a.sy.n}</b> <span class="d">${MI(a.dist || 0)}</span></div>`).join('');
  { const mw = $('miniWrap').getBoundingClientRect(), nv = $('nav'); if (mw.height) { nv.style.setProperty('bottom', (innerHeight - mw.top + 6) + 'px', 'important'); nv.style.setProperty('left', mw.left + 'px', 'important'); } }
  if (false) { const a = al[0]; arrow.style.transform = `rotate(${-(Math.atan2(a.sy.x - veh.x, a.sy.z - veh.z) - veh.h)}rad)`; $('navTxt').textContent = 'System ' + a.sy.n + ' · ' + Math.round(a.dist || 0) + ' m'; $('nav').classList.remove('hidden'); }
  else if (G.loose && G.loose.seen) { arrow.style.transform = `rotate(${-(Math.atan2(G.loose.x - veh.x, G.loose.z - veh.z) - veh.h)}rad)`; $('navTxt').textContent = 'Loose python · ' + MI(Math.hypot(G.loose.x - veh.x, G.loose.z - veh.z)); $('nav').classList.remove('hidden'); }
  else $('nav').classList.add('hidden');
  const near = al.some(a => a.dist < 35 && Math.abs(veh.v) >= 4.5) || (G.loose && G.loose.seen && Math.hypot(veh.x - G.loose.x, veh.z - G.loose.z) < 22 && Math.abs(veh.v) >= 4.5); $('hint').style.opacity = near ? 1 : 0;
  // minimap
  const w = mini.clientWidth, h = mini.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2); if (mini.width !== (w * dpr | 0) || mini.height !== (h * dpr | 0)) { mini.width = w * dpr | 0; mini.height = h * dpr | 0; }
  mx.setTransform(dpr, 0, 0, dpr, 0, 0); mx.globalAlpha = .85; mx.drawImage(MAPBASE || MAPSRC || MAPIMG, 0, 0, w, h); mx.globalAlpha = 1; const X = x => (1 - x / W) * w, Y = z => (1 - z / H) * h;
  mx.lineCap = 'butt'; if (LOC.levee || LOC.canal) { const rw = Math.max(2, 13 * h / H), cw = Math.max(3, 14 * h / H), off = Math.max(18 * h / H, rw / 2 + cw / 2) * Math.sign(Y(18) - Y(0)); mx.strokeStyle = '#2f7fc1'; mx.lineWidth = cw; mx.beginPath(); for (let x = 0; x <= W; x += 50) x ? mx.lineTo(X(x), Y(roadZ(x)) + off) : mx.moveTo(X(x), Y(roadZ(x)) + off); mx.stroke(); } TRAILS.forEach(P => { mx.strokeStyle = '#d8b878'; mx.lineWidth = Math.max(2, 11 * h / H); mx.beginPath(); P.forEach(([x, z], i) => i ? mx.lineTo(X(x), Y(z)) : mx.moveTo(X(x), Y(z))); mx.stroke(); }); if (LOC.road) { mx.strokeStyle = '#d8b878'; mx.lineWidth = Math.max(2, 13 * h / H); mx.beginPath(); for (let x = 0; x <= W; x += 50) x ? mx.lineTo(X(x), Y(roadZ(x))) : mx.moveTo(X(x), Y(roadZ(x))); mx.stroke(); } if (LOC.levee) { mx.strokeStyle = '#d8b878'; mx.lineWidth = Math.max(2, 11 * w / W); mx.beginPath(); mx.moveTo(X(LEV_X), Y(roadZ(LEV_X))); mx.lineTo(X(LEV_X), Y(LEV_TOP)); mx.stroke(); }
  const blink = (performance.now() / 300 | 0) % 2;
  G.systems.forEach(sy => { const a = G.alerts.find(q => q.sy === sy); const mg = !!(a && a.trophy && !(a.pre > 0)), mf = (performance.now() / 120 | 0) % 2 === 0; mx.fillStyle = !sy.online ? '#666' : mg ? (mf ? '#ffd54a' : '#fff') : a ? (blink ? '#3ddc84' : '#0a5') : sy.flooded ? '#9fc6ff' : '#fff'; mx.beginPath(); mx.arc(X(sy.x), Y(sy.z), mg ? (mf ? 8 : 5.5) : a ? 5 : 3.4, 0, 7); if (sy.broken) mx.fillStyle = '#ff5050'; mx.fill(); if (a) { mx.strokeStyle = mg ? '#ffd54a' : '#3ddc84'; mx.lineWidth = mg ? 3 : 2; mx.beginPath(); mx.arc(X(sy.x), Y(sy.z), 7 + (performance.now() / (mg ? 45 : 90) % (mg ? 16 : 9)), 0, 7); mx.stroke(); if (mg) { mx.beginPath(); mx.arc(X(sy.x), Y(sy.z), 7 + ((performance.now() / 45 + 8) % 16), 0, 7); mx.stroke(); } } mx.font = '800 11px Inter,Arial'; mx.lineWidth = 2.5; mx.strokeStyle = 'rgba(0,0,0,.85)'; mx.strokeText(String(sy.n), X(sy.x) + 4, Y(sy.z) - 3); mx.fillStyle = mg ? '#ffd54a' : a ? '#3ddc84' : '#fff'; mx.fillText(String(sy.n), X(sy.x) + 4, Y(sy.z) - 3); });
  if (al.length) { const s0 = al[0].sy; mx.setLineDash([4, 3]); mx.strokeStyle = 'rgba(61,220,132,.9)'; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(X(veh.x), Y(veh.z)); mx.lineTo(X(s0.x), Y(s0.z)); mx.stroke(); mx.setLineDash([]); }
  if (DRONE) { mx.fillStyle = '#3ddc84'; mx.beginPath(); mx.arc(X(DRONE.x), Y(DRONE.z), 4, 0, 7); mx.fill(); }
  if (G.loose && G.loose.seen) { mx.fillStyle = '#f5a623'; mx.fillRect(X(G.loose.x) - 2, Y(G.loose.z) - 2, 4, 4); }
  const other = veh === truck ? boat : truck; mx.fillStyle = '#888'; mx.fillRect(X(other.x) - 2, Y(other.z) - 2, 4, 4);
  drawVeh(mx, X(veh.x), Y(veh.z), veh.h, .95);
}

/* system visuals */
function updateSystems(now) {
  const blink = Math.sin(now * .012) > 0;
  for (const sy of G.systems) { const a0 = G.alerts.find(q => q.sy === sy), pre = a0 && a0.pre > 0, a = pre ? null : a0, p = sy.spr.position; const capHere = state === 'capture' && CAP && CAP.sy === sy; const want = !!a && state !== 'capture'; if (sy.look !== want) { sy.look = want; sy.pyS.visible = false; const alt = sy.n % 2 ? 'a' : 'b'; if (want) { sy.spr.material.map = TEX['trap-py-' + alt]; sy.spr.material.color.setHex(0xd8d2dc); if (alt === 'a') { sy.spr.scale.set(1.89, 2.38, 1); sy.spr.center.set(.587, 0); } else { sy.spr.scale.set(1.9, 2.39, 1); sy.spr.center.set(.598, .01); } } else { sy.spr.material.map = TEX['system']; sy.spr.material.color.setHex(sy.broken ? 0x553333 : 0xb0aab8); sy.spr.scale.set(1.25, 2.3, 1); sy.spr.center.set(.5, 0); } sy.tufts.forEach(t => { if (Math.hypot(t.position.x - sy.x, t.position.z - sy.z) < 3.4) t.visible = !want; }); } sy.led.position.set(p.x, .78, p.z); sy.lab.position.set(p.x, 3.1, p.z);
    const dist = Math.hypot(veh.x - p.x, veh.z - p.z);
    sy.bat.visible = !!a && state !== 'capture' && !(G.alerts.length && state === 'capture'); if (a) { sy.bat.material.opacity = .75 + Math.sin(now * .006) * .2; const mg = !!a.trophy, fl = mg ? (now / 120 | 0) % 2 === 0 : blink, col = mg ? (fl ? 0xffd54a : 0x3ddc84) : 0x3ddc84; sy.led.material.color.setHex(col); sy.led.visible = mg ? true : blink; sy.led.scale.setScalar(mg ? (fl ? 4.6 : 3) : 2.4); sy.beam.visible = true; sy.beam.material.color.setHex(col); sy.beam.material.opacity = fl ? 1 : (mg ? .35 : .55); sy.beam.scale.set(mg ? (fl ? 20 : 12) : 9, mg ? 200 : 140, 1); sy.beam.position.set(p.x, 0, p.z); }
    else if (capHere) { sy.led.visible = false; sy.beam.visible = false; }
    else { sy.beam.visible = sy.online; sy.beam.position.set(p.x, 0, p.z); sy.beam.material.color.setHex(pre ? 0xff3030 : 0x3a7bff); sy.beam.material.opacity = pre ? .7 : .45; sy.beam.scale.set(pre ? 5 : 3, pre ? 70 : 45, 1); sy.led.visible = sy.online; sy.led.material.color.setHex(pre ? 0xff3030 : 0x3a7bff); sy.led.scale.setScalar(.9); }
    const cd = Math.hypot(camera.position.x - p.x, camera.position.z - p.z), k = Math.max(1.2, cd * .045); sy.lab.scale.set(2 * k, k, 1); sy.lab.visible = sy.online && state !== 'capture'; sy.lab.material.color.setHex(a ? 0x3ddc84 : 0xffffff); }
  RAMPGLOW.forEach(g => g.material.opacity = .5 + .5 * Math.sin(now * .004));
}

/* camera & lights */
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
function captureCamera(now) { const c = CAP.cam, t = now * .001; camera.position.set(c.p.x + Math.sin(t * 1.3) * .05, c.p.y + Math.sin(t * 1.9) * .04, c.p.z + Math.cos(t * 1.1) * .05); camera.lookAt(c.l);
  head.position.copy(camera.position); head.target.position.copy(c.l); if (CAP.sy) { CAP.sy.beam.visible = false; CAP.sy.lab.visible = false; CAP.sy.led.visible = true; CAP.sy.led.material.color.setHex(0x3ddc84); } }
function updateCamera(dt, snap) { if (camera.near !== .1) { camera.near = .1; camera.updateProjectionMatrix(); }
  // the camera stays locked behind the vehicle at any speed (only the heading is smoothed), so the vehicle never drifts toward the middle of the screen
  if (snap || updateCamera.h === undefined) updateCamera.h = veh.h; else { let d = veh.h - updateCamera.h; d = Math.atan2(Math.sin(d), Math.cos(d)); updateCamera.h += d * clamp(dt * 9, 0, 1); }
  const ch = updateCamera.h, fx = Math.sin(ch), fz = Math.cos(ch), isT = veh === truck, back = isT ? 17.5 : 19, hgt = isT ? 15.2 : 14;
  camPos.set(veh.x - fx * back, hgt, veh.z - fz * back); camLook.set(veh.x + fx * 18, isT ? 2.4 : 1.6, veh.z + fz * 18); camera.position.copy(camPos); camera.lookAt(camLook);
}
function updateLights() {
  const fx = Math.sin(veh.h), fz = Math.cos(veh.h); head.position.set(veh.x + fx * 2, 1.6, veh.z + fz * 2); if (state === 'race') { head.intensity = has('lights') ? 10 : 5.5; head.distance = has('lights') ? 260 : 130; } head.target.position.set(veh.x + fx * 34, 0, veh.z + fz * 34); barL.position.set(veh.x, 3.2, veh.z);
  SKY.moon.position.set(camera.position.x - 700, 560, camera.position.z + 1000); SKY.stars.position.set(camera.position.x, 0, camera.position.z);
  moon.position.set(camera.position.x - 300, 400, camera.position.z + 200); moon.target.position.set(camera.position.x, 0, camera.position.z);
  for (const w of G.wild) { const mvx = w.dx, mvz = w.dz; const cr = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0); const right = mvx * cr.x + mvz * cr.z >= 0; w.spr.scale.x = Math.abs(w.spr.scale.x) * (right ? 1 : -1); }
}

/* input */
const keymap = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'brake', ArrowUp: 'go', KeyW: 'go' };
addEventListener('keydown', e => {
  if (state === 'capture' && CAP) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); act(); } if (e.code === 'Digit1') chooseMode('shoot'); if (e.code === 'Digit2') chooseMode('grab');  return; }
  if (state === 'race') { if (e.code === 'KeyQ') shift(1); if (e.code === 'KeyZ') shift(-1); if (e.code === 'KeyR') setGear('R'); if (e.code === 'KeyF') setGear('D'); }
  if (state === 'liftoff' && (e.code === 'Space' || e.code === 'Enter')) LIFT.skip = true;
  if (e.code === 'KeyE') doSwitch(); if (e.code === 'KeyP' && (state === 'race' || state === 'paused')) togglePause(); if (e.code === 'KeyM') { audioInit(); setMute(!AU.on); }
  if (state === 'race' && (e.code === 'ArrowDown' || e.code === 'KeyS')) { setGear('R'); input.go = 1; e.preventDefault(); } if (state === 'race' && (e.code === 'ArrowUp' || e.code === 'KeyW')) setGear('D'); const k = keymap[e.code]; if (k) { input[k] = 1; e.preventDefault(); }
});
addEventListener('keyup', e => { const k = keymap[e.code]; if (k) input[k] = 0; if (e.code === 'ArrowDown' || e.code === 'KeyS') input.go = 0; });
[].forEach(([id, k]) => { const b = $(id), on = v => e => { e.preventDefault(); input[k] = v; b.classList.toggle('on', !!v); if (v) audioInit(); };
  b.addEventListener('pointerdown', on(1)); b.addEventListener('pointerup', on(0)); b.addEventListener('pointercancel', on(0)); b.addEventListener('pointerleave', on(0)); });
const GEARS = ['R', 'D'];
function setGear(g) { input.gear = g; document.querySelectorAll('#gears .gear').forEach(b => b.classList.toggle('sel', b.dataset.g === g)); }
function shift(d) { setGear(GEARS[clamp(GEARS.indexOf(input.gear) + d, 0, 1)]); sfx.tick(); }
document.querySelectorAll('#gears .gear').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); setGear(b.dataset.g); sfx.tick(); }));
/* thumbstick: the circle follows your thumb; left/right steers */
(() => { const pad = $('joy'), kn = $('joyKnob'); let id = null, kx = 0, ky = 0;
  const set = (x, y) => { kx = x; ky = y; kn.style.transform = `translate(${x}px,${y}px)`; const R = pad.clientWidth * .34; let a = R > 1 ? -x / R : 0; const dz = .16; a = Math.abs(a) < dz ? 0 : Math.sign(a) * Math.pow((Math.abs(a) - dz) / (1 - dz), 1.15); input.axis = isFinite(a) ? clamp(a, -1, 1) : 0; if (id !== null && R > 1) setGear(y > R * .5 ? 'R' : 'D'); };
  const move = e => { if (e.pointerId !== id) return; const r = pad.getBoundingClientRect(), R = r.width * .34; let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2); const L = Math.hypot(x, y); if (L > R) { x *= R / L; y *= R / L; } set(x, y); };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); id = e.pointerId; pad.setPointerCapture(id); pad.classList.add('on'); input.go = 1; move(e); });
  pad.addEventListener('pointermove', move);
  const up = e => { if (e.pointerId !== id) return; id = null; input.go = 0; pad.classList.remove('on'); const back = () => { if (id !== null) return; set(kx * .5, ky * .5); if (Math.hypot(kx, ky) > .5) requestAnimationFrame(back); else set(0, 0); }; back(); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  window.__steerMode = () => set(0, 0);
})();
function togglePause() { if (state === 'race') { state = 'paused'; show('pause'); } else if (state === 'paused') { state = 'race'; show('pause', false); } }
$('bPause').onclick = togglePause; $('bResume').onclick = togglePause; $('bQuit').onclick = () => { show('pause', false); endNight(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'race') togglePause(); });

/* main loop */
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; updRot(); if (needRotate()) return;
  if (MAP.toastT > 0) { MAP.toastT -= dt; if (state === 'pick' || state === 'relocmap') drawMap(); }
  if (state === 'pick') return;
  if (state === 'deploying') { let done = true; MAP.anim.forEach(d => { d.k += dt / 2.2; if (d.k < 1) done = false; }); drawMap(); if (done) finishDeploy(); return; }
  if (!G || state === 'title' || state === 'load' || state === 'report' || state === 'relocmap') return;
  if (state === 'liftoff') { updateLiftoff(dt); updateTruckSprite(); updateBoat(dt); updateSystems(now); updateLights(); updateFX(dt, now); render(); return; }
  if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) $('msg').style.opacity = 0; }
  if (state === 'race') updateRace(dt); if (state === 'capture') { updateCapture(dt); capRain(dt); };
  if (state === 'capture' && CAP && CAP.cam) { updateTruckSprite(); updateBoat(dt); updateSystems(now); updateLights(); if (CAP.step === 0 && CAP.rifle) { chooseCamera(); vehVis(false); } else if (rifleOn()) { rifleCamera(now); vehVis(false); } else captureCamera(now); } else { updateCamera(dt, false); updateTruckSprite(); updateBoat(dt); updateSystems(now); updateLights(); }
  updateFX(dt, now); updateItems(dt, now); updateBlackCubes(dt, now); updateDrone(dt); updDroneBtn(); updateRep(dt); updRepBtn(); if (!G.failed && G.t > G.failAt) { G.failed = true; failSystem(); }
  if (false) { G.askedTrio = true; const t = droneTarget(); if (t) { askDrone(t); return; } } if (G.alerts.length < 3) G.askedTrio = false;
  if (AU.engG) { const sp = Math.abs(veh.v), base = state === 'race' ? 1 : (state === 'capture' || state === 'paused') ? .4 : 0; /* motor goes silent on the report, title and menus */
    if (AU.fanG) { const on = veh === boat && state === 'race'; AU.fanG.gain.value = on ? .025 + sp / 56 * .13 : 0; AU.fanF.frequency.value = 240 + sp * 8; }
    if (veh === boat) { AU.engG.gain.value = base * (.03 + sp / 67 * .05); AU.eng.frequency.value = 95 + sp * 3.2; AU.trG.gain.value = 0; }
    else { const gear = sp < 15 ? sp / 15 : sp < 35 ? (sp - 15) / 20 : (sp - 35) / 32, rpm = 28 + gear * 34 + sp * .35, puls = .7 + .3 * Math.sin(now * .001 * Math.PI * 2 * (rpm / 3)); AU.engG.gain.value = 0; AU.tr.frequency.value = rpm; AU.tr2.frequency.value = rpm * 1.51; AU.trF.frequency.value = 160 + gear * 260; AU.trG.gain.value = base * (.06 + sp / 67 * .06) * puls; } }
  render(); if (state === 'race' || state === 'capture' || state === 'paused') drawHUD(dt);
}

/* load */
function load() {
  let done = 0; const total = ASSETS.length + PRELOAD_IMG.length + 3, tick = () => { done++; $('loadbar').style.width = (done / total * 100) + '%'; if (done === total) ready(); };
  ASSETS.forEach(n => { TEX[n] = loader.load('img/' + n + '.webp?v=19', t => { t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; try { addDriver(t, n); } catch (e) {} tick(); }, undefined, tick); });
  PRELOAD_IMG.forEach(n => { const i = new Image(); i.onload = i.onerror = tick; i.src = 'img/' + n + '.webp?v=19'; });
  MAPIMG.onload = MAPIMG.onerror = tick; MAPIMG.src = 'img/' + LOC.map + '.webp?v=19';
  const ri = new Image(); ri.onload = () => { const c = document.createElement('canvas'); c.width = GW; c.height = GH; const g = c.getContext('2d'); g.drawImage(ri, 0, 0); const d = g.getImageData(0, 0, GW, GH).data; RISK = new Uint8Array(GW * GH); for (let i = 0; i < GW * GH; i++) RISK[i] = d[i * 4]; despeckle(); clumpRisk(); buildHammocks(); try { MAPSRC = buildTerrainMap(); } catch (e) { MAPSRC = null; } tick(); }; ri.onerror = tick; ri.src = 'img/' + LOC.risk + '.png?v=14';
  const ti = new Image(); ti.onload = ti.onerror = tick; ti.src = 'img/title-hopper.jpg?v=1';
}
function ready() {
  buildWorld(); buildVehicles(); buildRain(); buildFX(); buildBillboards(); buildItems(); setTitleBg(); resize();
  truck.x = 300; truck.z = roadZ(300); veh = truck; if (LOC.boatOnly) { const p = nearestBoatPoint(340, roadZ(340) - 45); boat.x = p.x; boat.z = p.z; veh = boat; truck.x = truck.z = -9999; } updateCamera(0, true); show('load', false); show('title'); state = 'title'; requestAnimationFrame(loop); { const st = new URLSearchParams(location.search).get('start'); if (st === 'practice') setTimeout(startPractice, 50); else if (st === 'challenge') setTimeout(startChallenge, 50); }
}
addEventListener('resize', () => { if (state === 'pick' || state === 'relocmap') drawMap(); });
/* test links: ?test=nest | ape | mega (with &loc=1) jump straight to that part of the game in Practice */
{ const TEST = new URLSearchParams(location.search).get('test');
  if (TEST) { const wait = (f, t) => f() ? t() : setTimeout(() => wait(f, t), 250);
    wait(() => state === 'title', () => { try { localStorage.setItem('mpr-capinfo-v2', '1'); } catch (e) {} startPractice(); setTimeout(() => { autoPlace(); beginDeploy(); wait(() => state === 'race', () => setTimeout(() => {
      G.loose = null; G.nextLoose = 999;
      if (TEST === 'nest') { const n = G.nestList && G.nestList[0]; if (n) { veh.v = 0; startNest(n); } }
      else if (TEST === 'ape') { const a = G.apes[0]; a.at = 0; veh.v = 0; startApe(a); }
      else if (TEST === 'mega') { G.alerts.length = 0; G.forceTrophy = true; newAlert(G.systems[0]); const sy = G.systems[0]; const v = LOC.boatOnly ? boat : truck; if (veh !== v) doSwitch(); veh.x = sy.x - 9; veh.z = sy.z; veh.h = Math.PI / 2; veh.v = 0; }
    }, 600)); }, 500); }); } }
window.__pc = { accPreview(view, acc) { const nm = stkName(view, acc), im = TEX[nm].image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); drawAcc(g, nm, acc, null); return cv.toDataURL(); }, BCUBES, get GAR() { return GAR; }, openGarage, ITEMS, get REP() { return REP; }, BILLS, roadZ, OBST, wheelFrames, get CAP() { return CAP; }, aimHead() { CAP.rifle.freeze = true; }, vehPreview(k, v) { const t = vehTex(k, v), im = t.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL(); }, fanPreview(view, k) { const t = vehTex('boat', view); fanFrame(view, t); return FANC.get(t.uuid)[k].image.toDataURL(); }, get NESTS() { return G.nestList; }, isWaterAt: (x, z) => isWater(x, z), topShot(px = 840) { const c = renderer.domElement, keep = { pos: camera.position.clone(), up: camera.up.clone(), fov: camera.fov, far: camera.far, near: camera.near, fog: scene.fog, asp: camera.aspect, w: c.width, h: c.height }; renderer.setSize(px, px * H / W, false); camera.aspect = W / H; camera.fov = 40; camera.near = 100; camera.far = 12000; camera.up.set(0, 0, 1); camera.position.set(W / 2, 1600 / Math.tan(20 * Math.PI / 180), H / 2); camera.lookAt(W / 2, 0, H / 2); camera.updateProjectionMatrix(); scene.fog = null; renderer.render(scene, camera); const url = c.toDataURL('image/png'); scene.fog = keep.fog; camera.up.copy(keep.up); camera.position.copy(keep.pos); camera.fov = keep.fov; camera.far = keep.far; camera.near = keep.near; camera.aspect = keep.asp; camera.updateProjectionMatrix(); renderer.setSize(keep.w / renderer.getPixelRatio(), keep.h / renderer.getPixelRatio(), false); return url; }, gridPng() { const c = document.createElement('canvas'); c.width = GW; c.height = GH; const g = c.getContext('2d'), id = g.createImageData(GW, GH); for (let i = 0; i < GW * GH; i++) { const w = RISK[i] === 0; id.data.set(w ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4); } g.putImageData(id, 0, 0); return c.toDataURL(); }, dbgHide(k) { let n = 0; scene.traverse(o => { if (o.isMesh && WATERS.includes(o.material)) { if (n === k) o.visible = false; n++; } }); }, dbgPix(x, z) { let r = null; scene.traverse(o => { if (o.isMesh && o.material && o.material.alphaMap && WATERS.includes(o.material)) { const c = o.material.alphaMap.image; const g = c.getContext("2d"); r = [x / W * c.width, (1 - z / H) * c.height, Array.from(g.getImageData(x / W * c.width | 0, (1 - z / H) * c.height | 0, 1, 1).data), Array.from(g.getImageData((1 - x / W) * c.width | 0, (1 - z / H) * c.height | 0, 1, 1).data)]; } }); return r; }, dbgHideWater(on) { scene.traverse(o => { if (o.isMesh && WATERS.includes(o.material)) o.visible = !on; }); }, dbgAlpha() { let r = null; scene.traverse(o => { if (o.isMesh && o.material && o.material.alphaMap && WATERS.includes(o.material)) { const c = o.material.alphaMap.image, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] > 115; r = [c.width, c.height, s / (d.length / 4), RISK.filter(v => v === 0).length / RISK.length]; } }); return r; }, dbgWater() { const out = []; scene.traverse(o => { if (o.isMesh && WATERS.includes(o.material)) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; out.push([o.geometry.type, Math.round(b.max.x - b.min.x), Math.round(b.max.y - b.min.y), Math.round(b.max.z - b.min.z), o.position.toArray().map(Math.round), !!o.material.alphaMap, o.material.alphaTest]); } }); return out; }, wetAt: (x, z) => wetAt(x, z), get DEER() { return G.deer; }, topo() { const c = document.createElement('canvas'); c.width = 840; c.height = 640; c.getContext('2d').drawImage(MAPBASE, 0, 0, 840, 640); return c.toDataURL('image/png'); }, get APES() { return G.apes; }, apeForce(kind, near) { const a = G.apes.find(q => q.kind === kind); if (a.live) apeGone(a, true); a.done = false; return apeSpawn(a, near); }, get APEV() { return APEV; }, truckOK: (x, z) => truckOK(x, z), spawnWild: (...a) => spawnWild(...a), setStorm(v) { stormLevel = v; rain.visible = v > .01; rain.material.opacity = v * .45; }, get WADERS() { return G.waders; }, get BLIMP() { return G.blimp; }, forceTrophy() { G.forceTrophy = true; }, async shareCard() { return (await makeShareCard()).toDataURL('image/jpeg', .85); }, capProbe() { const r = CAP.rifle, sp = r.spr, L = sp.position.clone().addScaledVector(r.R, sp.center.x * sp.scale.x), Rt = sp.position.clone().addScaledVector(r.R, -(1 - sp.center.x) * sp.scale.x); return [toScreen(L), toScreen(Rt), toScreen(brainWorld().clone()), sp.material.map.image.width, sp.material.map.image.height]; }, act, chooseMode, get G() { return G; }, get state() { return state; }, get veh() { return veh; }, truck, boat, input, startPractice, startChallenge: () => startChallenge(true), autoPlace, beginDeploy, doSwitch,
  forceAlert(i = 0) { newAlert(G.systems[i]); }, setGear, shift, teleport(x, z, h, which) { const v = which === 'boat' ? boat : truck; veh = v; v.x = x; v.z = z; v.h = h ?? v.h; v.v = 0; updateCamera(0, true); }, roadZ,
  capTap, capEnd, setCapStep: n => setCapStep(n), spawnWild, spawnLoose, endNight };

/* ============ intro video + title music (Build 189) ============ */
const TITLE_MUSIC = new Audio('audio/title-southern-rock.mp3?v=1');
TITLE_MUSIC.loop = true; TITLE_MUSIC.preload = 'auto'; TITLE_MUSIC.volume = 0;
const MUS = { want: false, unlocked: false, fadeT: 0, VOL: .55 };
function musicTarget() { return (MUS.want && AU.on) ? MUS.VOL : 0; }
function musicFade(ms = 700) {
  clearInterval(MUS.fadeT); const to = musicTarget(), from = TITLE_MUSIC.volume, steps = Math.max(1, Math.round(ms / 40)); let i = 0;
  if (to > 0 && TITLE_MUSIC.paused) TITLE_MUSIC.play().catch(() => { });
  MUS.fadeT = setInterval(() => { i++; TITLE_MUSIC.volume = Math.max(0, Math.min(1, from + (to - from) * i / steps)); if (i >= steps) { clearInterval(MUS.fadeT); if (to === 0) TITLE_MUSIC.pause(); } }, 40);
}
function titleMusic(on) { MUS.want = on; if (MUS.unlocked) musicFade(on ? 1200 : 700); }
function unlockMusic() { // must run inside a tap: lets phones play the track later
  if (MUS.unlocked) return; MUS.unlocked = true;
  TITLE_MUSIC.play().then(() => { if (!MUS.want || !AU.on) TITLE_MUSIC.pause(); else musicFade(1200); }).catch(() => { MUS.unlocked = false; });
}
{ const _setMute = setMute; setMute = on => { _setMute(on); if (MUS.unlocked) musicFade(300); const v = document.getElementById('introVid'); if (v) v.muted = !on; }; }
// first tap anywhere on the title screen starts the music if the intro was skipped by a link
addEventListener('pointerdown', () => { const io = document.getElementById('intro'); if (state === 'title' && !(io && io.classList.contains('on'))) { MUS.want = true; unlockMusic(); } }, true);

(function introSetup() {
  const css = document.createElement('style'); css.id = 'intro-video';
  css.textContent = '#intro{position:fixed;inset:0;z-index:90;background:#000;display:none;align-items:center;justify-content:center}#intro.on{display:flex}#intro video{width:100%;height:100%;object-fit:contain;background:#000}#intro .ib{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(0,0,0,.35)}#intro .ib.hide{display:none}#introPlay{font:800 20px/1 system-ui,sans-serif;padding:16px 28px;border-radius:999px;border:0;background:#f39a1e;color:#111;box-shadow:0 6px 24px rgba(0,0,0,.5)}#introSkip{position:absolute;right:14px;top:max(14px,env(safe-area-inset-top));font:700 14px system-ui,sans-serif;padding:9px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(10,8,20,.6);color:#fff;z-index:2}#intro .ib small{color:rgba(255,255,255,.75);font:600 13px system-ui,sans-serif}';
  document.head.appendChild(css);
  const d = document.createElement('div'); d.id = 'intro';
  d.innerHTML = '<video id="introVid" playsinline preload="auto" poster="video/intro-poster.jpg?v=1" src="video/intro-30s.mp4?v=1"></video><div class="ib" id="introCover"><button id="introPlay">▶ Play intro</button><small>30 seconds · sound on</small></div><button id="introSkip">Skip ›</button>';
  document.body.appendChild(d);
  const v = d.querySelector('video');
  let done = false;
  const finish = () => { if (done) return; done = true; try { v.pause(); } catch (e) { } d.classList.remove('on'); titleMusic(state === 'title'); };
  $('introPlay').onclick = () => { audioInit(); unlockMusic(); v.muted = !AU.on; $('introCover').classList.add('hide'); v.currentTime = 0; v.play().catch(finish); };
  $('introSkip').onclick = () => { audioInit(); MUS.want = true; unlockMusic(); finish(); };
  v.onended = finish; v.onerror = finish; v.ontimeupdate = () => { if (v.duration && v.currentTime >= v.duration - .08) finish(); };
  window.MPR_INTRO = { show() { done = false; $('introCover').classList.remove('hide'); d.classList.add('on'); }, finish, music: () => ({ playing: !TITLE_MUSIC.paused, volume: +TITLE_MUSIC.volume.toFixed(2), state }) };
})();

{ // show the intro once loading finishes (skipped when a start= link jumps straight into a race)
  const _ready = ready;
  ready = function () {
    _ready.apply(this, arguments);
    if (!new URLSearchParams(location.search).get('start')) window.MPR_INTRO.show(); else MUS.want = true;
  };
}
// music plays on the title and menu screens, fades out when the night starts, and returns on the way home
{ let last = null; const watch = () => { if (state !== last) { last = state; if (state === 'race' || state === 'deploying' || state === 'liftoff' || state === 'capture') titleMusic(false); else if (state === 'title' && !$('intro').classList.contains('on')) titleMusic(true); } requestAnimationFrame(watch); }; requestAnimationFrame(watch); }

load();
}

{ const t = document.getElementById('title'); if (t) { const v = document.createElement('div'); v.textContent = 'Build 189'; v.style.cssText = 'position:absolute;left:8px;bottom:6px;font-size:10px;color:rgba(255,255,255,.45);z-index:5;pointer-events:none'; t.appendChild(v); } }
