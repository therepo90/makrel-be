// Punkty doświadczenia za handel (jak XP w Duolingo)
export const XP = {
    TRADE: 5,
    FIRST_TRADE_OF_DAY: 10,
    GOOD_REACTION: 25,
    PROFIT_MAX: 30,
};

export interface XpItem {
    label: string;
    xp: number;
}
