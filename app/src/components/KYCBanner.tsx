"use client";

import { useWallet }  from "@solana/wallet-adapter-react";
import { useKYCStatus } from "@/hooks/useKYCStatus";

export function KYCBanner() {
  const { publicKey }             = useWallet();
  const { data: kyc, isLoading }  = useKYCStatus(publicKey?.toBase58());

  if (isLoading || !publicKey) return null;

  if (kyc?.isVerified) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-green-500/20 bg-green-500/5 px-4 py-3 text-sm">
        <svg className="h-4 w-4 text-green-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <span className="text-green-300">
          KYC verified · {kyc.provider === 0 ? "Quadrata" : "Civic"} passport active until{" "}
          {new Date(kyc.expiry * 1000).toLocaleDateString()}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm">
      <div className="flex items-center gap-3">
        <svg className="h-4 w-4 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <span className="text-amber-300">
          KYC verification required to deposit RWA tokens
        </span>
      </div>
      <a
        href="https://quadrata.com"
        target="_blank"
        rel="noopener noreferrer"
        className="flex-shrink-0 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/30"
      >
        Verify with Quadrata →
      </a>
    </div>
  );
}
