import {CompanyType} from "./companyType";

export interface Company {
    name: string;
    ticker: string;
    type: CompanyType,
    price: number;
    riskToReward: number;
    priceHistory: { dateIso: string, price: number }[];
}
