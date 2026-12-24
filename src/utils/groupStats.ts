/** The user_group_stats columns used here: one row per member per season. */
export interface SeasonStatsRow {
    user_id: string;
    username: string;
    season_id: string;
    total_points: number | null;
    total_correct_scores: number | null;
    total_correct_results: number | null;
    gameweek_wins: number | null;
    total_gameweeks: number;
}

interface SeasonResult {
    id: string;
    is_finished: boolean | null;
    winner_id: string | null;
}

/** Leaderboard order: points, then correct scores, then name so ties are always in the same order. */
export function rankRows<T extends { username: string; total_points: number | null; total_correct_scores: number | null }>(rows: T[]): T[] {
    return [...rows].sort((a, b) =>
        (b.total_points ?? 0) - (a.total_points ?? 0)
        || (b.total_correct_scores ?? 0) - (a.total_correct_scores ?? 0)
        || a.username.localeCompare(b.username)
    );
}

/** 1 -> '1st', 12 -> '12th', 23 -> '23rd' */
export function ordinal(n: number): string {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
    return `${n}${suffix}`;
}

export const hasWonSeason = (season: SeasonResult, userId: string) => !!season.is_finished && season.winner_id === userId;

const sum = (rows: SeasonStatsRow[], field: 'total_points' | 'total_correct_scores' | 'total_correct_results' | 'gameweek_wins' | 'total_gameweeks') =>
    rows.reduce((total, row) => total + (row[field] ?? 0), 0);

const round = (n: number) => Math.round(n * 100) / 100;

/** Season picker option for every season together. */
export const ALL_TIME = 'all-time';

/**
 * Every member's totals across all seasons of a group, ranked like a season leaderboard.
 * @param rows every member's rows, for every season of the group
 */
export function getAllTimeLeaderboard(rows: SeasonStatsRow[], seasons: SeasonResult[]) {
    const byUser = new Map<string, SeasonStatsRow[]>();
    for (const row of rows) byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row]);

    return rankRows([...byUser].map(([user_id, userRows]) => ({
        id: user_id,
        user_id,
        username: userRows[0].username,
        total_points: sum(userRows, 'total_points'),
        total_correct_scores: sum(userRows, 'total_correct_scores'),
        total_correct_results: sum(userRows, 'total_correct_results'),
        gameweek_wins: sum(userRows, 'gameweek_wins'),
        total_gameweeks: sum(userRows, 'total_gameweeks'),
        seasons_played: userRows.filter(row => row.total_gameweeks > 0).length,
        seasons_won: seasons.filter(season => hasWonSeason(season, user_id)).length,
    }))).map((entry, index) => ({ ...entry, position: index + 1 }));
}

/**
 * One member's stats across every season of a group, or null if they have none.
 * @param rows every member's rows, for every season of the group
 */
export function getAllTimeStats(rows: SeasonStatsRow[], seasons: SeasonResult[], userId: string) {
    const ranking = getAllTimeLeaderboard(rows, seasons);
    const mine = ranking.find(row => row.user_id === userId);
    if (!mine) return null;

    const finishes = seasons
        .filter(season => season.is_finished)
        .map(season => hasWonSeason(season, userId)
            ? 1
            : rankRows(rows.filter(row => row.season_id === season.id)).findIndex(row => row.user_id === userId) + 1
        )
        .filter(position => position > 0);

    return {
        rank: mine.position,
        rankedMembers: ranking.length,
        totalPoints: mine.total_points,
        correctScores: mine.total_correct_scores,
        correctResults: mine.total_correct_results,
        gameweekWins: mine.gameweek_wins,
        // Same definitions as avg_points_per_gameweek / correct_score_ratio_percent.
        avgPoints: mine.total_gameweeks ? round(mine.total_points / mine.total_gameweeks) : 0,
        accuracy: mine.total_correct_results ? round(mine.total_correct_scores / mine.total_correct_results * 100) : 0,
        seasonsPlayed: mine.seasons_played,
        seasonsWon: mine.seasons_won,
        bestFinish: finishes.length ? Math.min(...finishes) : null,
    };
}
