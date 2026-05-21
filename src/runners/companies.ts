import {Company} from "../models/company";
import {CompanyType} from "../models/companyType";
import { plainToInstance } from "class-transformer";
import moment from "moment";

export const companies: Company[] = [
    plainToInstance(Company, {
        _name: "AlgCompany",
        _price: 100,
        _riskToReward: 4,
        _ticker: "ALG",
        _type: CompanyType.FAST_GROWER,
        _priceHistory: [
            {dateIso: moment.utc('2026-01-01T10:00:00Z').toISOString(), price: 90},
            {dateIso: moment.utc('2026-01-02T10:00:00Z').toISOString(), price: 100}
        ]
    } as Partial<InstanceType<typeof Company>>)
];
