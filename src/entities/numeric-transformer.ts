import {ValueTransformer} from 'typeorm';

// Postgres zwraca kolumny numeric jako stringi - zamieniamy je na liczby.
export const numericTransformer: ValueTransformer = {
    to: (value: number | null | undefined) => value,
    from: (value: string | null) => (value === null || value === undefined ? (value as any) : Number(value)),
};
