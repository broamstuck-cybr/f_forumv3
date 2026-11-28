import {
  ensureHydrated,
  flushSupabaseWrites,
  isSupabaseEnabled,
} from '../server/persistence.js';
import {
  getInternalGatewayOverride,
  updateGatewayOverride,
} from '../server/adminStore.js';

async function main() {
  const tunnelBaseUrl = (process.env.AGY_SYNC_BASE_URL || process.argv[2] || '').trim().replace(/\/+$/, '');
  const bridgeToken = (process.env.AGY_SYNC_API_KEY || process.argv[3] || '').trim();
  const model = (process.env.AGY_SYNC_MODEL || 'gemini-4-hydrogen-medium').trim();
  const dailyUserLimit = Math.max(1, Math.min(500, Number(process.env.AGY_SYNC_USER_LIMIT || 15)));
  const dailyIpLimit = Math.max(45, Math.min(2000, Number(process.env.AGY_SYNC_IP_LIMIT || 300)));

  if (!tunnelBaseUrl || !bridgeToken) {
    console.error('[sync-agy-gateway] Cần AGY_SYNC_BASE_URL và AGY_SYNC_API_KEY.');
    process.exit(1);
  }

  await ensureHydrated(true);
  const current = getInternalGatewayOverride();
  const v1Url = tunnelBaseUrl.endsWith('/v1') ? tunnelBaseUrl : `${tunnelBaseUrl}/v1`;

  updateGatewayOverride(
    {
      enabled: true,
      protocol: 'openai-compatible',
      baseUrl: v1Url,
      model,
      chatModel: model,
      buildModel: model,
      apiKey: bridgeToken,
      standardTurnLimit: dailyUserLimit,
      dailyUserLimit,
      dailyIpLimit,
      guestSandboxEnabled: true,
      adminGateway: {
        ...(current.adminGateway || {
          enabled: false,
          preset: 'custom',
          protocol: 'openai-compatible',
          baseUrl: v1Url,
          model,
          hasApiKey: true,
          updatedAt: new Date().toISOString(),
        }),
        // WHY: Disable separate admin override so ALL accounts (admin, teacher, student, guest) route uniformly through Antigravity Hydrogen Medium.
        enabled: false,
      },
    },
    'agy-demo-launcher'
  );

  await flushSupabaseWrites();
  console.log(
    JSON.stringify({
      ok: true,
      supabaseSynced: isSupabaseEnabled(),
      baseUrl: v1Url,
      model,
      dailyUserLimit,
      dailyIpLimit,
    })
  );
}

main().catch((err) => {
  console.error('[sync-agy-gateway] Lỗi đồng bộ:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
