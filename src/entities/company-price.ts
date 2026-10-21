import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn, ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import {CompanyEntity} from "./company";

@Entity('company_price')
@Index(['ticker', 'dateIso'])
export class CompanyPriceEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text', nullable: false})
    ticker: string;

    @Column({type: 'text', nullable: false})
    dateIso: string;

    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: false,
        transformer: {
            to: (value: number) => value,
            from: (value: string) => Number(value),
        },
    })

    price: number;


    @ManyToOne(
        () => CompanyEntity,
        company => company.priceHistory,
        {
            onDelete: 'CASCADE',
        },
    )
    @JoinColumn({ name: 'company_id' })
    company: CompanyEntity;



    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
