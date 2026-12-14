// Shared Multi-Channel Pitch Templates & Personalization Renderer
// Reusable across all industries, countries, and discovery/CRM workflows.

export interface PitchTemplatePreset {
  id: string;
  name: string;
  category: string;
  description: string;
  offerName: string;
  valueProposition: string;
  callToAction: string;
  emailSubject: string;
  emailBody: string;
  whatsappBody: string;
  instagramDmBody: string;
  followUpDays: number;
}

export interface PitchTemplateVars {
  companyName: string;
  city: string;
  country: string;
  industry: string;
  website: string;
  offerName: string;
  valueProp: string;
  cta: string;
  senderName: string;
}

export interface GeneratedMultiChannelPitch {
  emailSubject: string;
  emailBody: string;
  whatsappBody: string;
  instagramDmBody: string;
}

export const PITCH_PLACEHOLDERS = [
  '{{company_name}}',
  '{{city}}',
  '{{country}}',
  '{{industry}}',
  '{{website}}',
  '{{offer_name}}',
  '{{value_prop}}',
  '{{cta}}',
  '{{sender_name}}',
] as const;

export const BUILTIN_PITCH_PRESETS: PitchTemplatePreset[] = [
  {
    id: 'virtual-tryon-apparel',
    name: 'Virtual Try-On for Clothing Brands',
    category: 'Fashion & Apparel',
    description:
      'Tailored for clothing brands, ethnic/western wear labels, boutiques, and Instagram-first fashion stores in Chennai, India, or globally.',
    offerName: 'AI Virtual Try-On for Clothing Stores',
    valueProposition:
      'lets shoppers preview your outfits on themselves before buying — boosting online conversion and reducing size/fit returns',
    callToAction:
      'reply with 1–2 product photos (or your catalog link) and I will send you a free 15-second virtual try-on preview of your own collection',
    emailSubject: 'Quick idea for {{company_name}} — virtual try-on for your collection',
    emailBody: `Hi {{company_name}} team,

I came across {{company_name}} in {{city}} and really liked your collection.

We built {{offer_name}} that {{value_prop}}. It works smoothly on existing websites (Shopify, WooCommerce, or custom stores) as well as links shared on Instagram and WhatsApp.

Instead of a long pitch, I would love to show you how it looks on your actual outfits: {{cta}}.

Would you be open to seeing a quick sample this week?

Best regards,
{{sender_name}}`,
    whatsappBody: `Hi {{company_name}} team! 👋 Came across your brand in {{city}} and loved your collection.

We help clothing brands add {{offer_name}} so buyers can see how outfits look on them before ordering (helps boost sales & cut fit returns).

Happy to make a free 15-sec try-on preview using 1–2 of your own outfit photos so you can see it live — can I send a sample here?

– {{sender_name}}`,
    instagramDmBody: `Hey {{company_name}}! Love your pieces 🙌 Quick question — have you ever tried virtual try-on for your buyers? We built a simple tool that lets shoppers preview your outfits on themselves before ordering. Happy to mock up a free 15-sec preview with 1 of your outfits — want me to send it over?`,
    followUpDays: 3,
  },
  {
    id: 'website-digital-launch',
    name: 'Website & Online Store Launch (No-Website Leads)',
    category: 'Local Business & SMB',
    description:
      'Ideal when filtering LEED Discover by "No Website Only" to pitch websites, online booking, or digital storefronts.',
    offerName: 'Custom Business Website & Google Presence Setup',
    valueProposition:
      'turns local Google Maps and WhatsApp searches into direct inquiries and orders with a fast mobile-friendly website',
    callToAction:
      'reply "DEMO" and I will share a quick 1-page preview built specifically for {{company_name}}',
    emailSubject: 'Helping customers in {{city}} find {{company_name}} online',
    emailBody: `Hi {{company_name}} team,

I found {{company_name}} while researching {{industry}} businesses in {{city}} and noticed you don't currently have a dedicated website linked on your public listing.

We build {{offer_name}} that {{value_prop}}. Most local businesses go live within a week with WhatsApp inquiry buttons and mobile-first pages.

If you'd like to see how it could look, {{cta}}.

Best regards,
{{sender_name}}`,
    whatsappBody: `Hi {{company_name}} team! Saw your listing in {{city}} and noticed you don't have a website linked yet. We create fast, mobile-friendly websites with direct WhatsApp order/inquiry buttons for {{industry}} businesses. Want me to send a quick free preview concept for {{company_name}}? – {{sender_name}}`,
    instagramDmBody: `Hey {{company_name}}! Saw your work in {{city}} — love what you're doing. Notice you're taking inquiries without a dedicated site yet; happy to mock up a quick mobile storefront / booking page preview for free if you'd like to check it out!`,
    followUpDays: 3,
  },
  {
    id: 'b2b-saas-product',
    name: 'General B2B Product / SaaS Pitch',
    category: 'Universal B2B',
    description:
      'Clean, low-friction outreach template that adapts to any B2B software, tool, or product across any country or industry.',
    offerName: 'our solution',
    valueProposition:
      'helps {{industry}} teams save time and convert more customers without heavy setup',
    callToAction:
      'reply if you would like a quick 2-minute walkthrough tailored to {{company_name}}',
    emailSubject: 'Quick idea for {{company_name}} ({{city}})',
    emailBody: `Hi {{company_name}} team,

I came across {{company_name}} while looking at leading {{industry}} companies in {{city}}, {{country}}.

We built {{offer_name}}, which {{value_prop}}.

I'd love to share a short, practical example tailored to your setup — {{cta}}.

Best regards,
{{sender_name}}`,
    whatsappBody: `Hi {{company_name}} team, reaching out from {{sender_name}}. Saw your work in {{industry}} ({{city}}). We built {{offer_name}} which {{value_prop}}. Happy to share a quick 2-min walkthrough if useful — open to a look?`,
    instagramDmBody: `Hey {{company_name}} team! Really like what you're building in {{city}}. We created {{offer_name}} which {{value_prop}}. Happy to send over a quick 60-sec preview tailored to your brand if you're open!`,
    followUpDays: 4,
  },
  {
    id: 'custom-agency-service',
    name: 'B2B Services / Agency Partnership',
    category: 'Services & Consulting',
    description:
      'Flexible template for agencies, freelancers, and B2B service providers pitching growth, design, marketing, or operations.',
    offerName: 'our specialized growth service',
    valueProposition:
      'helps {{industry}} businesses in {{city}} generate qualified demand with clear, measurable ROI',
    callToAction:
      'reply with a good time for a quick 10-minute chat this week (or ask for a quick audit)',
    emailSubject: 'Partnership idea for {{company_name}}',
    emailBody: `Hi {{company_name}} team,

I came across {{company_name}} in {{city}} and took a quick look at your online presence ({{website}}).

We offer {{offer_name}} that {{value_prop}}.

I spotted 2–3 quick wins you could apply right away. If you're open to it, {{cta}}.

Best regards,
{{sender_name}}`,
    whatsappBody: `Hi {{company_name}} team! Spotted your business in {{city}} and noticed 2–3 quick wins for your {{industry}} growth. We offer {{offer_name}} ({{value_prop}}). Want me to send the short notes over here? – {{sender_name}}`,
    instagramDmBody: `Hey {{company_name}}! Love your brand in {{city}}. Spotted a couple quick ideas that could help boost your reach/conversions — mind if I send them over?`,
    followUpDays: 3,
  },
];

export function renderPitchTemplate(template: string, vars: PitchTemplateVars): string {
  const safe = (v: string | undefined, fallback: string) => {
    const trimmed = (v || '').trim();
    return trimmed.length > 0 ? trimmed : fallback;
  };

  // Run two passes so placeholders nested inside valueProp/cta also resolve cleanly
  const replaceOnce = (input: string) =>
    input
      .replace(/\{\{company_name\}\}/gi, safe(vars.companyName, 'your team'))
      .replace(/\{\{city\}\}/gi, safe(vars.city, 'your area'))
      .replace(/\{\{country\}\}/gi, safe(vars.country, 'your market'))
      .replace(/\{\{industry\}\}/gi, safe(vars.industry, 'your industry'))
      .replace(/\{\{website\}\}/gi, safe(vars.website, 'your website'))
      .replace(/\{\{offer_name\}\}/gi, safe(vars.offerName, 'our solution'))
      .replace(/\{\{value_prop\}\}/gi, safe(vars.valueProp, 'helps grow your business'))
      .replace(/\{\{cta\}\}/gi, safe(vars.cta, 'reply if you would like a quick demo'))
      .replace(/\{\{sender_name\}\}/gi, safe(vars.senderName, 'Founder'));

  return replaceOnce(replaceOnce(template));
}

export function generateMultiChannelPitch(
  lead: {
    companyName?: string;
    industry?: string;
    website?: string;
    address?: { city?: string; country?: string; countryCode?: string };
  },
  config: {
    offerName: string;
    valueProposition: string;
    callToAction: string;
    senderName: string;
    emailSubjectTemplate: string;
    emailBodyTemplate: string;
    whatsappTemplate: string;
    instagramDmTemplate: string;
  }
): GeneratedMultiChannelPitch {
  const vars: PitchTemplateVars = {
    companyName: lead.companyName || 'your brand',
    city: lead.address?.city || lead.address?.country || 'your city',
    country: lead.address?.country || lead.address?.countryCode || 'your market',
    industry: lead.industry || 'your industry',
    website: lead.website || 'your online profile',
    offerName: config.offerName,
    valueProp: config.valueProposition,
    cta: config.callToAction,
    senderName: config.senderName,
  };

  return {
    emailSubject: renderPitchTemplate(config.emailSubjectTemplate, vars),
    emailBody: renderPitchTemplate(config.emailBodyTemplate, vars),
    whatsappBody: renderPitchTemplate(config.whatsappTemplate, vars),
    instagramDmBody: renderPitchTemplate(config.instagramDmTemplate, vars),
  };
}
