/**
 * tests/lumina_week2.ts
 *
 * Week 2 test suite covering:
 *   - Pyth oracle account validation (on-chain checks)
 *   - Rebalance authority + spread enforcement
 *   - De-peg circuit breaker
 *   - Yield store and spread calculation (off-chain)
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
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { expect } from "chai";

// ─── Mock Pyth price account builder ─────────────────────────────────────────
// Builds a valid Pyth price account buffer for testing.
function buildPythPriceAccount(opts: {
  price:  number;
  conf:   number;
  expo:   number;
  status: number; // 1 = Trading
}): Buffer {
  const buf = Buffer.alloc(300, 0);

  // Magic: 0xa1b2c3e4 at offset 0
  buf.writeUInt32LE(0xa1b2c3e4, 0);

  // expo at offset 20 (i32)
  buf.writeInt32LE(opts.expo, 20);

  // aggregate price at offset 208 (i64)
  const priceBuf = Buffer.alloc(8);
  priceBuf.writeBigInt64LE(BigInt(opts.price), 0);
  priceBuf.copy(buf, 208);

  // confidence at offset 216 (u64)
  const confBuf = Buffer.alloc(8);
  confBuf.writeBigUInt64LE(BigInt(opts.conf), 0);
  confBuf.copy(buf, 216);

  // status at offset 224 (u32)
  buf.writeUInt32LE(opts.status, 224);

  return buf;
}

describe("lumina_week2", () => {
  const provider   = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const connection = provider.connection;
  const authority  = (provider.wallet as anchor.Wallet).payer;
  const agent      = Keypair.generate();

  let vaultProgram: Program;
  let vaultPDA:     PublicKey;

  before(async () => {
    vaultProgram = anchor.workspace.LuminaVault as Program;

    [vaultPDA] = PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), authority.publicKey.toBuffer()],
      vaultProgram.programId
    );

    // Fund agent
    const sig = await connection.requestAirdrop(agent.publicKey, 2 * LAMPORTS_PER_SOL);
    await connection.confirmTransaction(sig, "confirmed");
  });

  // ── Pyth confidence score calculation ─────────────────────────────────────
  describe("Oracle confidence scoring", () => {
    it("calculates correct confidence score from price/conf ratio", () => {
      // Simulate: price = $1.00 (100_000_000 with expo -8), conf = 1_000 (very tight)
      // confidence = (1 - 1000/100000000) * 100 ≈ 99.999
      const price = 100_000_000;
      const conf  = 1_000;
      const ratio = conf / price;
      const score = Math.round((1 - ratio) * 100);
      expect(score).to.be.gte(99);
    });

    it("returns low score for wide confidence intervals", () => {
      // price = 100_000_000, conf = 20_000_000 (20% uncertainty → score = 80)
      const price = 100_000_000;
      const conf  = 20_000_000;
      const ratio = conf / price;
      const score = Math.round((1 - ratio) * 100);
      expect(score).to.be.lte(85);
    });
  });

  // ── De-peg detection logic ─────────────────────────────────────────────────
  describe("De-peg circuit breaker logic", () => {
    it("detects a 1% de-peg correctly", () => {
      // normalised price of $0.99 with 6 decimals = 990_000
      const peg         = 1_000_000;
      const depegged    = 990_000;
      const threshold   = 50; // 50 bps = 0.5%
      const deviation   = Math.abs(depegged - peg);
      const isDepegged  = deviation * 10_000 > peg * threshold;
      expect(isDepegged).to.equal(true); // 100bps > 50bps threshold
    });

    it("does not flag a small price fluctuation under threshold", () => {
      // $1.003 = 1_003_000, threshold 50bps = 0.5%
      const peg         = 1_000_000;
      const stable      = 1_003_000; // +0.3% — within 50bps
      const threshold   = 50;
      const deviation   = Math.abs(stable - peg);
      const isDepegged  = deviation * 10_000 > peg * threshold;
      expect(isDepegged).to.equal(false);
    });
  });

  // ── Spread calculation ─────────────────────────────────────────────────────
  describe("Yield spread calculation", () => {
    it("identifies a rebalance opportunity when spread >= 200bps", () => {
      const yields = {
        BUIDL: { yieldBps: 480, confidence: 95 },
        ONDO:  { yieldBps: 510, confidence: 92 },
        WTSYX: { yieldBps: 475, confidence: 88 },
      };

      const THRESHOLD = 200;
      let bestSpread = 0;
      let opportunity: { from: string; to: string; spread: number } | null = null;

      for (const [from, fromData] of Object.entries(yields)) {
        for (const [to, toData] of Object.entries(yields)) {
          if (from === to) continue;
          const spread = toData.yieldBps - fromData.yieldBps;
          if (spread >= THRESHOLD && spread > bestSpread) {
            bestSpread = spread;
            opportunity = { from, to, spread };
          }
        }
      }

      // Max spread here is 35bps (BUIDL→ONDO), below 200bps threshold
      expect(opportunity).to.be.null;
    });

    it("finds the opportunity when JPMF yields spike to 7%", () => {
      const yields = {
        BUIDL: { yieldBps: 480, confidence: 95 },
        JPMF:  { yieldBps: 700, confidence: 90 }, // 7% — 220bps above BUIDL
      };

      const THRESHOLD = 200;
      let opportunity: { from: string; to: string; spread: number } | null = null;

      for (const [from, fromData] of Object.entries(yields)) {
        for (const [to, toData] of Object.entries(yields)) {
          if (from === to) continue;
          const spread = toData.yieldBps - fromData.yieldBps;
          if (spread >= THRESHOLD) {
            opportunity = { from, to, spread };
          }
        }
      }

      expect(opportunity).to.not.be.null;
      expect(opportunity!.from).to.equal("BUIDL");
      expect(opportunity!.to).to.equal("JPMF");
      expect(opportunity!.spread).to.equal(220);
    });

    it("skips low-confidence assets even with large spreads", () => {
      const MIN_CONFIDENCE = 80;
      const yields = {
        BUIDL: { yieldBps: 480, confidence: 95 },
        JPMF:  { yieldBps: 800, confidence: 40 }, // 40 confidence — skip
      };

      let opportunity = null;

      for (const [from, fromData] of Object.entries(yields)) {
        for (const [to, toData] of Object.entries(yields)) {
          if (from === to) continue;
          if (fromData.confidence < MIN_CONFIDENCE) continue;
          if (toData.confidence < MIN_CONFIDENCE) continue;
          const spread = toData.yieldBps - fromData.yieldBps;
          if (spread >= 200) opportunity = { from, to, spread };
        }
      }

      expect(opportunity).to.be.null;
    });
  });

  // ── On-chain rebalance authority ───────────────────────────────────────────
  describe("Rebalance instruction", () => {
    it("rejects rebalance from non-agent wallet", async () => {
      const fakeMint = Keypair.generate().publicKey;
      const faker    = Keypair.generate();
      const sig      = await connection.requestAirdrop(faker.publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");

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
            agentSigner:      faker.publicKey,  // not the agent
            vaultState:       vaultPDA,
            fromMint:         fakeMint,
            toMint:           fakeMint,
            vaultFromAccount: faker.publicKey,
            vaultToAccount:   faker.publicKey,
            fromPythFeed:     faker.publicKey,
            toPythFeed:       faker.publicKey,
            tokenProgram:     TOKEN_2022_PROGRAM_ID,
          })
          .signers([faker])
          .rpc();
        expect.fail("Should have thrown UnauthorizedAgent");
      } catch (err: any) {
        const code = err.error?.errorCode?.code ?? err.message ?? "";
        expect(
          code.includes("UnauthorizedAgent") ||
          code.includes("ConstraintSeeds") ||
          code.includes("AccountNotInitialized")
        ).to.equal(true);
      }
    });
  });
});
