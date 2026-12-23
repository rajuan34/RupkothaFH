import React, { useMemo, useState } from 'react';
import { RefreshCw, Truck } from 'lucide-react';
import { CourierProvider, CourierShipment, IntegrationStatus } from '../../types';
import { formatBDT } from '../../utils/validation';

interface AdminCouriersTabProps {
  shipments: CourierShipment[];
  integrationStatus: IntegrationStatus | null;
  onTrackShipment: (shipmentId: string) => Promise<void>;
}

const PROVIDER_LABELS: Record<CourierProvider, string> = {
  steadfast: 'Steadfast Courier',
  redx: 'RedX',
  pathao: 'Pathao Courier',
};

export function AdminCouriersTab({
  shipments,
  integrationStatus,
  onTrackShipment,
}: AdminCouriersTabProps) {
  const [trackingId, setTrackingId] = useState<string | null>(null);

  const totals = useMemo(() => {
    let codTotal = 0;
    let chargeTotal = 0;
    const byProvider: Record<CourierProvider, number> = {
      steadfast: 0,
      redx: 0,
      pathao: 0,
    };
    for (const s of shipments) {
      codTotal += s.codAmount || 0;
      chargeTotal += s.deliveryCharge || 0;
      if (byProvider[s.provider] !== undefined) byProvider[s.provider] += 1;
    }
    return { codTotal, chargeTotal, byProvider };
  }, [shipments]);

  const handleTrack = async (id: string) => {
    setTrackingId(id);
    try {
      await onTrackShipment(id);
    } finally {
      setTrackingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E6E3DD] px-5 py-4 flex items-center gap-2">
        <Truck className="w-4 h-4 text-[#141413]" />
        <div>
          <h2 className="text-sm font-semibold text-[#141413]">Courier Management</h2>
          <p className="text-xs text-[#66635D]">
            Official API credentials are read exclusively from server environment variables. Dispatch parcels directly from any Order detail modal.
          </p>
        </div>
      </div>

      {/* Provider Configuration Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['steadfast', 'redx', 'pathao'] as CourierProvider[]).map((provider) => {
          const status = integrationStatus?.couriers?.[provider];
          const configured = Boolean(status?.configured);
          return (
            <div key={provider} className="bg-white border border-[#E6E3DD] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#141413]">
                  {PROVIDER_LABELS[provider]}
                </h3>
                <span
                  className={`text-[11px] font-medium ${
                    configured ? 'text-[#2D6247]' : 'text-[#7C1D28]'
                  }`}
                >
                  {configured ? 'Configured' : 'Missing Env Vars'}
                </span>
              </div>
              <p className="text-xs text-[#66635D]">
                Shipments created: <strong>{totals.byProvider[provider]}</strong>
              </p>
              {!configured && status?.missingVars && status.missingVars.length > 0 && (
                <p className="text-[11px] font-mono text-[#7C1D28] bg-[#FAF3F4] border border-[#E5C9CD] p-2 break-all">
                  Set in Vercel: {status.missingVars.join(', ')}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Total Shipments</p>
          <p className="font-serif text-2xl mt-1">{shipments.length}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Total COD Collection</p>
          <p className="font-serif text-2xl mt-1">{formatBDT(totals.codTotal)}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Total Courier Charges</p>
          <p className="font-serif text-2xl text-[#7C1D28] mt-1">
            {formatBDT(totals.chargeTotal)}
          </p>
        </div>
      </div>

      {/* Shipments Table */}
      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {shipments.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">
            No courier shipments dispatched yet. Open an order in Orders tab to send it to Steadfast, RedX, or Pathao.
          </p>
        ) : (
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Courier</th>
                <th className="px-4 py-3 font-medium">Consignment / Tracking</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">COD</th>
                <th className="px-4 py-3 font-medium text-right">Charge</th>
                <th className="px-4 py-3 font-medium text-right">Refresh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {shipments.map((s) => (
                <tr key={s.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-4 py-3 font-mono font-medium">{s.orderId}</td>
                  <td className="px-4 py-3 uppercase">{s.provider}</td>
                  <td className="px-4 py-3 font-mono text-[#66635D]">
                    {s.trackingCode || s.consignmentId || '—'}
                  </td>
                  <td className="px-4 py-3 font-medium">{s.status}</td>
                  <td className="px-4 py-3 text-right">{formatBDT(s.codAmount)}</td>
                  <td className="px-4 py-3 text-right">{formatBDT(s.deliveryCharge)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={trackingId === s.id}
                      onClick={() => handleTrack(s.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E6E3DD] hover:border-[#141413] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${trackingId === s.id ? 'animate-spin' : ''}`}
                      />
                      Track
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
