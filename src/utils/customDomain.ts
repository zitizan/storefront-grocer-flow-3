export function normalizeDomainInput(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
  return cleaned;
}

export function isValidHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host);
}

export function stripWwwPrefix(host: string): string {
  return normalizeDomainInput(host).replace(/^www\./, '');
}

export function isApexDomain(host: string): boolean {
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return true;
  const twoPartTlds = new Set(['co.uk', 'org.uk', 'com.qa', 'com.au', 'co.in', 'com.sa', 'net.au']);
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  return parts.length === 3 && twoPartTlds.has(lastTwo);
}

export interface DnsInstructionRecord {
  type: 'A' | 'CNAME' | 'TXT';
  host: string;
  value: string;
  ttl: string;
  note: string;
}

export function buildDnsInstructions(
  domain: string,
  cnameTarget: string,
  txtToken?: string,
  edgeIp?: string,
): DnsInstructionRecord[] {
  const normalized = normalizeDomainInput(domain);
  const cleanedTarget = normalizeDomainInput(cnameTarget);
  const browserHost =
    typeof window !== 'undefined' ? normalizeDomainInput(window.location.hostname) : '';
  const isBrowserPublicHost =
    Boolean(browserHost) &&
    browserHost !== 'localhost' &&
    browserHost !== '127.0.0.1';

  const effectiveTarget =
    cleanedTarget && cleanedTarget !== 'cname.grocerflow.app'
      ? cleanedTarget
      : isBrowserPublicHost
        ? browserHost
        : cleanedTarget || 'cname.grocerflow.app';

  const records: DnsInstructionRecord[] = [];

  if (isApexDomain(normalized)) {
    if (edgeIp) {
      records.push({
        type: 'A',
        host: '@',
        value: edgeIp,
        ttl: '300',
        note: `Replace any existing @ A record (e.g. parking IP) with ${edgeIp}. Works on Hostinger, GoDaddy & Namecheap.`,
      });
    } else {
      records.push({
        type: 'A',
        host: '@',
        value: effectiveTarget,
        ttl: '300',
        note: 'Point root @ A record to your server IPv4 (or use CNAME flattening if your DNS provider supports @ CNAME).',
      });
    }

    records.push({
      type: 'CNAME',
      host: 'www',
      value: normalized,
      ttl: '300',
      note: `Keeps www.${normalized} linked to @ (or set Content to ${effectiveTarget}).`,
    });
  } else {
    const parts = normalized.split('.');
    const subdomainHost = parts.slice(0, -2).join('.') || 'www';
    records.push({
      type: 'CNAME',
      host: subdomainHost,
      value: effectiveTarget,
      ttl: '300',
      note: `Set ${subdomainHost} CNAME Content to ${effectiveTarget} (remove conflicting A records on "${subdomainHost}").`,
    });
  }

  if (txtToken) {
    records.push({
      type: 'TXT',
      host: '_grocerflow-verify',
      value: txtToken,
      ttl: '300',
      note: 'Verifies ownership immediately in any DNS zone editor (Hostinger, Cloudflare, Namecheap, GoDaddy).',
    });
  }

  return records;
}
