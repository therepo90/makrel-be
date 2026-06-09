import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';

@Entity('market_event')
export class MarketEventEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text', nullable: true})
    ticker: string;

    @Column({type: 'text', nullable: true})
    message: string;
    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
    priceEffectFactor01: number;
    @Column({type: 'text', nullable: true})
    dateIso: string;
    @Column({type: 'text', nullable: true})
    effect: string;

    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
    targetPrice: number;

    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
    startingPrice: number;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
