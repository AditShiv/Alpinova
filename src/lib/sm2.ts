import { Flashcard, MasteryLevel } from '../types/study';

export type ReviewRating = 1 | 3 | 4 | 5; // 1=Again, 3=Hard, 4=Good, 5=Easy

export interface Sm2Result {
  easeFactor: number;
  interval: number; // in days (0 means review again shortly)
  repetitions: number;
  nextReviewAt: number; // epoch ms
  lastReviewedAt: number; // epoch ms
  masteryLevel: MasteryLevel;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export function calculateSm2(card: Flashcard, quality: ReviewRating, now = Date.now()): Sm2Result {
  let easeFactor = card.easeFactor || 2.5;
  let interval = card.interval || 0;
  let repetitions = card.repetitions || 0;

  if (quality < 3) {
    repetitions = 0;
    interval = 0;
  } else {
    if (repetitions === 0) {
      interval = quality === 5 ? 4 : 1;
    } else if (repetitions === 1) {
      interval = quality === 5 ? 8 : quality === 3 ? 3 : 6;
    } else {
      const multiplier = quality === 3 ? 0.8 : quality === 5 ? 1.3 : 1.0;
      interval = Math.max(1, Math.round(interval * easeFactor * multiplier));
    }
    repetitions += 1;
  }

  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;
  if (easeFactor > 5.0) easeFactor = 5.0;
  easeFactor = Math.round(easeFactor * 100) / 100;

  const nextReviewAt =
    interval === 0
      ? now + 10 * MINUTE_MS
      : now + interval * DAY_MS;

  let masteryLevel: MasteryLevel = 'learning';
  if (interval === 0 || repetitions === 0) {
    masteryLevel = 'learning';
  } else if (interval >= 21 && repetitions >= 3) {
    masteryLevel = 'mastered';
  } else if (repetitions >= 2) {
    masteryLevel = 'review';
  }

  return {
    easeFactor,
    interval,
    repetitions,
    nextReviewAt,
    lastReviewedAt: now,
    masteryLevel,
  };
}

export function formatIntervalPreview(card: Flashcard, quality: ReviewRating): string {
  const result = calculateSm2(card, quality);
  if (result.interval === 0) return '10 min';
  if (result.interval === 1) return '1 day';
  if (result.interval < 30) return `${result.interval} days`;
  const months = Math.round((result.interval / 30) * 10) / 10;
  return `${months} mo`;
}

export function isCardDue(card: Flashcard, now = Date.now()): boolean {
  return card.nextReviewAt <= now;
}
