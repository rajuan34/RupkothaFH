import React from 'react';
import { X } from 'lucide-react';
import { Language } from '../types';
import { TranslationSet } from '../utils/translations';

interface SizeGuideModalProps {
  lang: Language;
  t: TranslationSet;
  onClose: () => void;
}

export function SizeGuideModal({ lang, t, onClose }: SizeGuideModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={t.sizeGuide}
    >
      <div className="bg-white max-w-xl w-full p-6 sm:p-10 border border-[#E6E3DD] shadow-2xl space-y-6">
        <div className="flex items-start justify-between border-b border-[#E6E3DD] pb-4">
          <div>
            <h2 className="font-serif text-2xl font-normal text-[#141413]">{t.sizeGuide}</h2>
            <p className="text-xs text-[#66635D] mt-1">
              {lang === 'bn' ? 'সকল পরিমাপ ইঞ্চিতে দেওয়া হয়েছে।' : 'All garment measurements are listed in inches.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="text-[#66635D] hover:text-[#141413]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6 text-sm tabular-nums">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D] mb-3">
              {t.women}
            </h3>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[#E6E3DD] text-xs text-[#66635D]">
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'সাইজ' : 'Size'}</th>
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'বুক' : 'Chest'}</th>
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'কোমর' : 'Waist'}</th>
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'লম্বা' : 'Length'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7] text-[#141413]">
                <tr><td className="py-2.5 font-medium">S</td><td>36"</td><td>32"</td><td>42"</td></tr>
                <tr><td className="py-2.5 font-medium">M</td><td>38"</td><td>34"</td><td>44"</td></tr>
                <tr><td className="py-2.5 font-medium">L</td><td>40"</td><td>36"</td><td>45"</td></tr>
                <tr><td className="py-2.5 font-medium">XL</td><td>42"</td><td>38"</td><td>46"</td></tr>
                <tr><td className="py-2.5 font-medium">XXL</td><td>44"</td><td>40"</td><td>47"</td></tr>
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D] mb-3">
              {t.baby}
            </h3>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[#E6E3DD] text-xs text-[#66635D]">
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'বয়স' : 'Age'}</th>
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'বুক' : 'Chest'}</th>
                  <th className="py-2.5 font-medium">{lang === 'bn' ? 'লম্বা' : 'Length'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7] text-[#141413]">
                <tr><td className="py-2.5 font-medium">0–3 Months</td><td>18"</td><td>15"</td></tr>
                <tr><td className="py-2.5 font-medium">3–6 Months</td><td>20"</td><td>17"</td></tr>
                <tr><td className="py-2.5 font-medium">6–12 Months</td><td>22"</td><td>19"</td></tr>
                <tr><td className="py-2.5 font-medium">12–18 Months</td><td>23"</td><td>21"</td></tr>
                <tr><td className="py-2.5 font-medium">2–3 Years</td><td>24"</td><td>23"</td></tr>
                <tr><td className="py-2.5 font-medium">3–4 Years</td><td>26"</td><td>25"</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927]"
        >
          {t.close}
        </button>
      </div>
    </div>
  );
}
