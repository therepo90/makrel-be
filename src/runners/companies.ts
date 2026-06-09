import {CompanyType} from "../models/companyType";
import {plainToInstance} from "class-transformer";
import moment from "moment";
import {CompanyEntity} from "../entities/company";


export const companies: CompanyEntity[] = [
    plainToInstance(CompanyEntity, {
        name: "AlgCompany",
        price: 100,
        riskToReward: 4,
        ticker: "ALG",
        type: CompanyType.FAST_GROWER,
        priceHistory: [
            {dateIso: moment.utc('2026-01-01T10:00:00Z').toISOString(), price: 90,  ticker: "ALG"},
            {dateIso: moment.utc('2026-01-02T10:00:00Z').toISOString(), price: 100,  ticker: "ALG",}
        ] as any
    }) as any
];
