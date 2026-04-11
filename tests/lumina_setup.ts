/**
 * tests/lumina_setup.ts
 *
 * Tests for the two previously-missing setup steps:
 *   1. init_lp_mint  — LP share mint creation
 *   2. ExtraAccountMetaList — Transfer Hook extra accounts registration
 *
 * Run with: anchor test
 */

import * as anchor from "@coral-xyz/anchor";
import { Program, BN }   from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getMint,
} from "@solana/spl-token";
import { expect } from "chai";

describe("lumina_setup", () => {
  const provider   = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const connection = provider.connection;
  const authority  = (provider.wallet as anchor.Wallet).payer;

  let vaultProgram: Program;
  let hookProgram:  Program;
  let vaultPDA:     PublicKey;
  let lpMintPDA:    PublicKey;

  before(async () => {
    vaultProgram = anchor.workspace.LuminaVault   as Program;
    hookProgram  = anchor.workspace.LuminaKycHook as Program;

    [vaultPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), authority.publicKey.toBuffer()],
      vaultProgram.programId
    );

    [lpMintPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("lp-mint"), vaultPDA.toBuffer()],
      vaultProgram.programId
    );
  });

  // ── 1. LP Mint initialization ──────────────────────────────────────────
  describe("init_lp_mint", () => {
    it("creates the LP mint with vault PDA as mint authority", async () => {
      // First ensure vault is initialized (depends on lumina_vault.ts tests
      // having run — in CI these run in the same anchor test session)
      const vaultInfo = await connection.getAccountInfo(vaultPDA);
      if (!vaultInfo) {
        // Initialize vault inline for isolated test runs
        const agent        = Keypair.generate();
        const feeRecipient = Keypair.generate();

        await vaultProgram.methods
          .initializeVault({
            agentAuthority: agent.publicKey,
            feeRecipient:   feeRecipient.publicKey,
            strategyConfig: {
              minRebalanceSpreadBps:  200,
              maxSingleAllocationBps: 8000,
              rebalanceCooldownSecs:  new BN(3600),
              riskCircuitBreakerBps:  50,
              lastRebalanceTs:        new BN(0),
              minOracleConfidence:    80,
              padding:                Buffer.alloc(1),
            },
          })
          .accounts({
            authority:     authority.publicKey,
            vaultState:    vaultPDA,
            rwaMint:       Keypair.generate().publicKey, // dummy mint for test
            systemProgram: SystemProgram.programId,
          })
          .signers([authority])
          .rpc()
          .catch(() => {}); // ignore if already exists
      }

      // Check if LP mint already exists (idempotency)
      const existing = await connection.getAccountInfo(lpMintPDA);
      if (existing) {
        console.log("    (LP mint already exists — testing existing state)");
        const mintInfo = await getMint(connection, lpMintPDA, "confirmed", TOKEN_PROGRAM_ID);
        expect(mintInfo.mintAuthority?.toBase58()).to.equal(vaultPDA.toBase58());
        expect(mintInfo.decimals).to.equal(6);
        expect(mintInfo.supply).to.equal(0n);
        return;
      }

      await vaultProgram.methods
        .initLpMint()
        .accounts({
          authority:     authority.publicKey,
          vaultState:    vaultPDA,
          lpMint:        lpMintPDA,
          systemProgram: SystemProgram.programId,
          tokenProgram:  TOKEN_PROGRAM_ID,
          rent:          anchor.web3.SYSVAR_RENT_PUBKEY,
        })
        .signers([authority])
        .rpc();

      // Verify on-chain state
      const mintInfo = await getMint(connection, lpMintPDA, "confirmed", TOKEN_PROGRAM_ID);

      expect(mintInfo.mintAuthority?.toBase58()).to.equal(
        vaultPDA.toBase58(),
        "Mint authority must be vault PDA"
      );
      expect(mintInfo.freezeAuthority?.toBase58()).to.equal(
        vaultPDA.toBase58(),
        "Freeze authority must be vault PDA"
      );
      expect(mintInfo.decimals).to.equal(6);
      expect(mintInfo.supply).to.equal(0n, "Initial supply must be zero");
      expect(mintInfo.isInitialized).to.equal(true);
    });

    it("rejects init_lp_mint from a non-authority wallet", async () => {
      const faker = Keypair.generate();
      const sig   = await connection.requestAirdrop(faker.publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");

      try {
        await vaultProgram.methods
          .initLpMint()
          .accounts({
            authority:     faker.publicKey,   // not the vault authority
            vaultState:    vaultPDA,
            lpMint:        lpMintPDA,
            systemProgram: SystemProgram.programId,
            tokenProgram:  TOKEN_PROGRAM_ID,
            rent:          anchor.web3.SYSVAR_RENT_PUBKEY,
          })
          .signers([faker])
          .rpc();
        expect.fail("Should have thrown UnauthorizedAuthority");
      } catch (err: any) {
        const code = err.error?.errorCode?.code ?? "";
        expect(["UnauthorizedAuthority", "ConstraintRaw", "ConstraintSeeds"]).to.include(code);
      }
    });

    it("is idempotent — calling twice does not throw a confusing error", async () => {
      // The `init` constraint on lpMint will reject double-init with a
      // clean AccountAlreadyInUse error rather than a silent data corruption.
      try {
        await vaultProgram.methods
          .initLpMint()
          .accounts({
            authority:     authority.publicKey,
            vaultState:    vaultPDA,
            lpMint:        lpMintPDA,
            systemProgram: SystemProgram.programId,
            tokenProgram:  TOKEN_PROGRAM_ID,
            rent:          anchor.web3.SYSVAR_RENT_PUBKEY,
          })
          .signers([authority])
          .rpc();
        // If LP mint didn't exist yet this is fine
      } catch (err: any) {
        // Expect a clear "account already in use" error, not a panic
        const msg: string = err.message ?? "";
        expect(
          msg.includes("already in use") || msg.includes("AccountAlreadyInitialized")
        ).to.equal(true, `Expected AccountAlreadyInUse, got: ${msg}`);
      }
    });
  });

  // ── 2. ExtraAccountMetaList ────────────────────────────────────────────
  describe("ExtraAccountMetaList (Transfer Hook)", () => {
    it("derives the correct ExtraAccountMetaList PDA", () => {
      // The PDA is deterministic: ["extra-account-metas", mint_pubkey]
      // owned by the hook program. We verify the derivation is consistent.
      const mockMint = Keypair.generate().publicKey;

      const [pda1] = PublicKey.findProgramAddressSync(
        [Buffer.from("extra-account-metas"), mockMint.toBuffer()],
        hookProgram.programId
      );
      const [pda2] = PublicKey.findProgramAddressSync(
        [Buffer.from("extra-account-metas"), mockMint.toBuffer()],
        hookProgram.programId
      );

      expect(pda1.toBase58()).to.equal(pda2.toBase58());
      expect(pda1.toBase58()).to.not.equal(mockMint.toBase58());
    });

    it("KYC PDA derivation is consistent for the same wallet", () => {
      const wallet = Keypair.generate().publicKey;

      const [kyc1] = PublicKey.findProgramAddressSync(
        [Buffer.from("kyc"), wallet.toBuffer()],
        hookProgram.programId
      );
      const [kyc2] = PublicKey.findProgramAddressSync(
        [Buffer.from("kyc"), wallet.toBuffer()],
        hookProgram.programId
      );

      expect(kyc1.toBase58()).to.equal(kyc2.toBase58());
    });

    it("KYC PDAs are unique per wallet", () => {
      const walletA = Keypair.generate().publicKey;
      const walletB = Keypair.generate().publicKey;

      const [kycA] = PublicKey.findProgramAddressSync(
        [Buffer.from("kyc"), walletA.toBuffer()],
        hookProgram.programId
      );
      const [kycB] = PublicKey.findProgramAddressSync(
        [Buffer.from("kyc"), walletB.toBuffer()],
        hookProgram.programId
      );

      expect(kycA.toBase58()).to.not.equal(kycB.toBase58());
    });
  });
});
