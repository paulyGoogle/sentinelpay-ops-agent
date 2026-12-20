import { useState } from 'react';
import { AlertTriangle, Check, ShieldAlert, X } from 'lucide-react';
import type { HitlDecisionRequest, HitlRequest } from '../types';
import { getPlainActionName, getPlainSeverityLabel } from '../utils/plainLabels';

interface HitlModalProps {
  hitlRequest: HitlRequest | null;
  isOpen: boolean;
  onClose: () => void;
  onDecide: (decision: HitlDecisionRequest) => Promise<void>;
}

export function HitlModal({
  hitlRequest,
  isOpen,
  onClose,
  onDecide,
}: HitlModalProps) {
  const [reviewerNote, setReviewerNote] = useState(
    'Verified split wire and watchlist evidence; proceeding per review policy.',
  );
  const [reviewerRole, setReviewerRole] = useState('Operations Reviewer');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !hitlRequest) {
    return null;
  }

  const handleDecision = async (approved: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
        await onDecide({
        approved,
        reviewer_note: reviewerNote.trim(),
        reviewer_role: reviewerRole.trim() || 'Operations Reviewer',
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to submit HITL decision.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-neutral-950/35 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hitl-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-neutral-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-700" />
            <div>
              <h2
                id="hitl-modal-title"
                className="text-base font-semibold tracking-tight text-neutral-950"
              >
                Human Approval Required
              </h2>
              <p className="text-xs font-mono text-neutral-500 mt-0.5">
                Request {hitlRequest.request_id} ·{' '}
                {getPlainSeverityLabel(hitlRequest.risk_level)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 hover:bg-neutral-200/60 cursor-pointer"
            aria-label="Close HITL confirmation modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 space-y-1">
              <p className="font-semibold">
                Action Waiting for Approval:{' '}
                {getPlainActionName(hitlRequest.action_name)}
              </p>
              <p className="leading-relaxed text-amber-900">
                {hitlRequest.hint}
              </p>
            </div>
          </div>

          {error ? (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-900">
                Action Details (Private Data Masked)
              </span>
              <span className="text-[11px] font-mono text-neutral-400">
                Human Sign-Off Gate
              </span>
            </div>
            <pre className="p-3.5 rounded-lg border border-neutral-200 bg-stone-50 font-mono text-xs text-neutral-900 overflow-x-auto max-h-56 leading-relaxed">
              {JSON.stringify(hitlRequest.payload, null, 2)}
            </pre>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="hitl-reviewer-role"
                className="block text-xs font-medium text-neutral-900"
              >
                Reviewer Role
              </label>
              <input
                id="hitl-reviewer-role"
                type="text"
                value={reviewerRole}
                onChange={(e) => setReviewerRole(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-950 focus:outline-none focus:border-neutral-950"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-neutral-900">
                Created At
              </span>
              <div className="px-3 py-2 rounded-lg border border-neutral-200 bg-stone-50 text-xs font-mono text-neutral-700 truncate">
                {hitlRequest.created_at}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="hitl-reviewer-note"
              className="block text-xs font-medium text-neutral-900"
            >
              Reviewer Audit Note
            </label>
            <textarea
              id="hitl-reviewer-note"
              rows={3}
              value={reviewerNote}
              onChange={(e) => setReviewerNote(e.target.value)}
              placeholder="Document justification for approval or rejection..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-950"
            />
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-neutral-200 bg-stone-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDecision(false)}
            className="px-4 py-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-900 hover:bg-red-50 hover:border-red-300 hover:text-red-800 disabled:opacity-50 cursor-pointer"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleDecision(true)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-neutral-950 text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{submitting ? 'Running...' : 'Approve Action'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
