import './environment.mjs';

const token = process.env.META_ADS_ACCESS_TOKEN?.trim();
const account = process.env.META_AD_ACCOUNT_ID?.trim().replace(/^act_/, '');
const page = process.env.META_PAGE_ID?.trim();
if (!token || !/^\d+$/.test(account) || !/^\d+$/.test(page)) {
  console.error('Set META_ADS_ACCESS_TOKEN, META_AD_ACCOUNT_ID and META_PAGE_ID in the backend .env.');
  process.exit(1);
}

async function check(label, id, fields) {
  try {
    const response = await fetch(`https://graph.facebook.com/v27.0/${id}?fields=${fields}`, {
      headers: {Authorization: `Bearer ${token}`},
      signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (!response.ok) {
      const detail = result.error ?? {};
      const code = [detail.code ?? 'unknown', detail.error_subcode].filter(v => v != null).join('/');
      const message = String(detail.message ?? '').replaceAll(token, '[redacted]');
      throw new Error(`HTTP ${response.status}, Meta error ${code}. ${message}`);
    }
    console.log(`${label}: ${result.name} (ID ${result.id})`);
  } catch (error) {
    process.exitCode = 1;
    console.error(`${label}: ${error.cause?.code ?? error.message}`);
  }
}

await Promise.all([
  check('Ad account', 'act_' + account, 'id,name'),
  check('Page', page, 'id,name'),
]);
