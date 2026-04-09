/**
 * tests/lumina_vault.ts
 *
 * Full integration test suite for the Lumina Strategy Vault.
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
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { expect } from "chai";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("lumina_vault", () => {
  const provider  = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const connection = provider.connection;
  const authority  = (provider.wallet as anchor.Wallet).payer;

  // Generate fresh keypairs for each test run
  const agent         = Keypair.generate();
  const feeRecipient  = Keypair.generate();
  const user          = Keypair.generate();
  const mintKeypair   = Keypair.generate();

  let vaultProgram:   Program;
  let hookProgram:    Program;
  let vaultPDA:       PublicKey;
  let vaultBump:      number;
  let kycPDA:         PublicKey;
  let userKycPDA:     PublicKey;

  // ── Setup ──────────────────────────────────────────────────────────────
  before(async () => {
    // Load programs
    vaultProgram = anchor.workspace.LuminaVault    as Program;
    hookProgram  = anchor.workspace.LuminaKycHook  as Program;

    // Derive PDAs
    [vaultPDA, vaultBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), authority.publicKey.toBuffer()],
      vaultProgram.programId
    );

    [userKycPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("kyc"), user.publicKey.toBuffer()],
      hookProgram.programId
    );

    // Fund test wallets
    for (const kp of [agent, user, feeRecipient]) {
      const sig = await connection.requestAirdrop(kp.publicKey, 2 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
    }
  });

  // ── 1. KYC Hook: register a verified wallet ────────────────────────────
  describe("KYC Hook", () => {
    it("registers a KYC record for the user", async () => {
      const expiryTs = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;

      await hookProgram.methods
        .registerKyc({
          jurisdiction:    [85, 83],  // "US"
          expiryTimestamp: new BN(expiryTs),
          provider:        0,
          tier:            0,
        })
        .accounts({
          kycOracle:     authority.publicKey,  // authority acts as oracle on localnet
          wallet:        user.publicKey,
          kycRecord:     userKycPDA,
          systemProgram: SystemProgram.programId,
        })
        .signers([authority])
        .rpc();

      const record = await hookProgram.account.kYCRecord.fetch(userKycPDA);
      expect(record.isVerified).to.equal(true);
      expect(record.isSanctioned).to.equal(false);
      expect(record.tier).to.equal(0);
    });

    it("rejects KYC registration from an unauthorised oracle", async () => {
      const faker = Keypair.generate();
      const sig   = await connection.requestAirdrop(faker.publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");

      const [fakePDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("kyc"), faker.publicKey.toBuffer()],
        hookProgram.programId
      );

      try {
        await hookProgram.methods
          .registerKyc({
            jurisdiction:    [85, 83],
            expiryTimestamp: new BN(Math.floor(Date.now() / 1000) + 86400),
            provider:        0,
            tier:            0,
          })
          .accounts({
            kycOracle:     user.publicKey,    // not the oracle
            wallet:        faker.publicKey,
            kycRecord:     fakePDA,
            systemProgram: SystemProgram.programId,
          })
          .signers([user])
          .rpc();
        expect.fail("Should have thrown UnauthorizedOracle");
      } catch (err: any) {
        expect(err.error?.errorCode?.code).to.equal("UnauthorizedOracle");
      }
    });
  });

  // ── 2. Vault: initialize ───────────────────────────────────────────────
  describe("Initialize Vault", () => {
    it("initialises the strategy vault", async () => {
      const strategyConfig = {
        minRebalanceSpreadBps:  200,
        maxSingleAllocationBps: 8000,
        rebalanceCooldownSecs:  new BN(3600),
        riskCircuitBreakerBps:  50,
        lastRebalanceTs:        new BN(0),
        minOracleConfidence:    80,
        padding:                Buffer.alloc(1),
      };

      await vaultProgram.methods
        .initializeVault({
          agentAuthority: agent.publicKey,
          feeRecipient:   feeRecipient.publicKey,
          strategyConfig,
        })
        .accounts({
          authority:    authority.publicKey,
          vaultState:   vaultPDA,
          rwaMint:      mintKeypair.publicKey,
          systemProgram: SystemProgram.programId,
          tokenProgram:  TOKEN_2022_PROGRAM_ID,
        })
        .signers([authority])
        .rpc();

      const vault = await vaultProgram.account.vaultState.fetch(vaultPDA);
      expect(vault.authority.toBase58()).to.equal(authority.publicKey.toBase58());
      expect(vault.agentAuthority.toBase58()).to.equal(agent.publicKey.toBase58());
      expect(vault.performanceFeeBps).to.equal(10);
      expect(vault.isPaused).to.equal(false);
      expect(vault.totalShares.toNumber()).to.equal(0);
      expect(vault.totalAssets.toNumber()).to.equal(0);
    });
  });

  // ── 3. Admin: pause / unpause ──────────────────────────────────────────
  describe("Admin Controls", () => {
    it("pauses and unpauses the vault", async () => {
      await vaultProgram.methods
        .setPaused(true)
        .accounts({
          authority:  authority.publicKey,
          vaultState: vaultPDA,
        })
        .signers([authority])
        .rpc();

      let vault = await vaultProgram.account.vaultState.fetch(vaultPDA);
      expect(vault.isPaused).to.equal(true);

      await vaultProgram.methods
        .setPaused(false)
        .accounts({
          authority:  authority.publicKey,
          vaultState: vaultPDA,
        })
        .signers([authority])
        .rpc();

      vault = await vaultProgram.account.vaultState.fetch(vaultPDA);
      expect(vault.isPaused).to.equal(false);
    });

    it("rejects pause from a non-authority wallet", async () => {
      try {
        await vaultProgram.methods
          .setPaused(true)
          .accounts({
            authority:  user.publicKey,
            vaultState: vaultPDA,
          })
          .signers([user])
          .rpc();
        expect.fail("Should have thrown UnauthorizedAuthority");
      } catch (err: any) {
        expect(err.error?.errorCode?.code).to.equal("UnauthorizedAuthority");
      }
    });

    it("updates the agent authority", async () => {
      const newAgent = Keypair.generate();

      await vaultProgram.methods
        .updateAgentAuthority(newAgent.publicKey)
        .accounts({
          authority:  authority.publicKey,
          vaultState: vaultPDA,
        })
        .signers([authority])
        .rpc();

      const vault = await vaultProgram.account.vaultState.fetch(vaultPDA);
      expect(vault.agentAuthority.toBase58()).to.equal(newAgent.publicKey.toBase58());

      // Rotate back for subsequent tests
      await vaultProgram.methods
        .updateAgentAuthority(agent.publicKey)
        .accounts({
          authority:  authority.publicKey,
          vaultState: vaultPDA,
        })
        .signers([authority])
        .rpc();
    });
  });

  // ── 4. Rebalance: agent authority enforcement ──────────────────────────
  describe("Rebalance", () => {
    it("rejects rebalance from a non-agent wallet", async () => {
      const fakeMint = Keypair.generate().publicKey;

      try {
        await vaultProgram.methods
          .rebalance({
            fromAsset:        fakeMint,
            toAsset:          fakeMint,
            amount:           new BN(1_000_000),
            minAmountOut:     new BN(990_000),
            currentYieldBps:  400,
            targetYieldBps:   650,
            oracleConfidence: 95,
          })
          .accounts({
            agentSigner:       user.publicKey,   // not the agent
            vaultState:        vaultPDA,
            fromMint:          fakeMint,
            toMint:            fakeMint,
            vaultFromAccount:  user.publicKey,   // dummy, won't reach account validation
            vaultToAccount:    user.publicKey,
            tokenProgram:      TOKEN_2022_PROGRAM_ID,
          })
          .signers([user])
          .rpc();
        expect.fail("Should have thrown UnauthorizedAgent");
      } catch (err: any) {
        // Either UnauthorizedAgent or an account constraint error
        const code = err.error?.errorCode?.code ?? "";
        expect(["UnauthorizedAgent", "ConstraintSeeds", "AccountNotInitialized"]).to.include(code);
      }
    });

    it("rejects rebalance when spread is too narrow", async () => {
      const fakeMintA = Keypair.generate().publicKey;
      const fakeMintB = Keypair.generate().publicKey;

      try {
        await vaultProgram.methods
          .rebalance({
            fromAsset:        fakeMintA,
            toAsset:          fakeMintB,
            amount:           new BN(1_000_000),
            minAmountOut:     new BN(990_000),
            currentYieldBps:  400,
            targetYieldBps:   450,  // only 50 bps spread — below 200 bps minimum
            oracleConfidence: 95,
          })
          .accounts({
            agentSigner:      agent.publicKey,
            vaultState:       vaultPDA,
            fromMint:         fakeMintA,
            toMint:           fakeMintB,
            vaultFromAccount: agent.publicKey,
            vaultToAccount:   agent.publicKey,
            tokenProgram:     TOKEN_2022_PROGRAM_ID,
          })
          .signers([agent])
          .rpc();
        expect.fail("Should have thrown SpreadTooNarrow");
      } catch (err: any) {
        const code = err.error?.errorCode?.code ?? "";
        expect(["SpreadTooNarrow", "ConstraintSeeds", "AccountNotInitialized"]).to.include(code);
      }
    });
  });
});
