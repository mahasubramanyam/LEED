// Shared Multi-Channel & Bilingual (English + Regional Language) Pitch Templates
// Supports Cold Email, WhatsApp, Instagram DM, and LinkedIn across all industries & countries.

export type PitchLanguageMode = 'english' | 'regional' | 'both';

export type RegionalLanguageCode =
  | 'auto'
  | 'ta' // Tamil (Chennai / Tamil Nadu / Singapore / Sri Lanka)
  | 'hi' // Hindi (Delhi / North India)
  | 'te' // Telugu (Hyderabad / Telangana / Andhra Pradesh)
  | 'kn' // Kannada (Bengaluru / Karnataka)
  | 'ml' // Malayalam (Kerala)
  | 'mr' // Marathi (Mumbai / Pune / Maharashtra)
  | 'gu' // Gujarati (Surat / Ahmedabad / Gujarat)
  | 'bn' // Bengali (Kolkata / West Bengal / Bangladesh)
  | 'es' // Spanish
  | 'fr' // French
  | 'de' // German
  | 'no' // Norwegian
  | 'ar' // Arabic
  | 'ja' // Japanese
  | 'pt'; // Portuguese

export interface RegionalLanguageOption {
  code: RegionalLanguageCode;
  label: string;
  nativeName: string;
  sampleRegions: string;
}

export const REGIONAL_LANGUAGE_OPTIONS: RegionalLanguageOption[] = [
  { code: 'auto', label: 'Auto-Detect by City / State / Country', nativeName: 'Auto', sampleRegions: 'Smart match per lead' },
  { code: 'ta', label: 'Tamil (தமிழ்)', nativeName: 'தமிழ்', sampleRegions: 'Chennai, Tamil Nadu, Puducherry' },
  { code: 'hi', label: 'Hindi (हिन्दी)', nativeName: 'हिन्दी', sampleRegions: 'Delhi, Jaipur, Lucknow, Pan-India' },
  { code: 'te', label: 'Telugu (తెలుగు)', nativeName: 'తెలుగు', sampleRegions: 'Hyderabad, Telangana, Andhra Pradesh' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)', nativeName: 'ಕನ್ನಡ', sampleRegions: 'Bengaluru, Mysuru, Karnataka' },
  { code: 'ml', label: 'Malayalam (മലയാളം)', nativeName: 'മലയാളം', sampleRegions: 'Kochi, Thiruvananthapuram, Kerala' },
  { code: 'mr', label: 'Marathi (मराठी)', nativeName: 'मराठी', sampleRegions: 'Mumbai, Pune, Maharashtra' },
  { code: 'gu', label: 'Gujarati (ગુજરાતી)', nativeName: 'ગુજરાતી', sampleRegions: 'Surat, Ahmedabad, Gujarat' },
  { code: 'bn', label: 'Bengali (বাংলা)', nativeName: 'বাংলা', sampleRegions: 'Kolkata, West Bengal' },
  { code: 'es', label: 'Spanish (Español)', nativeName: 'Español', sampleRegions: 'Spain, Mexico, LATAM' },
  { code: 'fr', label: 'French (Français)', nativeName: 'Français', sampleRegions: 'France, Belgium, Quebec' },
  { code: 'de', label: 'German (Deutsch)', nativeName: 'Deutsch', sampleRegions: 'Germany, Austria, Switzerland' },
  { code: 'no', label: 'Norwegian (Norsk)', nativeName: 'Norsk', sampleRegions: 'Norway' },
  { code: 'ar', label: 'Arabic (العربية)', nativeName: 'العربية', sampleRegions: 'UAE, Saudi Arabia, MENA' },
  { code: 'ja', label: 'Japanese (日本語)', nativeName: '日本語', sampleRegions: 'Japan' },
  { code: 'pt', label: 'Portuguese (Português)', nativeName: 'Português', sampleRegions: 'Brazil, Portugal' },
];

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
  linkedinDmBody: string;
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
  resolvedLanguageCode: Exclude<RegionalLanguageCode, 'auto'> | 'en';
  resolvedLanguageLabel: string;
  emailSubject: string;
  emailBody: string;
  whatsappBody: string;
  instagramDmBody: string;
  linkedinDmBody: string;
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
    whatsappBody: `Hi {{company_name}} team! Came across your brand in {{city}} and loved your collection.

We help clothing brands add {{offer_name}} so buyers can see how outfits look on them before ordering (helps boost sales & cut fit returns).

Happy to make a free 15-sec try-on preview using 1–2 of your own outfit photos so you can see it live — can I send a sample here?

– {{sender_name}}`,
    instagramDmBody: `Hey {{company_name}}! Love your pieces! Quick question — have you ever tried virtual try-on for your buyers? We built a simple tool that lets shoppers preview your outfits on themselves before ordering. Happy to mock up a free 15-sec preview with 1 of your outfits — want me to send it over?`,
    linkedinDmBody: `Hi {{company_name}} team — great to connect! Saw what you are building in {{city}} and really admire your collection. We built {{offer_name}} that {{value_prop}}. I would love to share a quick 15-second virtual try-on demo using 1–2 of your own catalog items so you can evaluate it directly. Open to taking a look? — {{sender_name}}`,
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
    linkedinDmBody: `Hi {{company_name}} team — saw your business in {{city}} and noticed there isn't a dedicated website linked yet. We help {{industry}} businesses launch fast mobile storefronts with WhatsApp & inquiry capture ({{offer_name}}). Happy to share a free 1-page concept tailored to {{company_name}} if helpful! — {{sender_name}}`,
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
    linkedinDmBody: `Hi {{company_name}} team — noticed your work in {{industry}} in {{city}}, {{country}}. We built {{offer_name}}, which {{value_prop}}. Happy to send a brief 2-minute walkthrough customized for {{company_name}} if you're open. — {{sender_name}}`,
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
    linkedinDmBody: `Hi {{company_name}} team — came across your work in {{city}} ({{website}}) and spotted 2–3 practical growth wins for {{industry}}. We provide {{offer_name}} that {{value_prop}}. Happy to share the short notes here if helpful! — {{sender_name}}`,
    followUpDays: 3,
  },
];

interface RegionalTemplateBundle {
  label: string;
  emailSubject: string;
  emailBody: string;
  whatsappBody: string;
  instagramDmBody: string;
  linkedinDmBody: string;
}

// Natural, business-ready regional language outreach bundles supporting any offer via placeholders
const REGIONAL_BUNDLES: Record<Exclude<RegionalLanguageCode, 'auto'>, RegionalTemplateBundle> = {
  ta: {
    label: 'Tamil (தமிழ்)',
    emailSubject: '{{company_name}} நிறுவனத்திற்கான ஒரு சிறு யோசனை — {{offer_name}}',
    emailBody: `வணக்கம் {{company_name}} குழுவினரே,

{{city}} பகுதியில் உள்ள உங்கள் {{company_name}} பிராண்டை பார்த்தோம் — உங்கள் சேகரிப்பு மிகவும் சிறப்பாக உள்ளது.

நாங்கள் {{offer_name}} உருவாக்கியுள்ளோம். இதன் மூலம் வாடிக்கையாளர்கள் ஆன்லைனில் வாங்குவதற்கு முன்பே உங்கள் தயாரிப்பை தெளிவாக அனுபவித்து பார்க்க முடியும் ({{value_prop}}).

உங்கள் சொந்த தயாரிப்புப் படங்களை வைத்து ஒரு இலவச 15 வினாடி டெமோ (sample preview) தயார் செய்து அனுப்ப விரும்புகிறோம். இதைப் பார்க்க விருப்பமா?

நன்றி,
{{sender_name}}`,
    whatsappBody: `வணக்கம் {{company_name}} குழுவினரே! {{city}}-ல் உள்ள உங்கள் பிராண்டை பார்த்தோம், மிகவும் பிடித்திருந்தது.

நாங்கள் {{offer_name}} வழங்குகிறோம் — வாடிக்கையாளர்கள் ஆர்டர் செய்வதற்கு முன்பே பார்த்து நம்பிக்கையுடன் வாங்க உதவும், ஆன்லைன் விற்பனையை அதிகரிக்கும்.

உங்கள் 1–2 படங்களை வைத்து ஒரு இலவச 15 வினாடி டெமோ அனுப்பட்டா?

– {{sender_name}}`,
    instagramDmBody: `வணக்கம் {{company_name}}! உங்கள் கலெக்ஷன் சூப்பரா இருக்கு! வாடிக்கையாளர்கள் ஆர்டர் செய்யும் முன்பே முயற்சித்துப் பார்க்க உதவும் {{offer_name}} நாங்கள் வழங்குகிறோம். உங்கள் 1 ஆடையை வைத்து இலவச 15 வினாடி டெமோ அனுப்பலாமா?`,
    linkedinDmBody: `வணக்கம் {{company_name}} குழுவினரே! {{city}}-ல் உங்கள் பிராண்ட் வளர்ச்சியைப் பார்த்தோம். நாங்கள் {{offer_name}} உருவாக்கியுள்ளோம் ({{value_prop}}). உங்கள் பிராண்டிற்கே பிரத்யேகமாக ஒரு சிறிய 15 வினாடி டெமோ அனுப்பி வைக்கலாமா? – {{sender_name}}`,
  },
  hi: {
    label: 'Hindi (हिन्दी)',
    emailSubject: '{{company_name}} के लिए एक खास आइडिया — {{offer_name}}',
    emailBody: `नमस्ते {{company_name}} टीम,

{{city}} में आपके {{company_name}} ब्रांड के बारे में देखा — आपका कलेक्शन और काम बहुत अच्छा लगा।

हमने {{offer_name}} बनाया है, जो {{value_prop}}। यह आपकी मौजूदा वेबसाइट, Instagram और WhatsApp दोनों के साथ आसानी से काम करता है।

लंबे पिच की जगह, हम आपके खुद के 1–2 प्रोडक्ट्स का एक फ्री 15-सेकंड डेमो प्रीव्यू बनाकर दिखाना चाहते हैं। क्या मैं आपको एक सैंपल भेज सकता हूँ?

धन्यवाद,
{{sender_name}}`,
    whatsappBody: `नमस्ते {{company_name}} टीम! {{city}} में आपका ब्रांड देखा, बहुत पसंद आया। हम {{offer_name}} प्रदान करते हैं जिससे ऑनलाइन सेल्स बढ़ती हैं और रिटर्न्स कम होते हैं। क्या मैं आपके 1–2 प्रोडक्ट फोटो के साथ एक फ्री 15-सेकंड डेमो प्रीव्यू यहाँ भेजूं? – {{sender_name}}`,
    instagramDmBody: `नमस्ते {{company_name}}! आपका कलेक्शन बहुत शानदार है! हम ब्रांड्स के लिए {{offer_name}} बनाते हैं जिससे कस्टमर ऑर्डर से पहले प्रीव्यू देख सकते हैं। क्या मैं आपके 1 आउटफिट का फ्री 15-सेकंड सैंपल भेजूं?`,
    linkedinDmBody: `नमस्ते {{company_name}} टीम — {{city}} में आपके ब्रांड का काम बहुत अच्छा लगा। हमने {{offer_name}} बनाया है ({{value_prop}})। क्या मैं आपके ब्रांड के लिए एक छोटा पर्सनलाइज्ड डेमो शेयर कर सकता हूँ? – {{sender_name}}`,
  },
  te: {
    label: 'Telugu (తెలుగు)',
    emailSubject: '{{company_name}} కోసం ఒక చిన్న ఆలోచన — {{offer_name}}',
    emailBody: `నమస్కారం {{company_name}} బృందం,

{{city}} లో ఉన్న మీ {{company_name}} బ్రాండ్‌ను చూశాము — మీ కలెక్షన్ చాలా బాగుంది.

మేము {{offer_name}} రూపొందించాము ({{value_prop}}). ఇది మీ వెబ్‌సైట్, Instagram మరియు WhatsApp ద్వారా సులభంగా పనిచేస్తుంది.

మీ స్వంత ప్రొడక్ట్ ఫోటోలతో ఒక ఉచిత 15 సెకన్ల డెమో ప్రివ్యూ పంపించాలని అనుకుంటున్నాము. పంపించవచ్చా?

ధన్యవాదాలు,
{{sender_name}}`,
    whatsappBody: `నమస్కారం {{company_name}} టీమ్! {{city}} లో మీ బ్రాండ్ చూశాము, చాలా నచ్చింది. మేము {{offer_name}} అందిస్తున్నాము — ఆన్‌లైన్ సేల్స్ పెరగడానికి సహాయపడుతుంది. మీ 1–2 ఫోటోలతో ఒక ఫ్రీ 15 సెకన్ల డెమో పంపమంటారా? – {{sender_name}}`,
    instagramDmBody: `హాయ్ {{company_name}}! మీ కలెక్షన్ చాలా బాగుంది! కస్టమర్లు ఆర్డర్ చేసే ముందే ప్రివ్యూ చూసేలా {{offer_name}} రూపొందించాము. మీ 1 అవుట్‌ఫిట్‌తో ఫ్రీ 15-సెకన్ల డెమో పంపించాలా?`,
    linkedinDmBody: `నమస్కారం {{company_name}} బృందం — {{city}} లో మీ బ్రాండ్ చాలా ఆకట్టుకుంది. మేము {{offer_name}} రూపొందించాము ({{value_prop}}). మీ బ్రాండ్ కోసం ఒక చిన్న డెమో షేర్ చేయవచ్చా? – {{sender_name}}`,
  },
  kn: {
    label: 'Kannada (ಕನ್ನಡ)',
    emailSubject: '{{company_name}} ಗಾಗಿ ಒಂದು ಚಿಕ್ಕ ಸಲಹೆ — {{offer_name}}',
    emailBody: `ನಮಸ್ಕಾರ {{company_name}} ತಂಡ,

{{city}} ನಲ್ಲಿರುವ ನಿಮ್ಮ {{company_name}} ಬ್ರ್ಯಾಂಡ್ ನೋಡಿದೆವು — ನಿಮ್ಮ ಕಲೆಕ್ಷನ್ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ.

ನಾವು {{offer_name}} ನಿರ್ಮಿಸಿದ್ದೇವೆ ({{value_prop}}). ಇದು ನಿಮ್ಮ ವೆಬ್‌ಸೈಟ್, Instagram ಮತ್ತು WhatsApp ನೊಂದಿಗೆ ಸುಲಭವಾಗಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ.

ನಿಮ್ಮ 1–2 ಉತ್ಪನ್ನಗಳ ಫೋಟೋಗಳನ್ನು ಬಳಸಿ ಒಂದು ಉಚಿತ 15 ಸೆಕೆಂಡುಗಳ ಡೆಮೊ ಪ್ರಿವ್ಯೂ ಕಳುಹಿಸಲು ಬಯಸುತ್ತೇವೆ. ಕಳುಹಿಸಲೇ?

ಧನ್ಯವಾದಗಳು,
{{sender_name}}`,
    whatsappBody: `ನಮಸ್ಕಾರ {{company_name}} ತಂಡ! {{city}} ನಲ್ಲಿ ನಿಮ್ಮ ಬ್ರ್ಯಾಂಡ್ ನೋಡಿದೆವು, ತುಂಬಾ ಇಷ್ಟವಾಯಿತು. ನಾವು {{offer_name}} ನೀಡುತ್ತಿದ್ದೇವೆ. ನಿಮ್ಮ 1–2 ಫೋಟೋಗಳೊಂದಿಗೆ ಉಚಿತ 15-ಸೆಕೆಂಡ್ ಡೆಮೊ ಕಳುಹಿಸಲೇ? – {{sender_name}}`,
    instagramDmBody: `ಹಾಯ್ {{company_name}}! ನಿಮ್ಮ ಕಲೆಕ್ಷನ್ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ! ಗ್ರಾಹಕರು ಆರ್ಡರ್ ಮಾಡುವ ಮೊದಲು ಪ್ರಿವ್ಯೂ ನೋಡುವ {{offer_name}} ಸಿದ್ಧಪಡಿಸಿದ್ದೇವೆ. ನಿಮ್ಮ 1 ಉಡುಪಿನ ಉಚಿತ 15-ಸೆಕೆಂಡ್ ಡೆಮೊ ಕಳುಹಿಸಲೇ?`,
    linkedinDmBody: `ನಮಸ್ಕಾರ {{company_name}} ತಂಡ — {{city}} ನಲ್ಲಿ ನಿಮ್ಮ ಕೆಲಸ ತುಂಬಾ ಇಷ್ಟವಾಯಿತು. ನಾವು {{offer_name}} ನಿರ್ಮಿಸಿದ್ದೇವೆ ({{value_prop}}). ನಿಮ್ಮ ಬ್ರ್ಯಾಂಡ್‌ಗಾಗಿ ಚಿಕ್ಕ ಡೆಮೊ ಹಂಚಿಕೊಳ್ಳಲೇ? – {{sender_name}}`,
  },
  ml: {
    label: 'Malayalam (മലയാളം)',
    emailSubject: '{{company_name}}-നായി ഒരു ചെറിയ ആശയം — {{offer_name}}',
    emailBody: `നമസ്കാരം {{company_name}} ടീം,

{{city}}-ലെ നിങ്ങളുടെ {{company_name}} ബ്രാൻഡ് കണ്ടു — നിങ്ങളുടെ കളക്ഷൻ വളരെ മനോഹരമാണ്.

ഞങ്ങൾ {{offer_name}} വികസിപ്പിച്ചിട്ടുണ്ട് ({{value_prop}}). ഇത് നിങ്ങളുടെ വെബ്സൈറ്റ്, Instagram, WhatsApp എന്നിവയിൽ എളുപ്പത്തിൽ ഉപയോഗിക്കാം.

നിങ്ങളുടെ 1–2 പ്രൊഡക്റ്റ് ഫോട്ടോകൾ ഉപയോഗിച്ച് സൗജന്യ 15 സെക്കൻഡ് ഡെമോ പ്രിവ്യൂ അയച്ചുതരാൻ താൽപ്പര്യമുണ്ട്. അയക്കട്ടെ?

നന്ദി,
{{sender_name}}`,
    whatsappBody: `നമസ്കാരം {{company_name}} ടീം! {{city}}-ലെ നിങ്ങളുടെ ബ്രാൻഡ് കണ്ടു, വളരെ ഇഷ്ടമായി. ഞങ്ങൾ {{offer_name}} നൽകുന്നു. നിങ്ങളുടെ 1–2 ഫോട്ടോകൾ ഉപയോഗിച്ച് ഒരു സൗജന്യ 15 സെക്കൻഡ് ഡെമോ അയക്കട്ടെ? – {{sender_name}}`,
    instagramDmBody: `ഹായ് {{company_name}}! നിങ്ങളുടെ കളക്ഷൻ സൂപ്പർ ആണ്! ഉപഭോക്താക്കൾക്ക് ഓർഡർ ചെയ്യുന്നതിന് മുൻപ് പ്രിവ്യൂ കാണാൻ {{offer_name}} സഹായിക്കും. ഒരു ഫ്രീ 15-സെക്കൻഡ് ഡെമോ അയക്കട്ടെ?`,
    linkedinDmBody: `നമസ്കാരം {{company_name}} ടീം — {{city}}-ലെ നിങ്ങളുടെ ബ്രാൻഡ് ശ്രദ്ധിച്ചു. ഞങ്ങൾ {{offer_name}} വികസിപ്പിച്ചിട്ടുണ്ട് ({{value_prop}}). ഒരു ചെറിയ ഡെമോ പങ്കുവയ്ക്കട്ടെ? – {{sender_name}}`,
  },
  mr: {
    label: 'Marathi (मराठी)',
    emailSubject: '{{company_name}} साठी एक उत्तम कल्पना — {{offer_name}}',
    emailBody: `नमस्कार {{company_name}} टीम,

{{city}} मधील तुमचा {{company_name}} ब्रँड पाहिला — तुमचे कलेक्शन खूप छान आहे.

आम्ही {{offer_name}} तयार केले आहे ({{value_prop}}). हे तुमच्या वेबसाईट, Instagram आणि WhatsApp वर सहज वापरता येते.

तुमच्या १–२ उत्पादनांच्या फोटोंवर आधारित मोफत १५ सेकंदाचा डेमो प्रीव्ह्यू पाठवायला आम्हाला आवडेल. पाठवू का?

धन्यवाद,
{{sender_name}}`,
    whatsappBody: `नमस्कार {{company_name}} टीम! {{city}} मधील तुमचा ब्रँड पाहिला, खूप आवडला. आम्ही {{offer_name}} देतो ज्यामुळे ऑनलाइन विक्री वाढते. तुमच्या १–२ फोटोंचा मोफत १५-सेकंद डेमो पाठवू का? – {{sender_name}}`,
    instagramDmBody: `नमस्कार {{company_name}}! तुमचे कलेक्शन खूप सुंदर आहे! ग्राहकांना ऑर्डर करण्यापूर्वी प्रीव्ह्यू दाखवणारे {{offer_name}} आम्ही तयार केले आहे. १ मोफत १५-सेकंद डेमो पाठवू का?`,
    linkedinDmBody: `नमस्कार {{company_name}} टीम — {{city}} मधील तुमचे काम खूप प्रभावी आहे. आम्ही {{offer_name}} तयार केले आहे ({{value_prop}}). तुमच्या ब्रँडसाठी एक छोटा डेमो शेअर करू का? – {{sender_name}}`,
  },
  gu: {
    label: 'Gujarati (ગુજરાતી)',
    emailSubject: '{{company_name}} માટે એક સરસ આઈડિયા — {{offer_name}}',
    emailBody: `નમસ્તે {{company_name}} ટીમ,

{{city}} માં તમારી {{company_name}} બ્રાન્ડ જોઈ — તમારું કલેક્શન ખૂબ સરસ છે.

અમે {{offer_name}} બનાવ્યું છે ({{value_prop}}). તે તમારી વેબસાઇટ, Instagram અને WhatsApp સાથે સરળતાથી કામ કરે છે.

તમારા ૧–૨ પ્રોડક્ટ ફોટા સાથે મફત ૧૫ સેકન્ડનો ડેમો પ્રિવ્યૂ મોકલવા ઈચ્છીએ છીએ. શું હું મોકલી શકું?

આભાર,
{{sender_name}}`,
    whatsappBody: `નમસ્તે {{company_name}} ટીમ! {{city}} માં તમારી બ્રાન્ડ જોઈ, ખૂબ ગમી. અમે {{offer_name}} પ્રદાન કરીએ છીએ. તમારા ૧–૨ ફોટા સાથે ફ્રી ૧૫-સેકન્ડ ડેમો પ્રિવ્યૂ મોકલું? – {{sender_name}}`,
    instagramDmBody: `હેલો {{company_name}}! તમારું કલેક્શન ખૂબ સરસ છે! ગ્રાહકો ઓર્ડર પહેલા પ્રિવ્યૂ જોઈ શકે તે માટે અમે {{offer_name}} બનાવ્યું છે. એક ફ્રી ૧૫-સેકન્ડ ડેમો મોકલું?`,
    linkedinDmBody: `નમસ્તે {{company_name}} ટીમ — {{city}} માં તમારી બ્રાન્ડની કામગીરી ખૂબ ગમી. અમે {{offer_name}} બનાવ્યું છે ({{value_prop}}). એક નાનો ડેમો શેર કરું? – {{sender_name}}`,
  },
  bn: {
    label: 'Bengali (বাংলা)',
    emailSubject: '{{company_name}}-এর জন্য একটি দারুণ আইডিয়া — {{offer_name}}',
    emailBody: `নমস্কার {{company_name}} টিম,

{{city}}-এ আপনাদের {{company_name}} ব্র্যান্ডটি দেখলাম — আপনাদের কালেকশন খুবই সুন্দর।

আমরা {{offer_name}} তৈরি করেছি ({{value_prop}})। এটি আপনাদের ওয়েবসাইট, Instagram এবং WhatsApp-এ সহজেই কাজ করে।

আপনাদের ১–২টি প্রোডাক্টের ছবি দিয়ে একটি ফ্রি ১৫ সেকেন্ডের ডেমো প্রিভিউ পাঠাতে চাই। পাঠাবো কি?

ধন্যবাদ,
{{sender_name}}`,
    whatsappBody: `নমস্কার {{company_name}} টিম! {{city}}-এ আপনাদের ব্র্যান্ড দেখে খুব ভালো লাগলো। আমরা {{offer_name}} দিই যা অনলাইন সেল বাড়াতে সাহায্য করে। আপনাদের ১–২টি ছবির একটি ফ্রি ১৫-সেকেন্ড ডেমো পাঠাবো? – {{sender_name}}`,
    instagramDmBody: `হ্যালো {{company_name}}! আপনাদের কালেকশন অসাধারণ! ক্রেতারা অর্ডারের আগেই প্রিভিউ দেখতে পারবে এমন {{offer_name}} তৈরি করেছি। একটি ফ্রি ১৫-সেকেন্ড স্যাম্পল পাঠাবো?`,
    linkedinDmBody: `নমস্কার {{company_name}} টিম — {{city}}-এ আপনাদের কাজ খুব ভালো লাগলো। আমরা {{offer_name}} তৈরি করেছি ({{value_prop}})। একটি ছোট ডেমো শেয়ার করতে পারি? – {{sender_name}}`,
  },
  es: {
    label: 'Spanish (Español)',
    emailSubject: 'Una idea rápida para {{company_name}} — {{offer_name}}',
    emailBody: `Hola equipo de {{company_name}},

Conocí {{company_name}} en {{city}} y me encantó su propuesta.

Creamos {{offer_name}} que {{value_prop}}. Funciona fácilmente en sitios web existentes, Instagram y WhatsApp.

En lugar de una presentación larga, me encantaría enviarles una muestra gratuita de 15 segundos personalizada para {{company_name}}. ¿Les gustaría verla esta semana?

Saludos,
{{sender_name}}`,
    whatsappBody: `¡Hola equipo de {{company_name}}! Vi su marca en {{city}} y me encantó. Ayudamos a marcas con {{offer_name}} para aumentar conversiones online. ¿Les puedo enviar una demo gratuita de 15 segundos hecha para {{company_name}}? – {{sender_name}}`,
    instagramDmBody: `¡Hola {{company_name}}! Me encanta su colección. Creamos {{offer_name}} para que sus clientes puedan ver una vista previa antes de comprar. ¿Les mando un demo gratis de 15 seg con una de sus prendas?`,
    linkedinDmBody: `Hola equipo de {{company_name}} — vi su trabajo en {{city}} y me pareció excelente. Creamos {{offer_name}} ({{value_prop}}). ¿Les gustaría recibir una breve demo personalizada de 15 segundos? — {{sender_name}}`,
  },
  fr: {
    label: 'French (Français)',
    emailSubject: 'Une idée rapide pour {{company_name}} — {{offer_name}}',
    emailBody: `Bonjour l'équipe {{company_name}},

J'ai découvert {{company_name}} à {{city}} et j'apprécie beaucoup votre univers.

Nous avons créé {{offer_name}}, qui {{value_prop}}. La solution s'intègre facilement à votre site web, Instagram et WhatsApp.

Plutôt qu'un long discours, je serais ravi de vous préparer un aperçu gratuit de 15 secondes personnalisé pour {{company_name}}. Souhaitez-vous le recevoir ?

Bien cordialement,
{{sender_name}}`,
    whatsappBody: `Bonjour l'équipe {{company_name}} ! J'ai découvert votre marque à {{city}}. Nous proposons {{offer_name}} pour booster les ventes en ligne. Puis-je vous envoyer un aperçu gratuit de 15 sec pour {{company_name}} ? – {{sender_name}}`,
    instagramDmBody: `Bonjour {{company_name}} ! Superbe collection ! Nous avons créé {{offer_name}} pour aider vos clients à mieux visualiser vos pièces avant d'acheter. Puis-je vous envoyer un aperçu gratuit de 15 sec ?`,
    linkedinDmBody: `Bonjour l'équipe {{company_name}} — ravi de découvrir votre activité à {{city}}. Nous avons développé {{offer_name}} ({{value_prop}}). Seriez-vous ouverts à recevoir une courte démo personnalisée ? — {{sender_name}}`,
  },
  de: {
    label: 'German (Deutsch)',
    emailSubject: 'Kurze Idee für {{company_name}} — {{offer_name}}',
    emailBody: `Hallo {{company_name}}-Team,

ich bin auf {{company_name}} in {{city}} aufmerksam geworden und finde Ihre Kollektion großartig.

Wir haben {{offer_name}} entwickelt ({{value_prop}}). Es funktioniert nahtlos auf bestehenden Websites sowie über Instagram und WhatsApp.

Statt eines langen Pitches sende ich Ihnen gerne eine kostenlose 15-Sekunden-Vorschau speziell für {{company_name}}. Haben Sie Interesse?

Viele Grüße,
{{sender_name}}`,
    whatsappBody: `Hallo {{company_name}}-Team! Ich habe Ihre Marke in {{city}} gesehen. Mit {{offer_name}} steigern Marken ihre Online-Conversions. Darf ich Ihnen eine kostenlose 15-Sekunden-Demo für {{company_name}} schicken? – {{sender_name}}`,
    instagramDmBody: `Hallo {{company_name}}! Tolle Kollektion! Wir haben {{offer_name}} gebaut, damit Kund:innen eine direkte Vorschau vor dem Kauf sehen. Darf ich Ihnen eine kostenlose 15-Sek.-Demo schicken?`,
    linkedinDmBody: `Hallo {{company_name}}-Team — toll, was Sie in {{city}} aufbauen. Wir bieten {{offer_name}} an ({{value_prop}}). Darf ich Ihnen eine kurze, personalisierte Demo zukommen lassen? – {{sender_name}}`,
  },
  no: {
    label: 'Norwegian (Norsk)',
    emailSubject: 'En rask idé til {{company_name}} — {{offer_name}}',
    emailBody: `Hei {{company_name}}-teamet,

Jeg kom over {{company_name}} i {{city}} og likte veldig godt det dere lager.

Vi har bygget {{offer_name}} som {{value_prop}}. Det fungerer sømløst på nettsider, Instagram og WhatsApp.

I stedet for en lang presentasjon sender jeg gjerne en gratis 15-sekunders forhåndsvisning laget spesielt for {{company_name}}. Har dere lyst til å se den?

Vennlig hilsen,
{{sender_name}}`,
    whatsappBody: `Hei {{company_name}}! Så merkevaren deres i {{city}}. Vi tilbyr {{offer_name}} for å øke konvertering på nett. Kan jeg sende en gratis 15-sekunders demo laget for {{company_name}}? – {{sender_name}}`,
    instagramDmBody: `Hei {{company_name}}! Kjempefin kolleksjon! Vi har laget {{offer_name}} så kunder kan se forhåndsvisning før de bestiller. Vil dere se en gratis 15-sek demo?`,
    linkedinDmBody: `Hei {{company_name}}-teamet — flott arbeid i {{city}}! Vi har utviklet {{offer_name}} ({{value_prop}}). Kan jeg dele en kort, skreddersydd demo med dere? – {{sender_name}}`,
  },
  ar: {
    label: 'Arabic (العربية)',
    emailSubject: 'فكرة سريعة لعلامة {{company_name}} — {{offer_name}}',
    emailBody: `مرحباً فريق {{company_name}}،

اطلعت على علامتكم التجارية في {{city}} وأعجبتني مجموعتكم كثيراً.

قمنا بتطوير {{offer_name}} الذي يساعد العلامات التجارية على زيادة المبيعات عبر الإنترنت وتقليل المرتجعات ({{value_prop}}).

يسعدني إعداد عرض تجريبي مجاني مدته 15 ثانية باستخدام أحد منتجاتكم لتروا النتيجة بأنفسكم. هل يمكنني إرسال عينة هذا الأسبوع؟

مع خالص التحية،
{{sender_name}}`,
    whatsappBody: `مرحباً فريق {{company_name}}! أعجبتني علامتكم في {{city}}. نقدم {{offer_name}} لزيادة المبيعات أونلاين. هل يمكنني إرسال عرض تجريبي مجاني (15 ثانية) لأحد منتجاتكم هنا؟ – {{sender_name}}`,
    instagramDmBody: `مرحباً {{company_name}}! تشكيلة رائعة جداً! نوفر {{offer_name}} لتمكين العملاء من المعاينة قبل الشراء. هل تحبون مشاهدة عينة مجانية (15 ثانية) لأحد تصاميمكم؟`,
    linkedinDmBody: `مرحباً فريق {{company_name}} — أعجبني عملكم في {{city}}. نقدم {{offer_name}} ({{value_prop}}). هل تودون الاطلاع على عرض تجريبي قصير ومخصص لعلامتكم؟ – {{sender_name}}`,
  },
  ja: {
    label: 'Japanese (日本語)',
    emailSubject: '{{company_name}}様へのご提案 — {{offer_name}}',
    emailBody: `{{company_name}} ご担当者様

{{city}}にて展開されている{{company_name}}様のブランドを拝見し、ご連絡いたしました。

弊社では{{offer_name}}を提供しております（{{value_prop}}）。既存のECサイトやInstagram・WhatsAppともスムーズに連携可能です。

もしよろしければ、御社の商品を用いた15秒の無料デモプレビューを作成してお送りいたします。一度ご覧いただけますでしょうか？

よろしくお願いいたします。
{{sender_name}}`,
    whatsappBody: `{{company_name}}様、はじめまして。{{city}}でのブランド展開を拝見いたしました。弊社では{{offer_name}}を提供しております。御社アイテムを使った15秒の無料デモをお送りしてもよろしいでしょうか？ – {{sender_name}}`,
    instagramDmBody: `{{company_name}}様、素敵なコレクションですね！購入前にプレビューできる{{offer_name}}を提供しています。御社のアイテム1点で15秒の無料デモをお送りしてもよいでしょうか？`,
    linkedinDmBody: `{{company_name}}様、はじめまして。{{city}}でのご活躍を拝見しました。弊社では{{offer_name}}を提供しております。御社向けの簡単なデモを共有させていただけますでしょうか？ – {{sender_name}}`,
  },
  pt: {
    label: 'Portuguese (Português)',
    emailSubject: 'Uma ideia rápida para a {{company_name}} — {{offer_name}}',
    emailBody: `Olá equipe da {{company_name}},

Conheci a {{company_name}} em {{city}} e gostei muito da coleção de vocês.

Criamos {{offer_name}}, que {{value_prop}}. Funciona facilmente em lojas virtuais, Instagram e WhatsApp.

Em vez de uma longa apresentação, adoraria enviar uma prévia gratuita de 15 segundos feita especialmente para a {{company_name}}. Posso compartilhar esta semana?

Abraços,
{{sender_name}}`,
    whatsappBody: `Olá equipe da {{company_name}}! Vi a marca de vocês em {{city}} e adorei. Ajudamos marcas com {{offer_name}} para aumentar vendas online. Posso enviar uma prévia grátis de 15 segundos para a {{company_name}}? – {{sender_name}}`,
    instagramDmBody: `Oi {{company_name}}! Amei a coleção de vocês! Criamos {{offer_name}} para clientes visualizarem os produtos antes de comprar. Posso mandar uma prévia grátis de 15 seg?`,
    linkedinDmBody: `Olá equipe da {{company_name}} — excelente trabalho em {{city}}! Criamos {{offer_name}} ({{value_prop}}). Posso compartilhar uma breve demonstração personalizada? — {{sender_name}}`,
  },
};

export function detectRegionalLanguageForLead(address?: {
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
}): Exclude<RegionalLanguageCode, 'auto'> {
  const cc = (address?.countryCode || '').toUpperCase().trim();
  const city = (address?.city || '').toLowerCase();
  const region = (address?.region || '').toLowerCase();
  const geo = `${city} ${region}`;

  if (cc === 'IN' || geo.includes('india')) {
    if (
      geo.includes('tamil') ||
      region === 'tn' ||
      geo.includes('chennai') ||
      geo.includes('madras') ||
      geo.includes('coimbatore') ||
      geo.includes('madurai') ||
      geo.includes('tiruppur') ||
      geo.includes('tirupur') ||
      geo.includes('salem') ||
      geo.includes('trichy') ||
      geo.includes('puducherry')
    ) {
      return 'ta';
    }
    if (
      geo.includes('telangana') ||
      geo.includes('andhra') ||
      region === 'ts' ||
      region === 'tg' ||
      region === 'ap' ||
      geo.includes('hyderabad') ||
      geo.includes('visakhapatnam') ||
      geo.includes('vijayawada')
    ) {
      return 'te';
    }
    if (
      geo.includes('karnataka') ||
      region === 'ka' ||
      geo.includes('bengaluru') ||
      geo.includes('bangalore') ||
      geo.includes('mysuru') ||
      geo.includes('mysore') ||
      geo.includes('mangaluru')
    ) {
      return 'kn';
    }
    if (
      geo.includes('kerala') ||
      region === 'kl' ||
      geo.includes('kochi') ||
      geo.includes('cochin') ||
      geo.includes('thiruvananthapuram') ||
      geo.includes('kozhikode')
    ) {
      return 'ml';
    }
    if (
      geo.includes('maharashtra') ||
      region === 'mh' ||
      geo.includes('mumbai') ||
      geo.includes('pune') ||
      geo.includes('nagpur')
    ) {
      return 'mr';
    }
    if (
      geo.includes('gujarat') ||
      region === 'gj' ||
      geo.includes('surat') ||
      geo.includes('ahmedabad') ||
      geo.includes('vadodara')
    ) {
      return 'gu';
    }
    if (
      geo.includes('west bengal') ||
      region === 'wb' ||
      geo.includes('kolkata') ||
      geo.includes('calcutta')
    ) {
      return 'bn';
    }
    return 'hi';
  }

  if (cc === 'NO') return 'no';
  if (cc === 'FR' || cc === 'BE' || cc === 'MC') return 'fr';
  if (cc === 'DE' || cc === 'AT' || cc === 'CH') return 'de';
  if (cc === 'ES' || cc === 'MX' || cc === 'AR' || cc === 'CO' || cc === 'CL' || cc === 'PE') return 'es';
  if (cc === 'BR' || cc === 'PT') return 'pt';
  if (cc === 'JP') return 'ja';
  if (cc === 'AE' || cc === 'SA' || cc === 'QA' || cc === 'KW' || cc === 'OM' || cc === 'EG') return 'ar';
  if (cc === 'BD') return 'bn';
  if (cc === 'LK' || cc === 'SG') return 'ta';

  return 'hi';
}

export function renderPitchTemplate(template: string, vars: PitchTemplateVars): string {
  const safe = (v: string | undefined, fallback: string) => {
    const trimmed = (v || '').trim();
    return trimmed.length > 0 ? trimmed : fallback;
  };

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
    address?: { city?: string; region?: string; country?: string; countryCode?: string };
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
    linkedinDmTemplate?: string;
    languageMode?: PitchLanguageMode;
    regionalLanguage?: RegionalLanguageCode;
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

  const defaultLinkedin = BUILTIN_PITCH_PRESETS[0].linkedinDmBody;
  const enEmailSubject = renderPitchTemplate(config.emailSubjectTemplate, vars);
  const enEmailBody = renderPitchTemplate(config.emailBodyTemplate, vars);
  const enWhatsapp = renderPitchTemplate(config.whatsappTemplate, vars);
  const enInstagram = renderPitchTemplate(config.instagramDmTemplate, vars);
  const enLinkedin = renderPitchTemplate(config.linkedinDmTemplate || defaultLinkedin, vars);

  const langMode: PitchLanguageMode = config.languageMode || 'both';
  if (langMode === 'english') {
    return {
      resolvedLanguageCode: 'en',
      resolvedLanguageLabel: 'English',
      emailSubject: enEmailSubject,
      emailBody: enEmailBody,
      whatsappBody: enWhatsapp,
      instagramDmBody: enInstagram,
      linkedinDmBody: enLinkedin,
    };
  }

  const resolvedCode: Exclude<RegionalLanguageCode, 'auto'> =
    !config.regionalLanguage || config.regionalLanguage === 'auto'
      ? detectRegionalLanguageForLead(lead.address)
      : config.regionalLanguage;
  const bundle = REGIONAL_BUNDLES[resolvedCode] || REGIONAL_BUNDLES.ta;

  const regEmailSubject = renderPitchTemplate(bundle.emailSubject, vars);
  const regEmailBody = renderPitchTemplate(bundle.emailBody, vars);
  const regWhatsapp = renderPitchTemplate(bundle.whatsappBody, vars);
  const regInstagram = renderPitchTemplate(bundle.instagramDmBody, vars);
  const regLinkedin = renderPitchTemplate(bundle.linkedinDmBody, vars);

  if (langMode === 'regional') {
    return {
      resolvedLanguageCode: resolvedCode,
      resolvedLanguageLabel: bundle.label,
      emailSubject: regEmailSubject,
      emailBody: regEmailBody,
      whatsappBody: regWhatsapp,
      instagramDmBody: regInstagram,
      linkedinDmBody: regLinkedin,
    };
  }

  // Bilingual mode: English + Regional Language together
  return {
    resolvedLanguageCode: resolvedCode,
    resolvedLanguageLabel: `English + ${bundle.label}`,
    emailSubject: `${enEmailSubject} | ${regEmailSubject}`,
    emailBody: `[English]\n${enEmailBody}\n\n---\n[${bundle.label}]\n${regEmailBody}`,
    whatsappBody: `${enWhatsapp}\n\n---\n${regWhatsapp}`,
    instagramDmBody: `${enInstagram}\n\n${regInstagram}`,
    linkedinDmBody: `${enLinkedin}\n\n---\n${regLinkedin}`,
  };
}
