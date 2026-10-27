import {
    Column,
    CreateDateColumn,
    Entity, OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import {CompanyPriceEntity} from "./company-price";
import {numericTransformer} from "./numeric-transformer";

@Entity('company')
export class CompanyEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text', nullable: true})
    ticker: string;

    @Column({type: 'text', nullable: true})
    name: string;

    @Column({type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer})
    price: number;

    // Cena odniesienia - dla spółek "w dołku" (bez zysku) to wokół niej kręci się kurs.
    @Column({type: 'numeric', precision: 10, scale: 2, nullable: true, transformer: numericTransformer})
    basePrice: number;

    // Mnożnik reakcji na eventy - ustawiany z profilu typu spółki. Kolumna tekstowa z historycznych
    // powodów, więc przy liczeniu zawsze przez Number().
    @Column({type: 'text', nullable: true})
    riskToReward: number;

    @Column({type: 'text', nullable: true})
    type: string;

    // --- wskaźniki fundamentalne ---

    // Zysk na akcję (roczny, "rok" = jeden sezon gry). Ujemny = strata. Rośnie w czasie o profitGrowth.
    @Column({type: 'numeric', precision: 12, scale: 4, nullable: true, transformer: numericTransformer})
    eps: number;

    // Dywidenda na akcję (roczna) - wypłacana w ratach w trakcie sezonu
    @Column({type: 'numeric', precision: 12, scale: 4, nullable: true, transformer: numericTransformer})
    dividendPerShare: number;

    // Tempo wzrostu zysku w skali sezonu (0.25 = +25%)
    @Column({type: 'numeric', precision: 8, scale: 4, nullable: true, transformer: numericTransformer})
    profitGrowth: number;

    // Liczba akcji w mln - do pokazania zysku całej firmy
    @Column({type: 'numeric', precision: 12, scale: 2, nullable: true, transformer: numericTransformer})
    sharesMln: number;

    @Column({type: 'text', nullable: true})
    emoji: string;

    @Column({type: 'text', nullable: true})
    sector: string;

    @Column({type: 'text', nullable: true})
    description: string;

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
