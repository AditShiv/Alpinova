import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Medal,
  Minus,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { isAdminEmail } from '../lib/admin';
import {
  computeLeagueZones,
  CORE_LEAGUES,
  getCurrentLeagueWeekKey,
  getEntryLeagueScore,
  getLeagueById,
  getNextLeagueResetLabel,
  getStandingZone,
  hasJoinedLeagueWeek,
  LeagueRolloverOutcome,
  LeagueStandingZone,
  normalizeLeagueId,
  sortLeagueStandings,
  TOURNAMENT_LEAGUES,
} from '../lib/leagues';
import { computeXpForNextLevel, getLastNDaysCalendar, getLocalDateKey } from '../lib/streak';
import {
  isWeekendCurrentlyProtected,
  sanitizeWeekendAmuletCount,
} from '../lib/studyPerks';
import { useUiTheme } from '../lib/uiTheme';
import {
  sanitizeAvatarFrame,
  sanitizeClimberTitle,
  sanitizeNameplateEffect,
} from '../lib/userCosmetics';
import { LeaderboardEntry, LeagueId, UserProfile } from '../types/study';
import { FinalsWinnerBadge, LeagueEmblemIcon } from './LeagueIcons';
import { XpGemIcon } from './SoftCurrencyIcons';
import { StreakFlameIcon } from './StreakFlameIcon';
import { UserAvatar } from './UserAvatar';
import {
  ClimberTitleTag,
  getNameplateCardAccentClass,
  getNameplateRowClass,
  NameplateEffectOverlay,
} from './UserCosmeticsEffects';

interface LeaderboardStreakViewProps {
  profile: UserProfile;
  leaderboard: LeaderboardEntry[];
  isAdmin?: boolean;
  leagueOutcome?: LeagueRolloverOutcome | null;
  onDismissLeagueOutcome?: () => void;
  onUpdateDailyGoal: (goalXp: number) => Promise<void>;
  onStartStudying?: () => void;
}

const GOAL_OPTIONS = [50, 100, 200];

export const LeaderboardStreakView: React.FC<LeaderboardStreakViewProps> = ({
  profile,
  leaderboard,
  isAdmin = false,
  leagueOutcome = null,
  onDismissLeagueOutcome,
  onUpdateDailyGoal,
  onStartStudying,
}) => {
  const uiTheme = useUiTheme();
  const isNewUi = uiTheme === 'new';
  const isAdminAccount = isAdmin || isAdminEmail(profile.email);

  const userLeagueId: LeagueId = normalizeLeagueId(profile.leagueId);
  const userLeagueDef = getLeagueById(userLeagueId);

  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId>(userLeagueId);

  useEffect(() => {
    setSelectedLeagueId(userLeagueId);
  }, [userLeagueId]);

  const selectedLeagueDef = getLeagueById(selectedLeagueId);
  const prevLeagueDef = selectedLeagueDef.prevLeagueId
    ? getLeagueById(selectedLeagueDef.prevLeagueId)
    : null;
  const nextLeagueDef = selectedLeagueDef.nextLeagueId
    ? getLeagueById(selectedLeagueDef.nextLeagueId)
    : null;

  const todayKey = getLocalDateKey();
  const todayXp = profile.lastStudyDate === todayKey ? profile.dailyXp || 0 : 0;
  const goalPct = Math.min(
    100,
    Math.round((todayXp / Math.max(1, profile.dailyGoalXp || 100)) * 100)
  );

  const { currentFloor, nextTarget } = computeXpForNextLevel(profile.level || 1);
  const levelSpan = Math.max(1, nextTarget - currentFloor);
  const levelPct = Math.min(
    100,
    Math.round(((profile.totalXp - currentFloor) / levelSpan) * 100)
  );

  const calendarDays = useMemo(
    () => getLastNDaysCalendar(14, profile.studyHistoryDates || []),
    [profile.studyHistoryDates]
  );

  const currentWeekKey = getCurrentLeagueWeekKey();
  const hasJoinedThisWeek = !isAdminAccount && hasJoinedLeagueWeek(profile, currentWeekKey);
  const currentWeekCycleXp = hasJoinedThisWeek
    ? Math.max(0, Math.round(Number(profile.leagueXp) || 0))
    : 0;

  // Exclude admin and anyone who hasn't completed at least 1 XP-earning activity this week
  const visibleLeaderboard = useMemo(() => {
    return leaderboard.filter(
      (e) =>
        (!isAdminAccount || e.uid !== profile.uid) &&
        hasJoinedLeagueWeek(e, currentWeekKey)
    );
  }, [currentWeekKey, isAdminAccount, leaderboard, profile.uid]);

  // Group counts per league across all 11 leagues + 2 tournament stages
  const countsByLeague = useMemo(() => {
    const map = new Map<LeagueId, number>();
    visibleLeaderboard.forEach((entry) => {
      const lid = normalizeLeagueId(entry.leagueId);
      map.set(lid, (map.get(lid) || 0) + 1);
    });
    return map;
  }, [visibleLeaderboard]);

  // Standings strictly for the currently selected league, sorted by weekly League XP
  const leagueStandings = useMemo(() => {
    const filtered = visibleLeaderboard.filter(
      (e) => normalizeLeagueId(e.leagueId) === selectedLeagueId
    );
    return sortLeagueStandings(filtered);
  }, [visibleLeaderboard, selectedLeagueId]);

  const zones = useMemo(
    () => computeLeagueZones(selectedLeagueId, leagueStandings.length),
    [selectedLeagueId, leagueStandings.length]
  );

  const myLeagueStandings = useMemo(() => {
    const filtered = visibleLeaderboard.filter(
      (e) => normalizeLeagueId(e.leagueId) === userLeagueId
    );
    return sortLeagueStandings(filtered);
  }, [visibleLeaderboard, userLeagueId]);

  const userLeagueRank = useMemo(() => {
    if (isAdminAccount || !hasJoinedThisWeek) return null;
    const idx = myLeagueStandings.findIndex((e) => e.uid === profile.uid);
    return idx === -1 ? null : idx + 1;
  }, [hasJoinedThisWeek, isAdminAccount, myLeagueStandings, profile.uid]);

  const userZoneInOwnLeague: LeagueStandingZone | null = useMemo(() => {
    if (isAdminAccount || !hasJoinedThisWeek || !userLeagueRank) return null;
    return getStandingZone(userLeagueId, userLeagueRank, myLeagueStandings.length);
  }, [hasJoinedThisWeek, isAdminAccount, userLeagueId, userLeagueRank, myLeagueStandings.length]);

  const topThree = useMemo(() => {
    return [
      leagueStandings[0] ? { ...leagueStandings[0], rank: 1 } : null,
      leagueStandings[1] ? { ...leagueStandings[1], rank: 2 } : null,
      leagueStandings[2] ? { ...leagueStandings[2], rank: 3 } : null,
    ].filter(Boolean) as (LeaderboardEntry & { rank: number })[];
  }, [leagueStandings]);

  const cardRoundClass = isNewUi ? 'rounded-3xl' : 'rounded-2xl';
  const cardBorderClass = isNewUi
    ? 'border-2 border-b-4 border-stone-200/90 bg-white/95 shadow-sm'
    : 'border border-slate-200 bg-white';

  const resetLabel = useMemo(() => getNextLeagueResetLabel(), []);

  function renderZoneBadge(zone: LeagueStandingZone, leagueId: LeagueId) {
    const def = getLeagueById(leagueId);
    if (zone === 'winner') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-300 whitespace-nowrap">
          <Crown className="w-3 h-3 text-amber-700" />
          <span>Finals Winner</span>
        </span>
      );
    }
    if (zone === 'pass') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
          <ArrowUpRight className="w-3 h-3 text-emerald-600" />
          <span>Pass</span>
        </span>
      );
    }
    if (zone === 'fail') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200 whitespace-nowrap">
          <ArrowDownRight className="w-3 h-3 text-rose-600" />
          <span>{def.isFinals ? 'Back to Semi Finals' : 'Demote'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
        <Minus className="w-3 h-3 text-slate-500" />
        <span>Remain</span>
      </span>
    );
  }

  return (
    <div className="space-y-6">
      {/* Weekly Rollover Notification Banner */}
      {leagueOutcome && (
        <div
          className={`${cardRoundClass} border-2 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 ${
            leagueOutcome.outcome === 'finals_winner'
              ? 'bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 border-amber-300'
              : leagueOutcome.outcome === 'promoted'
              ? 'bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-emerald-300'
              : leagueOutcome.outcome === 'demoted'
              ? 'bg-gradient-to-r from-rose-50 to-orange-50 border-rose-200'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <LeagueEmblemIcon leagueId={leagueOutcome.nextLeagueId} size={46} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-display text-base font-bold text-slate-900">
                  {leagueOutcome.outcome === 'finals_winner'
                    ? 'K2 Tournament Finals Champion!'
                    : leagueOutcome.outcome === 'promoted'
                    ? `Promoted to ${getLeagueById(leagueOutcome.nextLeagueId).name}!`
                    : leagueOutcome.outcome === 'demoted'
                    ? `Moved to ${getLeagueById(leagueOutcome.nextLeagueId).name}`
                    : `Remaining in ${getLeagueById(leagueOutcome.nextLeagueId).name}`}
                </p>
                {leagueOutcome.earnedFinalsWin && (
                  <FinalsWinnerBadge winsCount={profile.finalsWins || 1} />
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {leagueOutcome.outcome === 'finals_winner'
                  ? 'You claimed #1 in the K2 Tournament Finals and unlocked a permanent Finals Winner badge.'
                  : leagueOutcome.outcome === 'promoted'
                  ? `You finished in the top passing tier of ${getLeagueById(leagueOutcome.previousLeagueId).name}.`
                  : leagueOutcome.outcome === 'demoted'
                  ? `New weekly cycle started from ${getLeagueById(leagueOutcome.nextLeagueId).name}. Earn XP to climb back up!`
                  : 'New weekly league cycle has begun. Earn League XP to reach the promotion zone!'}
              </p>
            </div>
          </div>
          {onDismissLeagueOutcome && (
            <button
              type="button"
              onClick={onDismissLeagueOutcome}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white/70 transition-colors cursor-pointer"
              aria-label="Dismiss weekly league update"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* TOP OF LEADERBOARD: 11 Leagues + K2 Tournament Icon Strip */}
      <section className={`${cardRoundClass} ${cardBorderClass} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LeagueEmblemIcon leagueId={userLeagueId} size={32} />
            <div>
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Alpinova™ Leagues &amp; K2 Tournament
              </h1>
              <p className="text-xs text-slate-500">
                11 escalating leagues from Dunesea to K2, leading into the K2 Tournament Semi Finals &amp; Finals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {!isAdminAccount ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 border border-slate-200 text-slate-800 font-semibold">
                <LeagueEmblemIcon leagueId={userLeagueId} size={18} />
                <span>
                  Your League: {userLeagueDef.shortName}
                  {!hasJoinedThisWeek ? ' · Not Joined Yet' : ''}
                </span>
                {(profile.finalsWins || 0) > 0 && (
                  <FinalsWinnerBadge winsCount={profile.finalsWins} compact />
                )}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>Admin Stealth · {userLeagueDef.shortName}</span>
              </div>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-mono font-medium">
              <Clock className="w-3.5 h-3.5 text-amber-700" />
              <span>{resetLabel}</span>
            </span>
          </div>
        </div>

        {/* 11 Core Leagues + K2 Tournament Selector Icons */}
        <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1.5 pt-1">
          {CORE_LEAGUES.map((league) => {
            const isSelected = selectedLeagueId === league.id;
            const isCurrentUserLeague = !isAdminAccount && userLeagueId === league.id;
            const count = countsByLeague.get(league.id) || 0;
            return (
              <button
                key={league.id}
                type="button"
                onClick={() => setSelectedLeagueId(league.id)}
                title={`${league.name} (${league.summaryRuleText})`}
                className={`relative flex-1 min-w-[76px] px-2 py-2.5 flex flex-col items-center justify-between gap-1 text-center transition-all cursor-pointer shrink-0 ${
                  isNewUi ? 'rounded-2xl' : 'rounded-xl'
                } ${
                  isSelected
                    ? `bg-gradient-to-b ${league.gradientClass} border-2 border-slate-900 shadow-sm`
                    : isCurrentUserLeague
                    ? 'bg-emerald-50/70 border-2 border-emerald-400 hover:bg-emerald-50'
                    : 'bg-slate-50/80 border border-slate-200/90 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="w-full flex items-center justify-between px-0.5 text-[10px] font-mono">
                  <span
                    className={`font-bold ${
                      isSelected ? 'text-slate-900' : 'text-slate-500'
                    }`}
                  >
                    #{league.tierNumber}
                  </span>
                  {isCurrentUserLeague && (
                    <span className="px-1 py-px rounded bg-emerald-600 text-white text-[9px] font-sans font-bold leading-none">
                      You
                    </span>
                  )}
                </div>

                <LeagueEmblemIcon leagueId={league.id} size={34} />

                <span
                  className={`text-[11px] leading-tight truncate max-w-full ${
                    isSelected ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                  }`}
                >
                  {league.shortName}
                </span>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums leading-none">
                  {count}
                </span>
              </button>
            );
          })}

          {/* Separator between 11 Leagues and K2 Tournament */}
          <div className="w-px bg-slate-200 mx-1 my-1 shrink-0" aria-hidden="true" />

          {TOURNAMENT_LEAGUES.map((league) => {
            const isSelected = selectedLeagueId === league.id;
            const isCurrentUserLeague = !isAdminAccount && userLeagueId === league.id;
            const count = countsByLeague.get(league.id) || 0;
            return (
              <button
                key={league.id}
                type="button"
                onClick={() => setSelectedLeagueId(league.id)}
                title={`${league.name} (${league.summaryRuleText})`}
                className={`relative flex-1 min-w-[86px] px-2.5 py-2.5 flex flex-col items-center justify-between gap-1 text-center transition-all cursor-pointer shrink-0 ${
                  isNewUi ? 'rounded-2xl' : 'rounded-xl'
                } ${
                  isSelected
                    ? `bg-gradient-to-b ${league.gradientClass} border-2 border-slate-900 shadow-sm`
                    : isCurrentUserLeague
                    ? 'bg-amber-50/80 border-2 border-amber-400 hover:bg-amber-50'
                    : 'bg-indigo-50/40 border border-indigo-200/80 hover:bg-indigo-50/70'
                }`}
              >
                <div className="w-full flex items-center justify-between px-0.5 text-[10px] font-mono">
                  <span className="font-bold text-indigo-900">
                    {league.isFinals ? 'FIN' : 'SF'}
                  </span>
                  {isCurrentUserLeague && (
                    <span className="px-1 py-px rounded bg-emerald-600 text-white text-[9px] font-sans font-bold leading-none">
                      You
                    </span>
                  )}
                </div>

                <LeagueEmblemIcon leagueId={league.id} size={34} />

                <span
                  className={`text-[11px] leading-tight truncate max-w-full ${
                    isSelected ? 'font-bold text-slate-900' : 'font-semibold text-indigo-950'
                  }`}
                >
                  {league.shortName}
                </span>
                <span className="text-[10px] font-mono text-slate-600 tabular-nums leading-none">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected League Overview Banner */}
        <div
          className={`${
            isNewUi ? 'rounded-2xl' : 'rounded-xl'
          } bg-gradient-to-r ${selectedLeagueDef.gradientClass} border border-slate-200/90 p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4`}
        >
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <LeagueEmblemIcon
              leagueId={selectedLeagueDef.id}
              size={60}
              className="w-14 h-14 sm:w-16 sm:h-16 shrink-0"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  {selectedLeagueDef.name}
                </h2>
                <span className="text-[11px] font-mono font-semibold text-slate-700 bg-white/80 px-2 py-0.5 rounded-md border border-slate-200/80">
                  {selectedLeagueDef.hardnessLabel}
                </span>
                {!isAdminAccount && selectedLeagueId === userLeagueId && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                      hasJoinedThisWeek
                        ? 'text-emerald-800 bg-emerald-100/90 border-emerald-200'
                        : 'text-amber-900 bg-amber-100/90 border-amber-300'
                    }`}
                  >
                    {hasJoinedThisWeek ? 'Active League' : 'Pending 1st Weekly Lesson'}
                  </span>
                )}
              </div>

              {/* Explicit Pass / Remain / Fail Threshold Indicators */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {selectedLeagueDef.isFinals ? (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-amber-300 text-amber-950 font-semibold">
                      <Crown className="w-3.5 h-3.5 text-amber-600" />
                      <span>#1 Wins Finals Winner Badge</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200 text-slate-700 font-medium">
                      <ArrowDownRight className="w-3.5 h-3.5 text-slate-500" />
                      <span>Others Return to K2 Semi Finals</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-emerald-200 text-emerald-900 font-semibold">
                      <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        Top {selectedLeagueDef.passPct}% Pass
                        {nextLeagueDef ? ` → ${nextLeagueDef.shortName}` : ''}
                      </span>
                    </span>
                    {selectedLeagueDef.failPct > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-rose-200 text-rose-900 font-semibold">
                        <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />
                        <span>
                          Bottom {selectedLeagueDef.failPct}% Fail
                          {prevLeagueDef ? ` → ${prevLeagueDef.shortName}` : ''}
                        </span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/80 border border-slate-200 text-slate-700 font-medium">
                      <Minus className="w-3.5 h-3.5 text-slate-500" />
                      <span>Others Remain</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap md:flex-col items-start md:items-end justify-between gap-2 shrink-0">
            <div className="text-left md:text-right">
              <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                {leagueStandings.length} scholar{leagueStandings.length === 1 ? '' : 's'}
              </p>
              {leagueStandings.length > 0 && (
                <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {selectedLeagueDef.isFinals
                    ? `Top 1 Champion · ${zones.failCount} Return`
                    : `${zones.passCount} Pass · ${zones.remainCount} Remain${
                        zones.failCount > 0 ? ` · ${zones.failCount} Fail` : ''
                      }`}
                </p>
              )}
            </div>

            {selectedLeagueId !== userLeagueId && (
              <button
                type="button"
                onClick={() => setSelectedLeagueId(userLeagueId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <LeagueEmblemIcon leagueId={userLeagueId} size={16} />
                <span>Jump to My League</span>
              </button>
            )}
          </div>
        </div>

        {/* Weekly Participation Gate Notice when learner hasn't earned XP this week */}
        {!isAdminAccount && !hasJoinedThisWeek && (
          <div
            className={`${
              isNewUi ? 'rounded-2xl' : 'rounded-xl'
            } border border-amber-200 bg-amber-50/85 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
                <Trophy className="w-4.5 h-4.5 text-amber-700" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-amber-950">
                  Complete 1 lesson or XP activity this week to join the leaderboard
                </p>
                <p className="text-xs text-amber-900/80 mt-0.5 leading-relaxed">
                  Finish any gamified climb lesson, practice quiz, or Mountain Climb this week to earn XP and appear in {userLeagueDef.name}. Flashcards build memory and Trail Coins without XP, so they do not unlock leaderboard placement.
                </p>
              </div>
            </div>
            {onStartStudying && (
              <button
                type="button"
                onClick={onStartStudying}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors shrink-0 cursor-pointer shadow-2xs"
              >
                <span>Start a Lesson</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </section>

      {/* Top 3 Podium for Selected League */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {topThree.map((item) => {
            const isRank1 = item.rank === 1;
            const isRank2 = item.rank === 2;
            const isSelf = item.uid === profile.uid;
            const zone = getStandingZone(selectedLeagueId, item.rank, leagueStandings.length);
            const leagueScore = getEntryLeagueScore(item);

            let cardStyles = '';
            let medalBadge = '';
            let rankTitle = '';
            let iconElement = null;

            if (isRank1) {
              cardStyles = isNewUi
                ? 'bg-gradient-to-b from-amber-50 via-white to-amber-50/40 border-2 border-b-4 border-amber-300 shadow-sm'
                : 'bg-amber-50/50 border border-amber-200';
              medalBadge =
                'bg-gradient-to-r from-amber-400 to-yellow-400 text-amber-950 font-bold border border-amber-300 shadow-xs';
              rankTitle = selectedLeagueDef.isFinals ? 'Finals Leader' : '1st · Gold';
              iconElement = <Crown className="w-4 h-4 text-amber-700" />;
            } else if (isRank2) {
              cardStyles = isNewUi
                ? 'bg-gradient-to-b from-slate-50 via-white to-slate-50/40 border-2 border-b-4 border-slate-300 shadow-sm'
                : 'bg-slate-50 border border-slate-300';
              medalBadge =
                'bg-gradient-to-r from-slate-200 to-slate-300 text-slate-900 font-bold border border-slate-300 shadow-xs';
              rankTitle = '2nd · Silver';
              iconElement = <Medal className="w-4 h-4 text-slate-600" />;
            } else {
              cardStyles = isNewUi
                ? 'bg-gradient-to-b from-orange-50 via-white to-orange-50/40 border-2 border-b-4 border-orange-300 shadow-sm'
                : 'bg-orange-50/40 border border-orange-200';
              medalBadge =
                'bg-gradient-to-r from-orange-300 to-amber-300 text-orange-950 font-bold border border-orange-300/80 shadow-xs';
              rankTitle = '3rd · Bronze';
              iconElement = <Medal className="w-4 h-4 text-orange-700" />;
            }

            const entryFrame = sanitizeAvatarFrame(
              isSelf && profile.avatarFrame !== undefined
                ? profile.avatarFrame
                : item.avatarFrame
            );
            const entryTitle = sanitizeClimberTitle(
              isSelf && profile.climberTitle !== undefined
                ? profile.climberTitle
                : item.climberTitle
            );
            const entryNameplate = sanitizeNameplateEffect(
              isSelf && profile.nameplateEffect !== undefined
                ? profile.nameplateEffect
                : item.nameplateEffect
            );
            const nameplateAccent = getNameplateCardAccentClass(entryNameplate);

            return (
              <div
                key={item.uid}
                className={`relative overflow-hidden ${cardRoundClass} border ${cardStyles} ${nameplateAccent} p-5 flex flex-col justify-between space-y-4 transition-all`}
              >
                <NameplateEffectOverlay effect={entryNameplate} />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs ${medalBadge}`}
                  >
                    {iconElement}
                    <span>#{item.rank}</span>
                  </span>
                  {renderZoneBadge(zone, selectedLeagueId)}
                </div>

                <div className="relative z-10 flex items-center gap-3 min-w-0">
                  <UserAvatar
                    avatar={item.avatar}
                    frame={entryFrame}
                    seed={item.uid}
                    name={item.displayName}
                    size={44}
                    className="w-11 h-11 rounded-full border-2 border-white shadow-xs shrink-0"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-slate-900 truncate text-sm">
                        {item.displayName}
                      </p>
                      {isSelf && (
                        <span className="text-[10px] font-sans font-bold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded-md shrink-0">
                          You
                        </span>
                      )}
                      {(item.finalsWins || 0) > 0 && (
                        <FinalsWinnerBadge winsCount={item.finalsWins} compact />
                      )}
                    </div>
                    {entryTitle && (
                      <div className="mt-1">
                        <ClimberTitleTag titleStyle={entryTitle} compact />
                      </div>
                    )}
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {rankTitle} · Lv.{item.level} · {item.streakDays}d streak
                    </p>
                  </div>
                </div>

                <div className="relative z-10 pt-3 border-t border-black/5 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-500">
                    Total {item.totalXp.toLocaleString()} XP
                  </span>
                  <span
                    className={`font-bold ${
                      isRank1
                        ? 'text-amber-800'
                        : isRank2
                        ? 'text-slate-800'
                        : 'text-orange-900'
                    }`}
                  >
                    {leagueScore.toLocaleString()} Cycle XP
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected League Standings Table */}
      <div className={`${cardRoundClass} ${cardBorderClass} overflow-hidden transition-all`}>
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LeagueEmblemIcon leagueId={selectedLeagueDef.id} size={32} />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                {selectedLeagueDef.name} Standings
              </h2>
              <p className="text-xs text-slate-500">
                Ranked by weekly League XP · Total Mastery XP breaks ties
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {leagueStandings.length} competitor{leagueStandings.length === 1 ? '' : 's'}
          </span>
        </div>

        {leagueStandings.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <div className="mx-auto w-14 h-14 flex items-center justify-center">
              <LeagueEmblemIcon leagueId={selectedLeagueDef.id} size={56} />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="font-display text-base font-bold text-slate-900">
                No Active Scholars in {selectedLeagueDef.name} This Week
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {!isAdminAccount && !hasJoinedThisWeek && selectedLeagueId === userLeagueId
                  ? `Complete at least 1 lesson, practice quiz, or Mountain Climb this week to earn XP, join ${selectedLeagueDef.name}, and claim the #1 spot!`
                  : selectedLeagueDef.isTournament
                  ? 'Only the Top 1% climbers who conquer K2 League enter the K2 Tournament stages and earn weekly XP to appear.'
                  : `Learners appear here once they complete at least 1 XP-earning lesson or quiz in ${selectedLeagueDef.name} this week.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/60">
                  <th className="py-3 px-6 font-semibold">Rank</th>
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Zone</th>
                  <th className="py-3 px-4 font-semibold text-right">Level</th>
                  <th className="py-3 px-4 font-semibold text-right">Streak</th>
                  <th className="py-3 px-4 font-semibold text-right">Total XP</th>
                  <th className="py-3 px-6 font-semibold text-right">Cycle XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {leagueStandings.map((entry, idx) => {
                  const isSelf = entry.uid === profile.uid;
                  const rank = idx + 1;
                  const zone = getStandingZone(selectedLeagueId, rank, leagueStandings.length);
                  const leagueScore = getEntryLeagueScore(entry);

                  let rankBadge = null;
                  let rowBg = isSelf
                    ? 'bg-emerald-50/60 font-medium'
                    : zone === 'pass' || zone === 'winner'
                    ? 'hover:bg-emerald-50/30'
                    : zone === 'fail'
                    ? 'hover:bg-rose-50/30'
                    : 'hover:bg-slate-50/60';

                  if (rank === 1) {
                    rowBg = isSelf
                      ? 'bg-amber-100/40 font-medium hover:bg-amber-100/50'
                      : 'bg-amber-50/30 hover:bg-amber-50/60';
                    rankBadge = (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 text-amber-950 border border-amber-400/80 shadow-2xs">
                        <Crown className="w-3.5 h-3.5 text-amber-800" />
                        <span>#1</span>
                      </span>
                    );
                  } else if (rank === 2) {
                    rowBg = isSelf
                      ? 'bg-slate-100/70 font-medium hover:bg-slate-100/80'
                      : 'bg-slate-50/40 hover:bg-slate-100/50';
                    rankBadge = (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 text-slate-800 border border-slate-300 shadow-2xs">
                        <Medal className="w-3.5 h-3.5 text-slate-600" />
                        <span>#2</span>
                      </span>
                    );
                  } else if (rank === 3) {
                    rowBg = isSelf
                      ? 'bg-orange-100/40 font-medium hover:bg-orange-100/50'
                      : 'bg-orange-50/30 hover:bg-orange-50/50';
                    rankBadge = (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-gradient-to-r from-orange-200 via-amber-100 to-orange-200 text-orange-950 border border-orange-300 shadow-2xs">
                        <Medal className="w-3.5 h-3.5 text-orange-700" />
                        <span>#3</span>
                      </span>
                    );
                  } else {
                    rankBadge = (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                        #{rank}
                      </span>
                    );
                  }

                  const entryFrame = sanitizeAvatarFrame(
                    isSelf && profile.avatarFrame !== undefined
                      ? profile.avatarFrame
                      : entry.avatarFrame
                  );
                  const entryTitle = sanitizeClimberTitle(
                    isSelf && profile.climberTitle !== undefined
                      ? profile.climberTitle
                      : entry.climberTitle
                  );
                  const entryNameplate = sanitizeNameplateEffect(
                    isSelf && profile.nameplateEffect !== undefined
                      ? profile.nameplateEffect
                      : entry.nameplateEffect
                  );
                  const nameplateRowTint = getNameplateRowClass(entryNameplate);

                  return (
                    <tr
                      key={entry.uid}
                      className={`transition-colors ${nameplateRowTint || rowBg} ${
                        nameplateRowTint && isSelf ? 'font-medium' : ''
                      }`}
                    >
                      <td className="py-3.5 px-6 font-mono tabular-nums">{rankBadge}</td>
                      <td className="py-3.5 px-4 relative overflow-hidden">
                        <NameplateEffectOverlay effect={entryNameplate} />
                        <div className="relative z-10 flex items-center gap-3">
                          <UserAvatar
                            avatar={entry.avatar}
                            frame={entryFrame}
                            seed={entry.uid}
                            name={entry.displayName}
                            size={32}
                            className="w-8 h-8 rounded-full border border-slate-200 shadow-2xs shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="text-slate-900 truncate max-w-[180px]">
                                {entry.displayName}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-sans font-bold text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded-md shrink-0">
                                  You
                                </span>
                              )}
                              {(entry.finalsWins || 0) > 0 && (
                                <FinalsWinnerBadge winsCount={entry.finalsWins} compact />
                              )}
                            </div>
                            {entryTitle && (
                              <div className="mt-0.5">
                                <ClimberTitleTag titleStyle={entryTitle} compact />
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">{renderZoneBadge(zone, selectedLeagueId)}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        Lv.{entry.level}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                        {entry.streakDays}d
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-500">
                        {entry.totalXp.toLocaleString()} XP
                      </td>
                      <td
                        className={`py-3.5 px-6 text-right font-mono font-bold tabular-nums ${
                          rank === 1
                            ? 'text-amber-800'
                            : rank === 2
                            ? 'text-slate-800'
                            : rank === 3
                            ? 'text-orange-900'
                            : 'text-emerald-700'
                        }`}
                      >
                        {leagueScore.toLocaleString()} XP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Streak & Daily Goal Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`lg:col-span-7 ${cardRoundClass} ${cardBorderClass} p-6 sm:p-7 space-y-6 transition-all`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Daily Streaks &amp; Study Momentum
              </h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Complete any gamified lesson, practice quiz, or flashcard session each day to extend your streak.
              </p>
            </div>
            <div
              className={`flex items-center gap-3.5 px-5 py-3 ${
                isNewUi
                  ? 'rounded-3xl bg-amber-50/90 border-2 border-b-4 border-amber-300 shadow-sm'
                  : 'rounded-xl bg-amber-50 border border-amber-200'
              }`}
            >
              {isNewUi ? (
                <StreakFlameIcon size={36} animated className="w-9 h-9 shrink-0" />
              ) : (
                <Flame className="w-7 h-7 text-amber-600 shrink-0" />
              )}
              <div>
                <p className="text-2xl font-black text-amber-950 leading-none tabular-nums">
                  {profile.streakDays || 0}d
                </p>
                <p className="text-[11px] font-bold text-amber-800 mt-1">Streak Momentum</p>
              </div>
            </div>
          </div>

          {/* 14-day Activity Strip */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
              <span className="font-semibold">Last 14 Days Activity</span>
              <span className="font-mono tabular-nums">
                {calendarDays.filter((d) => d.active).length} active days
              </span>
            </div>
            <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
              {calendarDays.map((day) => (
                <div key={day.dateKey} className="flex flex-col items-center gap-1.5">
                  <div
                    title={`${day.dateKey}: ${day.active ? 'Studied' : 'No activity'}`}
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center text-xs transition-colors ${
                      day.active
                        ? 'bg-emerald-600 border-emerald-700 text-white shadow-2xs'
                        : 'bg-slate-50/80 border-slate-200/80 text-slate-400'
                    }`}
                  >
                    {day.active ? <CheckCircle2 className="w-4 h-4" /> : '·'}
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">{day.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Longest Streak</p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {profile.longestStreak || 0}d
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Lessons Climbed</p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {profile.lessonsCompletedCount || 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Cards Reviewed</p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                {profile.cardsReviewedCount || 0}
              </p>
            </div>
          </div>

          {/* Streak Protection Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 font-semibold text-sky-900">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span>
                  Streak Freezes: {Math.min(2, Math.max(0, profile.streakFreezeCount ?? 0))}/2
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                  isWeekendCurrentlyProtected(profile)
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>
                  Weekend Amulets: {sanitizeWeekendAmuletCount(profile.weekendAmuletCount)}
                  {isWeekendCurrentlyProtected(profile) ? ' · Sat+Sun Shield Active' : ''}
                </span>
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Auto-shields missed study days
            </span>
          </div>
        </div>

        {/* Daily Goal & League Standing Card */}
        <div
          className={`lg:col-span-5 ${cardRoundClass} ${cardBorderClass} p-6 sm:p-7 space-y-6 transition-all`}
        >
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Target className="w-4 h-4 text-emerald-600" />
                Today&apos;s XP Goal
              </span>
              <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                {todayXp} / {profile.dailyGoalXp || 100} XP
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <div className="mt-3.5 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">Daily Target:</span>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100/80 rounded-xl">
                {GOAL_OPTIONS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onUpdateDailyGoal(g)}
                    className={`px-3 py-1 text-xs font-mono font-semibold rounded-lg transition-colors cursor-pointer ${
                      (profile.dailyGoalXp || 100) === g
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {g} XP
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                {isNewUi ? (
                  <XpGemIcon size={18} className="w-4.5 h-4.5 shrink-0" />
                ) : (
                  <Award className="w-4 h-4 text-sky-600" />
                )}
                Scholar Level {profile.level || 1}
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {profile.totalXp} / {nextTarget} XP
              </span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-all duration-300"
                style={{ width: `${levelPct}%` }}
              />
            </div>

            <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <LeagueEmblemIcon leagueId={userLeagueId} size={32} />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {userLeagueDef.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {isAdminAccount
                      ? `Admin Stealth · ${currentWeekCycleXp.toLocaleString()} Cycle XP`
                      : !hasJoinedThisWeek
                      ? 'Not joined yet · Complete 1 lesson to enter'
                      : userLeagueRank
                      ? `Rank #${userLeagueRank} · ${currentWeekCycleXp.toLocaleString()} Cycle XP`
                      : `${currentWeekCycleXp.toLocaleString()} Cycle XP this week`}
                  </p>
                </div>
              </div>
              {!isAdminAccount && !hasJoinedThisWeek ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                  Not Joined
                </span>
              ) : (
                userZoneInOwnLeague && renderZoneBadge(userZoneInOwnLeague, userLeagueId)
              )}
            </div>

            {(profile.finalsWins || 0) > 0 && (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50/80 border border-amber-200">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Championship Honor</span>
                </span>
                <FinalsWinnerBadge winsCount={profile.finalsWins} />
              </div>
            )}

            {isAdminAccount && (
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Admin Stealth Mode active · Your scores remain hidden from other learners.</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
