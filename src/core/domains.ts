import { getDomain, getDomainWithoutSuffix, getPublicSuffix } from 'tldts';
import { BRANDS, FREE_MAIL, GENERIC_DOMAIN_NAMES, type Brand } from './lists.ts';

export function domainOf(email: string): string {
  return email.split('@').pop()?.toLowerCase() ?? '';
}

// "mail.paypal.com" -> "paypal.com"
export function mainDomain(host: string): string {
  return getDomain(host) ?? host;
}

export function topLevelDomain(host: string): string {
  return getPublicSuffix(host) ?? '';
}

// True for the domain itself and for any of its subdomains.
export function isUnder(host: string, domain: string): boolean {
  return host === domain || host.endsWith('.' + domain);
}

export function brandOwns(brand: Brand, host: string): boolean {
  return brand.domains.some((domain) => isUnder(host, domain));
}

// Letters that look alike are replaced by one form, so paypa1 and paypal compare equal.
export function skeleton(name: string): string {
  return name
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's')
    .replace(/-/g, '');
}

// Edit distance where swapping two neighbouring letters counts as one edit.
export function editDistance(a: string, b: string): number {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d.push([i]);
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        d[0]!.push(j);
        continue;
      }
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[i - 2]![j - 2]! + 1);
      }
      d[i]!.push(best);
    }
  }
  return d[a.length]![b.length]!;
}

// Returns the brand domain this host imitates, or null.
export function imitatedDomain(host: string): string | null {
  const name = getDomainWithoutSuffix(host) ?? '';
  if (!name) return null;

  if (FREE_MAIL.some((domain) => isUnder(host, domain))) return null;
  if (BRANDS.some((brand) => brandOwns(brand, host))) return null;

  for (const brand of BRANDS) {
    for (const domain of brand.domains) {
      const brandName = getDomainWithoutSuffix(domain) ?? '';
      if (brandName.length < 4 || GENERIC_DOMAIN_NAMES.includes(brandName)) continue;

      const sameLook = skeleton(name) === skeleton(brandName);
      const oneTypo = brandName.length >= 5 && editDistance(name, brandName) === 1;
      const asPart = name.split('-').includes(brandName);
      if (sameLook || oneTypo || asPart) return domain;
    }
  }
  return null;
}

// Punycode (xn--) or letters from other alphabets that look Latin.
export function hasForeignLetters(host: string): boolean {
  return host.includes('xn--') || /[^a-z0-9.-]/i.test(host);
}
