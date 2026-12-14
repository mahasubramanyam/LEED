import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { sanitizeExternalUrl } from '../utils/safeUrl.ts';
import {
  Search,
  Building2,
  ExternalLink,
  Mail,
  Phone,
  Trash2,
  Layers,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Plus,
  X,
  ShieldCheck,
  Bookmark,
  Lock,
  Pin,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  CanonicalLead,
  PipelineStage,
  CrmSavedView,
  CrmPrivateNote,
  CrmRelationshipStatus,
} from '../types.ts';
import { GeoSelector } from './GeoSelector.tsx';
import { BulkEnrichmentModal } from './BulkEnrichmentModal.tsx';
import { SaveEnrichDraftModal } from './SaveEnrichDraftModal.tsx';
import { apiFetch } from '../utils/apiFetch.ts';
import {
  getUiIdentifierOptions,
  canonicalizeIdentifierType,
  getDefaultIdentifierTypeForCountry,
} from '../../shared/identifierRegistry.ts';
import { formatCurrencyLocale, getLocaleForCountry } from '../../shared/localization.ts';
import {
  CRM_RELATIONSHIP_STATUSES,
  getNoteCategoryLabel,
  getRelationshipStatusLabel,
} from '../../shared/crmSpecs.ts';

function getCountryFlag(code?: string): string {
  if (!code || code.length !== 2) return '🌐';
  try {
    const c = code.toUpperCase();
    const codePoints = [...c].map((char) => 127397 + char.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  } catch {
    return '🌐';
  }
}

interface LeadsViewProps {
  leads: CanonicalLead[];
  stages: PipelineStage[];
  onSelectLead: (lead: CanonicalLead) => void;
  onCreateLead?: (lead: CanonicalLead) => Promise<void> | void;
  onUpdateLeadStage: (leadId: string, stageId: string) => void;
  onDeleteLead: (leadId: string) => Promise<void> | void;
  onBatchUpdateStage: (leadIds: string[], stageId: string) => void;
  onBatchDelete: (leadIds: string[]) => Promise<void> | void;
}

export function LeadsView({
  leads,
  stages,
  onSelectLead,
  onCreateLead,
  onUpdateLeadStage,
  onDeleteLead,
  onBatchUpdateStage,
  onBatchDelete,
}: LeadsViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('ALL');
  const [selectedRegion, setSelectedRegion] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedStage, setSelectedStage] = useState('ALL');
  const [selectedIdentifierType, setSelectedIdentifierType] = useState('ALL');
  const [onlyWithWebsite, setOnlyWithWebsite] = useState(false);
  const [onlyWithEmail, setOnlyWithEmail] = useState(false);
  const [onlyWithPhone, setOnlyWithPhone] = useState(false);
  const [sortBy, setSortBy] = useState<'createdAt' | 'companyName' | 'confidenceScore' | 'opportunityValue' | 'country' | 'updatedAt'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [serverLeads, setServerLeads] = useState<CanonicalLead[]>(leads);
  const [totalMatching, setTotalMatching] = useState<number>(leads.length);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isQuerying, setIsQuerying] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkEnrichModal, setShowBulkEnrichModal] = useState(false);
  const [pitchModalMode, setPitchModalMode] = useState<'workflow' | 'templates' | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<
    | { mode: 'batch'; ids: string[] }
    | { mode: 'single'; id: string; name: string }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Phase 13: CRM Segmentation, Saved Views & Private Notes Search
  const [relationshipStatusFilter, setRelationshipStatusFilter] = useState<string>('ALL');
  const [qualityGradeFilter, setQualityGradeFilter] = useState<string>('ALL');
  const [followUpDueFilter, setFollowUpDueFilter] = useState<string>('ALL');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [savedViews, setSavedViews] = useState<CrmSavedView[]>([]);
  const [activeSavedViewId, setActiveSavedViewId] = useState<string>('');
  const [newViewName, setNewViewName] = useState('');
  const [showSaveViewForm, setShowSaveViewForm] = useState(false);
  const [savingView, setSavingView] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [showNotesSearch, setShowNotesSearch] = useState(false);
  const [notesQuery, setNotesQuery] = useState('');
  const [notesPinnedOnly, setNotesPinnedOnly] = useState(false);
  const [notesResults, setNotesResults] = useState<CrmPrivateNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);

  const [qualityMap, setQualityMap] = useState<
    Record<
      string,
      {
        overallScore: number;
        grade: 'A' | 'B' | 'C' | 'D' | 'F';
        staleCount: number;
        conflictCount: number;
        verificationCapApplied: boolean;
      }
    >
  >({});

  const fetchSavedViews = useCallback(async () => {
    try {
      const res = await apiFetch('/api/crm/saved-views?entityType=company');
      if (res.ok) {
        const data = await res.json();
        setSavedViews(Array.isArray(data.views) ? data.views : []);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchPrivateNotesSearch = useCallback(async () => {
    setLoadingNotes(true);
    try {
      const params = new URLSearchParams();
      if (notesQuery.trim()) params.set('search', notesQuery.trim());
      if (notesPinnedOnly) params.set('pinnedOnly', 'true');
      const res = await apiFetch(`/api/crm/notes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setNotesResults(Array.isArray(data.notes) ? data.notes : []);
      }
    } finally {
      setLoadingNotes(false);
    }
  }, [notesQuery, notesPinnedOnly]);

  useEffect(() => {
    fetchSavedViews();
  }, [fetchSavedViews]);

  useEffect(() => {
    if (showNotesSearch) {
      fetchPrivateNotesSearch();
    }
  }, [showNotesSearch, fetchPrivateNotesSearch]);

  const handleSaveCurrentView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newViewName.trim()) return;
    setSavingView(true);
    try {
      const filters: Record<string, any> = {};
      if (search.trim()) filters.search = search.trim();
      if (selectedCountry !== 'ALL') filters.countryCode = selectedCountry;
      if (selectedCity.trim()) filters.city = selectedCity.trim();
      if (selectedStage !== 'ALL') filters.pipelineStageId = selectedStage;
      if (relationshipStatusFilter !== 'ALL') filters.relationshipStatus = relationshipStatusFilter;
      if (qualityGradeFilter !== 'ALL') filters.qualityGrade = qualityGradeFilter;
      if (followUpDueFilter !== 'ALL') filters.followUpDue = followUpDueFilter;
      if (tagFilter.trim()) filters.tag = tagFilter.trim();

      const res = await apiFetch('/api/crm/saved-views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newViewName.trim(),
          entityType: 'company',
          filters,
        }),
      });
      if (res.ok) {
        const created = await res.json();
        setNewViewName('');
        setShowSaveViewForm(false);
        await fetchSavedViews();
        if (created?.id) setActiveSavedViewId(created.id);
      }
    } finally {
      setSavingView(false);
    }
  };

  const handleApplySavedView = (viewId: string) => {
    setActiveSavedViewId(viewId);
    if (!viewId) {
      setSearch('');
      setSelectedCountry('ALL');
      setSelectedRegion('');
      setSelectedCity('');
      setSelectedStage('ALL');
      setRelationshipStatusFilter('ALL');
      setQualityGradeFilter('ALL');
      setFollowUpDueFilter('ALL');
      setTagFilter('');
      return;
    }
    const found = savedViews.find((v) => v.id === viewId);
    if (!found) return;
    const f = (found.filters || {}) as Record<string, any>;
    setSearch(String(f.search || ''));
    setSelectedCountry(String(f.countryCode || 'ALL'));
    setSelectedCity(String(f.city || ''));
    setSelectedStage(String(f.pipelineStageId || 'ALL'));
    setRelationshipStatusFilter(String(f.relationshipStatus || 'ALL'));
    setQualityGradeFilter(String(f.qualityGrade || 'ALL'));
    setFollowUpDueFilter(String(f.followUpDue || 'ALL'));
    setTagFilter(String(f.tag || ''));
  };

  const handleDeleteSavedView = async (viewId: string) => {
    const res = await apiFetch(`/api/crm/saved-views/${viewId}`, { method: 'DELETE' });
    if (res.ok) {
      if (activeSavedViewId === viewId) setActiveSavedViewId('');
      await fetchSavedViews();
    }
  };

  const fetchQualitySummary = useCallback(async () => {
    try {
      const res = await apiFetch('/api/enrichment/quality/summary');
      if (res.ok) {
        const data = await res.json();
        if (data?.leadScores) setQualityMap(data.leadScores);
      }
    } catch {
      // Non-blocking quality badges
    }
  }, []);

  useEffect(() => {
    fetchQualitySummary();
  }, [fetchQualitySummary, leads.length]);

  const uiIdentifierOptions = useMemo(() => getUiIdentifierOptions(), []);
  const leadsAbortRef = useRef<AbortController | null>(null);

  const hasCrmSegmentationActive =
    relationshipStatusFilter !== 'ALL' ||
    qualityGradeFilter !== 'ALL' ||
    followUpDueFilter !== 'ALL' ||
    tagFilter.trim().length > 0;

  const fetchServerLeads = useCallback(async () => {
    if (leadsAbortRef.current) {
      leadsAbortRef.current.abort();
    }
    const controller = new AbortController();
    leadsAbortRef.current = controller;

    setIsQuerying(true);
    try {
      if (hasCrmSegmentationActive) {
        const body: Record<string, any> = {};
        if (search.trim()) body.search = search.trim();
        if (selectedCountry !== 'ALL') body.countryCode = selectedCountry;
        if (selectedCity.trim()) body.city = selectedCity.trim();
        if (selectedStage !== 'ALL') body.pipelineStageId = selectedStage;
        if (relationshipStatusFilter !== 'ALL') body.relationshipStatus = relationshipStatusFilter as CrmRelationshipStatus;
        if (qualityGradeFilter !== 'ALL') body.qualityGrade = qualityGradeFilter;
        if (followUpDueFilter !== 'ALL') body.followUpDue = followUpDueFilter;
        if (tagFilter.trim()) body.tag = tagFilter.trim();

        const res = await apiFetch('/api/crm/search/companies', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (res.ok && !controller.signal.aborted) {
          const data = await res.json();
          let rows: CanonicalLead[] = Array.isArray(data.items)
            ? data.items.map((r: any) => r.lead).filter(Boolean)
            : [];
          if (selectedRegion.trim()) {
            const reg = selectedRegion.trim().toLowerCase();
            rows = rows.filter((l) => (l.address?.region || '').toLowerCase().includes(reg));
          }
          if (onlyWithWebsite) rows = rows.filter((l) => Boolean(l.website));
          if (onlyWithEmail) rows = rows.filter((l) => Boolean(l.email));
          if (onlyWithPhone) rows = rows.filter((l) => Boolean(l.phone));

          const startIdx = (page - 1) * pageSize;
          setTotalMatching(rows.length);
          setTotalPages(Math.max(1, Math.ceil(rows.length / pageSize)));
          setServerLeads(rows.slice(startIdx, startIdx + pageSize));
        }
        return;
      }

      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (selectedCountry !== 'ALL') params.set('country', selectedCountry);
      if (selectedRegion.trim()) params.set('region', selectedRegion.trim());
      if (selectedCity.trim()) params.set('city', selectedCity.trim());
      if (selectedStage !== 'ALL') params.set('stage', selectedStage);
      if (selectedIdentifierType !== 'ALL') params.set('identifierType', selectedIdentifierType);
      if (onlyWithWebsite) params.set('hasWebsite', 'true');
      if (onlyWithEmail) params.set('hasEmail', 'true');
      if (onlyWithPhone) params.set('hasPhone', 'true');
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);
      params.set('page', String(page));
      params.set('pageSize', String(pageSize));

      const res = await apiFetch(`/api/leads?${params.toString()}`, { signal: controller.signal });
      if (res.ok && !controller.signal.aborted) {
        const data = await res.json();
        setServerLeads(Array.isArray(data.leads) ? data.leads : []);
        setTotalMatching(typeof data.total === 'number' ? data.total : (data.leads?.length || 0));
        setTotalPages(typeof data.totalPages === 'number' ? Math.max(1, data.totalPages) : 1);
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      console.error('Failed to query leads from server:', err);
    } finally {
      if (leadsAbortRef.current === controller) {
        setIsQuerying(false);
      }
    }
  }, [
    hasCrmSegmentationActive,
    search,
    selectedCountry,
    selectedRegion,
    selectedCity,
    selectedStage,
    selectedIdentifierType,
    onlyWithWebsite,
    onlyWithEmail,
    onlyWithPhone,
    relationshipStatusFilter,
    qualityGradeFilter,
    followUpDueFilter,
    tagFilter,
    sortBy,
    sortDir,
    page,
    pageSize,
  ]);

  // Reset to page 1 when filter criteria change
  useEffect(() => {
    setPage(1);
  }, [
    search,
    selectedCountry,
    selectedRegion,
    selectedCity,
    selectedStage,
    selectedIdentifierType,
    onlyWithWebsite,
    onlyWithEmail,
    onlyWithPhone,
    relationshipStatusFilter,
    qualityGradeFilter,
    followUpDueFilter,
    tagFilter,
    sortBy,
    sortDir,
    pageSize,
  ]);

  // Query server with debounce for text filters and refresh when parent leads mutate
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchServerLeads();
    }, 180);
    return () => {
      clearTimeout(timer);
      leadsAbortRef.current?.abort();
    };
  }, [fetchServerLeads, leads]);

  // New Lead Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIndustry, setNewIndustry] = useState('Commercial Services');
  const [newWebsite, setNewWebsite] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newIdentType, setNewIdentType] = useState<string>('UK_CRN');
  const [newIdentValue, setNewIdentValue] = useState('');
  const [newGeo, setNewGeo] = useState({
    countryCode: 'GB',
    countryName: 'United Kingdom',
    region: '',
    city: '',
    postalCode: '',
    street: '',
    currency: 'GBP',
  });
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !onCreateLead) return;
    setIsCreating(true);
    setCreateError(null);

    try {
      let formattedAddress = [newGeo.street, newGeo.city, newGeo.region, newGeo.postalCode, newGeo.countryName]
        .filter(Boolean)
        .join(', ');
      const addrRes = await apiFetch('/api/geo/format-address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          street: newGeo.street,
          city: newGeo.city,
          region: newGeo.region,
          postalCode: newGeo.postalCode,
          country: newGeo.countryName,
          countryCode: newGeo.countryCode,
        }),
      });
      if (addrRes.ok) {
        const addrData = await addrRes.json();
        if (addrData.postalValidation && !addrData.postalValidation.valid) {
          setCreateError(addrData.postalValidation.message || 'Postal code is required or invalid for this country');
          setIsCreating(false);
          return;
        }
        if (addrData.formattedAddress) formattedAddress = addrData.formattedAddress;
      }

      const rawPhone = newPhone.trim() || undefined;
      let normalizedPhone: string | undefined = undefined;
      if (rawPhone) {
        const pRes = await apiFetch('/api/geo/normalize-phone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: rawPhone, countryCode: newGeo.countryCode }),
        });
        if (pRes.ok) {
          const pData = await pRes.json();
          if (pData.valid && pData.e164) normalizedPhone = pData.e164;
        }
      }

      let domain: string | undefined;
      if (newWebsite.trim()) {
        try {
          const u = new URL(newWebsite.trim().startsWith('http') ? newWebsite.trim() : `https://${newWebsite.trim()}`);
          domain = u.hostname.replace(/^www\./, '');
        } catch {
          domain = undefined;
        }
      }

      const canonicalIdentType = canonicalizeIdentifierType(newIdentType, newGeo.countryCode);
      const identifiers: any[] = [];
      if (domain) {
        identifiers.push({ type: 'DOMAIN', value: domain, normalizedValue: domain, source: 'owner_manual_entry', status: 'user_provided', verified: false });
      }
      if (newIdentValue.trim()) {
        const valRes = await apiFetch('/api/identifiers/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: canonicalIdentType, value: newIdentValue.trim(), countryCode: newGeo.countryCode }),
        });
        let status = 'user_provided';
        let normalizedValue = newIdentValue.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        let issuingAuthority: string | undefined;
        if (valRes.ok) {
          const valData = await valRes.json();
          status = valData.status || (valData.valid ? 'syntax_validated' : 'user_provided');
          normalizedValue = valData.normalizedValue || normalizedValue;
          issuingAuthority = valData.issuingAuthority;
        }
        identifiers.push({
          type: canonicalIdentType,
          value: newIdentValue.trim(),
          normalizedValue,
          countryCode: newGeo.countryCode,
          issuingAuthority,
          source: 'owner_manual_entry',
          status,
          verified: false,
        });
      }

      const now = new Date().toISOString();
      const lead: CanonicalLead = {
        id: `manual-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        companyName: newName.trim(),
        registrationNumber: newIdentValue.trim() || undefined,
        registrationType: newIdentValue.trim() ? canonicalIdentType : undefined,
        website: newWebsite.trim() || undefined,
        domain,
        email: newEmail.trim() || undefined,
        phone: rawPhone,
        phoneNormalized: normalizedPhone,
        address: {
          street: newGeo.street.trim() || undefined,
          city: newGeo.city.trim() || undefined,
          region: newGeo.region.trim() || undefined,
          postalCode: newGeo.postalCode.trim() || undefined,
          country: newGeo.countryName,
          countryCode: newGeo.countryCode,
          formattedAddress,
        },
        industry: newIndustry.trim() || 'Commercial Services',
        category: 'Manual Entry',
        confidenceScore: newIdentValue.trim() ? 70 : 55,
        confidenceSignals: ['Owner Manual Entry'],
        sources: [
          {
            sourceName: 'Owner Manual Entry',
            retrievedAt: now,
            attribution: 'Manually created by owner',
          },
        ],
        identifiers,
        status: 'new',
        pipelineStageId: stages[0]?.id || undefined,
        currency: newGeo.currency || 'USD',
        tags: [newGeo.countryCode],
        notes: [],
        activities: [
          {
            id: `act-${Date.now()}`,
            type: 'enrichment',
            title: 'Lead Created Manually',
            date: now,
            actor: 'Owner',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      if (onCreateLead) {
        await onCreateLead(lead);
      }
      setIsCreateOpen(false);
      setNewName('');
      setNewWebsite('');
      setNewEmail('');
      setNewPhone('');
      setNewIdentValue('');
    } catch (err) {
      console.error(err);
      setCreateError(err instanceof Error ? err.message : 'Failed to create lead');
    } finally {
      setIsCreating(false);
    }
  };

  const filtered = serverLeads;

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(filtered.map((l) => l.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleToggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const countries = Array.from(
    new Set(leads.map((l) => l.address?.countryCode).filter(Boolean))
  ) as string[];

  const activeExtraFilters =
    (selectedRegion.trim() ? 1 : 0) +
    (selectedCity.trim() ? 1 : 0) +
    (selectedIdentifierType !== 'ALL' ? 1 : 0) +
    (onlyWithWebsite ? 1 : 0) +
    (onlyWithEmail ? 1 : 0) +
    (onlyWithPhone ? 1 : 0) +
    (relationshipStatusFilter !== 'ALL' ? 1 : 0) +
    (qualityGradeFilter !== 'ALL' ? 1 : 0) +
    (followUpDueFilter !== 'ALL' ? 1 : 0) +
    (tagFilter.trim() ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* Search and Primary Controls */}
      <div className="bg-white dark:bg-[#440303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl p-4 space-y-3 shadow-[0_1px_3px_rgba(36,2,2,0.05)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search companies, IDs, or domains..."
              className="w-full bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] font-medium text-xs rounded-lg px-3 py-2 pl-9 placeholder:text-slate-500 dark:placeholder:text-[#C9A7A7] focus:outline-hidden focus:ring-2 focus:ring-[#CE0404]"
            />
            <Search className="w-4 h-4 text-slate-500 dark:text-[#C9A7A7] absolute left-2.5 top-2.5" />
          </div>

          <select
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            aria-label="Filter by country"
            className="bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] font-medium text-xs rounded-lg px-2.5 py-2 focus:outline-hidden focus:ring-2 focus:ring-[#CE0404]"
          >
            <option value="ALL">All Countries ({leads.length})</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {getCountryFlag(c)} {c} ({leads.filter((l) => l.address?.countryCode === c).length})
              </option>
            ))}
          </select>

          <select
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value)}
            aria-label="Filter by stage"
            className="bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] font-medium text-xs rounded-lg px-2.5 py-2 focus:outline-hidden focus:ring-2 focus:ring-[#CE0404]"
          >
            <option value="ALL">All Stages</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({leads.filter((l) => l.pipelineStageId === s.id).length})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 dark:text-[#C9A7A7] hidden sm:block" />
            <select
              value={`${sortBy}:${sortDir}`}
              aria-label="Sort companies"
              onChange={(e) => {
                const [sb, sd] = e.target.value.split(':');
                setSortBy(sb as any);
                setSortDir((sd as 'asc' | 'desc') || 'desc');
              }}
              className="bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] font-medium text-xs rounded-lg px-2.5 py-2 focus:outline-hidden focus:ring-2 focus:ring-[#CE0404]"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="updatedAt:desc">Recently Updated</option>
              <option value="companyName:asc">Company A-Z</option>
              <option value="confidenceScore:desc">Confidence High-Low</option>
              <option value="opportunityValue:desc">Value High-Low</option>
              <option value="country:asc">Country A-Z</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreFilters((v) => !v)}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border flex items-center gap-1.5 transition ${
              showMoreFilters || activeExtraFilters > 0
                ? 'bg-[#910303] border-[#CE0404] text-white shadow-xs'
                : 'bg-white dark:bg-[#440303] border-[#D4C2C2] dark:border-[#8C2828] text-[#440303] dark:text-[#FAF4F4] hover:border-[#910303] hover:bg-[#FDF6F6] dark:hover:bg-[#690303]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeExtraFilters > 0 && (
              <span className="tabular-nums font-bold">({activeExtraFilters})</span>
            )}
          </button>

          <button
            type="button"
            disabled={filtered.length === 0 && selectedIds.size === 0}
            onClick={() => setPitchModalMode('workflow')}
            className="px-3 py-2 bg-[#440303] hover:bg-[#690303] disabled:opacity-50 text-white font-bold rounded-lg border border-[#910303]/60 flex items-center gap-1.5 text-xs shadow-xs transition whitespace-nowrap"
            title="Enrich websites for real email/phone/Instagram/LinkedIn, draft bilingual 4-channel pitches, and schedule follow-up tasks"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFE2E1]" />
            <span>
              {selectedIds.size > 0
                ? `Save, Enrich & Draft Pitch (${selectedIds.size})`
                : 'Save, Enrich & Draft Pitch'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPitchModalMode('templates')}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#D4C2C2] dark:border-[#8C2828] bg-white dark:bg-[#440303] text-[#440303] dark:text-[#FAF4F4] hover:border-[#910303] hover:bg-[#FDF6F6] dark:hover:bg-[#690303] flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#B30303] dark:text-[#FF9492]" />
            <span>Pitch Templates</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNotesSearch(true)}
            className="px-3 py-2 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] hover:border-[#910303] hover:bg-[#FDF6F6] dark:hover:bg-[#690303] text-[#440303] dark:text-[#FAF4F4] font-semibold rounded-lg flex items-center gap-1.5 text-xs transition"
            title="Search owner-only private CRM notes"
          >
            <Lock className="w-3.5 h-3.5 text-[#B30303] dark:text-[#FF9492]" />
            <span className="hidden sm:inline">Notes</span>
          </button>

          {onCreateLead && (
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="px-3.5 py-2 bg-[#B30303] hover:bg-[#910303] text-white font-bold rounded-lg flex items-center gap-1.5 text-xs shadow-xs transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Company</span>
            </button>
          )}
        </div>

        {/* Summary & Saved Views Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200 dark:border-[#7A1E1E] text-xs">
          <div className="text-slate-600 dark:text-[#E6D2D2] font-medium tabular-nums">
            {isQuerying ? (
              <span className="text-[#B30303] dark:text-[#FF9492] font-semibold">Updating results...</span>
            ) : (
              <>
                Showing <strong className="font-bold text-slate-950 dark:text-[#FAF4F4]">{filtered.length}</strong> of{' '}
                <strong className="font-bold text-slate-950 dark:text-[#FAF4F4]">{totalMatching}</strong> matching ({leads.length} total)
              </>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Bookmark className="w-3.5 h-3.5 text-slate-500 dark:text-[#C9A7A7]" />
            <select
              value={activeSavedViewId}
              onChange={(e) => handleApplySavedView(e.target.value)}
              aria-label="Apply saved view"
              className="bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] font-medium text-xs rounded-lg px-2.5 py-1 focus:outline-hidden"
            >
              <option value="">Saved Views ({savedViews.length})</option>
              {savedViews.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>

            {activeSavedViewId && (
              <button
                type="button"
                onClick={() => handleDeleteSavedView(activeSavedViewId)}
                className="p-1 text-slate-500 dark:text-[#E6D2D2] hover:text-[#CE0404] dark:hover:text-[#FF9492]"
                title="Delete active saved view"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            {showSaveViewForm ? (
              <form onSubmit={handleSaveCurrentView} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newViewName}
                  onChange={(e) => setNewViewName(e.target.value)}
                  placeholder="View name..."
                  required
                  className="w-32 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-white font-medium text-xs rounded-lg px-2 py-1"
                />
                <button
                  type="submit"
                  disabled={savingView}
                  className="px-2.5 py-1 bg-[#B30303] hover:bg-[#CE0404] text-white rounded-lg font-bold disabled:opacity-60"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveViewForm(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setShowSaveViewForm(true)}
                className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
              >
                Save View
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Secondary Filters Drawer */}
        {showMoreFilters && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={selectedRegion}
                onChange={(e) => setSelectedRegion(e.target.value)}
                placeholder="Region / State..."
                className="bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-[#CE0404]"
              />
              <input
                type="text"
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                placeholder="City..."
                className="bg-slate-50 dark:bg-[#240202] border border-slate-300 dark:border-[#8C2828] text-slate-950 dark:text-[#FAF4F4] text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-[#CE0404]"
              />
              <select
                value={selectedIdentifierType}
                onChange={(e) => setSelectedIdentifierType(e.target.value)}
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden"
              >
                <option value="ALL">All ID Types</option>
                {uiIdentifierOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                placeholder="Filter by tag..."
                className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={relationshipStatusFilter}
                  onChange={(e) => setRelationshipStatusFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden"
                >
                  <option value="ALL">All Relationship Statuses</option>
                  {CRM_RELATIONSHIP_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>

                <select
                  value={qualityGradeFilter}
                  onChange={(e) => setQualityGradeFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden"
                >
                  <option value="ALL">All Quality Grades</option>
                  <option value="A">Grade A</option>
                  <option value="B">Grade B</option>
                  <option value="C">Grade C</option>
                  <option value="D">Grade D</option>
                  <option value="F">Grade F</option>
                </select>

                <select
                  value={followUpDueFilter}
                  onChange={(e) => setFollowUpDueFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-hidden"
                >
                  <option value="ALL">All Follow-Up Dates</option>
                  <option value="overdue">Follow-Up Overdue</option>
                  <option value="today">Follow-Up Today</option>
                  <option value="upcoming">Follow-Up Upcoming</option>
                  <option value="has_date">Has Scheduled Follow-Up</option>
                </select>
              </div>

              <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                <span className="text-slate-400 font-medium">Require:</span>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyWithWebsite}
                    onChange={(e) => setOnlyWithWebsite(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 accent-[#B30303]"
                  />
                  <span>Website</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyWithEmail}
                    onChange={(e) => setOnlyWithEmail(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 accent-[#B30303]"
                  />
                  <span>Email</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyWithPhone}
                    onChange={(e) => setOnlyWithPhone(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-700 accent-[#B30303]"
                  />
                  <span>Phone</span>
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create International Lead Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 bg-[#240202]/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#440303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#7A1E1E] flex items-center justify-between bg-gradient-to-r from-[#440303] via-[#690303] to-[#910303]">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2 tracking-tight">
                <Building2 className="w-4 h-4 text-[#FFE2E1]" />
                Create International Organization Lead
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-[#F5DADA] hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Company / Organization Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Nordic Robotics AS"
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Industry / Sector
                  </label>
                  <input
                    type="text"
                    value={newIndustry}
                    onChange={(e) => setNewIndustry(e.target.value)}
                    placeholder="e.g. Manufacturing & Technology"
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-[#FBF7F7] dark:bg-[#240202]/70 border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl">
                <GeoSelector
                  countryCode={newGeo.countryCode}
                  region={newGeo.region}
                  city={newGeo.city}
                  postalCode={newGeo.postalCode}
                  street={newGeo.street}
                  onChange={(geo) => {
                    if (geo.countryCode !== newGeo.countryCode) {
                      setNewIdentType(getDefaultIdentifierTypeForCountry(geo.countryCode));
                    }
                    setNewGeo({
                      countryCode: geo.countryCode,
                      countryName: geo.countryName,
                      region: geo.region || '',
                      city: geo.city || '',
                      postalCode: geo.postalCode || '',
                      street: geo.street || '',
                      currency: geo.currency || 'USD',
                    });
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Phone (Raw preserved; E.164 normalized separately)
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+44 20 7946 0912"
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] rounded-lg px-2.5 py-1.5 font-mono focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Public Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="contact@company.com"
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] rounded-lg px-2.5 py-1.5 font-mono focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Website
                  </label>
                  <input
                    type="text"
                    value={newWebsite}
                    onChange={(e) => setNewWebsite(e.target.value)}
                    placeholder="https://company.com"
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] rounded-lg px-2.5 py-1.5 font-mono focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[#EFE8E8] dark:border-[#7A1E1E]">
                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Primary ID Type
                  </label>
                  <select
                    value={newIdentType}
                    onChange={(e) => setNewIdentType(e.target.value)}
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  >
                    {uiIdentifierOptions.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Business Identifier Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={newIdentValue}
                    onChange={(e) => setNewIdentValue(e.target.value)}
                    placeholder="e.g. 01234567 or 974760673"
                    className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] rounded-lg px-2.5 py-1.5 font-mono focus:outline-none focus:border-[#910303] dark:focus:border-[#CE0404]"
                  />
                </div>
              </div>

              {createError && (
                <div className="p-2.5 bg-[#FFF1F1] dark:bg-[#2A0303] border border-[#E52825]/70 rounded-lg text-[#910303] dark:text-[#FFE0DF] font-medium">
                  {createError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EFE8E8] dark:border-[#7A1E1E]">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3.5 py-2 bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#440303] dark:text-[#FAF4F4] hover:border-[#910303] hover:bg-[#FDF6F6] dark:hover:bg-[#690303] font-semibold rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 bg-[#B30303] hover:bg-[#910303] disabled:opacity-60 text-white font-bold rounded-lg shadow-xs transition-colors"
                >
                  {isCreating ? 'Creating...' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Actions Bar (when items selected) */}
      {selectedIds.size > 0 && (
        <div className="bg-[#FDF4F4] dark:bg-[#690303] border border-[#D8B4B4] dark:border-[#CE0404]/70 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-[#440303] dark:text-[#FAF4F4] shadow-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold font-mono text-[#B30303] dark:text-[#FFE2E1]">{selectedIds.size}</span>
            <span className="font-semibold">leads selected</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[#543F3F] dark:text-[#DEC2C2] font-semibold">Move to:</span>
            <select
              onChange={(e) => {
                if (e.target.value) {
                  onBatchUpdateStage(Array.from(selectedIds), e.target.value);
                  setSelectedIds(new Set());
                }
              }}
              defaultValue=""
              className="bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] text-xs font-medium rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#910303]"
            >
              <option value="" disabled>
                Select stage...
              </option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setPitchModalMode('workflow')}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#440303] hover:bg-[#690303] text-white rounded-lg font-bold transition shadow-xs border border-[#910303]/60"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FFE2E1]" />
              Save, Enrich &amp; Draft Pitch
            </button>

            <button
              type="button"
              onClick={() => setShowBulkEnrichModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#B30303] hover:bg-[#910303] text-white rounded-lg font-semibold transition shadow-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Bulk Enrich Preview
            </button>

            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteConfirmTarget({ mode: 'batch', ids: Array.from(selectedIds) });
              }}
              className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition"
            >
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Leads Table */}
      <div className="bg-white dark:bg-[#440303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl overflow-hidden shadow-[0_1px_3px_rgba(36,2,2,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF6F6] dark:bg-[#240202] border-b border-[#E4DADA] dark:border-[#7A1E1E] text-[#440303] dark:text-[#F4E8E8] font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={selectedIds.size > 0 && selectedIds.size === filtered.length}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    className="rounded border-[#D4C2C2] dark:border-[#8C2828] accent-[#B30303]"
                  />
                </th>
                <th className="p-3.5">Company & Registration</th>
                <th className="p-3.5">Confidence</th>
                <th className="p-3.5">Location</th>
                <th className="p-3.5">Industry</th>
                <th className="p-3.5">Channels</th>
                <th className="p-3.5">Stage</th>
                <th className="p-3.5 text-right">Value</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8E8] dark:divide-[#690303]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-[#543F3F] dark:text-[#D1B0B0] font-medium">
                    <Building2 className="w-8 h-8 text-[#C9B3B3] dark:text-[#8C2828] mx-auto mb-2" />
                    No leads found matching your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((lead) => {
                  const isSelected = selectedIds.has(lead.id);
                  const stage = stages.find((s) => s.id === lead.pipelineStageId);

                  return (
                    <tr
                      key={lead.id}
                      className={`hover:bg-[#FDF8F8] dark:hover:bg-[#690303]/70 transition cursor-pointer ${
                        isSelected ? 'bg-[#FDF2F2] dark:bg-[#690303]' : ''
                      }`}
                      onClick={() => onSelectLead(lead)}
                    >
                      <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(lead.id)}
                          className="rounded border-[#D4C2C2] dark:border-[#8C2828] accent-[#B30303]"
                        />
                      </td>

                      {/* Company Name & Reg */}
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{lead.companyName}</span>
                          {lead.registrationNumber && (
                            <span className="text-[10px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950 px-1.5 py-0.2 rounded font-mono border border-blue-200 dark:border-blue-900">
                              {canonicalizeIdentifierType(lead.registrationType, lead.address?.countryCode) || 'REG'}
                            </span>
                          )}
                        </div>
                        {lead.registrationNumber && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            {lead.registrationNumber}
                          </div>
                        )}
                      </td>

                      {/* Confidence & Data Quality Score */}
                      <td className="p-3.5">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`font-mono text-xs font-bold ${
                              lead.confidenceScore >= 80
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {lead.confidenceScore}% conf
                          </span>
                          {qualityMap[lead.id] && (
                            <div className="flex items-center gap-1 text-[10px]">
                              <span
                                className={`px-1.5 py-0.2 rounded font-semibold ${
                                  qualityMap[lead.id].grade === 'A' || qualityMap[lead.id].grade === 'B'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : qualityMap[lead.id].grade === 'C'
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                                title={`Data Quality ${qualityMap[lead.id].overallScore}/100`}
                              >
                                Q:{qualityMap[lead.id].overallScore} ({qualityMap[lead.id].grade})
                              </span>
                              {qualityMap[lead.id].staleCount > 0 && (
                                <span
                                  className="px-1 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                                  title={`${qualityMap[lead.id].staleCount} stale attribute(s)`}
                                >
                                  Stale
                                </span>
                              )}
                              {qualityMap[lead.id].conflictCount > 0 && (
                                <span
                                  className="px-1 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                                  title={`${qualityMap[lead.id].conflictCount} open conflict(s)`}
                                >
                                  Conflict
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Location */}
                      <td className="p-3.5 text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="text-base" title={lead.address?.country || lead.address?.countryCode}>
                            {getCountryFlag(lead.address?.countryCode)}
                          </span>
                          <span className="truncate">
                            {[lead.address?.city, lead.address?.region, lead.address?.countryCode || lead.address?.country]
                              .filter(Boolean)
                              .join(', ') || 'Global'}
                          </span>
                        </div>
                      </td>

                      {/* Industry */}
                      <td className="p-3.5 text-slate-500 dark:text-slate-400">
                        <div className="truncate max-w-[130px]" title={lead.industry}>
                          {lead.industry}
                        </div>
                      </td>

                      {/* Contact Channels */}
                      <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          {sanitizeExternalUrl(lead.website) ? (
                            <a
                              href={sanitizeExternalUrl(lead.website)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-600 dark:text-blue-400 hover:underline p-1"
                              title={lead.website}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-slate-300 dark:text-slate-600 p-1">—</span>
                          )}

                          {lead.email ? (
                            <a
                              href={`mailto:${lead.email}`}
                              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 p-1"
                              title={lead.email}
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </a>
                          ) : null}

                          {(lead.phone || lead.phoneNormalized) ? (
                            <a
                              href={`tel:${lead.phoneNormalized || lead.phone}`}
                              className="text-emerald-600 dark:text-emerald-400 p-1"
                              title={lead.phoneNormalized ? `${lead.phone || ''} (E.164: ${lead.phoneNormalized})` : lead.phone}
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          ) : null}
                        </div>
                      </td>

                      {/* Pipeline Stage Select */}
                      <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                        <select
                          value={lead.pipelineStageId || ''}
                          onChange={(e) => {
                            if (e.target.value) onUpdateLeadStage(lead.id, e.target.value);
                          }}
                          className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-[11px] rounded px-2 py-1 focus:outline-hidden font-medium"
                          style={{
                            borderLeftColor: stage?.color || '#3b82f6',
                            borderLeftWidth: '3px',
                          }}
                        >
                          {(!lead.pipelineStageId || !stages.some((s) => s.id === lead.pipelineStageId)) && (
                            <option value="">Unassigned</option>
                          )}
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Opportunity Value */}
                      <td className="p-3.5 text-right font-semibold tabular-nums font-mono text-slate-950 dark:text-[#FAF4F4]">
                        {lead.opportunityValue
                          ? formatCurrencyLocale(
                              lead.opportunityValue,
                              lead.currency || 'USD',
                              getLocaleForCountry(lead.address?.countryCode, lead.currency)
                            )
                          : '—'}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => onSelectLead(lead)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="Inspect Lead Details"
                          >
                            <Layers className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteConfirmTarget({
                                mode: 'single',
                                id: lead.id,
                                name: lead.companyName,
                              });
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                            title="Delete Lead"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server Pagination Footer */}
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-xs text-slate-800 dark:text-slate-200"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono">
              Page {page} of {totalPages} ({totalMatching} matching)
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded border border-slate-300 dark:border-[#8C2828] bg-white dark:bg-slate-900 text-slate-800 dark:text-[#FAF4F4] disabled:opacity-55 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded border border-slate-300 dark:border-[#8C2828] bg-white dark:bg-slate-900 text-slate-800 dark:text-[#FAF4F4] disabled:opacity-55 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {showBulkEnrichModal && (
        <BulkEnrichmentModal
          leadIds={Array.from(selectedIds)}
          onClose={() => setShowBulkEnrichModal(false)}
          onCompleted={() => {
            setShowBulkEnrichModal(false);
            setSelectedIds(new Set());
            fetchServerLeads();
            fetchQualitySummary();
          }}
        />
      )}

      {pitchModalMode && (
        <SaveEnrichDraftModal
          mode={pitchModalMode}
          source="crm"
          existingLeadIds={
            selectedIds.size > 0
              ? Array.from(selectedIds)
              : filtered.map((l) => l.id)
          }
          onClose={() => setPitchModalMode(null)}
          onCompleted={() => {
            setSelectedIds(new Set());
            fetchServerLeads();
            fetchQualitySummary();
          }}
        />
      )}

      {deleteConfirmTarget && (
        <div className="fixed inset-0 bg-[#240202]/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#440303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#EFE8E8] dark:border-[#7A1E1E] flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#910303] dark:text-[#FFE2E1]">
                <Trash2 className="w-4 h-4" />
                <h3 className="text-sm font-extrabold">
                  {deleteConfirmTarget.mode === 'batch'
                    ? `Delete ${deleteConfirmTarget.ids.length} Selected Lead${deleteConfirmTarget.ids.length === 1 ? '' : 's'}?`
                    : 'Delete Lead?'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmTarget(null)}
                aria-label="Close delete confirmation"
                className="p-1 rounded-lg text-[#6B5454] dark:text-[#F5DADA] hover:bg-[#FAF6F6] dark:hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-[#422F2F] dark:text-[#E6D2D2]">
              <p>
                {deleteConfirmTarget.mode === 'batch'
                  ? `This will permanently remove ${deleteConfirmTarget.ids.length} selected ${deleteConfirmTarget.ids.length === 1 ? 'company' : 'companies'} and their linked CRM notes and activities from your workspace.`
                  : `This will permanently remove "${deleteConfirmTarget.name}" and its linked CRM notes and activities from your workspace.`}
              </p>

              {deleteError && (
                <div className="p-2.5 bg-[#FFF1F1] dark:bg-[#2A0303] border border-[#E52825]/70 rounded-lg text-[#910303] dark:text-[#FFE0DF] font-medium">
                  {deleteError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteConfirmTarget(null)}
                  className="px-3.5 py-2 bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#440303] dark:text-[#FAF4F4] hover:border-[#910303] font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={async () => {
                    setIsDeleting(true);
                    setDeleteError(null);
                    try {
                      if (deleteConfirmTarget.mode === 'batch') {
                        const idsToRemove = deleteConfirmTarget.ids;
                        await onBatchDelete(idsToRemove);
                        const removedSet = new Set(idsToRemove);
                        setServerLeads((prev) => prev.filter((l) => !removedSet.has(l.id)));
                        setTotalMatching((prev) => Math.max(0, prev - idsToRemove.length));
                        setSelectedIds(new Set());
                      } else {
                        const idToRemove = deleteConfirmTarget.id;
                        await onDeleteLead(idToRemove);
                        setServerLeads((prev) => prev.filter((l) => l.id !== idToRemove));
                        setTotalMatching((prev) => Math.max(0, prev - 1));
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          next.delete(idToRemove);
                          return next;
                        });
                      }
                      setDeleteConfirmTarget(null);
                      fetchServerLeads();
                    } catch (err: unknown) {
                      setDeleteError(
                        err instanceof Error ? err.message : 'Failed to delete lead(s).'
                      );
                    } finally {
                      setIsDeleting(false);
                    }
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold rounded-lg shadow-xs transition-colors"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Phase 13: Owner-Only Private Notes Search Modal */}
      {showNotesSearch && (
        <div className="fixed inset-0 bg-[#240202]/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#440303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-2xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-[#7A1E1E] bg-gradient-to-r from-[#440303] via-[#690303] to-[#910303] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-[#FFE2E1]" />
                <div>
                  <h3 className="text-sm font-extrabold text-white tracking-tight">
                    Private CRM Notes Search
                  </h3>
                  <p className="text-[11px] font-medium text-[#F5DADA]">
                    Owner-only private notes across companies, decision-makers, and opportunities
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNotesSearch(false)}
                aria-label="Close private notes search"
                className="p-1.5 rounded-lg text-[#F5DADA] hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-[#EFE8E8] dark:border-[#7A1E1E] flex items-center gap-3 flex-wrap bg-[#FAF7F7] dark:bg-[#3A0303]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[#6B5454] dark:text-[#C9A7A7] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={notesQuery}
                  onChange={(e) => setNotesQuery(e.target.value)}
                  placeholder="Search private notes by text, title, or tag..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs font-medium rounded-lg border border-[#D4C2C2] dark:border-[#8C2828] bg-white dark:bg-[#240202] text-[#240202] dark:text-[#FAF4F4] placeholder:text-[#7D6666] dark:placeholder:text-[#C9A7A7] focus:outline-none focus:border-[#910303]"
                />
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#440303] dark:text-[#E6D2D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={notesPinnedOnly}
                  onChange={(e) => setNotesPinnedOnly(e.target.checked)}
                  className="rounded border-[#D4C2C2] dark:border-[#8C2828] accent-[#B30303]"
                />
                <span>Pinned only</span>
              </label>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
              {loadingNotes ? (
                <div className="py-10 text-center text-xs font-medium text-[#543F3F] dark:text-[#DEC2C2]">Searching private notes...</div>
              ) : notesResults.length === 0 ? (
                <div className="py-10 text-center text-xs font-medium text-[#543F3F] dark:text-[#DEC2C2]">
                  No private notes matched your query. Add private notes inside any Company or Person CRM profile.
                </div>
              ) : (
                notesResults.map((note) => {
                  const linkedLead = note.leadId ? leads.find((l) => l.id === note.leadId) : undefined;
                  return (
                    <div
                      key={note.id}
                      className="p-3.5 rounded-xl border border-[#E4DADA] dark:border-[#7A1E1E] bg-[#FAF7F7] dark:bg-[#240202]/70 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-[#240202] dark:text-white flex items-center gap-1.5">
                          {note.pinned && <Pin className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                          <span>{note.title || getNoteCategoryLabel(note.category)}</span>
                        </div>
                        <span className="text-[10px] font-mono font-medium text-[#543F3F] dark:text-[#C9A7A7]">
                          {getNoteCategoryLabel(note.category)} · {new Date(note.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-[#422F2F] dark:text-[#E6D2D2] whitespace-pre-wrap leading-relaxed">
                        {note.content}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-[#543F3F] dark:text-[#C9A7A7] pt-1">
                        <span>
                          {note.tags.length > 0 ? note.tags.map((t) => `#${t}`).join(' ') : 'Owner only'}
                        </span>
                        {linkedLead && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowNotesSearch(false);
                              onSelectLead(linkedLead);
                            }}
                            className="text-[#B30303] dark:text-[#FF9492] hover:underline font-bold"
                          >
                            Open {linkedLead.companyName}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
