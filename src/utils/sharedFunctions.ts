import { toast } from "vue3-toastify";
import "vue3-toastify/dist/index.css";
import type { GroupScoring } from "../types";

export function copyPageLink(entity: string) {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    toast(`${entity} link copied!`, {
        "type": "info",
        "position": "top-center"
    });
}

type ScoredMatch = { final_home_score?: number | null; final_away_score?: number | null };

const outcome = (home: number, away: number) => home > away ? 'home' : away > home ? 'away' : 'draw';

/**
 * Function to determine text color based on prediction accuracy
 * @param match - The match for qhich to get prediction color for
 * @param home - Predicted home score, the match's own prediction by default
 * @param away - Predicted away score, the match's own prediction by default
 * @returns color string to be used as a class
 */
export const getPredictionColor = (
    match: ScoredMatch & { predicted_home_score?: number | null; predicted_away_score?: number | null },
    home: number | null | undefined = match?.predicted_home_score,
    away: number | null | undefined = match?.predicted_away_score,
) => {
    if (home == null || away == null || match?.final_home_score == null || match.final_away_score == null) {
        return "text-gray-600"; // No color without a prediction or a final score
    }
    if (home === match.final_home_score && away === match.final_away_score) {
        return "text-green-500"; // Exact score
    }
    if (outcome(home, away) === outcome(match.final_home_score, match.final_away_score)) {
        return "text-amber-500"; // Correct result but wrong score
    }
    return "text-red-500"; // Incorrect result
};

/** Points a prediction earned, or null when it can't be scored (yet). */
export const getPredictionPoints = (
    match: ScoredMatch,
    home: number | null | undefined,
    away: number | null | undefined,
    scoring: GroupScoring | undefined,
): number | null => {
    if (!scoring || home == null || away == null || match.final_home_score == null || match.final_away_score == null) {
        return null;
    }
    if (home === match.final_home_score && away === match.final_away_score) {
        return scoring.exact_score_points;
    }
    if (outcome(home, away) === outcome(match.final_home_score, match.final_away_score)) {
        return scoring.correct_result_points;
    }
    return scoring.incorrect_points ? -scoring.incorrect_points : 0;
};

export const formatPoints = (points: number | null) => points !== null && points > 0 ? `+${points}` : points;

export const getPriorityBadgeClass = (priority: string) => {
    switch (priority) {
        case 'info':
            return 'bg-blue-500'
        case 'success':
            return 'bg-green-500'
        case 'warning':
            return 'bg-yellow-500'
        case 'urgent':
            return 'bg-red-500'
        default:
            return 'bg-gray-400'
    }
}
