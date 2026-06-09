

import {
    Column,
    CreateDateColumn,
    Entity, OneToMany,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import {CompanyPriceEntity} from "./company-price";

@Entity('company')
export class CompanyEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text', nullable: true})
    ticker: string;

    @Column({type: 'text', nullable: true})
    name: string;

    @Column({ type: 'numeric', precision: 10, scale: 2, nullable: true,
        transformer: {
            to: (value: number) => value,
            from: (value: string) => Number(value),
        },
    })
    price: number;

    @Column({type: 'text', nullable: true})
    riskToReward: number;

    @Column({type: 'text', nullable: true})
    type: string;


    @OneToMany(
        () => CompanyPriceEntity,
        companyPrice => companyPrice.company,
        {
            cascade: true,
        },
    )
    priceHistory: CompanyPriceEntity[];

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
