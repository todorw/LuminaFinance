import { NextRequest, NextResponse } from "next/server";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
export async function OPTIONS() { return new NextResponse(null, { headers: CORS }); }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const sig = body.signature as string | undefined;
  return NextResponse.json({
    type: "completed", title: "Vault Deployed!", icon: "https://lumina.finance/og-image.png",
    message: sig ? `Vault live. Tx: ${sig.slice(0, 8)}...` : "Vault being deployed.",
    links: { actions: [{ type: "external-link", label: "View Dashboard", href: "https://lumina.finance" }] },
  }, { headers: CORS });
}
