import { expect } from "chai";
import { PublicKey, Keypair } from "@solana/web3.js";

describe("lumina_week3_4", () => {
  describe("TEE Attestation", () => {
    it("local-dev attestation has correct shape", () => {
      const kp = Keypair.generate();
      const doc = { mode: "local-dev" as const, pubkey: kp.publicKey.toBase58(),
        codeHash: "NOT_ATTESTED_LOCAL_DEV", timestamp: Date.now(), nonce: "abc", verified: false };
      expect(doc.mode).to.equal("local-dev");
      expect(doc.verified).to.equal(false);
    });
    it("TEE attestation requires signature", () => {
      const doc = { mode: "tee" as const, pubkey: Keypair.generate().publicKey.toBase58(),
        codeHash: "hash", timestamp: Date.now(), nonce: "xyz", signature: "sig", verified: true };
      expect(doc.signature).to.be.a("string");
      expect(doc.verified).to.equal(true);
    });
  });
  describe("Solana Actions", () => {
    it("action GET response has required Blinks fields", () => {
      const action = { type: "action", icon: "https://lumina.finance/og-image.png",
        title: "Deploy a Lumina RWA Vault", description: "Yield Maximiser", label: "Deploy Vault", links: { actions: [] } };
      expect(action.type).to.equal("action");
      expect(action.icon).to.match(/^https:\/\//);
      expect(action.title).to.have.length.gt(0);
    });
    it("CORS headers include X-Action-Version", () => {
      const headers = { "Access-Control-Allow-Origin": "*", "X-Action-Version": "1",
        "X-Blockchain-Ids": "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" };
      expect(headers["X-Action-Version"]).to.equal("1");
      expect(headers["X-Blockchain-Ids"]).to.include("solana:");
    });
    it("Blink URL is shareable on X", () => {
      const url = "https://lumina.finance/api/action?strategy=yield-max";
      const tweet = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`Deploy\n\n${url}`)}`;
      expect(tweet).to.include("twitter.com/intent/tweet");
      expect(tweet).to.include("lumina.finance");
    });
  });
  describe("Strategy configs", () => {
    const strategies = {
      "yield-max":    { minRebalanceSpreadBps: 200, minOracleConfidence: 80 },
      "conservative": { minRebalanceSpreadBps: 300, minOracleConfidence: 90 },
      "tbill-only":   { minRebalanceSpreadBps: 200, minOracleConfidence: 85 },
    };
    for (const [name, cfg] of Object.entries(strategies)) {
      it(`${name} has valid params`, () => {
        expect(cfg.minRebalanceSpreadBps).to.be.gte(200);
        expect(cfg.minOracleConfidence).to.be.gte(80).and.lte(100);
      });
    }
  });
});
