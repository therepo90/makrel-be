import {FISH_NAMES} from "../players/levels";
import {round2} from "../market/random";

// Charakter bota: jak często handluje, jak dobrze czyta newsy i jak dużo ryzykuje
export interface BotProfile {
    deviceId: string;
    nickname: string;
    // szansa, że bot zareaguje na news w dobrą stronę (0.5 = rzut monetą)
    skill: number;
    // szansa na ruch w jednym ticku BOT_TICK_MS
    activity: number;
    // jaką część gotówki wkłada w jedno kupno
    risk: number;
}

// Nicki wymyślone tak, jak wpisaliby je prawdziwi gracze. Część botów zostaje przy domyślnym
// nicku z aplikacji ("Dorsz #4821"), bo tak wygląda większość graczy, którzy go nie zmienili.
const CUSTOM_NICKS = [
    'Kasia_inwestuje', 'MarekZGdyni', 'wilk_z_rafy', 'Ania.K', 'Piotrek92', 'giełdziarz', 'TomekTrader',
    'Zosia_dywidenda', 'BartekB', 'krewetka_kapitał', 'Ola z Sopotu', 'Michał_W', 'kuba_long', 'Magda_P',
    'SzybkiSzczupak', 'Rybak Romek', 'Ewa_hossa', 'dziadek_dorsz', 'Paweł_krótko', 'Natalia.inv',
    'Grzesiek_88', 'mewka', 'Kamil_buy', 'JolaJola', 'HODL_Halibut', 'Wojtek z Helu', 'Ilona_K',
    'Bosman Bogdan', 'KrzysiekS', 'cicha_woda', 'Agata_rafa', 'Szymon_77', 'płetwa', 'Marta_zysk',
    'Darek_z_Mielna', 'Iza_I', 'leniwy_sum', 'Robert_R', 'Weronika_trade', 'kapitan_kuter',
];

// Deterministyczne liczby z numeru bota - ten sam bot ma zawsze ten sam charakter
const seeded = (seed: number) => {
    const x = Math.sin(seed * 9301 + 49297) * 233280;
    return x - Math.floor(x);
};

export class BotRoster {
    static readonly MAX = CUSTOM_NICKS.length + 20;

    static build(count: number): BotProfile[] {
        const bots: BotProfile[] = [];
        let custom = 0;
        let fish = 0;
        for (let i = 0; i < Math.min(count, BotRoster.MAX); i++) {
            // co trzeci bot z domyślnym nickiem z aplikacji
            const useFishNick = i % 3 === 2 && fish < 20;
            let nickname: string;
            if (useFishNick || custom >= CUSTOM_NICKS.length) {
                nickname = `${FISH_NAMES[fish % FISH_NAMES.length]} #${1000 + Math.floor(seeded(i + 101) * 9000)}`;
                fish++;
            } else {
                nickname = CUSTOM_NICKS[custom++];
            }
            bots.push({
                deviceId: `bot:${i + 1}`,
                nickname,
                skill: round2(0.35 + seeded(i + 1) * 0.45),
                activity: round2(0.02 + seeded(i + 201) * 0.1),
                risk: round2(0.08 + seeded(i + 301) * 0.22),
            });
        }
        return bots;
    }
}
