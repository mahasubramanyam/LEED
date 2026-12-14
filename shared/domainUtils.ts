// Shared domain deduplication safety & geographic location matching utilities.
// Prevents distinct businesses sharing social/marketplace/directory hosts (e.g. instagram.com,
// facebook.com, linktr.ee, justdial.com) from colliding into a single CRM lead, and enforces
// accurate city/region filtering on multi-source discovery results.

export const SHARED_PLATFORM_DOMAINS = new Set<string>([
  // Social networks
  'instagram.com',
  'm.instagram.com',
  'facebook.com',
  'm.facebook.com',
  'fb.com',
  'fb.me',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'm.youtube.com',
  'youtu.be',
  'tiktok.com',
  'pinterest.com',
  'pinterest.in',
  'threads.net',
  'snapchat.com',
  // Messaging & link-in-bio
  'wa.me',
  'whatsapp.com',
  'api.whatsapp.com',
  'chat.whatsapp.com',
  't.me',
  'telegram.me',
  'linktr.ee',
  'linkin.bio',
  'beacons.ai',
  'bio.link',
  'taplink.cc',
  'campsite.bio',
  'bit.ly',
  'tinyurl.com',
  'goo.gl',
  'g.page',
  // Marketplaces & local directories
  'justdial.com',
  'indiamart.com',
  'sulekha.com',
  'tradeindia.com',
  'exportersindia.com',
  'yellowpages.com',
  'yelp.com',
  'tripadvisor.com',
  'zomato.com',
  'swiggy.com',
  'amazon.in',
  'amazon.com',
  'amazon.co.uk',
  'flipkart.com',
  'myntra.com',
  'meesho.com',
  'ajio.com',
  'nykaa.com',
  'nykaafashion.com',
  'tatacliq.com',
  'etsy.com',
  'ebay.com',
  'shopify.com',
  'myshopify.com',
  'dukhan.io',
  'mydukaan.io',
  // Shared Google / doc / reference hosts
  'google.com',
  'google.co.in',
  'maps.google.com',
  'sites.google.com',
  'docs.google.com',
  'forms.gle',
  'business.site',
  'wikipedia.org',
  'wikidata.org',
  'github.com',
  'medium.com',
  'substack.com',
  'blogspot.com',
  'wordpress.com',
  'wixsite.com',
  'canva.site',
  'carrd.co',
  'notion.site',
]);

export function normalizeDomainHost(domain?: string): string {
  if (!domain || typeof domain !== 'string') return '';
  return domain.trim().toLowerCase().replace(/^www\./, '');
}

/**
 * Returns true if the domain is a shared multi-tenant platform (social network, link-in-bio,
 * marketplace, local directory, or URL shortener) where multiple unrelated businesses share
 * the same hostname. Such domains must NEVER be used as a unique deduplication key.
 */
export function isSharedPlatformDomain(domain?: string): boolean {
  const host = normalizeDomainHost(domain);
  if (!host) return false;
  if (SHARED_PLATFORM_DOMAINS.has(host)) return true;

  // Catch regional/mobile subdomains of major social/marketplace hosts (e.g. in.linkedin.com, l.instagram.com)
  const parts = host.split('.');
  if (parts.length >= 3) {
    const apex = parts.slice(-2).join('.');
    if (
      apex === 'instagram.com' ||
      apex === 'facebook.com' ||
      apex === 'linkedin.com' ||
      apex === 'youtube.com' ||
      apex === 'whatsapp.com' ||
      apex === 'wikipedia.org' ||
      apex === 'google.com' ||
      apex === 'justdial.com' ||
      apex === 'indiamart.com' ||
      apex === 'amazon.in' ||
      apex === 'amazon.com'
    ) {
      return true;
    }
  }
  return false;
}

/**
 * If a business's listed website URL is actually a social profile (common for clothing brands & boutiques),
 * extracts it into the matching socialLinks slot so LEED surfaces it directly for outreach.
 */
export function extractSocialLinkFromWebsiteUrl(website?: string): {
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  twitter?: string;
} {
  if (!website || typeof website !== 'string') return {};
  try {
    const normalized =
      website.startsWith('http://') || website.startsWith('https://')
        ? website.trim()
        : `https://${website.trim()}`;
    const u = new URL(normalized);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
      return { instagram: normalized };
    }
    if (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.com') {
      return { facebook: normalized };
    }
    if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
      return { linkedin: normalized };
    }
    if (host === 'twitter.com' || host === 'x.com') {
      return { twitter: normalized };
    }
  } catch {
    // Ignore invalid URLs
  }
  return {};
}

// Well-known city & state/region alias groups for accurate geographic filtering
const CITY_ALIAS_GROUPS: string[][] = [
  ['chennai', 'madras'],
  ['bengaluru', 'bangalore'],
  ['mumbai', 'bombay'],
  ['kolkata', 'calcutta'],
  ['new delhi', 'delhi'],
  ['gurugram', 'gurgaon'],
  ['tiruppur', 'tirupur'],
  ['kochi', 'cochin', 'ernakulam'],
  ['thiruvananthapuram', 'trivandrum'],
  ['pune', 'poona'],
  ['kozhikode', 'calicut'],
  ['mysuru', 'mysore'],
  ['mangaluru', 'mangalore'],
  ['puducherry', 'pondicherry'],
  ['vadodara', 'baroda'],
  ['prayagraj', 'allahabad'],
  ['varanasi', 'benares', 'banaras'],
  ['visakhapatnam', 'vizag'],
  ['secunderabad', 'hyderabad'],
  ['new york', 'new york city', 'nyc', 'manhattan', 'brooklyn', 'queens', 'bronx'],
  ['london', 'greater london'],
  ['san francisco', 'sf'],
  ['los angeles', 'la'],
];

const REGION_ALIAS_GROUPS: string[][] = [
  ['tamil nadu', 'tn'],
  ['maharashtra', 'mh'],
  ['karnataka', 'ka'],
  ['telangana', 'ts', 'tg'],
  ['andhra pradesh', 'ap'],
  ['kerala', 'kl'],
  ['gujarat', 'gj'],
  ['rajasthan', 'rj'],
  ['west bengal', 'wb'],
  ['uttar pradesh', 'up'],
  ['madhya pradesh', 'mp'],
  ['delhi', 'dl', 'new delhi', 'nct of delhi'],
  ['haryana', 'hr'],
  ['punjab', 'pb'],
  ['odisha', 'orissa', 'od', 'or'],
  ['california', 'ca'],
  ['new york', 'ny'],
  ['texas', 'tx'],
  ['florida', 'fl'],
  ['new south wales', 'nsw'],
  ['victoria', 'vic'],
  ['queensland', 'qld'],
  ['ontario', 'on'],
  ['british columbia', 'bc'],
];

function normalizeGeoText(val?: string): string {
  if (!val || typeof val !== 'string') return '';
  return val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandAliases(value: string, groups: string[][]): string[] {
  const norm = normalizeGeoText(value);
  if (!norm) return [];
  const results = new Set<string>([norm]);
  for (const group of groups) {
    if (group.includes(norm)) {
      group.forEach((alias) => results.add(alias));
    }
  }
  return Array.from(results);
}

function textContainsWordPhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`, 'i').test(haystack);
}

/**
 * Verifies whether a discovered lead's address actually matches an explicitly requested city
 * and/or state/region. Prevents out-of-city results (e.g., Tiruppur or Hyderabad when searching
 * for Chennai) from polluting city-targeted lead lists.
 */
export function matchesRequestedGeoFilter(
  address:
    | {
        city?: string;
        region?: string;
        street?: string;
        formattedAddress?: string;
      }
    | undefined,
  requestedCity?: string,
  requestedRegion?: string
): boolean {
  const reqCity = normalizeGeoText(requestedCity);
  const reqRegion = normalizeGeoText(requestedRegion);

  if (!reqCity && !reqRegion) return true;

  const addrCity = normalizeGeoText(address?.city);
  const addrRegion = normalizeGeoText(address?.region);
  const addrFormatted = normalizeGeoText(address?.formattedAddress);
  const addrStreet = normalizeGeoText(address?.street);
  const fullGeoHaystack = [addrCity, addrRegion, addrStreet, addrFormatted].filter(Boolean).join(' ');

  if (reqCity) {
    const cityAliases = expandAliases(reqCity, CITY_ALIAS_GROUPS);
    // Strict match: city field or formatted/street address must explicitly reference the requested city
    const matchedCity = cityAliases.some(
      (alias) =>
        textContainsWordPhrase(addrCity, alias) ||
        textContainsWordPhrase(addrFormatted, alias) ||
        textContainsWordPhrase(addrStreet, alias)
    );
    if (!matchedCity) {
      return false;
    }
  }

  if (reqRegion) {
    const regionAliases = expandAliases(reqRegion, REGION_ALIAS_GROUPS);
    // If city already matched, only reject on region if the record explicitly states a DIFFERENT region
    const hasExplicitRegion = addrRegion.length > 0;
    const regionMatched = regionAliases.some(
      (alias) =>
        textContainsWordPhrase(addrRegion, alias) ||
        textContainsWordPhrase(addrFormatted, alias)
    );
    if (reqCity) {
      if (hasExplicitRegion && !regionMatched) {
        return false;
      }
    } else {
      // Region-only search (no city specified): require region match in region or formatted address
      if (!regionMatched) {
        return false;
      }
    }
  }

  return fullGeoHaystack.length > 0;
}
