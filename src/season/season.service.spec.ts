import 'reflect-metadata';
import {loadConfig} from "../config/env";
import {SeasonService} from "./season.service";

const DB = {POSTGRES_HOST: 'h', POSTGRES_USER: 'u', POSTGRES_PASSWORD: 'p', POSTGRES_DB: 'd'};
const START = '2026-11-10T09:00:00+01:00';
const DAY = 24 * 3600 * 1000;

describe('SeasonService', () => {
    const seasons = new SeasonService(loadConfig({...DB, SEASON_START: START}));
    const start = Date.parse(START);

    it('runs two-week seasons by default', () => {
        const season = seasons.seasonAt(start + DAY);

        expect(season.status).toBe('OPEN');
        expect(season.end - season.start).toBe(14 * DAY);
    });

    it('opens the next season right after the previous one ends (no break)', () => {
        const season = seasons.seasonAt(start + 14 * DAY);

        expect(season.number).toBe(2);
        expect(season.status).toBe('OPEN');
    });

    it('is open at every moment after the first opening', () => {
        const statuses = Array.from({length: 24 * 30}, (_, h) => seasons.seasonAt(start + h * 3600 * 1000 + 1).status);

        expect(new Set(statuses)).toEqual(new Set(['OPEN']));
    });

    it('pays dividends daily over a two-week season', () => {
        const season = seasons.seasonAt(start + DAY);

        expect(seasons.dividendsDue(season, start + 3 * DAY + 1)).toBe(3);
    });
});
