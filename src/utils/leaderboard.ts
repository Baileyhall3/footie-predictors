/**
 * Adds `position`, `movement` ('up' | 'down' | 'same') and `previous_position` to a
 * season leaderboard, using leaderboard_history_latest_view rows (the two latest
 * gameweeks of each season). Same logic as the old leaderboardService/seasonsService
 * getGroupLeaderboard / getSeasonLeaderboard, now done client-side on data object
 * records so the leaderboard and the history can be loaded in parallel.
 *
 * Returns plain copies: position/movement are derived values, so they are not
 * written onto the data object records (that would mark them as pending changes).
 *
 * @param leaderboard rows of one season, already sorted (points, correct scores)
 * @param historyLatest leaderboard_history_latest_view rows (may contain other seasons)
 */
export function withMovement<T extends { user_id: string; season_id?: string }>(
    leaderboard: T[],
    historyLatest: Array<{ user_id: string; season_id: string; gameweek: number; position: number }>
): Array<T & { position: number; movement: 'up' | 'down' | 'same'; previous_position: number | null }> {
    const seasonId = leaderboard[0]?.season_id;
    const history = historyLatest.filter(row => !seasonId || row.season_id === seasonId);

    const [latest, previous] = [...new Set(history.map(row => row.gameweek))].sort((a, b) => b - a);

    const historyMap: Record<string, Record<number, number>> = {};
    for (const row of history) {
        (historyMap[row.user_id] ??= {})[row.gameweek] = row.position;
    }

    return leaderboard.map((entry, index) => {
        let movement: 'up' | 'down' | 'same' = 'same';
        let previousPosition: number | null = null;

        if (latest && previous) {
            const userHistory = historyMap[entry.user_id] || {};
            const current = userHistory[latest];
            const prev = userHistory[previous];
            if (current && prev) {
                if (current > prev) movement = 'down';
                else if (current < prev) movement = 'up';
            }
            previousPosition = prev || null;
        }

        return { ...entry, position: index + 1, movement, previous_position: previousPosition };
    });
}

export interface HistoryChart {
    positionHistory: Array<{ title: string; borderColor: string; data: (number | null)[]; totalPointsPerGameweek: (number | null)[] }>;
    posXLabels: string[];
}

/**
 * Builds the position-history line chart data from leaderboard_history_view rows
 * (one line per user, one point per gameweek).
 */
export function historyChart(historyData: Array<{
    user_id: string; username: string; gameweek: number; position: number; bg_colour?: string; total_points: number;
}>): HistoryChart {
    const usersMap: Record<string, {
        username: string;
        borderColor: string;
        gameweekPositions: Record<number, number>;
        totalPointsPerGameweek: Record<number, number>;
    }> = {};

    const gameweekSet = new Set<number>();

    for (const { user_id, username, gameweek, position, bg_colour, total_points } of historyData) {
        gameweekSet.add(gameweek);
        usersMap[user_id] ??= {
            username,
            borderColor: bg_colour ?? '',
            gameweekPositions: {},
            totalPointsPerGameweek: {}
        };
        usersMap[user_id].gameweekPositions[gameweek] = position;
        usersMap[user_id].totalPointsPerGameweek[gameweek] = total_points;
    }

    const sortedGameweeks = Array.from(gameweekSet).sort((a, b) => a - b);

    return {
        positionHistory: Object.values(usersMap).map(user => ({
            title: user.username,
            borderColor: user.borderColor,
            data: sortedGameweeks.map(gw => user.gameweekPositions[gw] ?? null),
            totalPointsPerGameweek: sortedGameweeks.map(gw => user.totalPointsPerGameweek[gw] ?? null)
        })),
        posXLabels: sortedGameweeks.map(gw => `GW ${gw}`),
    };
}
