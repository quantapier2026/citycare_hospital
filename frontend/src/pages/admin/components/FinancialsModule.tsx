import { useEffect, useState } from 'react';
import { CreditCard, ShieldAlert, IndianRupee } from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

// HMS Financials module querying real PaymentRecord rows (displays honest setup state when none exist).
export default function FinancialsModule({ token }: { token: string }) {
  const [summary, setSummary] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);

  useEffect(() => {
    hmsApi.getFinancialSummary(token).then(setSummary).catch(() => {});
    hmsApi.getPayments(token).then(setPayments).catch(() => {});
  }, [token]);

  if (!summary) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading financial status...</div>;
  }

  if (!summary.has_records) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#EAF4FA] text-[#1769AA] flex items-center justify-center mx-auto">
          <CreditCard className="w-7 h-7" />
        </div>
        <h2 className="font-editorial text-2xl font-semibold text-[#102D46]">
          Online Payments Not Configured
        </h2>
        <p className="text-sm text-slate-600 max-w-lg mx-auto">
          No verified payment records exist in the database yet. To maintain accurate reporting,
          CityCare HMS never displays simulated or fake revenue figures.
        </p>
        <div className="max-w-md mx-auto p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5 text-left">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Connect a verified payment provider (e.g., Razorpay or Stripe webhook handler) to populate
            the <code className="font-mono">payment_records</code> table and unlock live revenue analytics.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Collected Payments</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 flex items-center gap-1">
            <IndianRupee className="w-5 h-5" /> {summary.total_collected.toLocaleString()}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Pending</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">₹{summary.total_pending.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <p className="text-xs text-slate-500">Refunds</p>
          <p className="text-2xl font-bold text-rose-700 mt-1">₹{summary.total_refunded.toLocaleString()}</p>
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
            <tr>
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Appointment</th>
              <th className="py-3 px-4">Amount</th>
              <th className="py-3 px-4">Method</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="py-3 px-4 font-mono text-xs">{p.id}</td>
                <td className="py-3 px-4 font-mono text-xs">{p.appointment_id}</td>
                <td className="py-3 px-4 font-semibold">₹{p.amount}</td>
                <td className="py-3 px-4 uppercase text-xs">{p.method}</td>
                <td className="py-3 px-4 uppercase text-xs font-bold">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
