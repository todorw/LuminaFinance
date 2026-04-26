import { Connection, PublicKey } from "@solana/web3.js";
const PYTH_MAGIC = 0xa1b2c3e4; const PRICE_STATUS_TRADING = 1;
const MAX_STALENESS_SECS = 60; const MIN_CONFIDENCE_SCORE = 80;
export interface PythPriceData { price: number; confidence: number; publishTs: number; isTrading: boolean; isStale: boolean; }
export const pythValidator = {
  async validate(connection: Connection, fromFeed: PublicKey, toFeed: PublicKey): Promise<boolean> {
    try {
      const [from, to] = await Promise.all([this.readFeed(connection, fromFeed), this.readFeed(connection, toFeed)]);
      if (!from || !to) { console.log("    [Pyth] Feed not found"); return false; }
      if (!from.isTrading || !to.isTrading) { console.log("    [Pyth] Not in Trading status"); return false; }
      if (from.isStale || to.isStale) { console.log("    [Pyth] Feed is stale"); return false; }
      if (from.confidence < MIN_CONFIDENCE_SCORE || to.confidence < MIN_CONFIDENCE_SCORE) {
        console.log(`    [Pyth] Confidence too low`); return false; }
      console.log(`    [Pyth] ✓ from:$${from.price.toFixed(4)} to:$${to.price.toFixed(4)}`);
      return true;
    } catch { return process.env.ANCHOR_PROVIDER_URL?.includes("devnet") ?? false; }
  },
  async readFeed(connection: Connection, feedAddress: PublicKey): Promise<PythPriceData | null> {
    const info = await connection.getAccountInfo(feedAddress, "confirmed");
    if (!info || info.data.length < 240) return null;
    const data = info.data;
    if (data.readUInt32LE(0) !== PYTH_MAGIC) return null;
    const expo = data.readInt32LE(20);
    const rawPrice = data.readBigInt64LE(208);
    const rawConf = data.readBigUInt64LE(216);
    const status = data.readUInt32LE(224);
    const publishTs = data.readBigInt64LE(232);
    const priceFloat = Number(rawPrice) * Math.pow(10, expo);
    const confFloat = Number(rawConf) * Math.pow(10, expo);
    const confScore = Math.round(Math.max(0, Math.min(100, (1 - confFloat / Math.abs(priceFloat)) * 100)));
    const ageSecs = Math.floor(Date.now() / 1000) - Number(publishTs);
    return { price: priceFloat, confidence: confScore, publishTs: Number(publishTs),
      isTrading: status === PRICE_STATUS_TRADING, isStale: ageSecs > MAX_STALENESS_SECS };
  },
};
