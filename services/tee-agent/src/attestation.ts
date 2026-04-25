import { PublicKey } from "@solana/web3.js";
import crypto from "crypto";
const IS_TEE = process.env.IS_TEE === "true";
export interface AttestationDocument {
  mode: "tee" | "local-dev"; pubkey: string; codeHash: string;
  timestamp: number; nonce: string; signature?: string; verified: boolean;
}
export const attestation = {
  async getDocument(pubkey: PublicKey): Promise<AttestationDocument> {
    const nonce = crypto.randomBytes(32).toString("hex");
    if (!IS_TEE) {
      return { mode: "local-dev", pubkey: pubkey.toBase58(), codeHash: "NOT_ATTESTED_LOCAL_DEV",
        timestamp: Date.now(), nonce, verified: false };
    }
    try {
      const res = await fetch("http://169.254.169.254:1300/attestation/raw", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ public_key: pubkey.toBase58(), nonce }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const raw = await res.json();
      return { mode: "tee", pubkey: pubkey.toBase58(), codeHash: raw.code_hash ?? "unknown",
        timestamp: Date.now(), nonce, signature: raw.signature, verified: !!raw.signature };
    } catch (err) {
      return { mode: "tee", pubkey: pubkey.toBase58(), codeHash: "ATTESTATION_ERROR",
        timestamp: Date.now(), nonce, verified: false };
    }
  },
  async verify(doc: AttestationDocument): Promise<boolean> {
    return doc.mode === "tee" && doc.verified && !!doc.signature;
  },
};
