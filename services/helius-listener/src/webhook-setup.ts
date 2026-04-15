/**
 * services/helius-listener/src/webhook-setup.ts
 *
 * Registers the Helius webhook for all tracked RWA mint addresses.
 * Called on startup — idempotent, safe to call multiple times.
 *
 * Helius webhook docs: https://docs.helius.dev/webhooks-and-websockets/what-are-webhooks
 */

import { RWA_CONFIGS } from "./rwa-config";

const HELIUS_API_KEY   = process.env.HELIUS_API_KEY ?? "";
const HELIUS_API_URL   = "https://api.helius.xyz/v0";
const WEBHOOK_URL      = process.env.WEBHOOK_PUBLIC_URL ?? "http://localhost:3001/webhook";

export async function setupHeliusWebhook(): Promise<void> {
  if (!HELIUS_API_KEY) {
    console.log("⚠️  HELIUS_API_KEY not set — skipping webhook registration");
    console.log("   Set it in .env and restart to receive live yield data");
    console.log("   Using seeded yield data in the meantime\n");
    return;
  }

  const mintAddresses = Object.values(RWA_CONFIGS).map((c) => c.mintAddress);

  console.log(`Registering Helius webhook for ${mintAddresses.length} RWA mints...`);
  console.log(`Webhook URL: ${WEBHOOK_URL}`);

  // Check for existing webhooks first
  const existing = await listWebhooks();
  const luminaHook = existing.find((h: any) =>
    h.webhookURL === WEBHOOK_URL
  );

  if (luminaHook) {
    console.log(`✓ Webhook already registered (ID: ${luminaHook.webhookID})`);
    // Update the addresses in case new mints were added
    await updateWebhook(luminaHook.webhookID, mintAddresses);
    return;
  }

  // Create new webhook
  const response = await fetch(`${HELIUS_API_URL}/webhooks?api-key=${HELIUS_API_KEY}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      webhookURL:        WEBHOOK_URL,
      transactionTypes:  ["Any"],   // Catch all txs involving our mints
      accountAddresses:  mintAddresses,
      webhookType:       "enhanced", // Get parsed, human-readable events
      authHeader:        process.env.WEBHOOK_AUTH_SECRET ?? "lumina-webhook-secret",
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Helius webhook creation failed: ${response.status} ${body}`);
  }

  const webhook = await response.json();
  console.log(`✅ Helius webhook registered (ID: ${webhook.webhookID})`);
  console.log(`   Watching ${mintAddresses.length} RWA mint addresses`);
}

async function listWebhooks(): Promise<any[]> {
  if (!HELIUS_API_KEY) return [];

  const response = await fetch(
    `${HELIUS_API_URL}/webhooks?api-key=${HELIUS_API_KEY}`
  );
  if (!response.ok) return [];
  return response.json();
}

async function updateWebhook(
  webhookId: string,
  mintAddresses: string[]
): Promise<void> {
  await fetch(
    `${HELIUS_API_URL}/webhooks/${webhookId}?api-key=${HELIUS_API_KEY}`,
    {
      method:  "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountAddresses: mintAddresses }),
    }
  );
  console.log(`✓ Webhook updated with ${mintAddresses.length} addresses`);
}
