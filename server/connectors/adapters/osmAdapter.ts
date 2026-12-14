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

interface NominatimResult {
  place_id: number;
  osm_id: number;
  osm_type: string;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  class?: string;
  type?: string;
  address?: {
    road?: string;
    house_number?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    postcode?: string;
    country?: string;
    country_code?: string;
  };
  extratags?: {
    website?: string;
    'contact:website'?: string;
    phone?: string;
    'contact:phone'?: string;
    email?: string;
    'contact:email'?: string;
  };
}

interface PhotonFeature {
  type: 'Feature';
  geometry?: {
    type?: string;
    coordinates?: [number, number]; // [lon, lat]
  };
  properties?: {
    osm_id?: number;
    osm_type?: string; // 'N' | 'W' | 'R'
    osm_key?: string;
    osm_value?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
    locality?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
    countrycode?: string;
  };
}

interface PhotonResponse {
  type?: string;
  features?: PhotonFeature[];
}

interface CountryGeoHubs {
  /** [minLon, minLat, maxLon, maxLat] */
  bbox: [number, number, number, number];
  hubs: Array<{ name: string; lat: number; lon: number }>;
}

/**
 * Commercial metro hubs & bounding boxes for fast, high-recall OpenStreetMap Photon
 * country-wide business discovery across major global markets.
 */
const COUNTRY_GEO_HUBS: Record<string, CountryGeoHubs> = {
  IN: {
    bbox: [68.1, 6.7, 97.4, 35.5],
    hubs: [
      { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
      { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
      { name: 'New Delhi', lat: 28.6139, lon: 77.209 },
      { name: 'Hyderabad', lat: 17.385, lon: 78.4867 },
      { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
    ],
  },
  US: {
    bbox: [-125.0, 24.4, -66.9, 49.4],
    hubs: [
      { name: 'New York', lat: 40.7128, lon: -74.006 },
      { name: 'San Francisco', lat: 37.7749, lon: -122.4194 },
      { name: 'Chicago', lat: 41.8781, lon: -87.6298 },
      { name: 'Austin', lat: 30.2672, lon: -97.7431 },
    ],
  },
  GB: {
    bbox: [-8.6, 49.8, 1.8, 60.9],
    hubs: [
      { name: 'London', lat: 51.5074, lon: -0.1278 },
      { name: 'Manchester', lat: 53.4808, lon: -2.2426 },
      { name: 'Birmingham', lat: 52.4862, lon: -1.8904 },
      { name: 'Edinburgh', lat: 55.9533, lon: -3.1883 },
    ],
  },
  DE: {
    bbox: [5.8, 47.2, 15.1, 55.1],
    hubs: [
      { name: 'Berlin', lat: 52.52, lon: 13.405 },
      { name: 'Munich', lat: 48.1351, lon: 11.582 },
      { name: 'Hamburg', lat: 53.5511, lon: 9.9937 },
      { name: 'Frankfurt', lat: 50.1109, lon: 8.6821 },
    ],
  },
  FR: {
    bbox: [-5.2, 41.3, 9.6, 51.1],
    hubs: [
      { name: 'Paris', lat: 48.8566, lon: 2.3522 },
      { name: 'Lyon', lat: 45.764, lon: 4.8357 },
      { name: 'Marseille', lat: 43.2965, lon: 5.3698 },
      { name: 'Toulouse', lat: 43.6047, lon: 1.4442 },
    ],
  },
  CA: {
    bbox: [-141.0, 41.7, -52.6, 70.0],
    hubs: [
      { name: 'Toronto', lat: 43.6532, lon: -79.3832 },
      { name: 'Vancouver', lat: 49.2827, lon: -123.1207 },
      { name: 'Montreal', lat: 45.5017, lon: -73.5673 },
      { name: 'Calgary', lat: 51.0447, lon: -114.0719 },
    ],
  },
  AU: {
    bbox: [112.9, -43.7, 153.7, -10.6],
    hubs: [
      { name: 'Sydney', lat: -33.8688, lon: 151.2093 },
      { name: 'Melbourne', lat: -37.8136, lon: 144.9631 },
      { name: 'Brisbane', lat: -27.4698, lon: 153.0251 },
      { name: 'Perth', lat: -31.9505, lon: 115.8605 },
    ],
  },
  SG: {
    bbox: [103.6, 1.15, 104.1, 1.48],
    hubs: [{ name: 'Singapore', lat: 1.3521, lon: 103.8198 }],
  },
  AE: {
    bbox: [51.5, 22.6, 56.4, 26.1],
    hubs: [
      { name: 'Dubai', lat: 25.2048, lon: 55.2708 },
      { name: 'Abu Dhabi', lat: 24.4539, lon: 54.3773 },
      { name: 'Sharjah', lat: 25.3463, lon: 55.4209 },
    ],
  },
  NO: {
    bbox: [4.5, 57.9, 31.2, 71.2],
    hubs: [
      { name: 'Oslo', lat: 59.9139, lon: 10.7522 },
      { name: 'Bergen', lat: 60.3913, lon: 5.3221 },
      { name: 'Trondheim', lat: 63.4305, lon: 10.3951 },
      { name: 'Stavanger', lat: 58.97, lon: 5.7331 },
    ],
  },
  SE: {
    bbox: [10.9, 55.3, 24.2, 69.1],
    hubs: [
      { name: 'Stockholm', lat: 59.3293, lon: 18.0686 },
      { name: 'Gothenburg', lat: 57.7089, lon: 11.9746 },
      { name: 'Malmo', lat: 55.605, lon: 13.0038 },
    ],
  },
  DK: {
    bbox: [8.0, 54.5, 15.2, 57.8],
    hubs: [
      { name: 'Copenhagen', lat: 55.6761, lon: 12.5683 },
      { name: 'Aarhus', lat: 56.1629, lon: 10.2039 },
    ],
  },
  FI: {
    bbox: [20.5, 59.7, 31.6, 70.1],
    hubs: [
      { name: 'Helsinki', lat: 60.1699, lon: 24.9384 },
      { name: 'Tampere', lat: 61.4978, lon: 23.761 },
      { name: 'Espoo', lat: 60.2055, lon: 24.6559 },
    ],
  },
  NL: {
    bbox: [3.3, 50.7, 7.3, 53.6],
    hubs: [
      { name: 'Amsterdam', lat: 52.3676, lon: 4.9041 },
      { name: 'Rotterdam', lat: 51.9244, lon: 4.4777 },
      { name: 'Utrecht', lat: 52.0907, lon: 5.1214 },
    ],
  },
  ES: {
    bbox: [-9.4, 35.9, 4.4, 43.8],
    hubs: [
      { name: 'Madrid', lat: 40.4168, lon: -3.7038 },
      { name: 'Barcelona', lat: 41.3874, lon: 2.1686 },
      { name: 'Valencia', lat: 39.4699, lon: -0.3763 },
    ],
  },
  IT: {
    bbox: [6.6, 36.6, 18.6, 47.1],
    hubs: [
      { name: 'Milan', lat: 45.4642, lon: 9.19 },
      { name: 'Rome', lat: 41.9028, lon: 12.4964 },
      { name: 'Turin', lat: 45.0703, lon: 7.6869 },
    ],
  },
  PL: {
    bbox: [14.1, 49.0, 24.2, 54.9],
    hubs: [
      { name: 'Warsaw', lat: 52.2297, lon: 21.0122 },
      { name: 'Krakow', lat: 50.0647, lon: 19.945 },
      { name: 'Wroclaw', lat: 51.1079, lon: 17.0385 },
    ],
  },
  CH: {
    bbox: [5.9, 45.8, 10.5, 47.8],
    hubs: [
      { name: 'Zurich', lat: 47.3769, lon: 8.5417 },
      { name: 'Geneva', lat: 46.2044, lon: 6.1432 },
      { name: 'Basel', lat: 47.5596, lon: 7.5886 },
    ],
  },
  IE: {
    bbox: [-10.5, 51.4, -5.9, 55.4],
    hubs: [
      { name: 'Dublin', lat: 53.3498, lon: -6.2603 },
      { name: 'Cork', lat: 51.8985, lon: -8.4756 },
    ],
  },
  BR: {
    bbox: [-74.0, -33.8, -34.7, 5.3],
    hubs: [
      { name: 'Sao Paulo', lat: -23.5505, lon: -46.6333 },
      { name: 'Rio de Janeiro', lat: -22.9068, lon: -43.1729 },
      { name: 'Belo Horizonte', lat: -19.9167, lon: -43.9345 },
    ],
  },
  JP: {
    bbox: [129.4, 30.9, 145.8, 45.6],
    hubs: [
      { name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
      { name: 'Osaka', lat: 34.6937, lon: 135.5023 },
      { name: 'Yokohama', lat: 35.4437, lon: 139.638 },
    ],
  },
  KR: {
    bbox: [125.0, 33.1, 130.9, 38.6],
    hubs: [
      { name: 'Seoul', lat: 37.5665, lon: 126.978 },
      { name: 'Busan', lat: 35.1796, lon: 129.0756 },
    ],
  },
  NZ: {
    bbox: [166.4, -47.3, 178.6, -34.3],
    hubs: [
      { name: 'Auckland', lat: -36.8485, lon: 174.7633 },
      { name: 'Wellington', lat: -41.2865, lon: 174.7762 },
    ],
  },
  MX: {
    bbox: [-118.4, 14.5, -86.7, 32.7],
    hubs: [
      { name: 'Mexico City', lat: 19.4326, lon: -99.1332 },
      { name: 'Monterrey', lat: 25.6866, lon: -100.3161 },
      { name: 'Guadalajara', lat: 20.6597, lon: -103.3496 },
    ],
  },
  ZA: {
    bbox: [16.4, -34.9, 32.9, -22.1],
    hubs: [
      { name: 'Johannesburg', lat: -26.2041, lon: 28.0473 },
      { name: 'Cape Town', lat: -33.9249, lon: 18.4241 },
    ],
  },
  SA: {
    bbox: [34.5, 16.3, 55.7, 32.2],
    hubs: [
      { name: 'Riyadh', lat: 24.7136, lon: 46.6753 },
      { name: 'Jeddah', lat: 21.4858, lon: 39.1925 },
    ],
  },
  ID: {
    bbox: [95.0, -11.0, 141.0, 6.0],
    hubs: [
      { name: 'Jakarta', lat: -6.2088, lon: 106.8456 },
      { name: 'Surabaya', lat: -7.2575, lon: 112.7521 },
      { name: 'Bandung', lat: -6.9175, lon: 107.6191 },
    ],
  },
  MY: {
    bbox: [99.6, 0.8, 119.3, 7.4],
    hubs: [
      { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
      { name: 'Penang', lat: 5.4141, lon: 100.3288 },
    ],
  },
  TH: {
    bbox: [97.3, 5.6, 105.7, 20.5],
    hubs: [
      { name: 'Bangkok', lat: 13.7563, lon: 100.5018 },
      { name: 'Chiang Mai', lat: 18.7883, lon: 98.9853 },
    ],
  },
  PH: {
    bbox: [116.9, 4.6, 126.6, 21.1],
    hubs: [
      { name: 'Manila', lat: 14.5995, lon: 120.9842 },
      { name: 'Cebu', lat: 10.3157, lon: 123.8854 },
    ],
  },
  VN: {
    bbox: [102.1, 8.4, 109.5, 23.4],
    hubs: [
      { name: 'Ho Chi Minh City', lat: 10.8231, lon: 106.6297 },
      { name: 'Hanoi', lat: 21.0285, lon: 105.8542 },
    ],
  },
  BE: {
    bbox: [2.5, 49.4, 6.4, 51.6],
    hubs: [
      { name: 'Brussels', lat: 50.8503, lon: 4.3517 },
      { name: 'Antwerp', lat: 51.2194, lon: 4.4025 },
    ],
  },
  AT: {
    bbox: [9.5, 46.3, 17.2, 49.1],
    hubs: [
      { name: 'Vienna', lat: 48.2082, lon: 16.3738 },
      { name: 'Graz', lat: 47.0707, lon: 15.4395 },
    ],
  },
  PT: {
    bbox: [-9.6, 36.9, -6.1, 42.2],
    hubs: [
      { name: 'Lisbon', lat: 38.7223, lon: -9.1393 },
      { name: 'Porto', lat: 41.1579, lon: -8.6291 },
    ],
  },
  TR: {
    bbox: [25.6, 35.8, 44.9, 42.2],
    hubs: [
      { name: 'Istanbul', lat: 41.0082, lon: 28.9784 },
      { name: 'Ankara', lat: 39.9334, lon: 32.8597 },
    ],
  },
  PK: {
    bbox: [60.8, 23.6, 77.9, 37.1],
    hubs: [
      { name: 'Karachi', lat: 24.8607, lon: 67.0011 },
      { name: 'Lahore', lat: 31.5204, lon: 74.3587 },
      { name: 'Islamabad', lat: 33.6844, lon: 73.0479 },
    ],
  },
  BD: {
    bbox: [88.0, 20.6, 92.7, 26.7],
    hubs: [
      { name: 'Dhaka', lat: 23.8103, lon: 90.4125 },
      { name: 'Chittagong', lat: 22.3569, lon: 91.7832 },
    ],
  },
  NG: {
    bbox: [2.6, 4.2, 14.7, 13.9],
    hubs: [
      { name: 'Lagos', lat: 6.5244, lon: 3.3792 },
      { name: 'Abuja', lat: 9.0765, lon: 7.3986 },
    ],
  },
  KE: {
    bbox: [33.9, -4.8, 41.9, 5.1],
    hubs: [
      { name: 'Nairobi', lat: -1.2921, lon: 36.8219 },
      { name: 'Mombasa', lat: -4.0435, lon: 39.6682 },
    ],
  },
  EG: {
    bbox: [24.7, 22.0, 36.9, 31.7],
    hubs: [
      { name: 'Cairo', lat: 30.0444, lon: 31.2357 },
      { name: 'Alexandria', lat: 31.2001, lon: 29.9187 },
    ],
  },
};

const BUSINESS_OSM_KEYS = new Set([
  'amenity',
  'shop',
  'office',
  'tourism',
  'craft',
  'healthcare',
  'industrial',
  'commercial',
  'leisure',
  'building',
]);

/** Generic single-word OSM tags that should not be returned as standalone company names */
const GENERIC_PLACEHOLDER_NAMES = new Set([
  'restaurant',
  'cafe',
  'coffee',
  'bakery',
  'clinic',
  'hospital',
  'pharmacy',
  'hotel',
  'shop',
  'store',
  'office',
  'company',
  'business',
  'bank',
  'atm',
  'salon',
  'gym',
  'school',
  'college',
  'university',
  'factory',
  'warehouse',
  'supermarket',
  'market',
  'mall',
  'bar',
  'pub',
  'dental',
  'doctor',
  'dentist',
  'software',
  'agency',
  'logistics',
  'textile',
  'garage',
  'parking',
  'fuel',
  'petrol',
]);

const OSM_METADATA: ConnectorMetadata = {
  id: 'conn-osm',
  name: 'OpenStreetMap Commercial POI & Photon',
  shortName: 'OpenStreetMap POI',
  version: '4.1.0',
  sourceCategory: 'maps_geo',
  accessMode: 'public_directory',
  description:
    'Global crowdsourced street-level business directory powered by OpenStreetMap Photon POI search & Nominatim across 195 countries. Surfaces real local shops, offices, restaurants, clinics, hotels, factories, and service providers (not an official corporate registry).',
  supportedCountries: [],
  supportsAllCountries: true,
  supportsRegionFilter: true,
  supportsCityFilter: true,
  supportsPostalCodeFilter: true,
  supportsRadiusFilter: true,
  supportsIndustryFilter: true,
  supportedIdentifierTypes: ['DOMAIN', 'PHONE', 'EMAIL'],
  capabilities: ['company_search', 'poi_search', 'connection_test'],
  credentialRequirements: {
    authType: 'none_open',
    required: false,
    fields: [],
    envFallbackKeys: [],
    setupInstructions:
      'Public OpenStreetMap Photon & Nominatim endpoints. Requires compliant HTTP User-Agent and polite request spacing.',
    obtainKeyUrl: 'https://operations.osmfoundation.org/policies/nominatim/',
  },
  executionPolicy: {
    timeoutMs: 15000,
    maxRetries: 1,
    baseBackoffMs: 1000,
    maxBackoffMs: 4000,
    maxConcurrency: 2,
    rateLimit: {
      maxRequests: 2,
      windowMs: 1100,
      note: 'Polite spacing for OpenStreetMap Photon & Nominatim Usage Policy',
      waitOnLimit: true,
    },
    defaultPageSize: 50,
    maxPageSize: 200,
    dedupeWindowMs: 5000,
  },
  attribution: '© OpenStreetMap contributors (ODbL 1.0)',
  license: 'Open Data Commons Open Database License (ODbL 1.0)',
  homepageUrl: 'https://www.openstreetmap.org',
};

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeHostDomain(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw.trim()}`);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return raw.trim().toLowerCase().replace(/^www\./, '').split('/')[0] || undefined;
  }
}

function mapPhotonOsmType(osmType?: string): string {
  if (!osmType) return 'node';
  const upper = osmType.toUpperCase();
  if (upper === 'N' || upper === 'NODE') return 'node';
  if (upper === 'W' || upper === 'WAY') return 'way';
  if (upper === 'R' || upper === 'RELATION') return 'relation';
  return 'node';
}

function isSpecificBusinessName(rawName: string | undefined, osmValue?: string): boolean {
  if (!rawName) return false;
  const cleaned = rawName.trim();
  if (cleaned.length < 2) return false;
  const lower = cleaned.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!lower) return cleaned.length >= 2; // Allow non-Latin scripts (Hindi, Arabic, Japanese, etc.)
  if (GENERIC_PLACEHOLDER_NAMES.has(lower)) return false;
  if (osmValue && lower === osmValue.toLowerCase().replace(/_/g, ' ')) return false;
  return true;
}

export class OsmConnector implements IConnector {
  public readonly id = 'conn-osm';

  constructor(private readonly fetchFnOverride?: typeof fetch) {}

  private getFetch(): typeof fetch {
    return this.fetchFnOverride || fetch;
  }

  public getMetadata(): ConnectorMetadata {
    return OSM_METADATA;
  }

  public async validateConnection(context: ConnectorExecutionContext): Promise<ConnectionValidationResult> {
    const start = Date.now();
    const checkedAt = new Date().toISOString();
    try {
      const response = await this.getFetch()('https://nominatim.openstreetmap.org/status.php?format=json', {
        headers: {
          Accept: 'application/json',
          'User-Agent': context.userAgent,
        },
        signal: context.signal,
      });

      const latencyMs = Date.now() - start;
      if (!response.ok) {
        const httpClass = classifyHttpStatus(response.status);
        return {
          ok: false,
          healthState: httpClass.category === 'rate_limited' ? 'rate_limited' : 'temporarily_unavailable',
          latencyMs,
          isLiveApi: true,
          errorCategory: httpClass.category,
          message: `OpenStreetMap status endpoint returned HTTP ${response.status}.`,
          checkedAt,
        };
      }

      return {
        ok: true,
        healthState: 'operational',
        latencyMs,
        isLiveApi: true,
        message: `OpenStreetMap Photon & Nominatim reachable (${latencyMs}ms).`,
        checkedAt,
      };
    } catch (err) {
      const classified = this.classifyError(err);
      return {
        ok: false,
        healthState: 'temporarily_unavailable',
        latencyMs: Date.now() - start,
        isLiveApi: true,
        errorCategory: classified.category,
        message: classified.safeMessage,
        checkedAt,
      };
    }
  }

  private async queryPhoton(
    params: {
      q: string;
      limit: number;
      lat?: number;
      lon?: number;
      bbox?: [number, number, number, number];
    },
    context: ConnectorExecutionContext
  ): Promise<PhotonFeature[]> {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', params.q);
    url.searchParams.set('limit', String(Math.min(50, Math.max(10, params.limit))));
    if (typeof params.lat === 'number' && typeof params.lon === 'number') {
      url.searchParams.set('lat', params.lat.toFixed(4));
      url.searchParams.set('lon', params.lon.toFixed(4));
    }
    if (params.bbox) {
      url.searchParams.set('bbox', params.bbox.join(','));
    }

    const perCallSignal = AbortSignal.any
      ? AbortSignal.any([context.signal, AbortSignal.timeout(6500)])
      : context.signal;

    const response = await this.getFetch()(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': context.userAgent,
      },
      signal: perCallSignal,
    });

    if (!response.ok) return [];
    const ct = (response.headers.get('content-type') || '').toLowerCase();
    const text = await response.text();
    if (!text || (!ct.includes('json') && !text.trim().startsWith('{'))) {
      return [];
    }
    try {
      const parsed = JSON.parse(text) as PhotonResponse;
      return Array.isArray(parsed.features) ? parsed.features : [];
    } catch {
      return [];
    }
  }

  public async search(
    request: ConnectorSearchRequest,
    context: ConnectorExecutionContext
  ): Promise<ConnectorSearchResponse> {
    const domainFilter = normalizeHostDomain(request.domain || request.website);
    const industryTerm = (request.industry || request.category || request.businessType || '').trim();
    const baseQuery = request.query?.trim() || industryTerm || domainFilter || '';
    if (!baseQuery) {
      throw new ConnectorError({
        category: 'invalid_request',
        providerId: this.id,
        message: 'Search query cannot be empty.',
      });
    }

    const countryCode =
      request.countryCode && request.countryCode.trim().length === 2 && request.countryCode.toUpperCase() !== 'GLOBAL'
        ? request.countryCode.trim().toUpperCase()
        : undefined;
    const countryRef = countryCode ? getCountryByCode(countryCode) : undefined;
    const targetLimit = Math.min(
      OSM_METADATA.executionPolicy.maxPageSize,
      Math.max(25, request.pageSize || OSM_METADATA.executionPolicy.defaultPageSize)
    );
    const postalFilter = request.postalCode?.trim().toLowerCase().replace(/\s+/g, '');
    const cityFilter = request.city?.trim();
    const regionFilter = request.region?.trim();
    const hasCoords =
      request.coordinates &&
      Number.isFinite(request.coordinates.lat) &&
      Number.isFinite(request.coordinates.lon);
    const radiusKm =
      typeof request.radiusKm === 'number' && Number.isFinite(request.radiusKm) && request.radiusKm > 0
        ? Math.min(250, request.radiusKm)
        : undefined;

    const retrievedAt = new Date().toISOString();
    const notes: string[] = [];
    const collected: StandardizedConnectorResult[] = [];
    const seenOsmIds = new Set<string>();
    const seenNameCity = new Set<string>();
    let rawCount = 0;

    const addResult = (res: StandardizedConnectorResult | null) => {
      if (!res) return;
      if (countryCode && res.countryCode && res.countryCode.toUpperCase() !== countryCode) {
        return;
      }
      if (postalFilter && res.company.address?.postalCode) {
        const itemPost = res.company.address.postalCode.toLowerCase().replace(/\s+/g, '');
        if (!itemPost.startsWith(postalFilter) && !itemPost.includes(postalFilter)) {
          return;
        }
      }
      if (domainFilter) {
        const itemDom = normalizeHostDomain(res.company.domain || res.company.website);
        if (!itemDom || (!itemDom.includes(domainFilter) && !domainFilter.includes(itemDom))) {
          return;
        }
      }
      if (hasCoords && radiusKm && res.company.coordinates) {
        const dist = haversineDistanceKm(
          request.coordinates!.lat,
          request.coordinates!.lon,
          res.company.coordinates.lat,
          res.company.coordinates.lon
        );
        if (dist > radiusKm) return;
      }
      if (seenOsmIds.has(res.externalSourceId)) return;
      const nameCityKey = `${res.company.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}|${(
        res.company.address?.city || ''
      )
        .toLowerCase()
        .trim()}`;
      if (nameCityKey.length > 3 && seenNameCity.has(nameCityKey)) return;

      seenOsmIds.add(res.externalSourceId);
      if (nameCityKey.length > 3) seenNameCity.add(nameCityKey);
      collected.push(res);
    };

    // ------------------------------------------------------------------
    // 1. High-recall OpenStreetMap Photon POI discovery
    //    (fast street-level business search across major hubs or target city)
    // ------------------------------------------------------------------
    if (!domainFilter && !context.signal.aborted) {
      const geoInfo = countryCode ? COUNTRY_GEO_HUBS[countryCode] : undefined;
      const photonJobs: Array<{
        q: string;
        lat?: number;
        lon?: number;
        bbox?: [number, number, number, number];
        label: string;
      }> = [];

      if (hasCoords) {
        const { lat, lon } = request.coordinates!;
        const rKm = radiusKm || 50;
        const latDelta = rKm / 111.32;
        const cosLat = Math.max(0.1, Math.abs(Math.cos((lat * Math.PI) / 180)));
        const lonDelta = rKm / (111.32 * cosLat);
        photonJobs.push({
          q: baseQuery,
          lat,
          lon,
          bbox: [
            Math.max(-180, lon - lonDelta),
            Math.max(-90, lat - latDelta),
            Math.min(180, lon + lonDelta),
            Math.min(90, lat + latDelta),
          ],
          label: 'coordinates',
        });
      } else if (cityFilter) {
        // Resolve matching hub coords if city matches a known hub, otherwise bias with city query
        const matchedHub = geoInfo?.hubs.find(
          (h) =>
            h.name.toLowerCase() === cityFilter.toLowerCase() ||
            cityFilter.toLowerCase().includes(h.name.toLowerCase()) ||
            (countryCode === 'IN' && cityFilter.toLowerCase() === 'bangalore' && h.name === 'Bengaluru') ||
            (countryCode === 'IN' && cityFilter.toLowerCase() === 'delhi' && h.name === 'New Delhi')
        );
        if (matchedHub) {
          photonJobs.push({
            q: baseQuery,
            lat: matchedHub.lat,
            lon: matchedHub.lon,
            bbox: geoInfo?.bbox,
            label: matchedHub.name,
          });
        }
        photonJobs.push({
          q: `${baseQuery} ${cityFilter}`,
          bbox: geoInfo?.bbox,
          label: cityFilter,
        });
      } else if (geoInfo && geoInfo.hubs.length > 0) {
        // Country-wide search: scan major commercial metro hubs in this country
        const hubLimit = targetLimit >= 100 ? Math.min(4, geoInfo.hubs.length) : Math.min(3, geoInfo.hubs.length);
        for (const hub of geoInfo.hubs.slice(0, hubLimit)) {
          photonJobs.push({
            q: baseQuery,
            lat: hub.lat,
            lon: hub.lon,
            bbox: geoInfo.bbox,
            label: hub.name,
          });
        }
      } else {
        // Any other of the 195 sovereign countries or GLOBAL
        const q = countryRef?.name ? `${baseQuery} ${countryRef.name}` : baseQuery;
        photonJobs.push({ q, label: countryRef?.name || 'global' });
      }

      let photonSuccessHubs = 0;
      const cityFilterLower = cityFilter?.toLowerCase();

      // Run Photon hub lookups in small batches (2 at a time) to stay fast & polite
      for (let i = 0; i < photonJobs.length && collected.length < targetLimit && !context.signal.aborted; i += 2) {
        const batch = photonJobs.slice(i, i + 2);
        const batchResults = await Promise.allSettled(
          batch.map((job) =>
            this.queryPhoton(
              {
                q: job.q,
                limit: 50,
                lat: job.lat,
                lon: job.lon,
                bbox: job.bbox,
              },
              context
            )
          )
        );

        for (const outcome of batchResults) {
          if (outcome.status !== 'fulfilled') continue;
          const features = outcome.value;
          if (features.length > 0) photonSuccessHubs++;
          rawCount += features.length;

          for (const feat of features) {
            const p = feat.properties;
            if (!p || !p.osm_id) continue;
            if (!p.osm_key || !BUSINESS_OSM_KEYS.has(p.osm_key)) continue;
            if (!isSpecificBusinessName(p.name, p.osm_value)) continue;

            // If user specified a city filter, prefer businesses in that city/state/district
            if (cityFilterLower) {
              const locBlob = [p.city, p.district, p.locality, p.county, p.state]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
              if (locBlob && !locBlob.includes(cityFilterLower) && !(cityFilterLower === 'bangalore' && locBlob.includes('bengaluru')) && !(cityFilterLower === 'bengaluru' && locBlob.includes('bangalore'))) {
                continue;
              }
            }

            const normalized = this.normalizePhotonFeature(feat, retrievedAt, {
              countryCode,
              city: cityFilter,
              region: regionFilter,
            });
            addResult(normalized);
          }
        }
      }

      if (photonSuccessHubs > 0 && collected.length > 0) {
        notes.push(
          `OpenStreetMap Photon discovered ${collected.length} street-level commercial POI(s) across ${photonSuccessHubs} hub(s).`
        );
      }
    }

    const wantsWebsitePresenceCheck =
      request.filters?.websiteFilter === 'without_website' ||
      request.filters?.websiteFilter === 'with_website';

    // ------------------------------------------------------------------
    // 2. OpenStreetMap Nominatim complement / fallback
    //    (adds extratags website/phone/email & acts as fallback if Photon yields few results)
    // ------------------------------------------------------------------
    if (
      (collected.length < Math.min(targetLimit, 40) || Boolean(domainFilter) || wantsWebsitePresenceCheck) &&
      !context.signal.aborted
    ) {
      const parts: string[] = [baseQuery];
      if (
        industryTerm &&
        baseQuery.toLowerCase() !== industryTerm.toLowerCase() &&
        !baseQuery.toLowerCase().includes(industryTerm.toLowerCase()) &&
        baseQuery.length <= 4
      ) {
        parts.push(industryTerm);
      }
      if (cityFilter) parts.push(cityFilter);
      if (regionFilter) parts.push(regionFilter);
      if (request.postalCode?.trim()) parts.push(request.postalCode.trim());

      const nomLimit = Math.min(40, Math.max(15, targetLimit - collected.length));
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', parts.join(', '));
      url.searchParams.set('format', 'json');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('extratags', '1');
      url.searchParams.set('limit', String(nomLimit));

      if (countryCode) {
        url.searchParams.set('countrycodes', countryCode.toLowerCase());
      }

      if (hasCoords && radiusKm) {
        const { lat, lon } = request.coordinates!;
        const latDelta = radiusKm / 111.32;
        const cosLat = Math.max(0.1, Math.abs(Math.cos((lat * Math.PI) / 180)));
        const lonDelta = radiusKm / (111.32 * cosLat);
        const west = Math.max(-180, lon - lonDelta).toFixed(5);
        const east = Math.min(180, lon + lonDelta).toFixed(5);
        const north = Math.min(90, lat + latDelta).toFixed(5);
        const south = Math.max(-90, lat - latDelta).toFixed(5);
        url.searchParams.set('viewbox', `${west},${north},${east},${south}`);
        url.searchParams.set('bounded', '1');
        notes.push(`Applied geographic bounding viewbox (~${radiusKm}km around ${lat.toFixed(3)}, ${lon.toFixed(3)}).`);
      } else if (radiusKm && !hasCoords) {
        notes.push(
          `Radius filter (${radiusKm}km) requires coordinates for strict Nominatim viewbox bounding; executed keyword/location search.`
        );
      }

      try {
        const response = await this.getFetch()(url.toString(), {
          headers: {
            Accept: 'application/json',
            'User-Agent': context.userAgent,
          },
          signal: context.signal,
        });

        if (!response.ok) {
          if (collected.length === 0) {
            const httpClass = classifyHttpStatus(response.status);
            throw new ConnectorError({
              category: httpClass.category,
              providerId: this.id,
              httpStatus: response.status,
              retryable: httpClass.retryable,
              message: `OpenStreetMap Nominatim returned HTTP ${response.status}: ${response.statusText}`,
              remediationHint: httpClass.remediationHint,
            });
          }
        } else {
          let items: NominatimResult[] = [];
          try {
            items = (await response.json()) as NominatimResult[];
          } catch {
            if (collected.length === 0) {
              throw new ConnectorError({
                category: 'invalid_response',
                providerId: this.id,
                retryable: false,
                message: 'OpenStreetMap Nominatim returned malformed JSON response.',
              });
            }
          }

          if (Array.isArray(items)) {
            rawCount += items.length;
            for (const item of items) {
              const hasSpecificName = isSpecificBusinessName(item.name, item.type);
              const isPlacePOI = Boolean(item.class && BUSINESS_OSM_KEYS.has(item.class));
              if (!hasSpecificName && !isPlacePOI) continue;
              const normalized = this.normalizeNominatimItem(item, retrievedAt, {
                countryCode,
                city: cityFilter,
                region: regionFilter,
              });
              addResult(normalized);
            }
          }
        }
      } catch (err) {
        if (collected.length === 0) {
          throw err;
        }
      }
    }

    const finalResults = collected.slice(0, targetLimit);

    return {
      results: finalResults,
      pagination: {
        page: 1,
        pageSize: targetLimit,
        totalItems: finalResults.length,
        totalPages: 1,
        hasMore: false,
      },
      rawCount,
      attribution: OSM_METADATA.attribution,
      notes,
      isLiveApi: true,
    };
  }

  public normalizeResult(raw: unknown, retrievedAt: string): StandardizedConnectorResult | null {
    return this.normalizeNominatimItem(raw as NominatimResult, retrievedAt, {});
  }

  private normalizePhotonFeature(
    feat: PhotonFeature,
    retrievedAt: string,
    fallback: { countryCode?: string; city?: string; region?: string }
  ): StandardizedConnectorResult | null {
    const p = feat.properties;
    if (!p || !p.osm_id || !p.name) return null;
    const compName = p.name.trim();
    if (!compName) return null;

    const osmType = mapPhotonOsmType(p.osm_type);
    const street = [p.housenumber, p.street].filter(Boolean).join(' ') || undefined;
    const locality = p.city || p.locality || p.district || p.county || fallback.city || undefined;
    const resolvedRegion = p.state || fallback.region || undefined;
    const postalCode = p.postcode || undefined;
    const cCode = (p.countrycode || fallback.countryCode || 'US').toUpperCase();
    const countryRef = getCountryByCode(cCode);
    const country = countryRef?.name || p.country || 'International';

    const coords = feat.geometry?.coordinates;
    const lon = Array.isArray(coords) ? Number(coords[0]) : NaN;
    const lat = Array.isArray(coords) ? Number(coords[1]) : NaN;

    const categoryName = p.osm_value
      ? p.osm_value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : p.osm_key || 'Business';

    const signals = ['Street-Level Commercial POI (OpenStreetMap Photon)'];
    let score = 45;
    if (street && locality) {
      score += 15;
      signals.push('Street Address Mapped');
    } else if (locality) {
      score += 8;
      signals.push('City Location Mapped');
    }
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      score += 5;
      signals.push('Verified Map Coordinates');
    }

    return {
      providerId: this.id,
      providerName: OSM_METADATA.name,
      sourceCategory: 'maps_geo',
      accessMode: 'public_directory',
      countryCode: cCode,
      externalSourceId: `osm-${osmType}-${p.osm_id}`,
      company: {
        companyName: compName,
        emailStatus: 'unavailable',
        address: {
          street,
          city: locality,
          region: resolvedRegion,
          postalCode,
          country,
          countryCode: cCode,
        },
        coordinates: Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined,
        industry: p.osm_key ? p.osm_key.toUpperCase() : 'COMMERCIAL',
        category: categoryName,
        identifiers: [],
        tags: [cCode, 'OpenStreetMap', categoryName].filter(Boolean),
        rawSource: {
          sourceName: 'OpenStreetMap (Photon Commercial POI)',
          providerId: `osm-${osmType}-${p.osm_id}`,
          url: `https://www.openstreetmap.org/${osmType}/${p.osm_id}`,
          retrievedAt,
          license: OSM_METADATA.license,
          attribution: OSM_METADATA.attribution,
        },
      },
      sourceUrl: `https://www.openstreetmap.org/${osmType}/${p.osm_id}`,
      retrievedAt,
      dataFreshness: {
        lastUpdatedAt: retrievedAt,
        freshnessNote: 'Live crowdsourced OpenStreetMap POI index',
        isRealtime: true,
      },
      verificationStatus: 'directory_listed',
      confidence: {
        supported: true,
        score: Math.min(score, 90),
        signals,
      },
      providerMetadata: {
        osmType,
        osmId: p.osm_id,
        osmKey: p.osm_key,
        osmValue: p.osm_value,
        websitePresence: 'unknown_not_provided',
      },
    };
  }

  private normalizeNominatimItem(
    item: NominatimResult,
    retrievedAt: string,
    fallback: { countryCode?: string; city?: string; region?: string }
  ): StandardizedConnectorResult | null {
    if (!item || !item.osm_id) return null;
    const compName = (item.name || item.display_name?.split(',')[0] || '').trim();
    if (!compName) return null;

    const addr = item.address;
    const street = [addr?.house_number, addr?.road].filter(Boolean).join(' ') || undefined;
    const locality = addr?.city || addr?.town || addr?.village || addr?.suburb || fallback.city || undefined;
    const resolvedRegion = addr?.state || fallback.region || undefined;
    const postalCode = addr?.postcode || undefined;
    const cCode = (addr?.country_code || fallback.countryCode || 'US').toUpperCase();
    const countryRef = getCountryByCode(cCode);
    const country = countryRef?.name || addr?.country || 'International';

    const website = item.extratags?.website || item.extratags?.['contact:website'];
    const phone = item.extratags?.phone || item.extratags?.['contact:phone'];
    const email = item.extratags?.email || item.extratags?.['contact:email'];

    let domain: string | undefined;
    if (website) {
      try {
        const urlObj = new URL(website.startsWith('http') ? website : `https://${website}`);
        domain = urlObj.hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        domain = undefined;
      }
    }

    const identifiers: StandardizedConnectorResult['company']['identifiers'] = [];
    if (domain) {
      identifiers.push({
        type: 'DOMAIN',
        value: domain,
        countryCode: cCode,
        source: 'osm_nominatim',
        status: 'discovered',
        verified: false,
      });
    }
    if (phone) {
      identifiers.push({
        type: 'PHONE',
        value: phone,
        countryCode: cCode,
        source: 'osm_nominatim',
        status: 'discovered',
        verified: false,
      });
    }
    if (email) {
      identifiers.push({
        type: 'EMAIL',
        value: email,
        countryCode: cCode,
        source: 'osm_nominatim',
        status: 'discovered',
        verified: false,
      });
    }

    const signals = ['Geocoded Physical Location & Coordinates (Crowdsourced Directory)'];
    let score = 40;
    if (street && locality) {
      score += 15;
      signals.push('Detailed Street Address on Map');
    }
    if (website) {
      score += 20;
      signals.push('Public Website Discovered');
    }
    if (phone) {
      score += 15;
      signals.push('Public Telephone Discovered');
    }
    if (email) {
      score += 10;
      signals.push('Direct Email Address Tagged');
    }

    const categoryName = item.type
      ? item.type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      : item.class || 'Business';

    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);

    return {
      providerId: this.id,
      providerName: OSM_METADATA.name,
      sourceCategory: 'maps_geo',
      accessMode: 'public_directory',
      countryCode: cCode,
      externalSourceId: `osm-${item.osm_type}-${item.osm_id}`,
      company: {
        companyName: compName,
        website,
        domain,
        phone,
        email,
        emailStatus: email ? 'syntax_valid' : 'unavailable',
        address: {
          street,
          city: locality,
          region: resolvedRegion,
          postalCode,
          country,
          countryCode: cCode,
        },
        coordinates: Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined,
        industry: item.class ? item.class.toUpperCase() : 'COMMERCIAL',
        category: categoryName,
        identifiers,
        tags: [cCode, 'OpenStreetMap', categoryName].filter(Boolean),
        rawSource: {
          sourceName: 'OpenStreetMap (Nominatim & POI)',
          providerId: `osm-${item.osm_type}-${item.osm_id}`,
          url: `https://www.openstreetmap.org/${item.osm_type}/${item.osm_id}`,
          retrievedAt,
          license: OSM_METADATA.license,
          attribution: OSM_METADATA.attribution,
        },
      },
      sourceUrl: `https://www.openstreetmap.org/${item.osm_type}/${item.osm_id}`,
      retrievedAt,
      dataFreshness: {
        lastUpdatedAt: retrievedAt,
        freshnessNote: 'Live crowdsourced OpenStreetMap POI index',
        isRealtime: true,
      },
      verificationStatus: 'directory_listed',
      confidence: {
        supported: true,
        score: Math.min(score, 95),
        signals,
      },
      providerMetadata: {
        placeId: item.place_id,
        osmType: item.osm_type,
        osmId: item.osm_id,
        websitePresence: website || domain ? 'has_website' : 'no_website_listed',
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
