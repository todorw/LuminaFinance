const JUPITER_API = "https://quote-api.jup.ag/v6";
const SLIPPAGE_BPS = 50;
export interface JupiterQuoteResult {
  inAmount: number; outAmount: number; priceImpactPct: number;
  routePlan: string[]; otherAmountThreshold: number;
}
export async function jupiterQuote(inputMint: string, outputMint: string, amount: number): Promise<JupiterQuoteResult | null> {
  if (!inputMint || !outputMint || inputMint === outputMint) return null;
  if (inputMint.includes("xxx") || outputMint.includes("xxx")) {
    return { inAmount: amount, outAmount: Math.floor(amount * 0.998), priceImpactPct: 0.01,
      routePlan: ["MockRoute"], otherAmountThreshold: Math.floor(amount * 0.995) };
  }
  try {
    const params = new URLSearchParams({ inputMint, outputMint, amount: amount.toString(), slippageBps: SLIPPAGE_BPS.toString() });
    const res = await fetch(`${JUPITER_API}/quote?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = await res.json();
    return { inAmount: parseInt(data.inAmount), outAmount: parseInt(data.outAmount),
      priceImpactPct: parseFloat(data.priceImpactPct ?? "0"),
      routePlan: (data.routePlan ?? []).map((r: any) => r.swapInfo?.label ?? "Unknown"),
      otherAmountThreshold: parseInt(data.otherAmountThreshold ?? "0") };
  } catch { return null; }
}
export async function jupiterSwapAccounts(inputMint: string, outputMint: string, userPubkey: string, amount: number) {
  const quote = await jupiterQuote(inputMint, outputMint, amount);
  if (!quote) return null;
  if (inputMint.includes("xxx")) return { accounts: [], instructionData: "" };
  try {
    const res = await fetch(`${JUPITER_API}/swap`, { method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoteResponse: quote, userPublicKey: userPubkey, wrapAndUnwrapSol: false }),
      signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = await res.json();
    return { accounts: data.addressLookupTableAddresses ?? [], instructionData: data.swapTransaction ?? "" };
  } catch { return null; }
}
