import type { AchievementBadge } from '../types';

/** Pourcentage de progression d'un badge (0 à 100) ; `fallback` quand la progression n'est pas mesurable. */
export function badgeProgressPercent(badge: AchievementBadge, fallback = 0): number {
  return badge.progressTarget && badge.progressCurrent
    ? Math.min(100, Math.round((badge.progressCurrent / badge.progressTarget) * 100))
    : fallback;
}
