'use client';

import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { billingApi } from '@/lib/api';
import { toast } from '@/contexts/ToastContext';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/shared/ui/dialog';
import type { Invoice } from '@/features/billing/types';

interface RefundInvoiceModalProps {
  invoice: Invoice;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function RefundInvoiceModal({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}: RefundInvoiceModalProps) {
  const paidAmount = parseFloat(String(invoice?.paid_amount || 0)) || 0;
  const [amount, setAmount] = useState(paidAmount > 0 ? String(paidAmount) : '');
  const [refundToWallet, setRefundToWallet] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const numericAmount = parseFloat(amount) || 0;
  const isValidAmount = numericAmount > 0 && numericAmount <= paidAmount;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      toast.error('Invalid Amount', `Refund amount must be between ₹1 and ₹${paidAmount.toLocaleString('en-IN')}.`);
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      toast.error('Reason Required', 'Please enter a reason for this refund.');
      return;
    }

    setIsSubmitting(true);
    try {
      await billingApi.refundInvoice(invoice.id, {
        amount: numericAmount,
        reason: trimmedReason,
        refund_to_wallet: refundToWallet,
        payment_method: refundToWallet ? 'wallet' : paymentMethod,
      });
      toast.success(
        'Refund Processed',
        `Refunded ₹${numericAmount.toLocaleString('en-IN')} ${refundToWallet ? 'to Patient Wallet' : `via ${paymentMethod.toUpperCase()}`}.`
      );
      onSuccess();
    } catch (err: any) {
      toast.error('Refund Failed', err?.message || 'Unable to process refund.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-700">
            <RotateCcw className="w-5 h-5" />
            <span>Process Refund — {invoice.invoice_number}</span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Patient:</span>
              <span className="font-bold text-slate-800">{invoice.patient_name || 'Patient'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Billed:</span>
              <span className="font-bold text-slate-900">
                ₹{parseFloat(String(invoice.total_amount || 0)).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Paid Amount (Refundable):</span>
              <span className="font-bold text-emerald-700">
                ₹{paidAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Refund Amount (₹) <span className="text-rose-600">*</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={paidAmount}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">Refund Destination</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRefundToWallet(true)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold text-center cursor-pointer transition-colors ${
                  refundToWallet
                    ? 'bg-primary/10 border-primary text-primary'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Patient Wallet
              </button>
              <button
                type="button"
                onClick={() => setRefundToWallet(false)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold text-center cursor-pointer transition-colors ${
                  !refundToWallet
                    ? 'bg-primary/10 border-primary text-primary'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Cash / UPI / Card
              </button>
            </div>
          </div>

          {!refundToWallet && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Refund Mode</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Refund Reason <span className="text-rose-600">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              required
              placeholder="e.g., Incorrect medication / amount billed on partial pay invoice..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="text-xs font-semibold"
            >
              Close
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !isValidAmount || !reason.trim()}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
            >
              {isSubmitting ? 'Refunding...' : 'Confirm Refund'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
