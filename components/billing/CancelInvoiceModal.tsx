'use client';

import React, { useState } from 'react';
import { AlertTriangle, XCircle } from 'lucide-react';
import { billingApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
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

interface CancelInvoiceModalProps {
  invoice: Invoice;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CancelInvoiceModal({
  invoice,
  isOpen,
  onClose,
  onSuccess,
}: CancelInvoiceModalProps) {
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const paidAmount = parseFloat(String(invoice?.paid_amount || 0)) || 0;
  const hasPayments = paidAmount > 0;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasPayments) return;

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      toast.error('Reason Required', 'Please enter a reason for cancelling this bill.');
      return;
    }

    setIsSubmitting(true);
    try {
      await billingApi.cancelInvoice(invoice.id, {
        reason: trimmedReason,
        cancelled_by: user?.id,
      });
      toast.success('Bill Cancelled', `Invoice ${invoice.invoice_number} has been cancelled.`);
      onSuccess();
    } catch (err: any) {
      toast.error('Cancellation Failed', err?.message || 'Unable to cancel invoice.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-700">
            <XCircle className="w-5 h-5" />
            <span>Cancel Bill — {invoice.invoice_number}</span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Patient:</span>
              <span className="font-bold text-slate-800">{invoice.patient_name || 'Patient'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Amount:</span>
              <span className="font-bold text-slate-900">
                ₹{parseFloat(String(invoice.total_amount || 0)).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Paid Amount:</span>
              <span className="font-bold text-emerald-700">
                ₹{paidAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {hasPayments ? (
            <div className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Cannot cancel a bill with recorded payments</p>
                <p className="text-amber-800 mt-0.5">
                  This invoice has ₹{paidAmount.toLocaleString('en-IN')} paid. Please process a refund first before cancelling.
                </p>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Cancellation Reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                required
                placeholder="e.g., Duplicate bill generated, wrong service billed..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
              />
            </div>
          )}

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
            {!hasPayments && (
              <Button
                type="submit"
                disabled={isSubmitting || !reason.trim()}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                {isSubmitting ? 'Cancelling...' : 'Confirm Cancel Bill'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
