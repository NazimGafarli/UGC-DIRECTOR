// Read-only configuration check. Never print credentials or provider response bodies.
const trustedOrigin = 'https://ugc-director-studio.na-ga-1328.chatgpt.site';
const required = ['database','objectStorage','billingConfigured','aiConfigured','visionConfigured','transcriptionConfigured','renderConfigured'];
async function main() {
  const url = new URL(process.env.UGC_SITE_URL || trustedOrigin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Use a trusted HTTPS site origin.');
  }
  const token = process.env.SITES_SERVICE_TOKEN;
  // An overridden probe URL must never receive the private Sites credential.
  if (token && url.origin !== trustedOrigin) {
    throw new Error('Refusing to send the service credential to an alternate origin.');
  }
  const response = await fetch(url.origin + '/api/health', {
    headers: {Accept:'application/json', ...(token ? {'OAI-Sites-Authorization':'Bearer '+token} : {})},
    redirect:'manual', signal:AbortSignal.timeout(15000)
  });
  if (response.status !== 200) throw new Error('Health HTTP status: '+response.status);
  if (!(response.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    throw new Error('Health endpoint did not return JSON; verify preview access.');
  }
  const v = await response.json();
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Invalid health response.');
  const checks = Object.fromEntries(required.map(k => [k,v[k] === true]));
  console.log(JSON.stringify({version:typeof v.version === 'string' && /^[0-9]+\.[0-9]+\.[0-9]+$/.test(v.version) ? v.version : 'unknown',checks},null,2));
  const missing = required.filter(k => !checks[k]);
  if (missing.length) throw new Error('Blocked: unconfigured services: '+missing.join(', '));
  console.log('Configuration check passed. Live provider, public authentication, worker heartbeat and checkout smoke tests are still required.');
}
main().catch(error => {
  // Only report our own known messages; network/parser errors may contain sensitive details.
  const message = error instanceof Error ? error.message : '';
  const safe = /^(Use a trusted HTTPS site origin\.|Refusing to send the service credential to an alternate origin\.|Health HTTP status: [0-9]+|Health endpoint did not return JSON; verify preview access\.|Invalid health response\.|Blocked: unconfigured services: [a-zA-Z, ]+)$/;
  console.error(safe.test(message) ? message : 'Health probe failed: verify network, origin and response format.');
  process.exitCode = 1;
});
