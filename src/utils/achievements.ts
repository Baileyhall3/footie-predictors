import type { Achievement } from '../types';

/**
 * Whether a hidden achievement must stay secret from the signed-in user. On another
 * member's profile that depends on what the viewer has unlocked, not the member.
 */
export function isAchievementHidden(achievement: Achievement): boolean {
    return achievement.is_hidden && !(achievement.viewer_has_unlocked ?? achievement.is_unlocked);
}
