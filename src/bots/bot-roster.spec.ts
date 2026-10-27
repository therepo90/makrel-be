import {BotRoster} from "./bot-roster";
import {BotService} from "./bot.service";

describe('BotRoster', () => {
    it('builds the requested number of bots with unique device ids and nicknames', () => {
        const bots = BotRoster.build(30);

        expect(bots).toHaveLength(30);
        expect(new Set(bots.map(b => b.deviceId)).size).toBe(30);
        expect(new Set(bots.map(b => b.nickname)).size).toBe(30);
    });

    it('keeps nicknames within the limits real players have (2-24 chars)', () => {
        const bots = BotRoster.build(BotRoster.MAX);

        expect(bots.every(b => b.nickname.length >= 2 && b.nickname.length <= 24)).toBe(true);
    });

    it('gives the same bot the same personality every time', () => {
        expect(BotRoster.build(5)).toEqual(BotRoster.build(5));
    });

    it('never builds more bots than the roster has names for', () => {
        expect(BotRoster.build(1000)).toHaveLength(BotRoster.MAX);
    });
});

describe('BotService', () => {
    it('reads the direction of a company news from its target price', () => {
        expect(BotService.newsPointsUp({isGlobal: false, targetPrice: 90, startingPrice: 100, priceEffectFactor01: 0})).toBe(false);
    });

    it('reads the direction of a market news from its average move', () => {
        expect(BotService.newsPointsUp({isGlobal: true, targetPrice: null as any, startingPrice: null as any, priceEffectFactor01: 0.12})).toBe(true);
    });
});
