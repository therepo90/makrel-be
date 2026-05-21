import {Company} from "../models/company";
import {CompanyType} from "../models/companyType";
import { plainToInstance } from "class-transformer";
import moment from "moment";

export const companies: Company[] = [
    plainToInstance(Company, {
        name: "AlgCompany",
        price: 100,
        riskToReward: 5,
        ticker: "ALG",
        type: CompanyType.FAST_GROWER,
        priceHistory: [
            {dateIso: moment.utc('2026-01-01T10:00:00Z').toISOString(), price: 90},
            {dateIso: moment.utc('2026-01-02T10:00:00Z').toISOString(), price: 100}
        ]
    } as Partial<InstanceType<typeof Company>>)
];
