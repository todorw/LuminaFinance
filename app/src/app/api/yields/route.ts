import { NextResponse } from "next/server";
const LISTENER = process.env.LISTENER_URL ?? "http://localhost:3001";
const FALLBACK = {
  BUIDL: { yieldBps: 482, price: 1.00, tvl: 500000000, lastUpdateTs: 0, txSignature: null, confidence: 0 },
  ONDO:  { yieldBps: 510, price: 1.00, tvl: 200000000, lastUpdateTs: 0, txSignature: null, confidence: 0 },
  WTSYX: { yieldBps: 474, price: 1.00, tvl: 75000000,  lastUpdateTs: 0, txSignature: null, confidence: 0 },
  JPMF:  { yieldBps: 538, price: 1.00, tvl: 150000000, lastUpdateTs: 0, txSignature: null, confidence: 0 },
};
export async function GET() {
  try {
    const res = await fetch(`${LISTENER}/yields`, { next: { revalidate: 15 } });
    if (!res.ok) throw new Error();
    return NextResponse.json(await res.json());
  } catch { return NextResponse.json(FALLBACK); }
}
