import {Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn} from 'typeorm';
import {numericTransformer} from "./numeric-transformer";

export enum TradeSide {
    BUY = 'BUY',
    SELL = 'SELL',
}

@Entity('trade')
@Index(['playerId', 'seasonNumber', 'dateIso'])
export class TradeEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text'})
    playerId: string;

    @Column({type: 'int', default: 0})
    seasonNumber: number;

    @Column({type: 'text'})
    ticker: string;

    @Column({type: 'text'})
    side: TradeSide;

    @Column({type: 'int'})
    quantity: number;

    @Column({type: 'numeric', precision: 10, scale: 2, transformer: numericTransformer})
    price: number;

    // Wartość akcji (cena × ilość), bez prowizji
    @Column({type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer})
    total: number;

    @Column({type: 'numeric', precision: 10, scale: 2, default: 0, transformer: numericTransformer})
    fee: number;

    // Zysk zrealizowany przy sprzedaży
    @Column({type: 'numeric', precision: 14, scale: 2, nullable: true, transformer: numericTransformer})
    realizedProfit: number | null;

    @Column({type: 'int', default: 0})
    xpGained: number;

    // Event, na który gracz zareagował tą transakcją (pierwsza transakcja na spółce po evencie)
    @Column({type: 'text', nullable: true})
    reactedToEventId: string | null;

    // GOOD / BAD / NEUTRAL (ReactionVerdict) - ustawiane, gdy news zostanie oceniony; null = jeszcze czeka
    @Column({type: 'text', nullable: true})
    reactionVerdict: string | null;

    // XP przyznane po ocenie newsa (osobno od xpGained z chwili transakcji)
    @Column({type: 'int', default: 0})
    reactionXp: number;

    @Column({type: 'text'})
    dateIso: string;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;
}
