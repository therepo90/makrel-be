import {Company} from "../models/company";
import {CompanyType} from "../models/companyType";
import { plainToInstance } from "class-transformer";

export const companies: Company[] = [
    plainToInstance(Company, {
        name: "AlgCompany",
        price: 100,
        riskToReward: 2.1,
        ticker: "ALG",
        type: CompanyType.FAST_GROWER,
        priceHistory: [
            {dateIso: "2026-01-01", price: 90},
            {dateIso: "2026-01-02", price: 100}
        ]
    } as Partial<InstanceType<typeof Company>>)
];
