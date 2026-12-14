import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  X,
  Check,
  Copy,
  Mail,
  MessageCircle,
  Instagram,
  Linkedin,
  Globe,
  Phone,
  CheckCircle2,
  CalendarClock,
  Loader2,
  SlidersHorizontal,
  ExternalLink,
  RotateCcw,
  Languages,
  Download,
  Layers,
} from 'lucide-react';
import type { CanonicalLead } from '../types.ts';
import { apiFetch } from '../utils/apiFetch.ts';
import { sanitizeExternalUrl } from '../utils/safeUrl.ts';
import {
  BUILTIN_PITCH_PRESETS,
  PITCH_PLACEHOLDERS,
  REGIONAL_LANGUAGE_OPTIONS,
  generateMultiChannelPitch,
  type PitchLanguageMode,
  type PitchTemplatePreset,
  type RegionalLanguageCode,
} from '../../shared/pitchTemplates.ts';

const STORAGE_KEY = 'leed_pitch_workflow_config_v2';

interface SavedPitchConfig {
  presetId: string;
  offerName: string;
  valueProposition: string;
  callToAction: string;
  senderName: string;
  emailSubjectTemplate: string;
  emailBodyTemplate: string;
  whatsappTemplate: string;
  instagramDmTemplate: string;
  linkedinDmTemplate: string;
  languageMode: PitchLanguageMode;
  regionalLanguage: RegionalLanguageCode;
  followUpDays: number;
  runWebsiteEnrichment: boolean;
  createFollowUpTasks: boolean;
}

interface QuickLaunchItem {
  leadId: string;
  sourceLeadId: string;
  companyName: string;
  city: string;
  country: string;
  industry: string;
  website: string;
  email: string;
  phone: string;
  instagramUrl: string;
  linkedinUrl: string;
  facebookUrl: string;
  enriched: boolean;
  enrichmentNote: string;
  taskId?: string;
  taskDueDate?: string;
  outreachMessageId?: string;
  pitches: {
    resolvedLanguageCode?: string;
    resolvedLanguageLabel?: string;
    emailSubject: string;
    emailBody: string;
    whatsappBody: string;
    instagramDmBody: string;
    linkedinDmBody: string;
  };
}

interface QuickLaunchResponse {
  success: boolean;
  campaignId: string;
  campaignName: string;
  truncatedCount: number;
  summary: {
    processed: number;
    enriched: number;
    savedAdded: number;
    savedUpdated: number;
    savedSkipped: number;
    emailsFound: number;
    phonesFound: number;
    instagramsFound: number;
    linkedinsFound?: number;
    outreachDraftsCreated: number;
    tasksCreated: number;
    followUpDueDate?: string;
  };
  items: QuickLaunchItem[];
}

export interface SaveEnrichDraftModalProps {
  mode: 'workflow' | 'templates';
  source: 'discovery' | 'crm';
  searchId?: string;
  leads?: CanonicalLead[];
  existingLeadIds?: string[];
  duplicatePolicy?: 'merge_preserve_crm' | 'skip';
  onClose: () => void;
  onCompleted?: (savedSourceIds: string[]) => void;
}

type ChannelViewTab = 'all' | 'email' | 'whatsapp' | 'instagram' | 'linkedin';

function loadInitialConfig(): SavedPitchConfig {
  const fallback = BUILTIN_PITCH_PRESETS[0];
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('leed_pitch_workflow_config_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPitchConfig>;
      return {
        presetId: parsed.presetId || fallback.id,
        offerName: parsed.offerName || fallback.offerName,
        valueProposition: parsed.valueProposition || fallback.valueProposition,
        callToAction: parsed.callToAction || fallback.callToAction,
        senderName: parsed.senderName || '',
        emailSubjectTemplate: parsed.emailSubjectTemplate || fallback.emailSubject,
        emailBodyTemplate: parsed.emailBodyTemplate || fallback.emailBody,
        whatsappTemplate: parsed.whatsappTemplate || fallback.whatsappBody,
        instagramDmTemplate: parsed.instagramDmTemplate || fallback.instagramDmBody,
        linkedinDmTemplate: parsed.linkedinDmTemplate || fallback.linkedinDmBody,
        languageMode:
          parsed.languageMode === 'english' ||
          parsed.languageMode === 'regional' ||
          parsed.languageMode === 'both'
            ? parsed.languageMode
            : 'both',
        regionalLanguage: (parsed.regionalLanguage as RegionalLanguageCode) || 'auto',
        followUpDays:
          typeof parsed.followUpDays === 'number' && parsed.followUpDays >= 1
            ? Math.min(30, parsed.followUpDays)
            : fallback.followUpDays,
        runWebsiteEnrichment: parsed.runWebsiteEnrichment !== false,
        createFollowUpTasks: parsed.createFollowUpTasks !== false,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    presetId: fallback.id,
    offerName: fallback.offerName,
    valueProposition: fallback.valueProposition,
    callToAction: fallback.callToAction,
    senderName: '',
    emailSubjectTemplate: fallback.emailSubject,
    emailBodyTemplate: fallback.emailBody,
    whatsappTemplate: fallback.whatsappBody,
    instagramDmTemplate: fallback.instagramDmBody,
    linkedinDmTemplate: fallback.linkedinDmBody,
    languageMode: 'both',
    regionalLanguage: 'auto',
    followUpDays: fallback.followUpDays,
    runWebsiteEnrichment: true,
    createFollowUpTasks: true,
  };
}

function buildWhatsappUrl(phone: string, text: string): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function buildMailtoUrl(email: string, subject: string, body: string): string | null {
  const clean = email.trim();
  if (!clean || !clean.includes('@')) return null;
  return `mailto:${encodeURIComponent(clean)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function buildLinkedinSearchUrl(companyName: string, city?: string): string {
  const q = [companyName, city].filter(Boolean).join(' ');
  return `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(q)}`;
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const SaveEnrichDraftModal: React.FC<SaveEnrichDraftModalProps> = ({
  mode,
  source,
  searchId,
  leads = [],
  existingLeadIds = [],
  duplicatePolicy = 'merge_preserve_crm',
  onClose,
  onCompleted,
}) => {
  const [config, setConfig] = useState<SavedPitchConfig>(loadInitialConfig);
  const [campaignName, setCampaignName] = useState<string>(() => {
    const today = new Date().toISOString().slice(0, 10);
    return `${loadInitialConfig().offerName} — ${today}`;
  });
  const [showTemplateEditor, setShowTemplateEditor] = useState<boolean>(mode === 'templates');
  const [editorChannel, setEditorChannel] = useState<'email' | 'whatsapp' | 'instagram' | 'linkedin'>('email');

  // Preview sample fields for standalone Templates mode
  const [previewCompany, setPreviewCompany] = useState('Aarav Silk & Apparel');
  const [previewCity, setPreviewCity] = useState('Chennai');
  const [previewCountry, setPreviewCountry] = useState('India');
  const [previewIndustry, setPreviewIndustry] = useState('Clothing & Fashion');

  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QuickLaunchResponse | null>(null);
  const [activeCardChannel, setActiveCardChannel] = useState<Record<string, ChannelViewTab>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedDefaultsNotice, setSavedDefaultsNotice] = useState(false);

  const targetCount = source === 'crm' ? existingLeadIds.length : leads.length;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Non-blocking
    }
  }, [config]);

  const applyPreset = (preset: PitchTemplatePreset) => {
    setConfig((prev) => ({
      ...prev,
      presetId: preset.id,
      offerName: preset.offerName,
      valueProposition: preset.valueProposition,
      callToAction: preset.callToAction,
      emailSubjectTemplate: preset.emailSubject,
      emailBodyTemplate: preset.emailBody,
      whatsappTemplate: preset.whatsappBody,
      instagramDmTemplate: preset.instagramDmBody,
      linkedinDmTemplate: preset.linkedinDmBody,
      followUpDays: preset.followUpDays,
    }));
    setCampaignName(`${preset.offerName} — ${new Date().toISOString().slice(0, 10)}`);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      setError('Clipboard copy was blocked by browser permissions. You can select and copy the text directly.');
    }
  };

  const livePreview = useMemo(
    () =>
      generateMultiChannelPitch(
        {
          companyName: previewCompany,
          industry: previewIndustry,
          website: 'https://example-brand.in',
          address: {
            city: previewCity,
            country: previewCountry,
            countryCode: previewCountry.toLowerCase().includes('india') ? 'IN' : undefined,
          },
        },
        {
          offerName: config.offerName,
          valueProposition: config.valueProposition,
          callToAction: config.callToAction,
          senderName: config.senderName || 'Your Name',
          emailSubjectTemplate: config.emailSubjectTemplate,
          emailBodyTemplate: config.emailBodyTemplate,
          whatsappTemplate: config.whatsappTemplate,
          instagramDmTemplate: config.instagramDmTemplate,
          linkedinDmTemplate: config.linkedinDmTemplate,
          languageMode: config.languageMode,
          regionalLanguage: config.regionalLanguage,
        }
      ),
    [config, previewCompany, previewCity, previewCountry, previewIndustry]
  );

  const handleRunWorkflow = async () => {
    setIsRunning(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        campaignName: campaignName.trim() || `${config.offerName} — ${new Date().toISOString().slice(0, 10)}`,
        offerName: config.offerName,
        valueProposition: config.valueProposition,
        callToAction: config.callToAction,
        senderName: config.senderName.trim() || undefined,
        emailSubjectTemplate: config.emailSubjectTemplate,
        emailBodyTemplate: config.emailBodyTemplate,
        whatsappTemplate: config.whatsappTemplate,
        instagramDmTemplate: config.instagramDmTemplate,
        linkedinDmTemplate: config.linkedinDmTemplate,
        languageMode: config.languageMode,
        regionalLanguage: config.regionalLanguage,
        runWebsiteEnrichment: config.runWebsiteEnrichment,
        createFollowUpTasks: config.createFollowUpTasks,
        followUpDays: config.followUpDays,
        duplicatePolicy,
      };

      if (source === 'crm') {
        payload.existingLeadIds = existingLeadIds;
      } else if (searchId && leads.length > 0) {
        payload.searchId = searchId;
        payload.leadIds = leads.map((l) => l.id);
      } else {
        payload.leads = leads;
      }

      const res = await apiFetch('/api/discovery/save-enrich-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to run Save, Enrich & Draft Pitch.');
      }

      setResult(data as QuickLaunchResponse);
      if (onCompleted) {
        onCompleted((data.items || []).map((it: QuickLaunchItem) => it.sourceLeadId));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Workflow execution failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleExportAllPitchesCsv = () => {
    if (!result || result.items.length === 0) return;
    const headers = [
      'Company Name',
      'City',
      'Country',
      'Website',
      'Email',
      'Phone / WhatsApp',
      'Instagram URL',
      'LinkedIn URL',
      'Language',
      'Cold Email Subject',
      'Cold Email Body',
      'WhatsApp Draft',
      'Instagram DM Draft',
      'LinkedIn DM Draft',
      'Follow-Up Due Date',
    ];
    const rows = result.items.map((it) =>
      [
        it.companyName,
        it.city,
        it.country,
        it.website,
        it.email,
        it.phone,
        it.instagramUrl,
        it.linkedinUrl,
        it.pitches.resolvedLanguageLabel || '',
        it.pitches.emailSubject,
        it.pitches.emailBody,
        it.pitches.whatsappBody,
        it.pitches.instagramDmBody,
        it.pitches.linkedinDmBody,
        it.taskDueDate || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leed-4channel-pitches-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-[#240202]/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#440303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#7A1E1E] bg-gradient-to-r from-[#440303] via-[#690303] to-[#910303] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#FFE2E1]" />
            <div>
              <h3 className="text-sm font-extrabold text-white tracking-tight">
                {mode === 'templates'
                  ? '4-Channel Bilingual Pitch Templates (Email · WhatsApp · Instagram · LinkedIn)'
                  : result
                  ? '4-Channel Bilingual Pitch Pack Ready — Email, WhatsApp, Instagram & LinkedIn'
                  : source === 'crm'
                  ? `Enrich & Draft All 4 Channels (${targetCount} ${targetCount === 1 ? 'Lead' : 'Leads'})`
                  : `Save, Enrich & Draft All 4 Channels (${targetCount} ${targetCount === 1 ? 'Lead' : 'Leads'})`}
              </h3>
              <p className="text-[11px] font-medium text-[#F5DADA]">
                English + Regional Language pitches prepared across Cold Email, WhatsApp, Instagram DM, and LinkedIn with 1-click launch &amp; copy (automated blasting stays disabled).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#F5DADA] hover:text-white hover:bg-white/15 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {!result && (
            <>
              {/* 1. Preset Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#440303] dark:text-[#FAF4F4] uppercase tracking-wider text-[10px]">
                    1. Choose an Offer Preset (reusable for any industry)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const active =
                        BUILTIN_PITCH_PRESETS.find((p) => p.id === config.presetId) ||
                        BUILTIN_PITCH_PRESETS[0];
                      applyPreset(active);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#910303] dark:text-[#FFACA9] hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Preset Text
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {BUILTIN_PITCH_PRESETS.map((preset) => {
                    const selected = config.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`text-left p-2.5 rounded-xl border transition-all ${
                          selected
                            ? 'bg-[#FDF4F4] dark:bg-[#690303] border-[#B30303] dark:border-[#FF9492] ring-1 ring-[#B30303]/40'
                            : 'bg-[#FAF7F7] dark:bg-[#240202] border-[#E4DADA] dark:border-[#7A1E1E] hover:border-[#B30303]/60'
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#B30303] dark:text-[#FF9492]">
                          {preset.category}
                        </div>
                        <div className="font-bold text-[#240202] dark:text-white mt-0.5 leading-snug">
                          {preset.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Language Controls: English + Regional Language */}
              <div className="p-3.5 rounded-xl bg-[#FDF4F4] dark:bg-[#3A0303] border border-[#D8B4B4] dark:border-[#8C2828] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <Languages className="w-4 h-4 text-[#B30303] dark:text-[#FF9492] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#440303] dark:text-white">
                      2. Pitch Language (English &amp; Regional)
                    </div>
                    <div className="text-[11px] text-[#543F3F] dark:text-[#DEC2C2]">
                      Auto-detect matches each brand&apos;s city/state/country (e.g. Chennai &rarr; Tamil, Hyderabad &rarr; Telugu, Bengaluru &rarr; Kannada, Mumbai &rarr; Marathi, Delhi &rarr; Hindi).
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex rounded-lg border border-[#D4C2C2] dark:border-[#8C2828] bg-white dark:bg-[#240202] p-0.5">
                    {(
                      [
                        { id: 'both', label: 'Both (EN + Regional)' },
                        { id: 'english', label: 'English Only' },
                        { id: 'regional', label: 'Regional Only' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, languageMode: opt.id }))}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                          config.languageMode === opt.id
                            ? 'bg-[#B30303] text-white'
                            : 'text-[#440303] dark:text-[#F5DADA] hover:bg-[#FAF6F6] dark:hover:bg-[#690303]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {config.languageMode !== 'english' && (
                    <select
                      value={config.regionalLanguage}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          regionalLanguage: e.target.value as RegionalLanguageCode,
                        }))
                      }
                      aria-label="Regional language"
                      className="bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    >
                      {REGIONAL_LANGUAGE_OPTIONS.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* 3. Offer Customization Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202]/70 border border-[#E4DADA] dark:border-[#7A1E1E]">
                {mode === 'workflow' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                      Campaign Name (saved in Outreach)
                    </label>
                    <input
                      type="text"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      className="w-full bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Your Product / Offer (`{`{{offer_name}}`}`)
                  </label>
                  <input
                    type="text"
                    value={config.offerName}
                    onChange={(e) => setConfig((c) => ({ ...c, offerName: e.target.value }))}
                    placeholder="e.g. AI Virtual Try-On for Clothing Stores"
                    className="w-full bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Your Name / Sign-off (`{`{{sender_name}}`}`)
                  </label>
                  <input
                    type="text"
                    value={config.senderName}
                    onChange={(e) => setConfig((c) => ({ ...c, senderName: e.target.value }))}
                    placeholder="Defaults to your owner profile name"
                    className="w-full bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Value Proposition (`{`{{value_prop}}`}`)
                  </label>
                  <input
                    type="text"
                    value={config.valueProposition}
                    onChange={(e) => setConfig((c) => ({ ...c, valueProposition: e.target.value }))}
                    className="w-full bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                    Call to Action (`{`{{cta}}`}`)
                  </label>
                  <input
                    type="text"
                    value={config.callToAction}
                    onChange={(e) => setConfig((c) => ({ ...c, callToAction: e.target.value }))}
                    className="w-full bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#910303]"
                  />
                </div>

                {mode === 'workflow' && (
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-1 border-t border-[#EFE8E8] dark:border-[#7A1E1E]">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#440303] dark:text-[#FAF4F4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.runWebsiteEnrichment}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, runWebsiteEnrichment: e.target.checked }))
                        }
                        className="rounded border-[#D4C2C2] accent-[#B30303]"
                      />
                      <span>Enrich websites (extract real email, phone, Instagram &amp; LinkedIn)</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#440303] dark:text-[#FAF4F4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.createFollowUpTasks}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, createFollowUpTasks: e.target.checked }))
                        }
                        className="rounded border-[#D4C2C2] accent-[#B30303]"
                      />
                      <span>Add follow-up task in</span>
                    </label>

                    <select
                      value={config.followUpDays}
                      disabled={!config.createFollowUpTasks}
                      onChange={(e) =>
                        setConfig((c) => ({ ...c, followUpDays: Number(e.target.value) || 3 }))
                      }
                      className="bg-white dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-md px-2 py-1 text-xs disabled:opacity-50"
                    >
                      <option value={1}>1 day</option>
                      <option value={2}>2 days</option>
                      <option value={3}>3 days</option>
                      <option value={5}>5 days</option>
                      <option value={7}>7 days</option>
                    </select>
                  </div>
                )}
              </div>

              {/* 4. Multi-Channel Template Editor */}
              <div className="border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#FAF6F6] dark:bg-[#240202] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTemplateEditor((s) => !s)}
                    className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-[#FAF4F4]"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#B30303] dark:text-[#FF9492]" />
                    <span>
                      {mode === 'templates'
                        ? 'Edit English Base Templates (Cold Email · WhatsApp · Instagram · LinkedIn)'
                        : showTemplateEditor
                        ? 'Hide 4-Channel Template Editor'
                        : 'Customize 4-Channel English Templates'}
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'email', label: 'Cold Email' },
                        { id: 'whatsapp', label: 'WhatsApp' },
                        { id: 'instagram', label: 'Instagram DM' },
                        { id: 'linkedin', label: 'LinkedIn DM' },
                      ] as const
                    ).map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setEditorChannel(ch.id);
                          setShowTemplateEditor(true);
                        }}
                        className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition ${
                          editorChannel === ch.id && showTemplateEditor
                            ? 'bg-[#B30303] text-white'
                            : 'bg-white dark:bg-[#440303] text-[#440303] dark:text-[#F5DADA] border border-[#D4C2C2] dark:border-[#7A1E1E]'
                        }`}
                      >
                        {ch.label}
                      </button>
                    ))}
                  </div>
                </div>

                {showTemplateEditor && (
                  <div className="p-3.5 space-y-2.5 bg-white dark:bg-[#3A0303]">
                    <div className="flex flex-wrap gap-1 text-[10px] text-[#543F3F] dark:text-[#DEC2C2]">
                      <span className="font-semibold">Variables:</span>
                      {PITCH_PLACEHOLDERS.map((ph) => (
                        <span
                          key={ph}
                          className="font-mono px-1.5 py-0.5 rounded bg-[#FAF6F6] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]"
                        >
                          {ph}
                        </span>
                      ))}
                    </div>

                    {editorChannel === 'email' && (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                            Email Subject Template
                          </label>
                          <input
                            type="text"
                            value={config.emailSubjectTemplate}
                            onChange={(e) =>
                              setConfig((c) => ({ ...c, emailSubjectTemplate: e.target.value }))
                            }
                            className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-1.5 font-mono text-[11px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                            Cold Email Body Template
                          </label>
                          <textarea
                            rows={6}
                            value={config.emailBodyTemplate}
                            onChange={(e) =>
                              setConfig((c) => ({ ...c, emailBodyTemplate: e.target.value }))
                            }
                            className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-2 font-mono text-[11px] leading-relaxed"
                          />
                        </div>
                      </div>
                    )}

                    {editorChannel === 'whatsapp' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                          WhatsApp Message Template
                        </label>
                        <textarea
                          rows={5}
                          value={config.whatsappTemplate}
                          onChange={(e) =>
                            setConfig((c) => ({ ...c, whatsappTemplate: e.target.value }))
                          }
                          className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-2 font-mono text-[11px] leading-relaxed"
                        />
                      </div>
                    )}

                    {editorChannel === 'instagram' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                          Instagram DM Template
                        </label>
                        <textarea
                          rows={4}
                          value={config.instagramDmTemplate}
                          onChange={(e) =>
                            setConfig((c) => ({ ...c, instagramDmTemplate: e.target.value }))
                          }
                          className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-2 font-mono text-[11px] leading-relaxed"
                        />
                      </div>
                    )}

                    {editorChannel === 'linkedin' && (
                      <div>
                        <label className="block text-[11px] font-semibold text-[#440303] dark:text-[#E6D2D2] mb-1">
                          LinkedIn Connection Note / DM Template
                        </label>
                        <textarea
                          rows={4}
                          value={config.linkedinDmTemplate}
                          onChange={(e) =>
                            setConfig((c) => ({ ...c, linkedinDmTemplate: e.target.value }))
                          }
                          className="w-full bg-[#FAF7F7] dark:bg-[#240202] border border-[#D4C2C2] dark:border-[#8C2828] text-[#240202] dark:text-[#FAF4F4] rounded-lg px-2.5 py-2 font-mono text-[11px] leading-relaxed"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Standalone Templates Mode: Live Rendered 4-Stream Preview & Copy */}
              {mode === 'templates' && (
                <div className="space-y-3 p-3.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202]/80 border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#440303] dark:text-[#FAF4F4] uppercase tracking-wider text-[10px]">
                        Live 4-Stream Preview ({livePreview.resolvedLanguageLabel})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            'preview-all-4',
                            `[COLD EMAIL]\nSubject: ${livePreview.emailSubject}\n\n${livePreview.emailBody}\n\n====================\n[WHATSAPP]\n${livePreview.whatsappBody}\n\n====================\n[INSTAGRAM DM]\n${livePreview.instagramDmBody}\n\n====================\n[LINKEDIN DM]\n${livePreview.linkedinDmBody}`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#440303] hover:bg-[#690303] text-white text-[10px] font-bold"
                      >
                        {copiedKey === 'preview-all-4' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedKey === 'preview-all-4' ? 'Copied All 4' : 'Copy All 4 Streams'}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={previewCompany}
                        onChange={(e) => setPreviewCompany(e.target.value)}
                        placeholder="Company"
                        className="w-36 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] rounded px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        value={previewCity}
                        onChange={(e) => setPreviewCity(e.target.value)}
                        placeholder="City"
                        className="w-24 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] rounded px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        value={previewCountry}
                        onChange={(e) => setPreviewCountry(e.target.value)}
                        placeholder="Country"
                        className="w-24 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] rounded px-2 py-1 text-[11px]"
                      />
                      <input
                        type="text"
                        value={previewIndustry}
                        onChange={(e) => setPreviewIndustry(e.target.value)}
                        placeholder="Industry"
                        className="w-32 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] rounded px-2 py-1 text-[11px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Cold Email */}
                    <div className="bg-white dark:bg-[#3A0303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                          <Mail className="w-3.5 h-3.5 text-[#B30303] dark:text-[#FF9492]" />
                          Cold Email
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'preview-email',
                              `Subject: ${livePreview.emailSubject}\n\n${livePreview.emailBody}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#B30303] hover:bg-[#910303] text-white text-[10px] font-semibold"
                        >
                          {copiedKey === 'preview-email' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedKey === 'preview-email' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <div className="text-[11px] font-semibold text-[#6B5454] dark:text-[#F5DADA] border-b border-[#EFE8E8] dark:border-[#7A1E1E] pb-1.5">
                        Subject: {livePreview.emailSubject}
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-56 overflow-y-auto">
                        {livePreview.emailBody}
                      </pre>
                    </div>

                    {/* WhatsApp */}
                    <div className="bg-white dark:bg-[#3A0303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          WhatsApp
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('preview-wa', livePreview.whatsappBody)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold"
                        >
                          {copiedKey === 'preview-wa' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedKey === 'preview-wa' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-56 overflow-y-auto">
                        {livePreview.whatsappBody}
                      </pre>
                    </div>

                    {/* Instagram DM */}
                    <div className="bg-white dark:bg-[#3A0303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                          <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                          Instagram DM
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('preview-ig', livePreview.instagramDmBody)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-pink-600 hover:bg-pink-700 text-white text-[10px] font-semibold"
                        >
                          {copiedKey === 'preview-ig' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedKey === 'preview-ig' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-56 overflow-y-auto">
                        {livePreview.instagramDmBody}
                      </pre>
                    </div>

                    {/* LinkedIn DM */}
                    <div className="bg-white dark:bg-[#3A0303] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-xl p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                          <Linkedin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          LinkedIn DM
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('preview-li', livePreview.linkedinDmBody)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-semibold"
                        >
                          {copiedKey === 'preview-li' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedKey === 'preview-li' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-56 overflow-y-auto">
                        {livePreview.linkedinDmBody}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {mode === 'workflow' && targetCount > 30 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-medium">
                  Note: 1-click Save, Enrich &amp; Draft processes up to 30 companies per run so live website inspection finishes fast. The first 30 selected companies will be processed now.
                </div>
              )}
            </>
          )}

          {error && (
            <div className="p-3 bg-[#FFF1F1] dark:bg-[#2A0303] border border-[#E52825]/70 rounded-xl text-[#910303] dark:text-[#FFE0DF] font-semibold">
              {error}
            </div>
          )}

          {/* Completed Results View */}
          {result && (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">Processed</div>
                  <div className="text-base font-extrabold text-[#240202] dark:text-white font-mono">
                    {result.summary.processed}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">Sites Enriched</div>
                  <div className="text-base font-extrabold text-[#B30303] dark:text-[#FF9492] font-mono">
                    {result.summary.enriched}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">Emails</div>
                  <div className="text-base font-extrabold text-[#240202] dark:text-white font-mono">
                    {result.summary.emailsFound}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">Phones / WA</div>
                  <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 font-mono">
                    {result.summary.phonesFound}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">Instagram</div>
                  <div className="text-base font-extrabold text-pink-600 dark:text-pink-400 font-mono">
                    {result.summary.instagramsFound}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">LinkedIn</div>
                  <div className="text-base font-extrabold text-sky-600 dark:text-sky-400 font-mono">
                    {result.summary.linkedinsFound || 0}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FAF7F7] dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E]">
                  <div className="text-[10px] text-[#6B5454] dark:text-[#D1B0B0] font-semibold">Tasks Created</div>
                  <div className="text-base font-extrabold text-[#240202] dark:text-white font-mono">
                    {result.summary.tasksCreated}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      {result.summary.processed} lead(s) synced to CRM, queued in Outreach (&ldquo;{result.campaignName}&rdquo;) with all 4 streams, and scheduled in Tasks
                      {result.summary.followUpDueDate ? ` for ${result.summary.followUpDueDate}` : ''}.
                    </div>
                    <div className="text-[11px] opacity-90 mt-0.5">
                      Launch Email, WhatsApp, Instagram, and LinkedIn directly from each card below, or export all 4-channel pitches to CSV.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportAllPitchesCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export All 4-Channel Pitches (CSV)
                </button>
              </div>

              {/* Per-Lead Enriched 4-Stream Pitch Cards */}
              <div className="space-y-3">
                {result.items.map((item) => {
                  const tab: ChannelViewTab = activeCardChannel[item.leadId] || 'all';
                  const safeWeb = item.website ? sanitizeExternalUrl(item.website) : '';
                  const safeIg = item.instagramUrl ? sanitizeExternalUrl(item.instagramUrl) : '';
                  const safeLi = item.linkedinUrl
                    ? sanitizeExternalUrl(item.linkedinUrl)
                    : buildLinkedinSearchUrl(item.companyName, item.city);
                  const waHref = item.phone ? buildWhatsappUrl(item.phone, item.pitches.whatsappBody) : null;
                  const mailtoHref = item.email
                    ? buildMailtoUrl(item.email, item.pitches.emailSubject, item.pitches.emailBody)
                    : null;

                  const all4BundleText = `[COLD EMAIL]\nTo: ${item.email || '(add email)'}\nSubject: ${item.pitches.emailSubject}\n\n${item.pitches.emailBody}\n\n====================\n[WHATSAPP]\n${item.pitches.whatsappBody}\n\n====================\n[INSTAGRAM DM]\n${item.pitches.instagramDmBody}\n\n====================\n[LINKEDIN DM]\n${item.pitches.linkedinDmBody}`;

                  return (
                    <div
                      key={item.leadId}
                      className="rounded-xl border border-[#E4DADA] dark:border-[#7A1E1E] bg-[#FAF7F7] dark:bg-[#240202]/70 overflow-hidden"
                    >
                      <div className="px-3.5 py-2.5 bg-white dark:bg-[#3A0303] border-b border-[#EFE8E8] dark:border-[#7A1E1E] flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-[#240202] dark:text-white text-xs">
                              {item.companyName}
                            </span>
                            {(item.city || item.country) && (
                              <span className="font-medium text-[#6B5454] dark:text-[#DEC2C2]">
                                · {[item.city, item.country].filter(Boolean).join(', ')}
                              </span>
                            )}
                            {item.pitches.resolvedLanguageLabel && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FDF4F4] dark:bg-[#690303] border border-[#D8B4B4] dark:border-[#8C2828] text-[#910303] dark:text-[#FFE2E1]">
                                {item.pitches.resolvedLanguageLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-[#543F3F] dark:text-[#DEC2C2]">
                            {item.email ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[#240202] dark:text-[#FAF4F4]">
                                <Mail className="w-3 h-3 text-[#B30303] dark:text-[#FF9492]" />
                                {item.email}
                              </span>
                            ) : (
                              <span className="opacity-70">No public email found</span>
                            )}

                            {item.phone && (
                              <span className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-300">
                                <Phone className="w-3 h-3" />
                                {item.phone}
                              </span>
                            )}

                            {safeIg && (
                              <a
                                href={safeIg}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-pink-600 dark:text-pink-400 hover:underline font-semibold"
                              >
                                <Instagram className="w-3 h-3" />
                                Instagram
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}

                            <a
                              href={safeLi}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-semibold"
                            >
                              <Linkedin className="w-3 h-3" />
                              {item.linkedinUrl ? 'LinkedIn' : 'Find on LinkedIn'}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>

                            {safeWeb && (
                              <a
                                href={safeWeb}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                <Globe className="w-3 h-3" />
                                Website
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}

                            {item.taskDueDate && (
                              <span className="inline-flex items-center gap-1 text-[#6B5454] dark:text-[#DEC2C2]">
                                <CalendarClock className="w-3 h-3" />
                                Follow-up: {item.taskDueDate}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Channel Tabs + Copy All 4 */}
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(`all4-${item.leadId}`, all4BundleText)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#440303] hover:bg-[#690303] text-white text-[10px] font-bold"
                          >
                            {copiedKey === `all4-${item.leadId}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedKey === `all4-${item.leadId}` ? 'Copied All 4' : 'Copy All 4'}
                          </button>

                          {(
                            [
                              { id: 'all', label: 'All 4' },
                              { id: 'email', label: 'Email' },
                              { id: 'whatsapp', label: 'WhatsApp' },
                              { id: 'instagram', label: 'Instagram' },
                              { id: 'linkedin', label: 'LinkedIn' },
                            ] as const
                          ).map((ch) => (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() =>
                                setActiveCardChannel((prev) => ({ ...prev, [item.leadId]: ch.id }))
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                                tab === ch.id
                                  ? 'bg-[#B30303] text-white'
                                  : 'bg-[#FAF6F6] dark:bg-[#240202] text-[#440303] dark:text-[#F5DADA] border border-[#D4C2C2] dark:border-[#7A1E1E]'
                              }`}
                            >
                              {ch.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 4-Stream Pitch Grid or Focused Channel View */}
                      <div className="p-3.5">
                        <div className={tab === 'all' ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'space-y-2'}>
                          {/* 1. Cold Email */}
                          {(tab === 'all' || tab === 'email') && (
                            <div className="bg-white dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                                  <Mail className="w-3.5 h-3.5 text-[#B30303] dark:text-[#FF9492]" />
                                  Cold Email
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {mailtoHref && (
                                    <a
                                      href={mailtoHref}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#B30303] text-[#B30303] dark:text-[#FF9492] hover:bg-[#FDF4F4] dark:hover:bg-[#690303] font-semibold text-[10px]"
                                    >
                                      Open Mail
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(
                                        `email-${item.leadId}`,
                                        `Subject: ${item.pitches.emailSubject}\n\n${item.pitches.emailBody}`
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#B30303] hover:bg-[#910303] text-white font-semibold text-[10px]"
                                  >
                                    {copiedKey === `email-${item.leadId}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                    {copiedKey === `email-${item.leadId}` ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                              </div>
                              <div className="text-[11px] font-semibold text-[#543F3F] dark:text-[#F5DADA] border-b border-[#EFE8E8] dark:border-[#7A1E1E] pb-1">
                                Subject: <span className="font-normal">{item.pitches.emailSubject}</span>
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-48 overflow-y-auto">
                                {item.pitches.emailBody}
                              </pre>
                            </div>
                          )}

                          {/* 2. WhatsApp */}
                          {(tab === 'all' || tab === 'whatsapp') && (
                            <div className="bg-white dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  WhatsApp
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {waHref && (
                                    <a
                                      href={waHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-600 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 font-semibold text-[10px]"
                                    >
                                      Open WhatsApp
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(`wa-${item.leadId}`, item.pitches.whatsappBody)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[10px]"
                                  >
                                    {copiedKey === `wa-${item.leadId}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                    {copiedKey === `wa-${item.leadId}` ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-56 overflow-y-auto">
                                {item.pitches.whatsappBody}
                              </pre>
                            </div>
                          )}

                          {/* 3. Instagram DM */}
                          {(tab === 'all' || tab === 'instagram') && (
                            <div className="bg-white dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                                  <Instagram className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                                  Instagram DM
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {safeIg && (
                                    <a
                                      href={safeIg}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-pink-600 text-pink-600 dark:text-pink-300 hover:bg-pink-50 dark:hover:bg-pink-950/50 font-semibold text-[10px]"
                                    >
                                      Open Instagram
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(`ig-${item.leadId}`, item.pitches.instagramDmBody)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-pink-600 hover:bg-pink-700 text-white font-semibold text-[10px]"
                                  >
                                    {copiedKey === `ig-${item.leadId}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                    {copiedKey === `ig-${item.leadId}` ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-48 overflow-y-auto">
                                {item.pitches.instagramDmBody}
                              </pre>
                            </div>
                          )}

                          {/* 4. LinkedIn DM */}
                          {(tab === 'all' || tab === 'linkedin') && (
                            <div className="bg-white dark:bg-[#240202] border border-[#E4DADA] dark:border-[#7A1E1E] rounded-lg p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#440303] dark:text-white">
                                  <Linkedin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                                  LinkedIn DM
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <a
                                    href={safeLi}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-600 text-sky-600 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 font-semibold text-[10px]"
                                  >
                                    {item.linkedinUrl ? 'Open LinkedIn' : 'Search LinkedIn'}
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(`li-${item.leadId}`, item.pitches.linkedinDmBody)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-semibold text-[10px]"
                                  >
                                    {copiedKey === `li-${item.leadId}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                    {copiedKey === `li-${item.leadId}` ? 'Copied' : 'Copy'}
                                  </button>
                                </div>
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#240202] dark:text-[#FAF4F4] leading-relaxed max-h-48 overflow-y-auto">
                                {item.pitches.linkedinDmBody}
                              </pre>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#EFE8E8] dark:border-[#7A1E1E] bg-[#FAF6F6] dark:bg-[#240202] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-[#543F3F] dark:text-[#DEC2C2] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#B30303] dark:text-[#FF9492]" />
            <span>
              {savedDefaultsNotice
                ? 'Default 4-channel & language settings saved for all future runs.'
                : 'Automated cold blasting stays disabled — launch or copy any of the 4 streams directly with owner control.'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {mode === 'templates' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
                      setSavedDefaultsNotice(true);
                      setTimeout(() => setSavedDefaultsNotice(false), 2200);
                    } catch {
                      // ignore
                    }
                  }}
                  className="px-3.5 py-2 bg-[#B30303] hover:bg-[#910303] text-white text-xs font-bold rounded-lg transition-colors"
                >
                  Save as Default Templates
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] text-[#440303] dark:text-[#FAF4F4] text-xs font-semibold rounded-lg"
                >
                  Close
                </button>
              </>
            ) : result ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-[#B30303] hover:bg-[#910303] text-white text-xs font-bold rounded-lg transition-colors"
              >
                Done
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onClose}
                  className="px-3.5 py-2 bg-white dark:bg-[#440303] border border-[#D4C2C2] dark:border-[#8C2828] text-[#440303] dark:text-[#FAF4F4] text-xs font-semibold rounded-lg disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isRunning || targetCount === 0}
                  onClick={handleRunWorkflow}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#B30303] hover:bg-[#910303] disabled:opacity-60 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Enriching &amp; Drafting 4 Streams...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {source === 'crm'
                          ? `Enrich & Draft All 4 Streams (${Math.min(targetCount, 30)})`
                          : `Save, Enrich & Draft All 4 Streams (${Math.min(targetCount, 30)})`}
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
