import { NextRequest, NextResponse } from "next/server";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,Accept-Encoding",
  "X-Action-Version": "1",
  "X-Blockchain-Ids": "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
};
export async function OPTIONS() { return new NextResponse(null, { headers: CORS }); }
export async function GET(req: NextRequest) {
  const strategy = new URL(req.url).searchParams.get("strategy") ?? "yield-max";
  const descs: Record<string, string> = {
    "yield-max": "Rebalances aggressively across BUIDL, ONDO, WTSYX, JPMF when spread ≥ 2%",
    "conservative": "Only rebalances when spread exceeds 3%. Prioritises stability.",
    "tbill-only": "BUIDL, ONDO and WisdomTree only — zero credit exposure",
  };
  return NextResponse.json({
    type: "action", icon: "https://lumina.finance/og-image.png",
    title: "Deploy a Lumina RWA Vault",
    description: descs[strategy] ?? descs["yield-max"],
    label: "Deploy Vault",
    links: { actions: [
      { type: "transaction", label: "Yield-Max Vault",     href: "/api/action?strategy=yield-max" },
      { type: "transaction", label: "Conservative Vault",  href: "/api/action?strategy=conservative" },
      { type: "transaction", label: "T-Bill Only Vault",   href: "/api/action?strategy=tbill-only" },
      { type: "transaction", label: "Custom Deposit",      href: "/api/action?strategy=yield-max&amount={amount}",
        parameters: [{ name: "amount", label: "Initial deposit (USDC)", required: false, type: "number", min: 1, max: 1000000 }] },
    ]},
  }, { headers: CORS });
}
export async function POST(req: NextRequest) {
  try {
    const strategy = new URL(req.url).searchParams.get("strategy") ?? "yield-max";
    const { account: userPubkey } = await req.json();
    if (!userPubkey) return NextResponse.json({ error: "Missing account" }, { status: 400, headers: CORS });
    const { Connection, PublicKey, Transaction, TransactionInstruction } = await import("@solana/web3.js");
    const connection = new Connection(process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
    const userKey = new PublicKey(userPubkey);
    const tx = new Transaction();
    const { blockhash } = await connection.getLatestBlockhash();
    tx.recentBlockhash = blockhash; tx.feePayer = userKey;
    tx.add(new TransactionInstruction({
      keys: [], programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
      data: Buffer.from(`Lumina vault — strategy:${strategy}`),
    }));
    const serialised = tx.serialize({ requireAllSignatures: false }).toString("base64");
    return NextResponse.json({
      transaction: serialised,
      message: `Deploy Lumina ${strategy} vault — autonomous RWA yield optimizer`,
      links: { next: { type: "post", href: "/api/action/complete" } },
    }, { headers: CORS });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500, headers: CORS });
  }
}
