import { useMemo }          from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import * as anchor            from "@coral-xyz/anchor";
import { PublicKey }          from "@solana/web3.js";

// IDLs are generated after `anchor build` — import dynamically to avoid
// build errors before first compile
let vaultIdl: anchor.Idl | null = null;
try {
  vaultIdl = require("../../target/idl/lumina_vault.json");
} catch {
  // IDL not yet built — scripts/initialize-vault.ts will generate it
}

const VAULT_PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_VAULT_PROGRAM_ID ?? "LMNAVLTxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
);

export function useAnchorProgram() {
  const { connection } = useConnection();
  const wallet         = useWallet();

  const program = useMemo(() => {
    if (!vaultIdl || !wallet.publicKey) return null;

    const provider = new anchor.AnchorProvider(
      connection,
      wallet as unknown as anchor.Wallet,
      { commitment: "confirmed" }
    );

    return new anchor.Program(vaultIdl, provider);
  }, [connection, wallet.publicKey, wallet.signTransaction]);

  return { program, programId: VAULT_PROGRAM_ID };
}
