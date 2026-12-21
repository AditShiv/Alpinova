export type MountainTimePhase = 'day' | 'sunset' | 'night' | 'dawn';

export interface MountainSkyVisuals {
  cycleProgress: number; // 0..1 continuous
  phase: MountainTimePhase;
  phaseLabel: string;
  isLightMode: boolean; // true during bright Day & morning Dawn -> Light Mode UI
  daylightAmount: number; // 0..1
  nightAmount: number; // 0..1
  dawnSunsetGlow: number; // 0..1 (peaks at sunset & dawn)
  skyTop: string;
  skyMid: string;
  skyLow: string;
  skyHorizon: string;
  distantRange1: string;
  distantRange2: string;
  mountainLitTop: string;
  mountainLitMid: string;
  mountainLitBot: string;
  mountainShadeTop: string;
  mountainShadeBot: string;
  snowTop: string;
  snowBot: string;
  pineDark: string;
  pineMid: string;
  pineLight: string;
  cloudColor: string;
  cloudOpacity: number;
  starOpacity: number;
  fireflyOpacity: number;
  pollenOpacity: number;
  birdOpacity: number;
  headlampOpacity: number;
  campfireIntensity: number;
  horizonGlowColor: string;
  sun: {
    visible: boolean;
    x: number;
    y: number;
    opacity: number;
    color: string;
    coronaColor: string;
  };
  moon: {
    visible: boolean;
    x: number;
    y: number;
    opacity: number;
  };
}

export const DAY_NIGHT_CYCLE_SECONDS = 240; // 4 minutes per complete day -> sunset -> night -> dawn loop
export const INITIAL_DAYTIME_PROGRESS = 0.10; // Starts cleanly in Light Mode Daytime with sun visible in sky

interface RgbPaletteStop {
  t: number;
  skyTop: string;
  skyMid: string;
  skyLow: string;
  skyHorizon: string;
  distantRange1: string;
  distantRange2: string;
  mountainLitTop: string;
  mountainLitMid: string;
  mountainLitBot: string;
  mountainShadeTop: string;
  mountainShadeBot: string;
  snowTop: string;
  snowBot: string;
  pineDark: string;
  pineMid: string;
  pineLight: string;
  cloudColor: string;
  horizonGlowColor: string;
  sunColor: string;
  sunCoronaColor: string;
  cloudOpacity: number;
  starOpacity: number;
  fireflyOpacity: number;
  pollenOpacity: number;
  birdOpacity: number;
  headlampOpacity: number;
  campfireIntensity: number;
  dawnSunsetGlow: number;
  daylightAmount: number;
}

const SKY_STOPS: RgbPaletteStop[] = [
  {
    // 0.00 - Post-dawn bright sunlit morning
    t: 0.0,
    skyTop: '#0369A1',
    skyMid: '#38BDF8',
    skyLow: '#BAE6FD',
    skyHorizon: '#FDE68A',
    distantRange1: '#475569',
    distantRange2: '#334155',
    mountainLitTop: '#64748B',
    mountainLitMid: '#475569',
    mountainLitBot: '#334155',
    mountainShadeTop: '#334155',
    mountainShadeBot: '#1E293B',
    snowTop: '#FFFFFF',
    snowBot: '#E2E8F0',
    pineDark: '#065F46',
    pineMid: '#047857',
    pineLight: '#10B981',
    cloudColor: '#FFFBEB',
    horizonGlowColor: '#FDE047',
    sunColor: '#FEF08A',
    sunCoronaColor: '#FBBF24',
    cloudOpacity: 0.58,
    starOpacity: 0.02,
    fireflyOpacity: 0.05,
    pollenOpacity: 0.72,
    birdOpacity: 0.85,
    headlampOpacity: 0.05,
    campfireIntensity: 0.3,
    dawnSunsetGlow: 0.42,
    daylightAmount: 0.82,
  },
  {
    // 0.18 - Peak Clear Alpine Daytime (Light Mode)
    t: 0.18,
    skyTop: '#0284C7',
    skyMid: '#38BDF8',
    skyLow: '#7DD3FC',
    skyHorizon: '#E0F2FE',
    distantRange1: '#64748B',
    distantRange2: '#475569',
    mountainLitTop: '#94A3B8',
    mountainLitMid: '#64748B',
    mountainLitBot: '#475569',
    mountainShadeTop: '#475569',
    mountainShadeBot: '#1E293B',
    snowTop: '#FFFFFF',
    snowBot: '#E2E8F0',
    pineDark: '#166534',
    pineMid: '#15803D',
    pineLight: '#22C55E',
    cloudColor: '#FFFFFF',
    horizonGlowColor: '#BAE6FD',
    sunColor: '#FEF9C3',
    sunCoronaColor: '#FDE047',
    cloudOpacity: 0.64,
    starOpacity: 0,
    fireflyOpacity: 0,
    pollenOpacity: 0.9,
    birdOpacity: 1.0,
    headlampOpacity: 0,
    campfireIntensity: 0.16,
    dawnSunsetGlow: 0.08,
    daylightAmount: 1.0,
  },
  {
    // 0.34 - Late Warm Afternoon before Sunset
    t: 0.34,
    skyTop: '#0369A1',
    skyMid: '#0EA5E9',
    skyLow: '#FDBA74',
    skyHorizon: '#FED7AA',
    distantRange1: '#475569',
    distantRange2: '#334155',
    mountainLitTop: '#78716C',
    mountainLitMid: '#57534E',
    mountainLitBot: '#334155',
    mountainShadeTop: '#334155',
    mountainShadeBot: '#1E293B',
    snowTop: '#FFFBEB',
    snowBot: '#FED7AA',
    pineDark: '#14532D',
    pineMid: '#15803D',
    pineLight: '#16A34A',
    cloudColor: '#FFEDD5',
    horizonGlowColor: '#FDBA74',
    sunColor: '#FDE047',
    sunCoronaColor: '#FB923C',
    cloudOpacity: 0.55,
    starOpacity: 0.04,
    fireflyOpacity: 0.15,
    pollenOpacity: 0.7,
    birdOpacity: 0.85,
    headlampOpacity: 0.12,
    campfireIntensity: 0.35,
    dawnSunsetGlow: 0.4,
    daylightAmount: 0.78,
  },
  {
    // 0.44 - Golden & Coral Alpine Sunset
    t: 0.44,
    skyTop: '#1E1B4B',
    skyMid: '#9D174D',
    skyLow: '#EA580C',
    skyHorizon: '#FDBA74',
    distantRange1: '#312E81',
    distantRange2: '#3B0764',
    mountainLitTop: '#9A3412',
    mountainLitMid: '#475569',
    mountainLitBot: '#1E293B',
    mountainShadeTop: '#1E1B4B',
    mountainShadeBot: '#090D1F',
    snowTop: '#FFEDD5',
    snowBot: '#FDBA74',
    pineDark: '#064E3B',
    pineMid: '#065F46',
    pineLight: '#047857',
    cloudColor: '#FED7AA',
    horizonGlowColor: '#FB923C',
    sunColor: '#F97316',
    sunCoronaColor: '#F43F5E',
    cloudOpacity: 0.44,
    starOpacity: 0.32,
    fireflyOpacity: 0.65,
    pollenOpacity: 0.2,
    birdOpacity: 0.3,
    headlampOpacity: 0.58,
    campfireIntensity: 0.88,
    dawnSunsetGlow: 0.95,
    daylightAmount: 0.28,
  },
  {
    // 0.56 - Early Starlit Night (Dark Mode)
    t: 0.56,
    skyTop: '#050C1B',
    skyMid: '#0D1E36',
    skyLow: '#163454',
    skyHorizon: '#1E4668',
    distantRange1: '#0F253A',
    distantRange2: '#15324B',
    mountainLitTop: '#475569',
    mountainLitMid: '#334155',
    mountainLitBot: '#1E293B',
    mountainShadeTop: '#1E293B',
    mountainShadeBot: '#0B1324',
    snowTop: '#F8FAFC',
    snowBot: '#CBD5E1',
    pineDark: '#064E3B',
    pineMid: '#065F46',
    pineLight: '#047857',
    cloudColor: '#E0F2FE',
    horizonGlowColor: '#38BDF8',
    sunColor: '#F97316',
    sunCoronaColor: '#EA580C',
    cloudOpacity: 0.1,
    starOpacity: 0.92,
    fireflyOpacity: 0.95,
    pollenOpacity: 0,
    birdOpacity: 0,
    headlampOpacity: 1.0,
    campfireIntensity: 1.0,
    dawnSunsetGlow: 0.08,
    daylightAmount: 0.0,
  },
  {
    // 0.78 - Deep Midnight Calm (Dark Mode)
    t: 0.78,
    skyTop: '#030814',
    skyMid: '#0A192F',
    skyLow: '#122B46',
    skyHorizon: '#1B4965',
    distantRange1: '#0F253A',
    distantRange2: '#15324B',
    mountainLitTop: '#475569',
    mountainLitMid: '#334155',
    mountainLitBot: '#1E293B',
    mountainShadeTop: '#1E293B',
    mountainShadeBot: '#0B1324',
    snowTop: '#F8FAFC',
    snowBot: '#CBD5E1',
    pineDark: '#022C22',
    pineMid: '#064E3B',
    pineLight: '#065F46',
    cloudColor: '#BAE6FD',
    horizonGlowColor: '#818CF8',
    sunColor: '#FDE047',
    sunCoronaColor: '#FB923C',
    cloudOpacity: 0.09,
    starOpacity: 1.0,
    fireflyOpacity: 1.0,
    pollenOpacity: 0,
    birdOpacity: 0,
    headlampOpacity: 1.0,
    campfireIntensity: 1.0,
    dawnSunsetGlow: 0.05,
    daylightAmount: 0.0,
  },
  {
    // 0.90 - Crisp Rose-Gold & Violet Dawn (Beautiful Sunrise Glow)
    t: 0.90,
    skyTop: '#312E81',
    skyMid: '#BE185D',
    skyLow: '#FB7185',
    skyHorizon: '#FDE68A',
    distantRange1: '#3730A3',
    distantRange2: '#4338CA',
    mountainLitTop: '#9A3412',
    mountainLitMid: '#64748B',
    mountainLitBot: '#334155',
    mountainShadeTop: '#1E1B4B',
    mountainShadeBot: '#0F172A',
    snowTop: '#FFF1F2',
    snowBot: '#FECDD3',
    pineDark: '#064E3B',
    pineMid: '#047857',
    pineLight: '#10B981',
    cloudColor: '#FECDD3',
    horizonGlowColor: '#FDA4AF',
    sunColor: '#FDE047',
    sunCoronaColor: '#FB7185',
    cloudOpacity: 0.5,
    starOpacity: 0.24,
    fireflyOpacity: 0.35,
    pollenOpacity: 0.35,
    birdOpacity: 0.55,
    headlampOpacity: 0.35,
    campfireIntensity: 0.62,
    dawnSunsetGlow: 0.96,
    daylightAmount: 0.56,
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(a: string, b: string, u: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * u);
  const g = Math.round(g1 + (g2 - g1) * u);
  const bl = Math.round(b1 + (b2 - b1) * u);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

function lerpNum(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

export function computeMountainSkyVisuals(rawProgress: number): MountainSkyVisuals {
  const t = ((rawProgress % 1) + 1) % 1;

  // Locate surrounding stops (wrapping around 1.0 -> 0.0)
  let s0 = SKY_STOPS[SKY_STOPS.length - 1];
  let s1 = SKY_STOPS[0];
  let span = 1 - s0.t + s1.t;
  let local = t >= s0.t ? (t - s0.t) / span : (t + 1 - s0.t) / span;

  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (t >= SKY_STOPS[i].t && t <= SKY_STOPS[i + 1].t) {
      s0 = SKY_STOPS[i];
      s1 = SKY_STOPS[i + 1];
      span = Math.max(0.0001, s1.t - s0.t);
      local = (t - s0.t) / span;
      break;
    }
  }

  // Smoothstep blend factor
  const u = local * local * (3 - 2 * local);

  // Determine discrete phase label
  let phase: MountainTimePhase = 'day';
  let phaseLabel = 'Daylight';
  if (t >= 0.38 && t < 0.52) {
    phase = 'sunset';
    phaseLabel = 'Sunset';
  } else if (t >= 0.52 && t < 0.85) {
    phase = 'night';
    phaseLabel = 'Night';
  } else if (t >= 0.85) {
    phase = 'dawn';
    phaseLabel = 'Dawn';
  }

  const daylightAmount = lerpNum(s0.daylightAmount, s1.daylightAmount, u);
  const isLightMode = phase === 'day' || (phase === 'dawn' && t >= 0.92);

  // Sun arc: visible 0.00..0.48 (starts at a visible high daytime place when t=0.10, arcs right & sets cleanly)
  const sunSpan = 0.48;
  const sunVisible = t <= sunSpan;
  const sunU = Math.max(0, Math.min(1, t / sunSpan));
  const sunX = 160 + sunU * 900;
  const sunY = 415 - Math.pow(Math.max(0, Math.sin(sunU * Math.PI)), 0.65) * 332;
  const sunEdgeFade =
    sunU < 0.08 ? sunU / 0.08 : sunU > 0.86 ? Math.max(0, (1 - sunU) / 0.14) : 1;

  // Moon arc: visible 0.49..0.97 (rises from left ridge at dusk, crosses night sky, sets before dawn)
  const moonStart = 0.49;
  const moonEnd = 0.97;
  const moonVisible = t >= moonStart && t <= moonEnd;
  const moonV = Math.max(0, Math.min(1, (t - moonStart) / (moonEnd - moonStart)));
  const moonX = 160 + moonV * 900;
  const moonY = 415 - Math.pow(Math.max(0, Math.sin(moonV * Math.PI)), 0.68) * 322;
  const moonEdgeFade =
    moonV < 0.1 ? moonV / 0.1 : moonV > 0.88 ? Math.max(0, (1 - moonV) / 0.12) : 1;

  return {
    cycleProgress: t,
    phase,
    phaseLabel,
    isLightMode,
    daylightAmount,
    nightAmount: 1 - daylightAmount,
    dawnSunsetGlow: lerpNum(s0.dawnSunsetGlow, s1.dawnSunsetGlow, u),
    skyTop: lerpHex(s0.skyTop, s1.skyTop, u),
    skyMid: lerpHex(s0.skyMid, s1.skyMid, u),
    skyLow: lerpHex(s0.skyLow, s1.skyLow, u),
    skyHorizon: lerpHex(s0.skyHorizon, s1.skyHorizon, u),
    distantRange1: lerpHex(s0.distantRange1, s1.distantRange1, u),
    distantRange2: lerpHex(s0.distantRange2, s1.distantRange2, u),
    mountainLitTop: lerpHex(s0.mountainLitTop, s1.mountainLitTop, u),
    mountainLitMid: lerpHex(s0.mountainLitMid, s1.mountainLitMid, u),
    mountainLitBot: lerpHex(s0.mountainLitBot, s1.mountainLitBot, u),
    mountainShadeTop: lerpHex(s0.mountainShadeTop, s1.mountainShadeTop, u),
    mountainShadeBot: lerpHex(s0.mountainShadeBot, s1.mountainShadeBot, u),
    snowTop: lerpHex(s0.snowTop, s1.snowTop, u),
    snowBot: lerpHex(s0.snowBot, s1.snowBot, u),
    pineDark: lerpHex(s0.pineDark, s1.pineDark, u),
    pineMid: lerpHex(s0.pineMid, s1.pineMid, u),
    pineLight: lerpHex(s0.pineLight, s1.pineLight, u),
    cloudColor: lerpHex(s0.cloudColor, s1.cloudColor, u),
    cloudOpacity: lerpNum(s0.cloudOpacity, s1.cloudOpacity, u),
    starOpacity: lerpNum(s0.starOpacity, s1.starOpacity, u),
    fireflyOpacity: lerpNum(s0.fireflyOpacity, s1.fireflyOpacity, u),
    pollenOpacity: lerpNum(s0.pollenOpacity, s1.pollenOpacity, u),
    birdOpacity: lerpNum(s0.birdOpacity, s1.birdOpacity, u),
    headlampOpacity: lerpNum(s0.headlampOpacity, s1.headlampOpacity, u),
    campfireIntensity: lerpNum(s0.campfireIntensity, s1.campfireIntensity, u),
    horizonGlowColor: lerpHex(s0.horizonGlowColor, s1.horizonGlowColor, u),
    sun: {
      visible: sunVisible,
      x: sunX,
      y: sunY,
      opacity: sunVisible ? sunEdgeFade : 0,
      color: lerpHex(s0.sunColor, s1.sunColor, u),
      coronaColor: lerpHex(s0.sunCoronaColor, s1.sunCoronaColor, u),
    },
    moon: {
      visible: moonVisible,
      x: moonX,
      y: moonY,
      opacity: moonVisible ? moonEdgeFade : 0,
    },
  };
}

export function getNextTimePhaseTarget(currentCycle: number): number {
  const t = ((currentCycle % 1) + 1) % 1;
  if (t < 0.36) return 0.43; // Jump Day -> Sunset
  if (t < 0.52) return 0.62; // Jump Sunset -> Night
  if (t < 0.84) return 0.90; // Jump Night -> Dawn
  return 0.10; // Jump Dawn -> Day (Light Mode)
}
