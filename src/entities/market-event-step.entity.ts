import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';

@Entity('market_event_step')
export class MarketEventStepEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text', nullable: false})
    ticker: string;

    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true })
    price: number;

    @Column({type: 'text', nullable: true})
    dateIso: string;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
