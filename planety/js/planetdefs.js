// Definicje ciał niebieskich. bake = parametry shadera generującego tekstury.
// type: 0 skalista, 1 gazowa, 2 gwiazda
export const PLANETS = [
  { id: 'earth', name: 'Ziemia', desc: 'Kontynenty, oceany, miasta i chmury', kind: 0, type: 0, radius: 1.0,
    hScale: 0.018, sea: 0.5, bump: 1.0,
    atmo: { beta: [0.18, 0.42, 1.0], mie: 0.12, height: 0.03, intensity: 0.55 },
    clouds: { alt: 0.008, opacity: 0.9, speed: 0.004 }, tilt: 0.41, rot: 0.035, ui: ['#2b6fd6', '#3c8a3a'] },
  { id: 'moon', name: 'Księżyc', desc: 'Pradawne kratery i morza bazaltowe', kind: 1, type: 0, radius: 0.55,
    hScale: 0.02, sea: 0.0, bump: 1.4, atmo: null, clouds: null, tilt: 0.03, rot: 0.02, ui: ['#8c8c8c', '#4a4a4a'] },
  { id: 'mars', name: 'Mars', desc: 'Rdzawe pustynie, czapy polarne, Valles Marineris', kind: 2, type: 0, radius: 0.72,
    hScale: 0.024, sea: 0.0, bump: 1.2, atmo: { beta: [1.0, 0.55, 0.32], mie: 0.6, height: 0.03, intensity: 0.45 },
    clouds: null, tilt: 0.44, rot: 0.034, ui: ['#c1532c', '#7a2e17'] },
  { id: 'venus', name: 'Wenus', desc: 'Gęsta, żółta atmosfera i wulkaniczna powierzchnia', kind: 3, type: 0, radius: 0.95,
    hScale: 0.012, sea: 0.0, bump: 0.8, atmo: { beta: [1.0, 0.85, 0.45], mie: 0.8, height: 0.05, intensity: 1.2 },
    clouds: { alt: 0.012, opacity: 0.97, speed: 0.012 }, tilt: 0.05, rot: -0.01, ui: ['#e3c27a', '#a7823c'] },
  { id: 'jupiter', name: 'Jowisz', desc: 'Gazowy olbrzym z Wielką Czerwoną Plamą', kind: 4, type: 1, radius: 2.6,
    hScale: 0.0, sea: 0.0, bump: 0.15, atmo: { beta: [0.9, 0.8, 0.65], mie: 0.3, height: 0.02, intensity: 0.6 },
    clouds: null, tilt: 0.05, rot: 0.06, ui: ['#d8b38a', '#9b6b45'] },
  { id: 'saturn', name: 'Saturn', desc: 'Bladozłote pasy i potężne pierścienie', kind: 5, type: 1, radius: 2.2,
    hScale: 0.0, sea: 0.0, bump: 0.12, atmo: { beta: [0.95, 0.85, 0.6], mie: 0.3, height: 0.02, intensity: 0.55 },
    rings: { inner: 1.25, outer: 2.35, color: [0.93, 0.84, 0.68], density: 1.0 }, clouds: null, tilt: 0.47, rot: 0.055, ui: ['#e6d2a0', '#b0905a'] },
  { id: 'uranus', name: 'Uran', desc: 'Lodowy olbrzym przewrócony na bok', kind: 6, type: 1, radius: 1.7,
    hScale: 0.0, sea: 0.0, bump: 0.08, atmo: { beta: [0.45, 0.9, 1.0], mie: 0.2, height: 0.03, intensity: 0.9 },
    rings: { inner: 1.55, outer: 2.0, color: [0.6, 0.65, 0.7], density: 0.35 }, clouds: null, tilt: 1.71, rot: 0.04, ui: ['#9fe3ea', '#5fb4c2'] },
  { id: 'neptune', name: 'Neptun', desc: 'Lazurowe burze i Wielka Ciemna Plama', kind: 7, type: 1, radius: 1.65,
    hScale: 0.0, sea: 0.0, bump: 0.1, atmo: { beta: [0.25, 0.45, 1.0], mie: 0.2, height: 0.03, intensity: 1.0 },
    clouds: null, tilt: 0.49, rot: 0.045, ui: ['#3256d8', '#1c2f8c'] },
  { id: 'sun', name: 'Słońce', desc: 'Gwiazda – granulacja, plamy, protuberancje', kind: 8, type: 2, radius: 3.2,
    hScale: 0.0, sea: 0.0, bump: 0.0, atmo: null, clouds: null, tilt: 0.12, rot: 0.02, ui: ['#ffcf4a', '#ff7a12'] },
  { id: 'pyros', name: 'Pyros', desc: 'Fikcyjny świat lawy z ognistymi rzekami', kind: 9, type: 0, radius: 0.85,
    hScale: 0.02, sea: 0.0, bump: 1.3, atmo: { beta: [1.0, 0.45, 0.25], mie: 0.7, height: 0.03, intensity: 0.7 },
    clouds: null, tilt: 0.2, rot: 0.03, ui: ['#ff5a1f', '#2a120c'] },
  { id: 'thalassa', name: 'Thalassa', desc: 'Fikcyjny świat-ocean z archipelagami', kind: 10, type: 0, radius: 1.1,
    hScale: 0.012, sea: 0.62, bump: 0.9, atmo: { beta: [0.2, 0.55, 1.0], mie: 0.25, height: 0.04, intensity: 1.1 },
    clouds: { alt: 0.009, opacity: 0.9, speed: 0.006 }, tilt: 0.3, rot: 0.03, ui: ['#1fa3c4', '#0d4f7a'] },
  { id: 'kryos', name: 'Kryos', desc: 'Fikcyjny lodowy glob pocięty szczelinami', kind: 11, type: 0, radius: 0.8,
    hScale: 0.016, sea: 0.0, bump: 1.1, atmo: { beta: [0.5, 0.75, 1.0], mie: 0.3, height: 0.025, intensity: 0.6 },
    clouds: null, tilt: 0.3, rot: 0.025, ui: ['#cfe9ff', '#6aa2c9'] },
  { id: 'viridia', name: 'Viridia', desc: 'Fikcyjna toksyczna dżungla pod fioletowym niebem', kind: 12, type: 0, radius: 1.0,
    hScale: 0.02, sea: 0.45, bump: 1.0, atmo: { beta: [0.7, 0.35, 1.0], mie: 0.4, height: 0.04, intensity: 1.0 },
    clouds: { alt: 0.009, opacity: 0.6, speed: 0.005 }, tilt: 0.2, rot: 0.04, ui: ['#58c23a', '#7a2bbd'] },
  { id: 'aurum', name: 'Aurum', desc: 'Fikcyjna pustynia kanionów z pierścieniem', kind: 13, type: 0, radius: 0.9,
    hScale: 0.028, sea: 0.0, bump: 1.3, atmo: { beta: [1.0, 0.7, 0.4], mie: 0.5, height: 0.03, intensity: 0.6 },
    rings: { inner: 1.4, outer: 1.9, color: [0.8, 0.7, 0.55], density: 0.6 }, clouds: null, tilt: 0.35, rot: 0.03, ui: ['#d9a24a', '#7c4b1d'] },
];

export function planetById(id) { return PLANETS.find(p => p.id === id); }

// Szablon planety generowanej w kreatorze
export function customDef(c) {
  const gas = c.style === 4;
  const hue = c.atmoHue;
  const atmoCol = hsl(hue, 0.7, 0.6);
  return {
    id: 'custom', name: c.name || 'Moja planeta', desc: 'Planeta z kreatora', kind: gas ? 21 : 20, type: gas ? 1 : 0,
    radius: c.size, hScale: gas ? 0 : 0.012 + c.mount * 0.025, sea: gas ? 0 : c.ocean, bump: gas ? 0.12 : 0.8 + c.mount,
    atmo: c.atmo > 0.02 ? { beta: atmoCol, mie: 0.3, height: 0.03, intensity: c.atmo * 1.3 } : null,
    clouds: !gas && c.clouds > 0.02 ? { alt: 0.009, opacity: c.clouds, speed: 0.005 } : null,
    rings: c.rings ? { inner: 1.35, outer: 2.1, color: hsl(c.landHue, 0.3, 0.75), density: 0.8 } : null,
    tilt: 0.3, rot: 0.03, ui: ['#888', '#444'], custom: { ...c },
  };
}
export function hsl(h, s, l) {
  const k = n => (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

// Największe aglomeracje – źródło nocnych świateł Ziemi [szer., dł., waga]
export const CITIES = [
  [35.7,139.7,1],[28.6,77.2,1],[31.2,121.5,1],[-23.5,-46.6,1],[19.4,-99.1,1],[30.0,31.2,.9],[19.1,72.9,.9],[39.9,116.4,.9],
  [23.8,90.4,.8],[34.7,135.5,.8],[40.7,-74.0,1],[24.9,67.0,.8],[-34.6,-58.4,.8],[29.6,106.5,.7],[41.0,29.0,.8],[22.6,88.4,.8],
  [14.6,121.0,.8],[6.5,3.4,.7],[-22.9,-43.2,.8],[39.1,117.2,.6],[-4.3,15.3,.5],[23.1,113.3,.9],[34.05,-118.2,1],[55.75,37.6,.9],
  [22.5,114.1,.8],[31.5,74.3,.6],[12.97,77.6,.7],[48.86,2.35,.9],[4.7,-74.1,.6],[-6.2,106.8,.8],[13.08,80.27,.6],[-12.05,-77.04,.6],
  [13.75,100.5,.7],[37.57,126.98,1],[35.18,136.9,.6],[17.38,78.48,.6],[51.5,-0.12,.9],[35.7,51.4,.7],[41.88,-87.63,.9],[30.66,104.07,.6],
  [32.06,118.8,.5],[30.59,114.3,.6],[10.8,106.7,.6],[-8.84,13.23,.4],[23.0,72.6,.5],[3.14,101.7,.6],[34.3,108.9,.5],[22.3,114.2,.8],
  [30.27,120.15,.6],[41.8,123.4,.5],[24.7,46.7,.6],[33.3,44.4,.5],[-33.45,-70.67,.6],[21.17,72.83,.4],[40.42,-3.7,.7],[31.3,120.6,.5],
  [18.52,73.86,.5],[45.8,126.5,.4],[29.76,-95.37,.8],[32.78,-96.8,.8],[43.65,-79.38,.7],[-6.8,39.28,.4],[25.76,-80.19,.7],[-19.9,-43.9,.5],
  [1.35,103.82,.7],[39.95,-75.17,.6],[33.75,-84.39,.6],[33.59,130.4,.4],[15.5,32.56,.4],[41.39,2.17,.6],[-26.2,28.05,.6],[59.93,30.36,.6],
  [36.07,120.38,.4],[38.91,121.6,.4],[38.9,-77.04,.7],[16.84,96.17,.4],[31.2,29.92,.5],[36.65,117.0,.4],[20.67,-103.35,.5],[52.52,13.4,.7],
  [41.9,12.5,.6],[45.46,9.19,.6],[52.23,21.01,.6],[50.06,19.94,.35],[48.2,16.37,.5],[47.5,19.04,.45],[50.45,30.52,.5],[-33.87,151.2,.7],
  [-37.81,144.96,.7],[-27.47,153.03,.4],[-31.95,115.86,.4],[37.77,-122.42,.7],[47.6,-122.33,.5],[33.45,-112.07,.5],[39.74,-104.99,.4],[45.5,-73.57,.5],
  [49.28,-123.12,.4],[42.36,-71.06,.6],[42.33,-83.05,.5],[44.98,-93.27,.4],[52.37,4.9,.6],[50.85,4.35,.5],[53.55,10.0,.5],[48.14,11.58,.5],
  [50.11,8.68,.5],[59.33,18.07,.4],[59.91,10.75,.3],[60.17,24.94,.3],[37.98,23.73,.5],[38.72,-9.14,.5],[33.57,-7.59,.5],[36.75,3.06,.4],
  [36.8,10.18,.3],[-1.29,36.82,.5],[9.03,38.74,.5],[5.6,-0.19,.4],[5.36,-4.0,.4],[-33.92,18.42,.5],[-29.86,31.02,.4],[25.03,121.56,.7],
  [39.04,125.76,.2],[35.18,129.08,.5],[43.06,141.35,.4],[21.03,105.85,.5],[34.53,69.17,.3],[41.3,69.24,.4],[43.24,76.89,.3],[55.0,82.93,.4],
  [56.84,60.6,.4],[39.93,32.86,.5],[25.2,55.27,.6],[25.29,51.53,.4],[21.49,39.19,.5],[10.48,-66.9,.5],[23.11,-82.37,.4],[-0.18,-78.47,.3],
  [-34.9,-56.16,.4],[-15.79,-47.88,.4],[-8.05,-34.9,.4],[-12.97,-38.5,.4],[-30.03,-51.23,.4],[-36.85,174.76,.3],[61.2,-149.9,.15],[64.15,-21.94,.12],
  [21.31,-157.86,.2],[53.48,-2.24,.5],[52.48,-1.9,.45],[55.86,-4.25,.35],[53.35,-6.26,.35],[45.76,4.84,.4],[43.3,5.37,.4],[40.85,14.27,.45],
  [44.43,26.1,.4],[42.7,23.32,.3],[54.35,18.65,.3],[51.11,17.03,.3],[49.84,24.03,.3],[53.9,27.56,.35],[56.95,24.1,.25],[54.69,25.28,.25],
  [47.37,8.54,.4],[45.07,7.69,.4],[39.47,-0.38,.4],[37.39,-5.98,.35],[26.85,80.95,.5],[25.6,85.1,.5],[26.9,75.8,.5],[21.15,79.09,.4],
  [30.73,76.78,.4],[27.7,85.3,.3],[6.93,79.85,.3],[33.69,73.04,.4],[29.0,77.0,.6],[25.32,82.97,.4],[32.65,51.67,.4],[36.3,59.6,.4],
];
