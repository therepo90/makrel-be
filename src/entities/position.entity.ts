import {Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn} from 'typeorm';
import {numericTransformer} from "./numeric-transformer";

@Entity('position')
@Unique(['playerId', 'seasonNumber', 'ticker'])
export class PositionEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text'})
    playerId: string;

    @Column({type: 'int', default: 0})
    seasonNumber: number;

    @Column({type: 'text'})
    ticker: string;

    @Column({type: 'int'})
    quantity: number;

    // Średnia cena zakupu (z prowizją)
    @Column({type: 'numeric', precision: 12, scale: 4, transformer: numericTransformer})
    avgPrice: number;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
