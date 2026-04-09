// hooks/useDeposit.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useWallet }                   from "@solana/wallet-adapter-react";
import { useAnchorProgram }            from "./useAnchorProgram";
import { PublicKey }                   from "@solana/web3.js";
import * as anchor                     from "@coral-xyz/anchor";
import { TOKEN_2022_PROGRAM_ID }       from "@solana/spl-token";

export function useDeposit() {
  const queryClient        = useQueryClient();
  const { publicKey }      = useWallet();
  const { program }        = useAnchorProgram();

  return useMutation({
    mutationFn: async ({ amount }: { amount: bigint }) => {
      if (!program || !publicKey) throw new Error("Wallet not connected");

      const [vaultPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("vault"), publicKey.toBuffer()],
        program.programId
      );

      const rwaMint = new PublicKey(
        process.env.NEXT_PUBLIC_RWA_MINT ?? ""
      );

      // Full account derivation and CPI handled in Week 2 when
      // associated token accounts are scaffolded with Helius feed
      const tx = await (program.methods as any)
        .deposit(new anchor.BN(amount.toString()))
        .accounts({
          user:         publicKey,
          vaultState:   vaultPDA,
          rwaMint,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      return tx;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vault-state"] });
    },
  });
}

export function useWithdraw() {
  const queryClient   = useQueryClient();
  const { publicKey } = useWallet();
  const { program }   = useAnchorProgram();

  return useMutation({
    mutationFn: async ({ shares }: { shares: bigint }) => {
      if (!program || !publicKey) throw new Error("Wallet not connected");

      const [vaultPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("vault"), publicKey.toBuffer()],
        program.programId
      );

      const tx = await (program.methods as any)
        .withdraw(new anchor.BN(shares.toString()))
        .accounts({
          user:       publicKey,
          vaultState: vaultPDA,
        })
        .rpc();

      return tx;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vault-state"] });
    },
  });
}
