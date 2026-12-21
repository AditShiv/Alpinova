import { LeaderboardEntry, LeagueId } from '../types/study';

export type LeagueStandingZone = 'winner' | 'pass' | 'remain' | 'fail';

export interface LeagueDefinition {
  id: LeagueId;
  tierNumber: number; // 1..11 for main leagues, 12 for Semi Finals, 13 for Finals
  name: string;
  shortName: string;
  isTournament: boolean;
  isFinals?: boolean;
  hardnessLabel: string;
  passPct: number;
  failPct: number;
  remainPct: number;
  prevLeagueId: LeagueId | null;
  nextLeagueId: LeagueId | null;
  accentHex: string;
  badgeBgClass: string;
  badgeBorderClass: string;
  badgeTextClass: string;
  gradientClass: string;
  summaryRuleText: string;
}

export const ALL_LEAGUE_IDS: readonly LeagueId[] = [
  'dunesea',
  'archgate',
  'bonewhite',
  'frosthorn',
  'coilhorn',
  'shatterpeak',
  'thornspire',
  'tuskrows',
  'rimefire',
  'everest',
  'k2',
  'k2_semifinals',
  'k2_finals',
] as const;

export const LEAGUES: LeagueDefinition[] = [
  {
    id: 'dunesea',
    tierNumber: 1,
    name: 'Dunesea League',
    shortName: 'Dunesea',
    isTournament: false,
    hardnessLabel: 'Tier 1 · Introductory',
    passPct: 95,
    failPct: 0,
    remainPct: 5,
    prevLeagueId: null,
    nextLeagueId: 'archgate',
    accentHex: '#D97706',
    badgeBgClass: 'bg-amber-50',
    badgeBorderClass: 'border-amber-200',
    badgeTextClass: 'text-amber-900',
    gradientClass: 'from-amber-100 via-yellow-50 to-orange-50',
    summaryRuleText: 'Top 95% Pass · Others Remain',
  },
  {
    id: 'archgate',
    tierNumber: 2,
    name: 'Archgate League',
    shortName: 'Archgate',
    isTournament: false,
    hardnessLabel: 'Tier 2 · Bronze Gate',
    passPct: 90,
    failPct: 5,
    remainPct: 5,
    prevLeagueId: 'dunesea',
    nextLeagueId: 'bonewhite',
    accentHex: '#C2410C',
    badgeBgClass: 'bg-orange-50',
    badgeBorderClass: 'border-orange-200',
    badgeTextClass: 'text-orange-900',
    gradientClass: 'from-orange-100 via-amber-50 to-stone-50',
    summaryRuleText: 'Top 90% Pass · Bottom 5% Fail · Others Remain',
  },
  {
    id: 'bonewhite',
    tierNumber: 3,
    name: 'Bonewhite League',
    shortName: 'Bonewhite',
    isTournament: false,
    hardnessLabel: 'Tier 3 · Ivory Ridge',
    passPct: 80,
    failPct: 10,
    remainPct: 10,
    prevLeagueId: 'archgate',
    nextLeagueId: 'frosthorn',
    accentHex: '#64748B',
    badgeBgClass: 'bg-slate-100',
    badgeBorderClass: 'border-slate-300',
    badgeTextClass: 'text-slate-800',
    gradientClass: 'from-slate-100 via-stone-50 to-zinc-100',
    summaryRuleText: 'Top 80% Pass · Bottom 10% Fail · Others Remain',
  },
  {
    id: 'frosthorn',
    tierNumber: 4,
    name: 'Frosthorn League',
    shortName: 'Frosthorn',
    isTournament: false,
    hardnessLabel: 'Tier 4 · Glacial Edge',
    passPct: 70,
    failPct: 20,
    remainPct: 10,
    prevLeagueId: 'bonewhite',
    nextLeagueId: 'coilhorn',
    accentHex: '#0284C7',
    badgeBgClass: 'bg-sky-50',
    badgeBorderClass: 'border-sky-200',
    badgeTextClass: 'text-sky-900',
    gradientClass: 'from-sky-100 via-cyan-50 to-slate-50',
    summaryRuleText: 'Top 70% Pass · Bottom 20% Fail · Others Remain',
  },
  {
    id: 'coilhorn',
    tierNumber: 5,
    name: 'Coilhorn League',
    shortName: 'Coilhorn',
    isTournament: false,
    hardnessLabel: 'Tier 5 · Jade Spire',
    passPct: 60,
    failPct: 30,
    remainPct: 10,
    prevLeagueId: 'frosthorn',
    nextLeagueId: 'shatterpeak',
    accentHex: '#059669',
    badgeBgClass: 'bg-emerald-50',
    badgeBorderClass: 'border-emerald-200',
    badgeTextClass: 'text-emerald-900',
    gradientClass: 'from-emerald-100 via-teal-50 to-amber-50/40',
    summaryRuleText: 'Top 60% Pass · Bottom 30% Fail · Others Remain',
  },
  {
    id: 'shatterpeak',
    tierNumber: 6,
    name: 'Shatterpeak League',
    shortName: 'Shatterpeak',
    isTournament: false,
    hardnessLabel: 'Tier 6 · Cobalt Rift',
    passPct: 50,
    failPct: 40,
    remainPct: 10,
    prevLeagueId: 'coilhorn',
    nextLeagueId: 'thornspire',
    accentHex: '#1D4ED8',
    badgeBgClass: 'bg-blue-50',
    badgeBorderClass: 'border-blue-200',
    badgeTextClass: 'text-blue-900',
    gradientClass: 'from-blue-100 via-indigo-50 to-sky-50',
    summaryRuleText: 'Top 50% Pass · Bottom 40% Fail · Others Remain',
  },
  {
    id: 'thornspire',
    tierNumber: 7,
    name: 'Thornspire League',
    shortName: 'Thornspire',
    isTournament: false,
    hardnessLabel: 'Tier 7 · Amethyst Crest',
    passPct: 40,
    failPct: 50,
    remainPct: 10,
    prevLeagueId: 'shatterpeak',
    nextLeagueId: 'tuskrows',
    accentHex: '#7C3AED',
    badgeBgClass: 'bg-violet-50',
    badgeBorderClass: 'border-violet-200',
    badgeTextClass: 'text-violet-900',
    gradientClass: 'from-violet-100 via-purple-50 to-fuchsia-50',
    summaryRuleText: 'Top 40% Pass · Bottom 50% Fail · Others Remain',
  },
  {
    id: 'tuskrows',
    tierNumber: 8,
    name: 'Tuskrows League',
    shortName: 'Tuskrows',
    isTournament: false,
    hardnessLabel: 'Tier 8 · Crimson Bastion',
    passPct: 30,
    failPct: 60,
    remainPct: 10,
    prevLeagueId: 'thornspire',
    nextLeagueId: 'rimefire',
    accentHex: '#BE123C',
    badgeBgClass: 'bg-rose-50',
    badgeBorderClass: 'border-rose-200',
    badgeTextClass: 'text-rose-900',
    gradientClass: 'from-rose-100 via-pink-50 to-amber-50/40',
    summaryRuleText: 'Top 30% Pass · Bottom 60% Fail · Others Remain',
  },
  {
    id: 'rimefire',
    tierNumber: 9,
    name: 'Rimefire League',
    shortName: 'Rimefire',
    isTournament: false,
    hardnessLabel: 'Tier 9 · Frost & Ember',
    passPct: 20,
    failPct: 70,
    remainPct: 10,
    prevLeagueId: 'tuskrows',
    nextLeagueId: 'everest',
    accentHex: '#EA580C',
    badgeBgClass: 'bg-orange-50',
    badgeBorderClass: 'border-orange-300',
    badgeTextClass: 'text-orange-950',
    gradientClass: 'from-orange-100 via-rose-50 to-cyan-100/70',
    summaryRuleText: 'Top 20% Pass · Bottom 70% Fail · Others Remain',
  },
  {
    id: 'everest',
    tierNumber: 10,
    name: 'Everest League',
    shortName: 'Everest',
    isTournament: false,
    hardnessLabel: 'Tier 10 · Imperial Summit',
    passPct: 10,
    failPct: 80,
    remainPct: 10,
    prevLeagueId: 'rimefire',
    nextLeagueId: 'k2',
    accentHex: '#B45309',
    badgeBgClass: 'bg-amber-100/80',
    badgeBorderClass: 'border-amber-300',
    badgeTextClass: 'text-amber-950',
    gradientClass: 'from-amber-100 via-yellow-50 to-slate-100',
    summaryRuleText: 'Top 10% Pass · Bottom 80% Fail · Others Remain',
  },
  {
    id: 'k2',
    tierNumber: 11,
    name: 'K2 League',
    shortName: 'K2',
    isTournament: false,
    hardnessLabel: 'Tier 11 · Hardest League',
    passPct: 1,
    failPct: 90,
    remainPct: 9,
    prevLeagueId: 'everest',
    nextLeagueId: 'k2_semifinals',
    accentHex: '#9F1239',
    badgeBgClass: 'bg-gradient-to-r from-rose-50 via-amber-50 to-violet-50',
    badgeBorderClass: 'border-rose-300',
    badgeTextClass: 'text-rose-950',
    gradientClass: 'from-rose-100 via-amber-50 to-violet-100',
    summaryRuleText: 'Top 1% Pass · Bottom 90% Fail · Others Remain',
  },
  {
    id: 'k2_semifinals',
    tierNumber: 12,
    name: 'K2 Tournament Semi Finals',
    shortName: 'Semi Finals',
    isTournament: true,
    hardnessLabel: 'Tournament Stage · Semi Finals',
    passPct: 10,
    failPct: 50,
    remainPct: 40,
    prevLeagueId: 'k2',
    nextLeagueId: 'k2_finals',
    accentHex: '#1E3A8A',
    badgeBgClass: 'bg-indigo-50',
    badgeBorderClass: 'border-indigo-300',
    badgeTextClass: 'text-indigo-950',
    gradientClass: 'from-indigo-100 via-sky-50 to-amber-100/70',
    summaryRuleText: 'Top 10% Pass to Finals · Bottom 50% Back to K2 · Others Remain',
  },
  {
    id: 'k2_finals',
    tierNumber: 13,
    name: 'K2 Tournament Finals',
    shortName: 'Finals',
    isTournament: true,
    isFinals: true,
    hardnessLabel: 'Championship · Winner Takes Badge',
    passPct: 0,
    failPct: 0,
    remainPct: 0,
    prevLeagueId: 'k2_semifinals',
    nextLeagueId: null,
    accentHex: '#D97706',
    badgeBgClass: 'bg-amber-100',
    badgeBorderClass: 'border-amber-400',
    badgeTextClass: 'text-amber-950',
    gradientClass: 'from-amber-200/80 via-yellow-100 to-rose-100/70',
    summaryRuleText: '#1 Wins Finals Winner Badge · Others Return to Semi Finals',
  },
];

export const CORE_LEAGUES: LeagueDefinition[] = LEAGUES.filter((l) => !l.isTournament);
export const TOURNAMENT_LEAGUES: LeagueDefinition[] = LEAGUES.filter((l) => l.isTournament);

const LEAGUE_MAP = new Map<LeagueId, LeagueDefinition>(LEAGUES.map((l) => [l.id, l]));

export function isValidLeagueId(val: unknown): val is LeagueId {
  return typeof val === 'string' && LEAGUE_MAP.has(val as LeagueId);
}

export function normalizeLeagueId(val: unknown): LeagueId {
  return isValidLeagueId(val) ? val : 'dunesea';
}

export function getLeagueById(id: unknown): LeagueDefinition {
  return LEAGUE_MAP.get(normalizeLeagueId(id)) || LEAGUES[0];
}

/**
 * Returns ISO week string like "2026-W50" (Monday-start cycle) so league placements
 * reset and settle consistently across devices each week.
 */
export function getCurrentLeagueWeekKey(date = new Date()): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getNextLeagueResetLabel(date = new Date()): string {
  const now = new Date(date);
  const day = now.getDay(); // 0=Sun..6=Sat
  const daysUntilMonday = day === 0 ? 1 : 8 - day;
  const nextMonday = new Date(now);
  nextMonday.setDate(now.getDate() + daysUntilMonday);
  nextMonday.setHours(0, 0, 0, 0);
  const diffMs = Math.max(0, nextMonday.getTime() - now.getTime());
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `Cycle resets in ${days}d ${hours}h`;
  return `Cycle resets in ${Math.max(1, hours)}h`;
}

export function hasJoinedLeagueWeek(
  subject:
    | { leagueWeekKey?: string | null; leagueXp?: number | null }
    | null
    | undefined,
  weekKey = getCurrentLeagueWeekKey()
): boolean {
  if (!subject) return false;
  return (
    subject.leagueWeekKey === weekKey &&
    typeof subject.leagueXp === 'number' &&
    Number.isFinite(subject.leagueXp) &&
    subject.leagueXp > 0
  );
}

export function getEntryLeagueScore(entry: Pick<LeaderboardEntry, 'leagueXp' | 'totalXp'>): number {
  if (typeof entry.leagueXp === 'number' && Number.isFinite(entry.leagueXp)) {
    return Math.max(0, Math.round(entry.leagueXp));
  }
  return 0;
}

export function sortLeagueStandings<T extends Pick<LeaderboardEntry, 'uid' | 'leagueXp' | 'totalXp' | 'lessonsCompletedCount'>>(
  entries: T[]
): T[] {
  return [...entries].sort((a, b) => {
    const scoreDiff = getEntryLeagueScore(b) - getEntryLeagueScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    const totalDiff = (Number(b.totalXp) || 0) - (Number(a.totalXp) || 0);
    if (totalDiff !== 0) return totalDiff;
    const lessonsDiff = (Number(b.lessonsCompletedCount) || 0) - (Number(a.lessonsCompletedCount) || 0);
    if (lessonsDiff !== 0) return lessonsDiff;
    return String(a.uid || '').localeCompare(String(b.uid || ''));
  });
}

export interface LeagueZoneCounts {
  winnerCount: number;
  passCount: number;
  remainCount: number;
  failCount: number;
}

/**
 * Computes exact Pass / Remain / Fail counts for a league cohort of size N,
 * preserving strict percentages for large cohorts while ensuring rank #1 can
 * still meaningfully compete and promote in smaller school/class cohorts.
 */
export function computeLeagueZones(leagueId: LeagueId, totalCount: number): LeagueZoneCounts {
  const n = Math.max(0, Math.floor(totalCount));
  if (n === 0) {
    return { winnerCount: 0, passCount: 0, remainCount: 0, failCount: 0 };
  }

  const def = getLeagueById(leagueId);

  if (def.isFinals) {
    // Rank #1 wins the Finals Winner badge; others return to K2 Tournament Semi Finals
    const winnerCount = 1;
    const failCount = Math.max(0, n - 1);
    return { winnerCount, passCount: 0, remainCount: 0, failCount };
  }

  if (n === 1) {
    return {
      winnerCount: 0,
      passCount: def.passPct >= 50 ? 1 : 0,
      remainCount: def.passPct >= 50 ? 0 : 1,
      failCount: 0,
    };
  }

  let passCount = 0;
  if (def.passPct > 0) {
    const rawPass = (n * def.passPct) / 100;
    passCount = def.passPct >= 90 ? Math.floor(rawPass) : Math.max(1, Math.floor(rawPass));
    if (def.passPct >= 90 && passCount === 0) passCount = 1;
    passCount = Math.min(n, passCount);
  }

  let failCount = 0;
  if (def.failPct > 0 && n > passCount) {
    const rawFail = (n * def.failPct) / 100;
    failCount = Math.min(n - passCount, Math.floor(rawFail));
    // Ensure high-fail leagues (e.g. K2 90% fail) still apply downward pressure in small cohorts >= 3
    if (def.failPct >= 50 && failCount === 0 && n - passCount >= 2) {
      failCount = 1;
    }
  }

  const remainCount = Math.max(0, n - passCount - failCount);
  return { winnerCount: 0, passCount, remainCount, failCount };
}

export function getStandingZone(
  leagueId: LeagueId,
  rank1Based: number,
  totalCount: number
): LeagueStandingZone {
  const zones = computeLeagueZones(leagueId, totalCount);
  if (zones.winnerCount > 0 && rank1Based <= zones.winnerCount) {
    return 'winner';
  }
  if (rank1Based <= zones.passCount) {
    return 'pass';
  }
  if (rank1Based <= zones.passCount + zones.remainCount) {
    return 'remain';
  }
  return 'fail';
}

export interface LeagueRolloverOutcome {
  previousLeagueId: LeagueId;
  nextLeagueId: LeagueId;
  outcome: 'promoted' | 'demoted' | 'remained' | 'finals_winner';
  earnedFinalsWin: boolean;
}

export function evaluateLeagueRollover(
  currentLeagueId: LeagueId,
  rankedPeers: LeaderboardEntry[],
  myUid: string,
  myScore: number
): LeagueRolloverOutcome {
  // Students who did not earn any XP during that week never joined that cycle's leaderboard
  if (myScore <= 0) {
    return {
      previousLeagueId: currentLeagueId,
      nextLeagueId: currentLeagueId,
      outcome: 'remained',
      earnedFinalsWin: false,
    };
  }

  const def = getLeagueById(currentLeagueId);
  const sorted = sortLeagueStandings(rankedPeers);
  const idx = sorted.findIndex((e) => e.uid === myUid);
  const rank = idx >= 0 ? idx + 1 : 1;
  const totalCount = Math.max(1, sorted.length);
  const zone = getStandingZone(currentLeagueId, rank, totalCount);

  if (def.isFinals) {
    if (zone === 'winner' && myScore > 0) {
      return {
        previousLeagueId: currentLeagueId,
        nextLeagueId: 'k2_semifinals',
        outcome: 'finals_winner',
        earnedFinalsWin: true,
      };
    }
    return {
      previousLeagueId: currentLeagueId,
      nextLeagueId: 'k2_semifinals',
      outcome: 'demoted',
      earnedFinalsWin: false,
    };
  }

  // Only promote if the learner actually earned XP in the cycle
  if (zone === 'pass' && myScore > 0 && def.nextLeagueId) {
    return {
      previousLeagueId: currentLeagueId,
      nextLeagueId: def.nextLeagueId,
      outcome: 'promoted',
      earnedFinalsWin: false,
    };
  }

  if (zone === 'fail' && def.prevLeagueId) {
    return {
      previousLeagueId: currentLeagueId,
      nextLeagueId: def.prevLeagueId,
      outcome: 'demoted',
      earnedFinalsWin: false,
    };
  }

  return {
    previousLeagueId: currentLeagueId,
    nextLeagueId: currentLeagueId,
    outcome: 'remained',
    earnedFinalsWin: false,
  };
}
