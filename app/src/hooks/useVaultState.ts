import { useQuery }       from "@tanstack/react-query";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useAnchorProgram }         from "./useAnchorProgram";
import { PublicKey }                from "@solana/web3.js";

export interface VaultData {
  totalAssets:  bigint;
  totalShares:  bigint;
  userShares:   bigint;
  isPaused:     boolean;
  feeBps:       number;
  agentAuthority: string;
}

export function useVaultState() {
  const { publicKey }    = useWallet();
  const { program }      = useAnchorProgram();

  return useQuery<VaultData | null>({
    queryKey: ["vault-state", publicKey?.toBase58()],
    enabled:  !!program && !!publicKey,
    queryFn:  async () => {
      if (!program || !publicKey) return null;

      // Derive vault PDA
      const [vaultPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("vault"), publicKey.toBuffer()],
        program.programId
      );

      try {
        const vault = await (program.account as any).vaultState.fetch(vaultPDA);
        return {
          totalAssets:    BigInt(vault.totalAssets.toString()),
          totalShares:    BigInt(vault.totalShares.toString()),
          userShares:     BigInt(0), // TODO: fetch from LP token account in Week 2
          isPaused:       vault.isPaused,
          feeBps:         vault.performanceFeeBps,
          agentAuthority: vault.agentAuthority.toBase58(),
        };
      } catch {
        // Vault not yet initialized for this wallet
        return null;
      }
    },
  });
}
