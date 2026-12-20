import React, { useState, useRef, useEffect } from 'react';
import { Headphones, Send, X } from 'lucide-react';
import { Language } from '../types';
import { TranslationSet } from '../utils/translations';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface SupportWidgetProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  lang: Language;
  t: TranslationSet;
}

export function SupportWidget({ isOpen, setIsOpen, lang, t }: SupportWidgetProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: t.supportGreeting },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Sync initial greeting if conversation hasn't started and user switches language
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === 'assistant'
        ? [{ role: 'assistant', text: t.supportGreeting }]
        : prev
    );
  }, [lang, t.supportGreeting]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, isOpen]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.text,
    }));

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setLoading(true);

    try {
      const response = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          language: lang,
          history: historyPayload,
        }),
      });

      const data = await response.json();
      const reply =
        typeof data?.reply === 'string' && data.reply.trim()
          ? data.reply.trim()
          : lang === 'bn'
          ? 'দুঃখিত, এই মুহূর্তে উত্তর দিতে সমস্যা হচ্ছে। অনুগ্রহ করে +880 1700-000000 নম্বরে যোগাযোগ করুন।'
          : 'Sorry, we could not send a reply right now. Please call +880 1700-000000 for immediate help.';

      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            lang === 'bn'
              ? 'সংযোগে সমস্যা হচ্ছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।'
              : 'Unable to reach support right now. Please try again shortly.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-5 right-5 z-40 no-print hidden sm:block">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="h-11 px-4 bg-[#141413] text-white border border-[#2A2927] shadow-lg text-xs font-medium inline-flex items-center gap-2 hover:bg-[#2A2927] transition-colors"
        >
          <Headphones className="w-4 h-4" />
          {t.supportTitle}
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:bottom-6 sm:right-6 sm:w-[360px] z-50 bg-white border border-[#E6E3DD] shadow-2xl flex flex-col max-h-[520px] no-print"
      role="dialog"
      aria-label={t.supportTitle}
    >
      <div className="px-5 py-4 bg-[#141413] text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Headphones className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-medium leading-tight truncate">{t.supportTitle}</h3>
            <p className="text-[11px] text-[#B8B4AC] truncate">{t.supportSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label={t.close}
          className="text-[#B8B4AC] hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAFAF8] min-h-[260px]">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'bg-[#141413] text-white'
                  : 'bg-white border border-[#E6E3DD] text-[#141413]'
              }`}
            >
              {msg.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="px-3.5 py-2.5 bg-white border border-[#E6E3DD] text-xs text-[#66635D]">
              {t.supportTyping}
            </div>
          </div>
        )}
      </div>

      {messages.length === 1 && (
        <div className="px-4 py-2.5 bg-white border-t border-[#F0EDE7] flex flex-wrap gap-1.5">
          {t.quickTopics.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => sendMessage(topic)}
              className="px-2.5 py-1 border border-[#E6E3DD] text-xs text-[#141413] hover:border-[#141413] transition-colors"
            >
              {topic}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-3 bg-white border-t border-[#E6E3DD] flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t.supportPlaceholder}
          maxLength={600}
          className="flex-1 h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm text-[#141413] placeholder-[#66635D]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message"
          className="w-10 h-10 bg-[#141413] text-white flex items-center justify-center hover:bg-[#2A2927] disabled:bg-[#9E9B94]"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
