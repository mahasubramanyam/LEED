import { classifyConnectorError, classifyHttpStatus, ConnectorError } from '../core/errors.js';
import { connectorRegistry } from '../core/registry.js';
import {
  ClassifiedConnectorError,
  ConnectionValidationResult,
  ConnectorExecutionContext,
  ConnectorHealthReport,
  ConnectorMetadata,
  ConnectorRuntimeState,
  ConnectorSearchRequest,
  ConnectorSearchResponse,
  IConnector,
  StandardizedConnectorResult,
} from '../core/types.js';
import { getCountryByCode } from '../../geo/countries.js';
import {
  extractSocialLinkFromWebsiteUrl,
  isSharedPlatformDomain,
} from '../../../shared/domainUtils.js';

const PLACES_SEARCH_TEXT_ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';
const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

/**
 * Google Maps Platform Prohibited Territories per Terms of Service.
 * https://cloud.google.com/maps-platform/terms/maps-prohibited-territories?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */
const GMP_PROHIBITED_COUNTRY_CODES = new Set(['CN', 'CU', 'IR', 'KP', 'SY', 'VN']);

/**
 * Minimal explicit X-Goog-FieldMask for Text Search (New).
 * Never uses wildcard '*' to control latency and billing SKU tiers.
 * Includes websiteUri to accurately identify local businesses without a website.
 */
const PLACES_TEXT_SEARCH_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.addressComponents',
  'places.location',
  'places.websiteUri',
  'places.internationalPhoneNumber',
  'places.nationalPhoneNumber',
  'places.primaryTypeDisplayName',
  'places.businessStatus',
  'places.googleMapsUri',
  'places.rating',
  'places.userRatingCount',
  'nextPageToken',
].join(',');

interface GooglePlaceAddressComponent {
  longText?: string;
  shortText?: string;
  types?: string[];
}

interface GooglePlaceItem {
  id?: string;
  displayName?: {
    text?: string;
    languageCode?: string;
  };
  formattedAddress?: string;
  addressComponents?: GooglePlaceAddressComponent[];
  location?: {
    latitude?: number;
    longitude?: number;
  };
  websiteUri?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  primaryTypeDisplayName?: {
    text?: string;
    languageCode?: string;
  };
  businessStatus?: 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY' | string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
}

interface GooglePlacesSearchTextResponse {
  places?: GooglePlaceItem[];
  nextPageToken?: string;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

const GOOGLE_PLACES_METADATA: ConnectorMetadata = {
  id: 'conn-google-places',
  name: 'Google Maps Places API (New)',
  shortName: 'Google Maps Places',
  version: '1.0.0',
  sourceCategory: 'maps_geo',
  accessMode: 'live_api',
  description:
    'Live global local business discovery powered by Google Maps Platform Places API (New) Text Search. Surfaces verified local storefronts, phone numbers, ratings, Google Maps links, and accurately identifies businesses with or without an official website.',
  supportedCountries: [],
  supportsAllCountries: true,
  supportsRegionFilter: true,
  supportsCityFilter: true,
  supportsPostalCodeFilter: true,
  supportsRadiusFilter: true,
  supportsIndustryFilter: true,
  supportedIdentifierTypes: ['DOMAIN', 'PHONE'],
  capabilities: ['company_search', 'poi_search', 'pagination', 'connection_test'],
  credentialRequirements: {
    authType: 'api_key',
    required: true,
    fields: [
      {
        key: 'apiKey',
        label: 'Google Maps Platform API Key',
        required: true,
        secret: true,
        placeholder: 'AIza...',
        helpText:
          'Google Cloud API key with Places API (New) enabled. Falls back to GOOGLE_MAPS_API_KEY or VITE_GOOGLE_MAPS_API_KEY environment variable.',
      },
    ],
    // Ordered so GOOGLE_MAPS_API_KEY takes precedence if both env vars are defined
    envFallbackKeys: ['VITE_GOOGLE_MAPS_API_KEY', 'GOOGLE_MAPS_API_KEY'],
    setupInstructions:
      'Enable Places API (New) in your Google Cloud project and configure GOOGLE_MAPS_API_KEY (or save in the Credential Vault). Restrict your API key in Google Cloud Console.',
    obtainKeyUrl:
      'https://developers.google.com/maps/documentation/places/web-service/op-overview?utm_campaign=gmp_mcp_codeassist_v1_aistudio',
  },
  executionPolicy: {
    timeoutMs: 12000,
    // Halt immediately on 429/403/400 without automatic retries per Places API safety guardrails
    maxRetries: 0,
    baseBackoffMs: 1000,
    maxBackoffMs: 4000,
    maxConcurrency: 2,
    rateLimit: {
      maxRequests: 30,
      windowMs: 60000,
      note: 'Google Maps Platform Places API (New) Text Search (max 20/page, up to 60 via nextPageToken)',
      waitOnLimit: false,
    },
    defaultPageSize: 20,
    maxPageSize: 60,
    dedupeWindowMs: 5000,
  },
  attribution: 'Powered by Google Maps Platform (Places API New)',
  license:
    'Google Maps Platform Terms of Service (https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_mcp_codeassist_v1_aistudio)',
  homepageUrl:
    'https://developers.google.com/maps/documentation/places/web-service/text-search?utm_campaign=gmp_mcp_codeassist_v1_aistudio',
};

function normalizeHostDomain(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    const url = new URL(raw.startsWith('http://') || raw.startsWith('https://') ? raw.trim() : `https://${raw.trim()}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return raw.trim().toLowerCase().replace(/^www\./, '').split('/')[0] || undefined;
  }
}

function extractAddressFromComponents(
  components: GooglePlaceAddressComponent[] | undefined,
  fallbackCountryCode?: string
): {
  street?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  country?: string;
  countryCode?: string;
} {
  if (!Array.isArray(components) || components.length === 0) {
    return { countryCode: fallbackCountryCode };
  }

  const find = (type: string) => components.find((c) => Array.isArray(c.types) && c.types.includes(type));
  const streetNumber = find('street_number')?.longText;
  const route = find('route')?.longText;
  const subpremise = find('subpremise')?.longText;
  const streetParts = [subpremise, streetNumber, route].filter(Boolean);
  const street = streetParts.length > 0 ? streetParts.join(' ') : undefined;

  const city =
    find('locality')?.longText ||
    find('postal_town')?.longText ||
    find('sublocality_level_1')?.longText ||
    find('administrative_area_level_2')?.longText ||
    undefined;

  const region = find('administrative_area_level_1')?.longText || undefined;
  const postalCode = find('postal_code')?.longText || undefined;
  const countryComp = find('country');
  const countryCode = (countryComp?.shortText || fallbackCountryCode || '').toUpperCase() || undefined;
  const country = countryComp?.longText || (countryCode ? getCountryByCode(countryCode)?.name : undefined);

  return { street, city, region, postalCode, country, countryCode };
}

function buildTextQuery(
  request: ConnectorSearchRequest,
  countryCode?: string
): { textQuery: string; hasExplicitLocationInText: boolean } {
  const baseTerms: string[] = [];
  const q = request.query?.trim();
  const ind = (request.industry || request.category || request.businessType || '').trim();
  const domain = normalizeHostDomain(request.domain || request.website);

  if (q) baseTerms.push(q);
  if (ind && (!q || !q.toLowerCase().includes(ind.toLowerCase()))) {
    baseTerms.push(ind);
  }
  if (domain && !baseTerms.join(' ').toLowerCase().includes(domain)) {
    baseTerms.push(domain);
  }

  const subject = baseTerms.join(' ').trim();
  const locParts: string[] = [];
  if (request.city?.trim()) locParts.push(request.city.trim());
  if (request.region?.trim()) locParts.push(request.region.trim());
  if (request.postalCode?.trim()) locParts.push(request.postalCode.trim());

  const countryName = countryCode ? getCountryByCode(countryCode)?.name : undefined;
  if (countryName && !locParts.some((p) => p.toLowerCase() === countryName.toLowerCase())) {
    locParts.push(countryName);
  }

  const hasExplicitLocationInText = locParts.length > 0;
  const textQuery = hasExplicitLocationInText ? `${subject} in ${locParts.join(', ')}` : subject;

  return { textQuery: textQuery.trim(), hasExplicitLocationInText };
}

function mapBusinessStatus(status?: string): 'active' | 'inactive' | 'dissolved' | 'unknown' {
  if (!status) return 'unknown';
  if (status === 'OPERATIONAL') return 'active';
  if (status === 'CLOSED_TEMPORARILY') return 'inactive';
  if (status === 'CLOSED_PERMANENTLY') return 'dissolved';
  return 'unknown';
}

export class GooglePlacesConnector implements IConnector {
  public readonly id = 'conn-google-places';

  constructor(private readonly fetchFnOverride?: typeof fetch) {}

  private getFetch(): typeof fetch {
    return this.fetchFnOverride || fetch;
  }

  public getMetadata(): ConnectorMetadata {
    return GOOGLE_PLACES_METADATA;
  }

  private requireApiKey(context: ConnectorExecutionContext): string {
    const key = (
      context.credentials.apiKey ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    if (!key) {
      throw new ConnectorError({
        category: 'missing_credentials',
        providerId: this.id,
        retryable: false,
        message: 'Google Maps Places API (New) requires an API key in GOOGLE_MAPS_API_KEY or the Credential Vault.',
        remediationHint: 'Configure GOOGLE_MAPS_API_KEY or enable Google Maps Platform in AI Studio.',
      });
    }
    return key;
  }

  private async postSearchText(
    apiKey: string,
    body: Record<string, unknown>,
    fieldMask: string,
    signal: AbortSignal
  ): Promise<GooglePlacesSearchTextResponse> {
    const response = await this.getFetch()(PLACES_SEARCH_TEXT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
      },
      body: JSON.stringify(body),
      signal,
    });

    const text = await response.text();
    let data: GooglePlacesSearchTextResponse = {};
    if (text) {
      try {
        data = JSON.parse(text) as GooglePlacesSearchTextResponse;
      } catch {
        data = {};
      }
    }

    if (!response.ok || data.error) {
      const apiErrStatus = data.error?.status || '';
      const apiErrMsg = data.error?.message || response.statusText || `HTTP ${response.status}`;

      // Halt on 429/RESOURCE_EXHAUSTED, 403/PERMISSION_DENIED, 400/INVALID_ARGUMENT without automatic retries
      if (response.status === 429 || apiErrStatus === 'RESOURCE_EXHAUSTED') {
        throw new ConnectorError({
          category: 'rate_limited',
          providerId: this.id,
          httpStatus: 429,
          retryable: false,
          knownSecrets: [apiKey],
          message: `Google Maps Platform quota reached (RESOURCE_EXHAUSTED): ${apiErrMsg}`,
          remediationHint:
            'Daily or per-minute Google Maps Platform quota reached. Update your Google Cloud billing or wait for quota reset.',
        });
      }

      if (response.status === 403 || apiErrStatus === 'PERMISSION_DENIED') {
        throw new ConnectorError({
          category: 'authorization_failure',
          providerId: this.id,
          httpStatus: 403,
          retryable: false,
          knownSecrets: [apiKey],
          message: `Google Maps Places API (New) permission denied (HTTP 403): ${apiErrMsg}`,
          remediationHint:
            'Verify Places API (New) is enabled on your Google Cloud project and API key restrictions allow server-side calls.',
        });
      }

      if (response.status === 400 || apiErrStatus === 'INVALID_ARGUMENT') {
        throw new ConnectorError({
          category: 'invalid_request',
          providerId: this.id,
          httpStatus: 400,
          retryable: false,
          knownSecrets: [apiKey],
          message: `Google Maps Places API (New) rejected request parameters (HTTP 400): ${apiErrMsg}`,
        });
      }

      const httpClass = classifyHttpStatus(response.status);
      throw new ConnectorError({
        category: httpClass.category,
        providerId: this.id,
        httpStatus: response.status,
        retryable: false,
        knownSecrets: [apiKey],
        message: `Google Maps Places API (New) returned HTTP ${response.status}: ${apiErrMsg}`,
        remediationHint: httpClass.remediationHint,
      });
    }

    return data;
  }

  public async validateConnection(context: ConnectorExecutionContext): Promise<ConnectionValidationResult> {
    const start = Date.now();
    const checkedAt = new Date().toISOString();
    try {
      const apiKey = this.requireApiKey(context);
      const data = await this.postSearchText(
        apiKey,
        { textQuery: 'coffee shop in London', pageSize: 1, regionCode: 'gb' },
        'places.id,places.displayName',
        context.signal
      );
      const latencyMs = Date.now() - start;
      const count = Array.isArray(data.places) ? data.places.length : 0;
      return {
        ok: true,
        healthState: 'operational',
        latencyMs,
        isLiveApi: true,
        message: `Connected to Google Maps Places API (New) (${count} probe result in ${latencyMs}ms).`,
        checkedAt,
      };
    } catch (err: unknown) {
      const classified = this.classifyError(err);
      return {
        ok: false,
        healthState:
          classified.category === 'missing_credentials' ||
          classified.category === 'authentication_failure' ||
          classified.category === 'authorization_failure'
            ? 'authentication_required'
            : classified.category === 'rate_limited'
            ? 'rate_limited'
            : 'temporarily_unavailable',
        latencyMs: Date.now() - start,
        isLiveApi: true,
        errorCategory: classified.category,
        message: classified.safeMessage,
        checkedAt,
      };
    }
  }

  public async search(
    request: ConnectorSearchRequest,
    context: ConnectorExecutionContext
  ): Promise<ConnectorSearchResponse> {
    const apiKey = this.requireApiKey(context);
    const countryCode =
      request.countryCode &&
      request.countryCode.trim().length === 2 &&
      request.countryCode.toUpperCase() !== 'GLOBAL'
        ? request.countryCode.trim().toUpperCase()
        : undefined;

    // Step 1 Compliance Check: Google Maps Platform Prohibited Territories
    if (countryCode && GMP_PROHIBITED_COUNTRY_CODES.has(countryCode)) {
      return {
        results: [],
        pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1, hasMore: false },
        rawCount: 0,
        attribution: GOOGLE_PLACES_METADATA.attribution,
        notes: [
          `Google Maps Places API (New) skipped for ${countryCode} in accordance with Google Maps Platform Prohibited Territories policy.`,
        ],
        isLiveApi: true,
      };
    }

    const { textQuery, hasExplicitLocationInText } = buildTextQuery(request, countryCode);
    if (!textQuery) {
      throw new ConnectorError({
        category: 'invalid_request',
        providerId: this.id,
        retryable: false,
        message: 'Search query cannot be empty for Google Maps Places API (New).',
      });
    }

    const domainFilter = normalizeHostDomain(request.domain || request.website);
    const websiteFilter = typeof request.filters?.websiteFilter === 'string' ? request.filters.websiteFilter : 'all';

    // Determine page depth: up to 3 pages (60 real places) when multi-page or searching website-less leads,
    // up to 2 pages (40 places) for high-recall searches, 1 page (20 places) for small limits.
    const requestedSize = Math.min(60, Math.max(1, request.pageSize || 20));
    const maxPagesToFetch =
      request.fetchAllPages || websiteFilter === 'without_website'
        ? 3
        : requestedSize > 20
        ? 2
        : 1;

    const baseBody: Record<string, unknown> = {
      textQuery,
      pageSize: Math.min(20, requestedSize),
    };

    if (countryCode) {
      baseBody.regionCode = countryCode.toLowerCase();
    }

    if (
      typeof request.filters?.language === 'string' &&
      /^[a-z]{2}(?:-[A-Z]{2})?$/i.test(request.filters.language.trim())
    ) {
      baseBody.languageCode = request.filters.language.trim().toLowerCase();
    }

    // Apply circle locationBias when coordinates are supplied and textQuery doesn't override with explicit city text
    if (
      request.coordinates &&
      Number.isFinite(request.coordinates.lat) &&
      Number.isFinite(request.coordinates.lon) &&
      !hasExplicitLocationInText
    ) {
      const radiusMeters = Math.min(
        50000,
        Math.max(500, (typeof request.radiusKm === 'number' && request.radiusKm > 0 ? request.radiusKm : 25) * 1000)
      );
      baseBody.locationBias = {
        circle: {
          center: {
            latitude: request.coordinates.lat,
            longitude: request.coordinates.lon,
          },
          radius: radiusMeters,
        },
      };
    }

    const retrievedAt = new Date().toISOString();
    const collected: StandardizedConnectorResult[] = [];
    const seenPlaceIds = new Set<string>();
    const notes: string[] = [];
    let rawCount = 0;
    let pagesFetched = 0;
    let nextPageToken: string | undefined;

    for (let pageIdx = 0; pageIdx < maxPagesToFetch && !context.signal.aborted; pageIdx++) {
      // Exact same body parameters must be sent alongside pageToken per Places API (New) spec
      const reqBody: Record<string, unknown> = nextPageToken
        ? { ...baseBody, pageToken: nextPageToken }
        : { ...baseBody };

      let data: GooglePlacesSearchTextResponse;
      try {
        data = await this.postSearchText(apiKey, reqBody, PLACES_TEXT_SEARCH_FIELD_MASK, context.signal);
      } catch (err) {
        // If page 1 already succeeded and a later page hits quota/error, keep page 1 results unless it's page 0
        if (pageIdx === 0) throw err;
        const classified = this.classifyError(err);
        notes.push(`Stopped pagination on page ${pageIdx + 1}: ${classified.safeMessage}`);
        break;
      }

      pagesFetched += 1;
      const places = Array.isArray(data.places) ? data.places : [];
      rawCount += places.length;

      for (const place of places) {
        if (!place?.id || seenPlaceIds.has(place.id)) continue;

        const normalized = this.normalizePlaceItem(place, retrievedAt, {
          countryCode,
          city: request.city,
          region: request.region,
        });
        if (!normalized) continue;

        if (domainFilter) {
          const itemDom = normalizeHostDomain(normalized.company.domain || normalized.company.website);
          if (!itemDom || (!itemDom.includes(domainFilter) && !domainFilter.includes(itemDom))) {
            continue;
          }
        }

        if (countryCode && normalized.countryCode && normalized.countryCode.toUpperCase() !== countryCode) {
          continue;
        }

        seenPlaceIds.add(place.id);
        collected.push(normalized);
      }

      nextPageToken = data.nextPageToken;
      if (!nextPageToken || places.length === 0) {
        break;
      }
    }

    const noWebsiteCount = collected.filter((r) => !r.company.website && !r.company.domain).length;
    notes.push(
      `Google Maps Places API (New) returned ${collected.length} real business(es) across ${pagesFetched} page(s) (${noWebsiteCount} without a website listed).`
    );

    return {
      results: collected,
      pagination: {
        page: 1,
        pageSize: collected.length || 20,
        totalItems: collected.length,
        totalPages: pagesFetched,
        hasMore: Boolean(nextPageToken),
        nextCursor: nextPageToken,
      },
      rawCount,
      attribution: GOOGLE_PLACES_METADATA.attribution,
      notes,
      isLiveApi: true,
      providerMetadata: {
        queryExecuted: textQuery,
        pagesFetched,
        noWebsiteCount,
      },
    };
  }

  public normalizeResult(raw: unknown, retrievedAt: string): StandardizedConnectorResult | null {
    return this.normalizePlaceItem(raw as GooglePlaceItem, retrievedAt, {});
  }

  private normalizePlaceItem(
    place: GooglePlaceItem,
    retrievedAt: string,
    fallback: { countryCode?: string; city?: string; region?: string }
  ): StandardizedConnectorResult | null {
    const placeId = place?.id?.trim();
    const displayName = place?.displayName?.text?.trim();
    if (!placeId || !displayName) return null;

    const addr = extractAddressFromComponents(place.addressComponents, fallback.countryCode);
    const cCode = (addr.countryCode || fallback.countryCode || 'US').toUpperCase();
    const countryRef = getCountryByCode(cCode);
    const country = addr.country || countryRef?.name || 'International';
    // Keep the place's real city/region from Google addressComponents instead of stamping
    // the search fallback onto out-of-city places (e.g. Tiruppur or Hyderabad).
    const city = addr.city || undefined;
    const region = addr.region || undefined;

    const website = place.websiteUri?.trim() || undefined;
    const domain = normalizeHostDomain(website);
    const socialFromWebsite = extractSocialLinkFromWebsiteUrl(website);
    const phone = (place.internationalPhoneNumber || place.nationalPhoneNumber || '').trim() || undefined;

    const lat = place.location?.latitude;
    const lon = place.location?.longitude;
    const hasCoords = typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon);

    const categoryName = place.primaryTypeDisplayName?.text?.trim() || 'Local Business';
    const googleMapsUrl = place.googleMapsUri?.trim() || `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
    const hasWebsite = Boolean(website || domain);

    const identifiers: StandardizedConnectorResult['company']['identifiers'] = [];
    if (domain && !isSharedPlatformDomain(domain)) {
      identifiers.push({
        type: 'DOMAIN',
        value: domain,
        countryCode: cCode,
        source: this.id,
        status: 'discovered',
        verified: false,
      });
    }
    if (phone) {
      identifiers.push({
        type: 'PHONE',
        value: phone,
        countryCode: cCode,
        source: this.id,
        status: 'discovered',
        verified: false,
      });
    }

    const signals: string[] = ['Google Maps Places API (New) Live Business Listing'];
    let score = 58;
    if (addr.street || place.formattedAddress) {
      score += 8;
      signals.push('Verified Google Maps Address');
    }
    if (phone) {
      score += 8;
      signals.push('Public Phone Listed on Google Maps');
    }
    if (hasWebsite) {
      score += 6;
      signals.push('Website Listed on Google Maps');
    } else {
      signals.push('No Website Listed on Google Maps');
    }
    if (typeof place.rating === 'number' && Number.isFinite(place.rating)) {
      const ratingNote =
        typeof place.userRatingCount === 'number'
          ? `Google Rating ${place.rating.toFixed(1)}/5 (${place.userRatingCount} reviews)`
          : `Google Rating ${place.rating.toFixed(1)}/5`;
      signals.push(ratingNote);
      if (place.userRatingCount && place.userRatingCount >= 5) score += 5;
    }

    return {
      providerId: this.id,
      providerName: GOOGLE_PLACES_METADATA.name,
      sourceCategory: 'maps_geo',
      accessMode: 'live_api',
      countryCode: cCode,
      externalSourceId: placeId,
      company: {
        companyName: displayName,
        companyStatus: mapBusinessStatus(place.businessStatus),
        website,
        domain,
        phone,
        emailStatus: 'unavailable',
        address: {
          street: addr.street || place.formattedAddress || undefined,
          city,
          region,
          postalCode: addr.postalCode,
          country,
          countryCode: cCode,
        },
        socialLinks: Object.keys(socialFromWebsite).length > 0 ? socialFromWebsite : undefined,
        coordinates: hasCoords ? { lat: lat!, lon: lon! } : undefined,
        industry: categoryName,
        category: categoryName,
        identifiers,
        tags: [
          cCode,
          'Google Maps',
          categoryName,
          hasWebsite ? 'Has Website' : 'No Website Listed',
        ].filter(Boolean),
        rawSource: {
          sourceName: 'Google Maps Places API (New)',
          providerId: placeId,
          url: googleMapsUrl,
          retrievedAt,
          license: GOOGLE_PLACES_METADATA.license,
          attribution: GOOGLE_PLACES_METADATA.attribution,
        },
      },
      sourceUrl: googleMapsUrl,
      retrievedAt,
      dataFreshness: {
        lastUpdatedAt: retrievedAt,
        freshnessNote: 'Live Google Places API (New) result — refresh via Google Place ID per Google Maps Platform ToS',
        isRealtime: true,
      },
      verificationStatus: 'directory_listed',
      confidence: {
        supported: true,
        score: Math.min(score, 88),
        signals,
      },
      providerMetadata: {
        googlePlaceId: placeId,
        googleMapsUri: googleMapsUrl,
        formattedAddress: place.formattedAddress,
        businessStatus: place.businessStatus,
        rating: place.rating,
        userRatingCount: place.userRatingCount,
        websitePresence: hasWebsite ? 'has_website' : 'no_website_listed',
      },
    };
  }

  public classifyError(error: unknown): ClassifiedConnectorError {
    return classifyConnectorError(error, this.id);
  }

  public getHealth(state: ConnectorRuntimeState): ConnectorHealthReport {
    return connectorRegistry.computeHealthReport(this, state);
  }
}
