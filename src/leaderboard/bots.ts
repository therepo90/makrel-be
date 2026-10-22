// Sztuczni rywale w rankingu (wyłączalne: LEADERBOARD_BOTS=false). Stopa zwrotu faluje w trakcie cyklu.
export const BOTS = [
    {nickname: 'Wieloryb Waldek', trend: 0.18, amp: 0.04, period: 37, phase: 0.3, level: 9},
    {nickname: 'Rekin Ryszard', trend: 0.12, amp: 0.06, period: 23, phase: 1.1, level: 7},
    {nickname: 'Ośmiornica Ola', trend: 0.07, amp: 0.03, period: 31, phase: 2.2, level: 6},
    {nickname: 'Krewetka z Wall Street', trend: 0.03, amp: 0.08, period: 17, phase: 0.8, level: 5},
    {nickname: 'Sum Sylwek', trend: 0.01, amp: 0.02, period: 41, phase: 4.1, level: 4},
    {nickname: 'Taksówkarz Flądra', trend: -0.05, amp: 0.1, period: 13, phase: 3.3, level: 3},
    {nickname: 'Płotka Zenek', trend: -0.08, amp: 0.03, period: 29, phase: 5.0, level: 2},
];

// Im dalej w cyklu, tym bardziej boty "odjeżdżają" od zera
export function botReturnFraction(bot: typeof BOTS[number], progress: number, now = Date.now()): number {
    const minutes = now / 60000;
    return progress * bot.trend + progress * bot.amp * Math.sin(minutes / bot.period + bot.phase);
}
