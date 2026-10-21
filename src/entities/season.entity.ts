import {Column, CreateDateColumn, Entity, PrimaryColumn} from 'typeorm';

// Jeden tygodniowy cykl inwestowania. Wiersz powstaje, gdy silnik pierwszy raz trafi na dany cykl
// (wtedy rynek jest resetowany do stanu początkowego).
@Entity('season')
export class SeasonEntity {
    @PrimaryColumn({type: 'int'})
    number: number;

    @Column({type: 'text'})
    startIso: string;

    @Column({type: 'text'})
    endIso: string;

    // Ile rat dywidend już wypłacono w tym cyklu
    @Column({type: 'int', default: 0})
    dividendsPaid: number;

    @CreateDateColumn({type: 'timestamp with time zone'})
    createdAt: Date;
}
