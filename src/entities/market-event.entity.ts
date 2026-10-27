import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import {numericTransformer} from "./numeric-transformer";

@Entity('market_event')
export class MarketEventEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    // null dla eventów globalnych (dotyczą całej rafy)
    @Column({type: 'text', nullable: true})
    ticker: string;

    @Column({type: 'text', nullable: true})
    message: string;

    @Column({type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer})
    priceEffectFactor01: number;

    @Column({type: 'text', nullable: true})
    dateIso: string;

    // Kiedy kurs dojdzie do ceny docelowej. Do tego czasu efekt eventu jest ukryty przed graczem.
    @Column({type: 'text', nullable: true})
    endsAtIso: string;

    // true dla newsów dotyczących całego rynku (całej rafy)
    @Column({type: 'boolean', default: false})
    isGlobal: boolean;

    // Kod wydarzenia rynkowego (MarketEventCode, np. CRASH, HOSSA) - tylko dla newsów rynkowych
    @Column({type: 'text', nullable: true})
    code: string | null;

    // EARNINGS (zmienia zysk), DIVIDEND (zmienia dywidendę), SENTIMENT (tylko emocje - kurs potem wraca),
    // PAYOUT (dzień wypłaty dywidend - informacyjny)
    @Column({type: 'text', nullable: true})
    kind: string;

    @Column({type: 'int', default: 0})
    seasonNumber: number;

    @Column({type: 'text', nullable: true})
    effect: string;

    @Column({type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer})
    targetPrice: number;

    @Column({type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer})
    startingPrice: number;

    // Ocena newsa po jego przetrawieniu (>= NEWS_RESOLVE_AFTER_MS): w którą stronę faktycznie poszedł kurs.
    // Dopiero wtedy gracze dostają XP za trafne reakcje, a efekt jest pokazywany w aplikacji.
    @Column({type: 'text', nullable: true})
    resolvedAtIso: string | null;

    // POSITIVE / NEGATIVE / NEUTRAL (MarketEventEffect) wg faktycznej zmiany kursu
    @Column({type: 'text', nullable: true})
    outcome: string | null;

    // Faktyczna zmiana kursu od newsa do oceny w % (dla newsów rynkowych - średnia spółek, których dotyczył)
    @Column({type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer})
    actualChangePct: number | null;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
