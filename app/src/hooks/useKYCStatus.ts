import { useQuery }       from "@tanstack/react-query";
import { useAnchorProgram } from "./useAnchorProgram";
import { PublicKey }        from "@solana/web3.js";

export interface KYCData {
  isVerified:   boolean;
  isSanctioned: boolean;
  expiry:       number;
  provider:     number;
  tier:         number;
}

const KYC_HOOK_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_KYC_HOOK_PROGRAM_ID ?? "LMNAHOOKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
);

export function useKYCStatus(walletAddress?: string) {
  const { program } = useAnchorProgram();

  return useQuery<KYCData | null>({
    queryKey: ["kyc-status", walletAddress],
    enabled:  !!walletAddress,
    queryFn:  async () => {
      if (!walletAddress) return null;

      const wallet = new PublicKey(walletAddress);
      const [kycPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("kyc"), wallet.toBuffer()],
        KYC_HOOK_PROGRAM_ID
      );

      if (!program) return null;

      try {
        // Access KYC hook program accounts via the connection directly
        const accountInfo = await program.provider.connection.getAccountInfo(kycPDA);
        if (!accountInfo) return null;

        // Decode using the hook program IDL (loaded separately in Week 2)
        // For now return a placeholder indicating unverified
        return {
          isVerified:   false,
          isSanctioned: false,
          expiry:       0,
          provider:     0,
          tier:         0,
        };
      } catch {
        return null;
      }
    },
  });
}
