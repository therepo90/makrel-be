import {Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn} from 'typeorm';

// Gracz. XP, poziom i passa są stałe między sezonami (jak w Duolingo),
// a pieniądze i akcje są osobne w każdym sezonie (AccountEntity).
@Entity('player')
export class PlayerEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    // Na razie bez logowania - gracza identyfikuje id wygenerowane na urządzeniu.
    @Index({unique: true})
    @Column({type: 'text'})
    deviceId: string;

    @Column({type: 'text'})
    nickname: string;

    @Column({type: 'int', default: 0})
    xp: number;

    @Column({type: 'int', default: 0})
    streak: number;

    // YYYY-MM-DD ostatniego dnia z transakcją - do liczenia passy
    @Column({type: 'text', nullable: true})
    lastTradeDay: string | null;

    @Column({type: 'int', default: 0})
    tradesCount: number;

    // Sztuczny gracz (BotService) - udaje społeczność. Aplikacja tego nie widzi, ranking traktuje go jak każdego.
    @Index()
    @Column({type: 'boolean', default: false})
    isBot: boolean;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
