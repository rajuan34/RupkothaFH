import React, { useMemo } from 'react';
import { Search, Trash2 } from 'lucide-react';
import { SearchLogEntry } from '../../types';

interface AdminSearchAnalyticsTabProps {
  searchLogs: SearchLogEntry[];
  onClearSearchLogs: () => void;
}

export function AdminSearchAnalyticsTab({ searchLogs, onClearSearchLogs }: AdminSearchAnalyticsTabProps) {
  const analytics = useMemo(() => {
    const map = new Map<
      string,
      { keyword: string; count: number; zeroCount: number; lastResults: number; lastAt: string }
    >();
    for (const log of searchLogs) {
      const key = log.normalizedKeyword || log.keyword.toLowerCase().trim();
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (log.resultCount === 0) existing.zeroCount += 1;
        if (new Date(log.createdAt) > new Date(existing.lastAt)) {
          existing.lastAt = log.createdAt;
          existing.lastResults = log.resultCount;
        }
      } else {
        map.set(key, {
          keyword: log.keyword,
          count: 1,
          zeroCount: log.resultCount === 0 ? 1 : 0,
          lastResults: log.resultCount,
          lastAt: log.createdAt,
        });
      }
    }
    const all = Array.from(map.values()).sort((a, b) => b.count - a.count);
    return {
      totalSearches: searchLogs.length,
      uniqueKeywords: all.length,
      zeroTotal: searchLogs.filter((s) => s.resultCount === 0).length,
      topKeywords: all.slice(0, 25),
      zeroKeywords: all.filter((k) => k.zeroCount > 0).sort((a, b) => b.zeroCount - a.zeroCount),
    };
  }, [searchLogs]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E6E3DD] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Search Analytics</h2>
            <p className="text-xs text-[#66635D]">
              Privacy-safe storefront search keywords showing customer interest and missing inventory demand.
            </p>
          </div>
        </div>
        {searchLogs.length > 0 && (
          <button
            type="button"
            onClick={onClearSearchLogs}
            className="h-8 px-3 border border-[#E5C9CD] bg-white text-xs text-[#7C1D28] hover:border-[#7C1D28] inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Logs
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Total Searches Logged</p>
          <p className="font-serif text-2xl mt-1">{analytics.totalSearches}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Unique Keywords</p>
          <p className="font-serif text-2xl mt-1">{analytics.uniqueKeywords}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Zero-Result Searches</p>
          <p className="font-serif text-2xl text-[#7C1D28] mt-1">{analytics.zeroTotal}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6E3DD]">
          <div className="px-5 py-3.5 border-b border-[#E6E3DD]">
            <h3 className="text-sm font-semibold">Most Searched Keywords</h3>
          </div>
          {analytics.topKeywords.length === 0 ? (
            <p className="p-6 text-xs text-[#66635D]">
              No customer searches recorded yet. Keywords appear here automatically as shoppers search the catalog.
            </p>
          ) : (
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                  <th className="px-4 py-2.5 font-medium">Keyword</th>
                  <th className="px-4 py-2.5 font-medium text-right">Searches</th>
                  <th className="px-4 py-2.5 font-medium text-right">Last Results</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {analytics.topKeywords.map((k) => (
                  <tr key={k.keyword}>
                    <td className="px-4 py-2.5 font-medium text-[#141413]">{k.keyword}</td>
                    <td className="px-4 py-2.5 text-right">{k.count}</td>
                    <td
                      className={`px-4 py-2.5 text-right ${
                        k.lastResults === 0 ? 'text-[#7C1D28] font-medium' : 'text-[#2D6247]'
                      }`}
                    >
                      {k.lastResults}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white border border-[#E6E3DD]">
          <div className="px-5 py-3.5 border-b border-[#E6E3DD]">
            <h3 className="text-sm font-semibold text-[#7C1D28]">Demand Gaps (0 Results)</h3>
          </div>
          {analytics.zeroKeywords.length === 0 ? (
            <p className="p-6 text-xs text-[#66635D]">No zero-result search queries logged.</p>
          ) : (
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                  <th className="px-4 py-2.5 font-medium">Keyword</th>
                  <th className="px-4 py-2.5 font-medium text-right">Missed Searches</th>
                  <th className="px-4 py-2.5 font-medium text-right">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {analytics.zeroKeywords.map((k) => (
                  <tr key={k.keyword}>
                    <td className="px-4 py-2.5 font-medium text-[#7C1D28]">{k.keyword}</td>
                    <td className="px-4 py-2.5 text-right">{k.zeroCount}</td>
                    <td className="px-4 py-2.5 text-right text-[#66635D]">
                      {new Date(k.lastAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
