import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';

@Entity('market_event_step')
@Index(['ticker', 'dateIso'])
export class MarketEventStepEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text', nullable: false})
    ticker: string;

    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true,
        transformer: {
            to: (value: number) => value,
            from: (value: string) => Number(value),
        },
    })

    price: number;

    @Column({type: 'text', nullable: true})
    dateIso: string;


    @Column({type: 'text', nullable: true})
    marketEventId: string;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;

}
