import 'reflect-metadata';
import {PricePathStore} from "./price-path-store";

const steps = (startMs: number, prices: number[], stepMs = 1000) =>
    prices.map((price, i) => ({dateIso: new Date(startMs + i * stepMs).toISOString(), price}));

describe('PricePathStore', () => {
    const t0 = Date.parse('2026-11-10T10:00:00Z');

    it('treats a company as busy only until its news path ends', () => {
        const store = new PricePathStore();
        store.set('ALG', 'e1', steps(t0, [100, 105, 110]));

        expect(store.isActive('ALG', t0 + 1500)).toBe(true);
        expect(store.isActive('ALG', t0 + 2000)).toBe(false);
    });

    it('anchors the price at the target once the path is finished', () => {
        const store = new PricePathStore();
        store.set('ALG', 'e1', steps(t0, [100, 105, 110]));

        store.finish('ALG');

        expect(store.anchor('ALG')).toBe(110);
        expect(store.get('ALG')).toBeUndefined();
    });

    it('lists only events whose paths are still running', () => {
        const store = new PricePathStore();
        store.set('ALG', 'e1', steps(t0, [100, 110]));
        store.set('DELF', 'e2', steps(t0, [50, 55], 10_000));

        expect(store.activeEventIds(t0 + 5000)).toEqual(['e2']);
    });
});
