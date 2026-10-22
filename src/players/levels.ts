// Poziomy i tytuły gracza (jak w Duolingo: XP → poziom)
const LEVEL_TITLES = ['Narybek', 'Płotka', 'Śledź', 'Makrela', 'Tuńczyk', 'Barakuda', 'Rekin', 'Orka', 'Wieloryb'];

export const FISH_NAMES = ['Makrela', 'Płotka', 'Dorsz', 'Śledź', 'Sardynka', 'Flądra', 'Okoń', 'Szprotka', 'Karaś', 'Sielawa'];

export function levelInfo(xp: number) {
    // Poziom L zaczyna się od 50*L*(L-1) XP: 0, 100, 300, 600, 1000, ...
    let level = 1;
    while (50 * level * (level + 1) <= xp) level++;
    return {
        level,
        levelTitle: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
        levelStartXp: 50 * (level - 1) * level,
        nextLevelXp: 50 * level * (level + 1),
    };
}

export const todayKey = (date = new Date()) => date.toISOString().slice(0, 10);
