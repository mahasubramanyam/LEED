/**
 * Global Connector Activation & Lead Discovery Improvement — Isolated Test Suite
 *
 * Strictly isolated:
 * - Zero live database connections or writes.
 * - Zero external network calls (uses deterministic mocked fetch/connectors).
 * - Zero emails or outreach actions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ConnectorRegistry,
  mapConnectorDisplayStatus,
} from '../server/connectors/core/registry.js';
import { ConnectorExecutionEngine } from '../server/connectors/core/executionEngine.js';
import { DiscoveryService } from '../server/discovery/discoveryService.js';
import { discoverCompanyDecisionMakers } from '../server/discovery/decisionMakerService.js';
import { SOCIAL_AND_PROFESSIONAL_PROVIDERS } from '../server/connectors/socialProvidersCatalog.js';
import { FrSireneConnector } from '../server/connectors/adapters/frSireneAdapter.js';
import { SgAcraConnector } from '../server/connectors/adapters/sgAcraAdapter.js';
import { BrregConnector } from '../server/connectors/adapters/brregAdapter.js';
import { GleifConnector } from '../server/connectors/adapters/gleifAdapter.js';
import { WikidataConnector } from '../server/connectors/adapters/wikidataAdapter.js';
import { AbnConnector } from '../server/connectors/adapters/abnAdapter.js';
import { CompaniesHouseConnector } from '../server/connectors/adapters/companiesHouseAdapter.js';
import { GooglePlacesConnector } from '../server/connectors/adapters/googlePlacesAdapter.js';
import type {
  ConnectorExecutionContext,
  ConnectorMetadata,
  ConnectorSearchRequest,
  ConnectorSearchResponse,
  IConnector,
} from '../server/connectors/core/types.js';

function makeContext(): ConnectorExecutionContext {
  return {
    requestId: 'test-req',
    signal: new AbortController().signal,
    timeoutMs: 5000,
    userAgent: 'LEED-Isolated-Test/1.0',
    credentials: {},
    credentialSource: 'none',
    config: {
      connectorId: 'test-connector',
      enabled: true,
    },
  };
}

function makeStubConnector(
  id: string,
  metaOverrides: Partial<ConnectorMetadata>,
  results: ConnectorSearchResponse['results']
): IConnector {
  const meta: ConnectorMetadata = {
    id,
    name: metaOverrides.name || id,
    shortName: metaOverrides.shortName || id,
    version: '1.0.0',
    description: 'Stub connector',
    sourceCategory: metaOverrides.sourceCategory || 'government_registry',
    accessMode: metaOverrides.accessMode || 'live_api',
    supportedCountries: metaOverrides.supportedCountries || [],
    supportsAllCountries: Boolean(metaOverrides.supportsAllCountries),
    supportsRegionFilter: false,
    supportsCityFilter: true,
    supportedIdentifierTypes: [],
    capabilities: ['company_search'],
    credentialRequirements: metaOverrides.credentialRequirements || {
      authType: 'none_open',
      required: false,
      fields: [],
      envFallbackKeys: [],
      setupInstructions: 'No credentials required.',
    },
    executionPolicy: {
      timeoutMs: 5000,
      maxRetries: 0,
      baseBackoffMs: 100,
      maxBackoffMs: 1000,
      maxConcurrency: 2,
      rateLimit: { maxRequests: 100, windowMs: 60000, note: 'test' },
      defaultPageSize: 25,
      maxPageSize: 50,
    },
    attribution: `${id} Attribution`,
    license: 'Open Test License',
  };

  const connector: IConnector = {
    id,
    getMetadata: () => meta,
    validateConnection: async () => ({
      ok: true,
      healthState: 'operational',
      latencyMs: 1,
      isLiveApi: true,
      message: 'ok',
      checkedAt: new Date().toISOString(),
    }),
    search: async (_req: ConnectorSearchRequest) => ({
      results,
      pagination: { page: 1, pageSize: 25, totalItems: results.length, totalPages: 1, hasMore: false },
      rawCount: results.length,
      attribution: meta.attribution,
      notes: [],
      isLiveApi: true,
    }),
    normalizeResult: (raw) => raw as any,
    classifyError: (err) => ({
      category: 'unknown_provider_error',
      retryable: false,
      safeMessage: err instanceof Error ? err.message : String(err),
    }),
    getHealth: (state) => new ConnectorRegistry().computeHealthReport(connector, state),
  };

  return connector;
}

test('Honest ConnectorDisplayStatus taxonomy never marks untested or offline-reference connectors as LIVE', () => {
  const registry = new ConnectorRegistry();
  const brreg = new BrregConnector();
  const abn = new AbnConnector();
  const ch = new CompaniesHouseConnector();
  registry.register(brreg);
  registry.register(abn);
  registry.register(ch);

  // Untested open connector -> AVAILABLE (not LIVE!)
  const brregUntested = registry.computeHealthReport(brreg, {
    enabled: true,
    credentialStatus: {
      connectorId: brreg.id,
      authType: 'none_open',
      required: false,
      configured: true,
      source: 'none_required',
      encryptionKeyConfigured: true,
    },
    totalCalls: 0,
    recentSuccessCount: 0,
    recentFailureCount: 0,
    consecutiveFailures: 0,
  });
  assert.equal(brregUntested.healthState, 'not_tested');
  assert.equal(brregUntested.displayStatus, 'AVAILABLE');

  // Verified open connector -> LIVE
  const brregVerified = registry.computeHealthReport(brreg, {
    enabled: true,
    credentialStatus: {
      connectorId: brreg.id,
      authType: 'none_open',
      required: false,
      configured: true,
      source: 'none_required',
      encryptionKeyConfigured: true,
    },
    totalCalls: 1,
    recentSuccessCount: 1,
    recentFailureCount: 0,
    consecutiveFailures: 0,
    lastSuccessAt: new Date().toISOString(),
  });
  assert.equal(brregVerified.healthState, 'operational');
  assert.equal(brregVerified.displayStatus, 'LIVE');

  // Unconfigured ABN (accessMode: offline_reference) -> OFFLINE REFERENCE ONLY
  const abnUnconfigured = registry.computeHealthReport(abn, {
    enabled: true,
    credentialStatus: {
      connectorId: abn.id,
      authType: 'api_key',
      required: true,
      configured: false,
      source: 'missing',
      encryptionKeyConfigured: true,
    },
    totalCalls: 0,
    recentSuccessCount: 0,
    recentFailureCount: 0,
    consecutiveFailures: 0,
  });
  assert.equal(abnUnconfigured.displayStatus, 'OFFLINE REFERENCE ONLY');

  // Unconfigured Companies House (accessMode: live_api) -> AUTHENTICATION REQUIRED
  const chUnconfigured = registry.computeHealthReport(ch, {
    enabled: true,
    credentialStatus: {
      connectorId: ch.id,
      authType: 'api_key',
      required: true,
      configured: false,
      source: 'missing',
      encryptionKeyConfigured: true,
    },
    totalCalls: 0,
    recentSuccessCount: 0,
    recentFailureCount: 0,
    consecutiveFailures: 0,
  });
  assert.equal(chUnconfigured.displayStatus, 'AUTHENTICATION REQUIRED');

  // Disabled & Error & Restricted mappings
  assert.equal(mapConnectorDisplayStatus('disabled'), 'DISABLED');
  assert.equal(mapConnectorDisplayStatus('degraded'), 'ERROR');
  assert.equal(mapConnectorDisplayStatus('rate_limited'), 'ERROR');
  assert.equal(
    mapConnectorDisplayStatus(
      'not_tested',
      {
        accessMode: 'manual_portal',
        credentialRequirements: {
          authType: 'none_open',
          required: false,
          fields: [],
          envFallbackKeys: [],
          setupInstructions: 'Portal access only.',
        },
      },
      false
    ),
    'RESTRICTED'
  );
});

test('DiscoveryService auto mode queries country registry + global GLEIF + Wikidata in parallel, falls back to OSM on low results, and merges exact cross-source duplicates', async () => {
  const registry = new ConnectorRegistry();
  const engine = new ConnectorExecutionEngine();
  const service = new DiscoveryService();
  const now = new Date().toISOString();

  const secStub = makeStubConnector(
    'conn-us-sec',
    { supportedCountries: ['US'], supportsAllCountries: false, sourceCategory: 'government_registry' },
    [
      {
        providerId: 'conn-us-sec',
        providerName: 'US SEC EDGAR',
        sourceCategory: 'government_registry',
        accessMode: 'live_api',
        countryCode: 'US',
        externalSourceId: '0001234567',
        company: {
          companyName: 'Helios Solar Inc',
          legalName: 'Helios Solar Inc',
          registrationNumber: '0001234567',
          registrationType: 'US_CIK',
          website: 'https://heliossolar.example.com',
          domain: 'heliossolar.example.com',
          industry: 'Solar Energy',
          address: { city: 'Austin', region: 'TX', country: 'United States', countryCode: 'US' },
          identifiers: [{ type: 'US_CIK', value: '0001234567', verified: true }],
        },
        retrievedAt: now,
        verificationStatus: 'officially_verified',
        providerMetadata: {},
      },
    ]
  );

  const gleifStub = makeStubConnector(
    'conn-gleif',
    { supportsAllCountries: true, sourceCategory: 'government_registry' },
    [
      {
        providerId: 'conn-gleif',
        providerName: 'GLEIF LEI',
        sourceCategory: 'government_registry',
        accessMode: 'live_api',
        countryCode: 'US',
        externalSourceId: '5493001KJTIIGC8Y1R12',
        company: {
          companyName: 'Helios Solar Inc.',
          legalName: 'Helios Solar Inc.',
          registrationNumber: '5493001KJTIIGC8Y1R12',
          registrationType: 'LEI',
          domain: 'heliossolar.example.com',
          industry: 'Legal Entity',
          address: { city: 'Austin', country: 'United States', countryCode: 'US' },
          identifiers: [{ type: 'LEI', value: '5493001KJTIIGC8Y1R12', verified: true }],
        },
        retrievedAt: now,
        verificationStatus: 'officially_verified',
        providerMetadata: {},
      },
      {
        providerId: 'conn-gleif',
        providerName: 'GLEIF LEI',
        sourceCategory: 'government_registry',
        accessMode: 'live_api',
        countryCode: 'US',
        externalSourceId: '5493002KJTIIGC8Y1R99',
        company: {
          companyName: 'SunGrid Power LLC',
          legalName: 'SunGrid Power LLC',
          registrationNumber: '5493002KJTIIGC8Y1R99',
          registrationType: 'LEI',
          industry: 'Energy',
          address: { city: 'Denver', country: 'United States', countryCode: 'US' },
          identifiers: [{ type: 'LEI', value: '5493002KJTIIGC8Y1R99', verified: true }],
        },
        retrievedAt: now,
        verificationStatus: 'officially_verified',
        providerMetadata: {},
      },
    ]
  );

  const wikidataStub = makeStubConnector(
    'conn-wikidata',
    { supportsAllCountries: true, sourceCategory: 'business_directory' },
    [
      {
        providerId: 'conn-wikidata',
        providerName: 'Wikidata',
        sourceCategory: 'business_directory',
        accessMode: 'public_directory',
        countryCode: 'US',
        externalSourceId: 'Q999999',
        company: {
          companyName: 'BrightRay Photovoltaics',
          industry: 'Solar',
          address: { city: 'San Jose', country: 'United States', countryCode: 'US' },
          identifiers: [{ type: 'WIKIDATA_QID', value: 'Q999999', verified: false }],
        },
        retrievedAt: now,
        verificationStatus: 'directory_listed',
        providerMetadata: {},
      },
    ]
  );

  const osmStub = makeStubConnector(
    'conn-osm',
    { supportsAllCountries: true, sourceCategory: 'maps_geo' },
    [
      {
        providerId: 'conn-osm',
        providerName: 'OpenStreetMap',
        sourceCategory: 'maps_geo',
        accessMode: 'public_directory',
        countryCode: 'US',
        externalSourceId: 'osm-101',
        company: {
          companyName: 'Austin Solar Installers',
          industry: 'Solar',
          address: { city: 'Austin', country: 'United States', countryCode: 'US' },
          identifiers: [{ type: 'OSM_ID', value: 'osm-101', verified: false }],
        },
        retrievedAt: now,
        verificationStatus: 'directory_listed',
        providerMetadata: {},
      },
    ]
  );

  registry.register(secStub);
  registry.register(gleifStub);
  registry.register(wikidataStub);
  registry.register(osmStub);

  const res = await service.executeSearch(
    { query: 'Solar', countryCode: 'US', limit: 50 },
    {
      registry,
      executionEngine: engine,
      configuredConnectorIds: new Set(['conn-us-sec', 'conn-gleif', 'conn-wikidata', 'conn-osm']),
    }
  );

  // All 4 sources should have executed (3 primary + 1 OSM low-result fallback because 4 < 15)
  const executedIds = new Set(res.connectorSummaries.map((s) => s.connectorId));
  assert.ok(executedIds.has('conn-us-sec'));
  assert.ok(executedIds.has('conn-gleif'));
  assert.ok(executedIds.has('conn-wikidata'));
  assert.ok(executedIds.has('conn-osm'));

  // Helios Solar Inc (SEC + GLEIF same domain & name+city) merged into 1 record with 2 sources + both identifiers
  assert.equal(res.totalDiscovered, 4);
  const helios = res.leads.find((l) => l.companyName.includes('Helios Solar'));
  assert.ok(helios);
  assert.equal(helios!.sources.length, 2);
  const identTypes = new Set(helios!.identifiers.map((i) => i.type));
  assert.ok(identTypes.has('US_CIK'));
  assert.ok(identTypes.has('LEI'));
});

test('GLEIF adapter complements legalName search with filter[fulltext] when legalName yields few results', async () => {
  const seenUrls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    seenUrls.push(url);
    if (url.includes('filter%5Bentity.legalName%5D')) {
      return new Response(JSON.stringify({ data: [], meta: { pagination: { total: 0, lastPage: 1 } } }), {
        status: 200,
        headers: { 'content-type': 'application/vnd.api+json' },
      });
    }
    return new Response(
      JSON.stringify({
        data: [
          {
            id: '5493001KJTIIGC8Y1R12',
            attributes: {
              lei: '5493001KJTIIGC8Y1R12',
              entity: {
                legalName: { name: 'Nordic Solar Systems AS' },
                status: 'ACTIVE',
                legalAddress: { city: 'Oslo', country: 'NO' },
              },
            },
          },
        ],
        meta: { pagination: { total: 1, lastPage: 1 } },
      }),
      { status: 200, headers: { 'content-type': 'application/vnd.api+json' } }
    );
  }) as unknown as typeof fetch;

  const gleif = new GleifConnector(mockFetch);
  const res = await gleif.search({ query: 'Solar', countryCode: 'NO' }, makeContext());
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].company.companyName, 'Nordic Solar Systems AS');
  assert.ok(seenUrls.some((u) => u.includes('filter%5Bfulltext%5D')));
});

test('Wikidata adapter uses clean prefix query + CirrusSearch complement without truncating sitelinks', async () => {
  const seenUrls: string[] = [];
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    seenUrls.push(url);
    if (url.includes('action=wbsearchentities')) {
      return new Response(JSON.stringify({ search: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.includes('list=search')) {
      return new Response(
        JSON.stringify({ query: { search: [{ title: 'Q81230', snippet: 'German multinational technology conglomerate' }] } }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        entities: {
          Q81230: {
            id: 'Q81230',
            labels: { en: { value: 'Siemens' } },
            descriptions: { en: { value: 'German multinational technology company' } },
            claims: {
              P31: [{ mainsnak: { datavalue: { value: { id: 'Q4830453' } } } }],
              P17: [{ mainsnak: { datavalue: { value: { id: 'Q183' } } } }],
              P856: [{ mainsnak: { datavalue: { value: 'https://www.siemens.com' } } }],
            },
          },
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const wd = new WikidataConnector(
    mockFetch,
    async () => [{ address: '185.15.59.224', family: 4 }]
  );
  const res = await wd.search({ query: 'Siemens', industry: 'Engineering', countryCode: 'DE' }, makeContext());
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].company.companyName, 'Siemens');
  // Prefix search must NOT concatenate "Engineering" into wbsearchentities
  const prefixCall = seenUrls.find((u) => u.includes('action=wbsearchentities')) || '';
  assert.ok(prefixCall.includes('search=Siemens'));
  assert.ok(!prefixCall.includes('Engineering'));
  // wbgetentities must NOT request bloated sitelinks
  const getEntitiesCall = seenUrls.find((u) => u.includes('action=wbgetentities')) || '';
  assert.ok(!getEntitiesCall.includes('sitelinks'));
});

test('France SIRENE, Singapore ACRA, and Norway Brreg preserve results when English text industry filter is passed', async () => {
  // 1. France SIRENE
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              siren: '383474814',
              nom_complet: 'AIRBUS SAS',
              activite_principale: '30.30Z',
              section_activite_principale: 'C',
              etat_administratif: 'A',
              siege: { siret: '38347481400105', libelle_commune: 'BLAGNAC', code_postal: '31700' },
            },
          ],
          total_results: 1,
          total_pages: 1,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )) as unknown as typeof fetch;

    const fr = new FrSireneConnector();
    const frRes = await fr.search({ query: 'Airbus', industry: 'Aerospace' }, makeContext());
    assert.equal(frRes.results.length, 1);
    assert.ok(frRes.notes.some((n) => n.includes('NAF codes')));

    // 2. Norway Brreg
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          _embedded: {
            enheter: [
              {
                organisasjonsnummer: '923609016',
                navn: 'NORDIC TECH AS',
                naeringskode1: { kode: '62.010', beskrivelse: 'Programmeringstjenester' },
                forretningsadresse: { poststed: 'OSLO', postnummer: '0150' },
              },
            ],
          },
          page: { totalElements: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )) as unknown as typeof fetch;

    const brreg = new BrregConnector();
    const noRes = await brreg.search({ query: 'Tech', industry: 'Software' }, makeContext());
    assert.equal(noRes.results.length, 1);
    assert.ok(noRes.notes.some((n) => n.includes('Norwegian')));

    // 3. Singapore ACRA (dataset without SSIC text columns)
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          result: {
            records: [
              {
                uen: '201900001A',
                entity_name: 'LION TECH PTE. LTD.',
                entity_type_desc: 'LOCAL COMPANY',
                entity_status_desc: 'LIVE COMPANY',
                reg_postal_code: '018989',
              },
            ],
            total: 1,
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )) as unknown as typeof fetch;

    const sg = new SgAcraConnector();
    const sgRes = await sg.search({ query: 'Tech', industry: 'Technology' }, makeContext());
    assert.equal(sgRes.results.length, 1);
    assert.ok(sgRes.notes.some((n) => n.includes('SSIC')));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Decision-maker intelligence extracts official France SIRENE dirigeants and documents Instagram restriction honestly', async () => {
  const mockFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('recherche-entreprises.api.gouv.fr')) {
      return new Response(
        JSON.stringify({
          results: [
            {
              siren: '383474814',
              nom_complet: 'AIRBUS',
              dirigeants: [
                { nom: 'FAURY', prenoms: 'GUILLAUME', qualite: 'Président de SAS', type_dirigeant: 'personne physique' },
                { nom: 'TOEPFER', prenoms: 'THOMAS', qualite: 'Directeur Général', type_dirigeant: 'personne physique' },
                { denomination: 'HOLDING SAS', type_dirigeant: 'personne morale' },
              ],
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ search: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  const res = await discoverCompanyDecisionMakers(
    {
      companyName: 'AIRBUS',
      countryCode: 'FR',
      registrationNumber: '383474814',
      registrationType: 'FR_SIREN',
      sourceIds: ['conn-fr-sirene'],
      runWebsiteInspection: false,
      runAiAnalysis: false,
    },
    {
      fetchFn: mockFetch,
      dnsLookupAll: async () => [{ address: '185.24.184.10', family: 4 }],
      useAiAnalysis: false,
    }
  );

  assert.equal(res.candidates.length, 2);
  assert.ok(res.candidates.some((c) => c.fullName === 'Guillaume Faury' && c.verificationTier === 'officially_verified'));
  assert.ok(res.candidates.some((c) => c.fullName === 'Thomas Toepfer'));
  const frSummary = res.sourceSummaries.find((s) => s.sourceId === 'conn-fr-sirene');
  assert.equal(frSummary?.status, 'success');
  assert.equal(frSummary?.candidatesFound, 2);

  // Social catalog must honestly document both LinkedIn and Instagram as restricted, plus France SIRENE as operational
  const instagram = SOCIAL_AND_PROFESSIONAL_PROVIDERS.find((p) => p.id === 'instagram-meta-graph-api');
  const linkedin = SOCIAL_AND_PROFESSIONAL_PROVIDERS.find((p) => p.id === 'linkedin-official-api');
  const frDirigeants = SOCIAL_AND_PROFESSIONAL_PROVIDERS.find((p) => p.id === 'fr-sirene-dirigeants');
  assert.equal(instagram?.availability, 'restricted');
  assert.equal(linkedin?.availability, 'restricted');
  assert.equal(frDirigeants?.availability, 'operational');
});

test('GooglePlacesConnector queries Places API (New) with required headers, pagination, and websitePresence detection', async () => {
  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headersObj = (init?.headers || {}) as Record<string, string>;
    const bodyObj = JSON.parse(String(init?.body || '{}'));
    calls.push({ url: String(input), headers: headersObj, body: bodyObj });

    if (!bodyObj.pageToken) {
      return new Response(
        JSON.stringify({
          places: [
            {
              id: 'ChIJ_no_web_1',
              displayName: { text: 'Sri Lakshmi Bakery' },
              formattedAddress: '12 MG Road, Bengaluru, Karnataka 560001, India',
              addressComponents: [
                { longText: 'Bengaluru', shortText: 'Bengaluru', types: ['locality'] },
                { longText: 'Karnataka', shortText: 'KA', types: ['administrative_area_level_1'] },
                { longText: 'India', shortText: 'IN', types: ['country'] },
              ],
              location: { latitude: 12.975, longitude: 77.605 },
              internationalPhoneNumber: '+91 80 2555 1234',
              primaryTypeDisplayName: { text: 'Bakery' },
              businessStatus: 'OPERATIONAL',
              googleMapsUri: 'https://maps.google.com/?cid=111',
              rating: 4.5,
              userRatingCount: 120,
            },
            {
              id: 'ChIJ_with_web_2',
              displayName: { text: 'Artisan Bakes India' },
              formattedAddress: '45 Indiranagar, Bengaluru, India',
              addressComponents: [
                { longText: 'Bengaluru', shortText: 'Bengaluru', types: ['locality'] },
                { longText: 'India', shortText: 'IN', types: ['country'] },
              ],
              websiteUri: 'https://artisanbakes.in',
              primaryTypeDisplayName: { text: 'Bakery' },
              businessStatus: 'OPERATIONAL',
              googleMapsUri: 'https://maps.google.com/?cid=222',
            },
          ],
          nextPageToken: 'page-token-2',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        places: [
          {
            id: 'ChIJ_no_web_3',
            displayName: { text: 'Corner Spice Sweets' },
            formattedAddress: '88 Jayanagar, Bengaluru, India',
            addressComponents: [
              { longText: 'Bengaluru', shortText: 'Bengaluru', types: ['locality'] },
              { longText: 'India', shortText: 'IN', types: ['country'] },
            ],
            primaryTypeDisplayName: { text: 'Sweet Shop' },
            businessStatus: 'OPERATIONAL',
            googleMapsUri: 'https://maps.google.com/?cid=333',
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const connector = new GooglePlacesConnector(mockFetch);
  const ctx = makeContext();
  ctx.credentials = { apiKey: 'AIzaTestKeyForUnitTestsOnly' };
  ctx.credentialSource = 'environment';

  const res = await connector.search(
    {
      query: 'bakery',
      countryCode: 'IN',
      city: 'Bengaluru',
      pageSize: 40,
      filters: { websiteFilter: 'without_website' },
    },
    ctx
  );

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://places.googleapis.com/v1/places:searchText');
  assert.equal(calls[0].headers['X-Goog-Maps-Solution-ID'], 'gmp_mcp_codeassist_v1_aistudio');
  assert.ok(calls[0].headers['X-Goog-FieldMask'].includes('places.websiteUri'));
  assert.equal(calls[1].body.pageToken, 'page-token-2');
  assert.equal(res.results.length, 3);
  assert.equal(res.results[0].providerMetadata?.websitePresence, 'no_website_listed');
  assert.equal(res.results[1].providerMetadata?.websitePresence, 'has_website');
  assert.equal(res.results[2].providerMetadata?.websitePresence, 'no_website_listed');

  // Prohibited territory check (ToS Step 1)
  const blocked = await connector.search({ query: 'bakery', countryCode: 'CN' }, ctx);
  assert.equal(blocked.results.length, 0);
  assert.equal(calls.length, 2); // No network call made for prohibited territory
});

test('DiscoveryService websiteFilter without_website filters to confirmed website-less leads and surfaces gmpQuotaExceeded on 429', async () => {
  const registry = new ConnectorRegistry();
  const engine = new ConnectorExecutionEngine();
  const service = new DiscoveryService();

  const mockPlacesFetch = (async () =>
    new Response(
      JSON.stringify({
        places: [
          {
            id: 'ChIJ_only_no_web',
            displayName: { text: 'Local Plumber Co' },
            addressComponents: [
              { longText: 'Austin', shortText: 'Austin', types: ['locality'] },
              { longText: 'United States', shortText: 'US', types: ['country'] },
            ],
            businessStatus: 'OPERATIONAL',
            googleMapsUri: 'https://maps.google.com/?cid=555',
          },
          {
            id: 'ChIJ_has_web',
            displayName: { text: 'Metro Plumbing LLC' },
            addressComponents: [
              { longText: 'Austin', shortText: 'Austin', types: ['locality'] },
              { longText: 'United States', shortText: 'US', types: ['country'] },
            ],
            websiteUri: 'https://metroplumbing.example',
            businessStatus: 'OPERATIONAL',
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )) as unknown as typeof fetch;

  const prevKey = process.env.GOOGLE_MAPS_API_KEY;
  process.env.GOOGLE_MAPS_API_KEY = 'AIzaTestUnitKey123456';
  try {
    const placesConn = new GooglePlacesConnector(mockPlacesFetch);
    const photonUnknownStub = makeStubConnector(
      'conn-osm',
      { supportsAllCountries: true, sourceCategory: 'maps_geo' },
      [
        {
          providerId: 'conn-osm',
          providerName: 'OpenStreetMap Commercial POI & Photon',
          sourceCategory: 'maps_geo',
          accessMode: 'public_directory',
          countryCode: 'US',
          externalSourceId: 'osm-node-777',
          company: {
            companyName: 'Unknown Website Photon Shop',
            address: { city: 'Austin', country: 'United States', countryCode: 'US' },
          },
          retrievedAt: new Date().toISOString(),
          verificationStatus: 'directory_listed',
          providerMetadata: { websitePresence: 'unknown_not_provided' },
        },
      ]
    );

    registry.register(placesConn);
    registry.register(photonUnknownStub);

    const res = await service.executeSearch(
      {
        query: 'plumber',
        countryCode: 'US',
        city: 'Austin',
        websiteFilter: 'without_website',
        limit: 50,
      },
      {
        registry,
        executionEngine: engine,
        configuredConnectorIds: new Set(['conn-google-places', 'conn-osm']),
      }
    );

    assert.equal(res.leads.length, 1);
    assert.equal(res.leads[0].companyName, 'Local Plumber Co');
    assert.equal(res.leads[0].customFields?.websitePresence, 'no_website_listed');

    // Verify HTTP 429 quota detection sets gmpQuotaExceeded without retrying
    let quotaCalls = 0;
    const quotaFetch = (async () => {
      quotaCalls++;
      return new Response(
        JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }),
        { status: 429, headers: { 'content-type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const quotaRegistry = new ConnectorRegistry();
    quotaRegistry.register(new GooglePlacesConnector(quotaFetch));
    const quotaRes = await service.executeSearch(
      { query: 'plumber', countryCode: 'US', connectorId: 'conn-google-places', selectionMode: 'manual' },
      {
        registry: quotaRegistry,
        executionEngine: new ConnectorExecutionEngine(),
        configuredConnectorIds: new Set(['conn-google-places']),
      }
    );

    assert.equal(quotaCalls, 1);
    assert.equal(quotaRes.gmpQuotaExceeded, true);
  } finally {
    if (prevKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY;
    else process.env.GOOGLE_MAPS_API_KEY = prevKey;
  }
});

