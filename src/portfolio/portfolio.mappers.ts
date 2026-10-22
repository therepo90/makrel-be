import {CompanyEntity} from "../entities/company";
import {PositionEntity} from "../entities/position.entity";
import {TradeEntity} from "../entities/trade.entity";
import {pct, round2} from "../market/random";

export function positionDto(position: PositionEntity, company: CompanyEntity | undefined, dividendPayouts: number) {
    const price = company?.price ?? 0;
    const value = round2(position.quantity * price);
    const cost = position.quantity * position.avgPrice;
    const dps = Number(company?.dividendPerShare) || 0;
    return {
        ticker: position.ticker,
        name: company?.name ?? position.ticker,
        emoji: company?.emoji ?? '🐟',
        quantity: position.quantity,
        avgPrice: round2(position.avgPrice),
        price,
        value,
        profit: round2(value - cost),
        profitPct: pct(value, cost),
        // ile ta pozycja dostanie z jednej raty dywidendy
        dividendPerPayout: round2((position.quantity * dps) / dividendPayouts),
    };
}

export function tradeDto(trade: TradeEntity, company?: CompanyEntity) {
    return {
        id: trade.id,
        ticker: trade.ticker,
        name: company?.name ?? trade.ticker,
        emoji: company?.emoji ?? '🐟',
        side: trade.side,
        quantity: trade.quantity,
        price: trade.price,
        total: trade.total,
        fee: trade.fee,
        realizedProfit: trade.realizedProfit,
        xpGained: trade.xpGained,
        dateIso: trade.dateIso,
    };
}
