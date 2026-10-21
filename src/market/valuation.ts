import {CompanyEntity} from "../entities/company";
import {CompanyType, typeProfile} from "../models/companyType";

export type Valuation = 'CHEAP' | 'FAIR' | 'EXPENSIVE' | 'LOSS';

// Wartość "godziwa" spółki: zysk na akcję × normalne C/Z dla jej typu.
// Kurs w dłuższym czasie ciągnie w jej stronę - dlatego zysk i P/E naprawdę mają znaczenie.
export function fairValue(company: CompanyEntity): number {
    const profile = typeProfile(company.type);
    const anchor = company.basePrice || company.price;
    const eps = Number(company.eps) || 0;
    if (company.type === CompanyType.TURNAROUND) {
        // firma w dołku: rynek wycenia ją "na nadzieję", dopóki zysk nie uzasadni wyższej ceny
        return Math.max(eps * profile.fairPe, anchor);
    }
    if (eps <= 0) {
        return anchor * 0.8;
    }
    return eps * profile.fairPe;
}

export function peRatio(company: CompanyEntity): number | null {
    const eps = Number(company.eps) || 0;
    return eps > 0 ? company.price / eps : null;
}

export function valuation(company: CompanyEntity): Valuation {
    const pe = peRatio(company);
    if (pe === null) return 'LOSS';
    const ratio = pe / typeProfile(company.type).fairPe;
    if (ratio < 0.8) return 'CHEAP';
    if (ratio > 1.25) return 'EXPENSIVE';
    return 'FAIR';
}

export function dividendYield(company: CompanyEntity): number {
    const dps = Number(company.dividendPerShare) || 0;
    return company.price > 0 ? dps / company.price : 0;
}
