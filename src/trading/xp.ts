// Punkty doświadczenia za handel (jak XP w Duolingo).
// XP za trafną reakcję na news jest w konfiguracji (GOOD_REACTION_XP) i przychodzi po ocenie newsa.
export const XP = {
    TRADE: 5,
    FIRST_TRADE_OF_DAY: 10,
    PROFIT_MAX: 30,
};

export interface XpItem {
    label: string;
    xp: number;
}
