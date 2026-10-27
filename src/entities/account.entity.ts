import {Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn} from 'typeorm';
import {numericTransformer} from "./numeric-transformer";

// Konto gracza w danym sezonie inwestowania. Każdy sezon zaczyna się od tej samej kwoty,
// a dołączyć można w dowolnym momencie trwającego sezonu.
@Entity('account')
@Unique(['playerId', 'seasonNumber'])
export class AccountEntity {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type: 'text'})
    playerId: string;

    @Column({type: 'int'})
    seasonNumber: number;

    @Column({type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer})
    cash: number;

    @Column({type: 'numeric', precision: 14, scale: 2, transformer: numericTransformer})
    startingCash: number;

    @Column({type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer})
    dividendsReceived: number;

    @Column({type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numericTransformer})
    feesPaid: number;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;

    @UpdateDateColumn({type: 'timestamp with time zone'})
    updatedAt: Date;
}
