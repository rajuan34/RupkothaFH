import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { CmsPageSlug, Language, WebsiteSettings } from '../types';
import { STORE_CONTACT_PHONE, STORE_WHATSAPP_NUMBER } from '../data/catalog';

interface CmsPageViewProps {
  slug: CmsPageSlug;
  lang: Language;
  settings: WebsiteSettings;
  onBack: () => void;
}

export function CmsPageView({ slug, lang, settings, onBack }: CmsPageViewProps) {
  const isBn = lang === 'bn';

  const pages: Record<CmsPageSlug, { title: string; body: string }> = {
    about: {
      title: isBn ? 'আমাদের সম্পর্কে' : 'About Us',
      body: (isBn ? settings.aboutUsBn || settings.aboutUs : settings.aboutUs) || '',
    },
    contact: {
      title: isBn ? 'যোগাযোগ' : 'Contact Us',
      body:
        (isBn ? settings.contactInfoBn || settings.contactInfo : settings.contactInfo) ||
        (isBn
          ? `ঠিকানা: ${settings.storeAddressBn || 'মা লক্ষ্মী সুপার মার্কেট, ত্রিশাল, ময়মনসিংহ, বাংলাদেশ'}\nফোন: ${STORE_CONTACT_PHONE}\nহোয়াটসঅ্যাপ (WhatsApp Business): ${STORE_WHATSAPP_NUMBER}\nসময়সূচি: শনি–বৃহস্পতি সকাল ১০:০০ – রাত ৯:৩০ · শুক্রবার দুপুর ৩:৩০ – রাত ৯:৩০`
          : `Address: ${settings.storeAddress || 'Ma Lokkhi Super Market, Trishal, Mymensingh, Bangladesh'}\nPhone: ${STORE_CONTACT_PHONE}\nWhatsApp Business: ${STORE_WHATSAPP_NUMBER}\nHours: Sat–Thu, 10 AM – 9:30 PM · Friday: 3:30 PM – 9:30 PM`),
    },
    'delivery-policy': {
      title: isBn ? 'ডেলিভারি নীতিমালা' : 'Delivery Policy',
      body: (isBn ? settings.deliveryInfoBn || settings.deliveryInfo : settings.deliveryInfo) || '',
    },
    'return-policy': {
      title: isBn ? 'রিটার্ন ও রিফান্ড নীতিমালা' : 'Return & Refund Policy',
      body: (isBn ? settings.returnPolicyBn || settings.returnPolicy : settings.returnPolicy) || '',
    },
    'privacy-policy': {
      title: isBn ? 'গোপনীয়তা নীতিমালা' : 'Privacy Policy',
      body:
        (isBn ? settings.privacyPolicyBn || settings.privacyPolicy : settings.privacyPolicy) ||
        (isBn
          ? 'আমরা গ্রাহকদের ব্যক্তিগত তথ্য শুধুমাত্র অর্ডার প্রক্রিয়াকরণ, ডেলিভারি এবং গ্রাহক সেবার জন্য ব্যবহার করি। আপনার ফোন নম্বর বা ঠিকানা কখনোই তৃতীয় পক্ষের কাছে বিক্রি করা হয় না।'
          : 'We collect only the contact and delivery information required to fulfill orders and provide customer support. We never sell customer phone numbers or addresses to third parties. Order tracking requires both your Order ID and registered phone number.'),
    },
    terms: {
      title: isBn ? 'শর্তাবলী' : 'Terms & Conditions',
      body:
        (isBn ? settings.termsConditionsBn || settings.termsConditions : settings.termsConditions) ||
        (isBn
          ? 'ক্যাশ অন ডেলিভারি অর্ডারের ক্ষেত্রে অগ্রিম ডেলিভারি চার্জ প্রযোজ্য এবং পার্সেল গ্রহণ না করলে তা অফেরতযোগ্য। পণ্য হাতে পাওয়ার ৭ দিনের মধ্যে অব্যবহৃত ও মূল ট্যাগসহ এক্সচেঞ্জ করা যাবে।'
          : 'Cash on Delivery orders require a non-refundable advance delivery charge prior to dispatch. Unworn items with original tags may be exchanged within 7 days of delivery.'),
    },
  };

  const page = pages[slug];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#66635D] hover:text-[#141413]"
      >
        <ArrowLeft className="w-4 h-4" />
        {isBn ? 'হোমে ফিরুন' : 'Back to Home'}
      </button>

      <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] pb-6 border-b border-[#E6E3DD]">
        {page.title}
      </h1>

      <div className="bg-white border border-[#E6E3DD] p-6 sm:p-10 space-y-4">
        {page.body
          .split(/\n+/)
          .filter(Boolean)
          .map((para, idx) => (
            <p key={idx} className="text-sm sm:text-base text-[#3F3D39] leading-relaxed">
              {para}
            </p>
          ))}
      </div>
    </div>
  );
}
