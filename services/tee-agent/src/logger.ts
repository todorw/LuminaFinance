import fs from "fs"; import path from "path";
const LOG_PATH = path.join(__dirname, "../../../.rebalance-log.json");
export interface RebalanceRecord {
  timestamp: number; fromAsset: string; toAsset: string;
  spreadBps: number; signature: string; success: boolean; error?: string;
}
class RebalanceLogger {
  private records: RebalanceRecord[] = [];
  constructor() {
    try { if (fs.existsSync(LOG_PATH)) this.records = JSON.parse(fs.readFileSync(LOG_PATH, "utf-8")); } catch {}
  }
  log(result: { success: boolean; signature?: string; error?: string }, meta?: Partial<RebalanceRecord>): void {
    const record: RebalanceRecord = { timestamp: Date.now(), fromAsset: meta?.fromAsset ?? "unknown",
      toAsset: meta?.toAsset ?? "unknown", spreadBps: meta?.spreadBps ?? 0,
      signature: result.signature ?? "", success: result.success, error: result.error };
    this.records.unshift(record);
    if (this.records.length > 100) this.records = this.records.slice(0, 100);
    try { fs.writeFileSync(LOG_PATH, JSON.stringify(this.records, null, 2)); } catch {}
  }
  getAll(): RebalanceRecord[] { return this.records; }
  getRecent(n = 10): RebalanceRecord[] { return this.records.slice(0, n); }
}
export const rebalanceLogger = new RebalanceLogger();
