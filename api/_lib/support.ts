const DEFAULT_API_URL = 'https://api.progga.app/v1/chat/completions';
const DEFAULT_MODEL = 'deepseek-v4.1-flash';

export interface SupportHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export function buildFallbackSupportReply(message: string, language: 'en' | 'bn'): string {
  const q = message.toLowerCase();

  if (language === 'bn') {
    if (
      q.includes('পেমেন্ট') ||
      q.includes('বিকাশ') ||
      q.includes('নগদ') ||
      q.includes('বাংলা') ||
      q.includes('কিউআর') ||
      q.includes('ক্যাশ অন') ||
      q.includes('অগ্রিম') ||
      q.includes('cod') ||
      q.includes('payment') ||
      q.includes('bkash') ||
      q.includes('nagad') ||
      q.includes('qr') ||
      q.includes('160') ||
      q.includes('১৬০')
    ) {
      return 'আমরা বিকাশ, নগদ, বাংলা কিউআর (Bangla QR) এবং ক্যাশ অন ডেলিভারি গ্রহণ করি। বিকাশ ও নগদ পার্সোনাল নম্বর: 01795465214 (Send Money)। ক্যাশ অন ডেলিভারি (COD) অর্ডারের ক্ষেত্রে প্রথমেই বিকাশ, নগদ অথবা বাংলা কিউআরের মাধ্যমে ৳১৬০ ডেলিভারি চার্জ অগ্রিম প্রদান করতে হয় এবং ট্রানজেকশন আইডি দিতে হয়। ডেলিভারি গ্রহণে ব্যর্থ হলে বা পার্সেল না নিলে এই ৳১৬০ ডেলিভারি চার্জ অফেরতযোগ্য।';
    }
    if (
      q.includes('ডেলিভারি') ||
      q.includes('delivery') ||
      q.includes('চার্জ') ||
      q.includes('shipping') ||
      q.includes('কত দিন')
    ) {
      return 'ঢাকাসহ সারা বাংলাদেশে ডেলিভারি চার্জ ফ্ল্যাট ৳১৬০ (১–৫ কর্মদিবস)।';
    }
    if (q.includes('সাইজ') || q.includes('size') || q.includes('মাপ')) {
      return 'আমাদের নারীদের পোশাকে S থেকে XXL (বুক ৩৬"–৪৪") এবং শিশুদের পোশাকে ০–৩ মাস থেকে ৩–৪ বছর পর্যন্ত সাইজ পাওয়া যায়। প্রতিটি পণ্যের পাতায় বিস্তারিত সাইজ গাইড রয়েছে।';
    }
    if (
      q.includes('রিটার্ন') ||
      q.includes('এক্সচেঞ্জ') ||
      q.includes('ফেরত') ||
      q.includes('return') ||
      q.includes('exchange')
    ) {
      return 'পণ্য হাতে পাওয়ার ৭ দিনের মধ্যে অব্যবহৃত ও মূল ট্যাগসহ সহজ এক্সচেঞ্জ ও রিটার্ন সুবিধা রয়েছে। প্রয়োজনে অর্ডার আইডিসহ আমাদের সাপোর্টে যোগাযোগ করুন।';
    }
    if (
      q.includes('ট্র্যাক') ||
      q.includes('অর্ডার') ||
      q.includes('order') ||
      q.includes('track')
    ) {
      return 'উপরের "অর্ডার ট্র্যাক" পাতায় গিয়ে আপনার অর্ডার আইডি (যেমন: RK-123456) লিখলেই ডেলিভারির সর্বশেষ অবস্থা ও কুরিয়ার তথ্য দেখতে পারবেন।';
    }
    if (
      q.includes('কুপন') ||
      q.includes('ডিসকাউন্ট') ||
      q.includes('অফার') ||
      q.includes('coupon') ||
      q.includes('discount')
    ) {
      return 'বর্তমানে RUPKOTHA10 কোডে ১০% ছাড় (ন্যূনতম ৳২,০০০ অর্ডারে) এবং EID500 কোডে ৳৫০০ ছাড় (ন্যূনতম ৳৫,০০০ অর্ডারে) পাওয়া যাচ্ছে।';
    }
    return 'রূপকথায় স্বাগতম। ঠিকানা: মা লক্ষ্মী সুপার মার্কেট, ত্রিশাল, ময়মনসিংহ। অর্ডার, ডেলিভারি চার্জ (সারা বাংলাদেশে ফ্ল্যাট ৳১৬০), পেমেন্ট (বিকাশ ও নগদ পার্সোনাল: 01795465214, বাংলা কিউআর, ক্যাশ অন ডেলিভারি) বা সাইজ গাইড সম্পর্কে জানতে লিখুন। সরাসরি কথা বলতে বা WhatsApp Business-এ মেসেজ করতে যোগাযোগ করুন: 01961258862 (শনি–বৃহস্পতি: সকাল ১০টা – রাত ৯:৩০টা, শুক্রবার: দুপুর ৩:৩০ – রাত ৯:৩০টা)।';
  }

  if (
    q.includes('payment') ||
    q.includes('bkash') ||
    q.includes('nagad') ||
    q.includes('bangla') ||
    q.includes('qr') ||
    q.includes('cod') ||
    q.includes('cash on') ||
    q.includes('160') ||
    q.includes('advance')
  ) {
    return 'We accept bKash, Nagad, Bangla QR, and Cash on Delivery (COD). Our Personal bKash and Nagad number is 01795465214 (Send Money). For Cash on Delivery orders, a ৳160 non-refundable advance delivery charge must be paid upfront via bKash, Nagad, or Bangla QR (with TrxID) before submitting your order; if the delivery cannot be accepted on arrival, the ৳160 charge is not refunded.';
  }
  if (
    q.includes('delivery') ||
    q.includes('shipping') ||
    q.includes('charge') ||
    q.includes('fee') ||
    q.includes('how long')
  ) {
    return 'Delivery is a flat ৳160 anywhere across Bangladesh (1–5 business days).';
  }
  if (
    q.includes('size') ||
    q.includes('fit') ||
    q.includes('measurement') ||
    q.includes('chest')
  ) {
    return 'Our women\'s apparel ranges from S to XXL (chest 36" to 44"), and baby clothing ranges from 0–3 months up to 3–4 years. Open the Size Guide on any product page for full measurements.';
  }
  if (q.includes('return') || q.includes('exchange') || q.includes('refund')) {
    return 'We offer a 7-day exchange and return policy on unworn items with original tags attached across all districts in Bangladesh. Share your Order ID with us and we will arrange the exchange.';
  }
  if (
    q.includes('track') ||
    q.includes('order') ||
    q.includes('status') ||
    q.includes('courier')
  ) {
    return 'You can check your shipment anytime on the Track Order page using your Order ID (for example, RK-123456). You will see every status update and courier reference there.';
  }
  if (
    q.includes('coupon') ||
    q.includes('discount') ||
    q.includes('promo') ||
    q.includes('offer')
  ) {
    return 'Current codes you can apply in your bag: RUPKOTHA10 for 10% off orders over ৳2,000, and EID500 for ৳500 off orders over ৳5,000.';
  }
  return 'Thank you for contacting Rupkotha (Ma Lokkhi Super Market, Trishal, Mymensingh). I can help with delivery (flat ৳160 nationwide across Bangladesh), payment methods (Personal bKash/Nagad: 01795465214, Bangla QR, COD with ৳160 advance), size guides, order tracking, or returns. Reach us by phone or WhatsApp Business at 01961258862 (Sat–Thu: 10 AM – 9:30 PM, Friday: 3:30 PM – 9:30 PM).';
}

function sanitizeHistory(raw: unknown): SupportHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-8)
    .filter(
      (item): item is SupportHistoryItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as SupportHistoryItem).role === 'user' ||
          (item as SupportHistoryItem).role === 'assistant') &&
        typeof (item as SupportHistoryItem).content === 'string' &&
        (item as SupportHistoryItem).content.trim().length > 0
    )
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 600),
    }));
}

export async function generateSupportReply(body: {
  prompt?: unknown;
  language?: unknown;
  history?: unknown;
}): Promise<{ status: number; payload: { reply?: string; error?: string } }> {
  const rawPrompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  const language: 'en' | 'bn' = body?.language === 'bn' ? 'bn' : 'en';
  const history = sanitizeHistory(body?.history);

  if (!rawPrompt) {
    return { status: 400, payload: { error: 'Please enter a message.' } };
  }

  const prompt = rawPrompt.slice(0, 1000);
  const apiKey = (process.env.PROGGA_API_KEY || '').trim();
  const apiUrl = (process.env.PROGGA_API_URL || DEFAULT_API_URL).trim();
  const model = (process.env.PROGGA_MODEL || DEFAULT_MODEL).trim();

  if (!apiKey) {
    return { status: 200, payload: { reply: buildFallbackSupportReply(prompt, language) } };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(apiUrl);
    if (parsedUrl.protocol !== 'https:') {
      return { status: 200, payload: { reply: buildFallbackSupportReply(prompt, language) } };
    }
  } catch {
    return { status: 200, payload: { reply: buildFallbackSupportReply(prompt, language) } };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: `You are a courteous, concise human-style customer support representative for Rupkotha, a Bangladeshi women's and baby clothing boutique located at Ma Lokkhi Super Market, Trishal, Mymensingh, Bangladesh.
Store facts:
- Address: Ma Lokkhi Super Market, Trishal, Mymensingh, Bangladesh.
- Delivery: Flat ৳160 nationwide across all of Bangladesh (1–5 business days).
- Payments: bKash, Nagad, Bangla QR, and Cash on Delivery (COD). Cash on Delivery requires a ৳160 advance delivery payment upfront via bKash, Nagad, or Bangla QR (TrxID required) before order submission; this ৳160 delivery charge is strictly non-refundable if the customer fails or refuses to accept delivery. Personal bKash & Nagad number (Send Money): 01795465214.
- Returns: 7-day easy exchange/return for unworn items with original tags.
- Sizing: Women S–XXL (chest 36"–44"); Baby 0–3 months to 3–4 years.
- Promo codes: RUPKOTHA10 (10% off ৳2,000+), EID500 (৳500 off ৳5,000+).
- Contact & WhatsApp Business: 01961258862 (+880 1961258862) · Sat–Thu, 10 AM – 9:30 PM; Friday: 3:30 PM – 9:30 PM.
Never mention AI, language models, deepseek, groq, or progga. Respond naturally, warmly, and concisely in ${language === 'bn' ? 'Bangla (বাংলা)' : 'English'}.`,
          },
          ...history,
          { role: 'user', content: prompt },
        ],
        temperature: 0.5,
        max_tokens: 450,
      }),
    });

    if (!response.ok) {
      return { status: 200, payload: { reply: buildFallbackSupportReply(prompt, language) } };
    }

    const data = await response.json();
    const reply =
      typeof data?.choices?.[0]?.message?.content === 'string' &&
      data.choices[0].message.content.trim().length > 0
        ? data.choices[0].message.content.trim()
        : buildFallbackSupportReply(prompt, language);

    return { status: 200, payload: { reply } };
  } catch {
    return { status: 200, payload: { reply: buildFallbackSupportReply(prompt, language) } };
  } finally {
    clearTimeout(timeout);
  }
}
