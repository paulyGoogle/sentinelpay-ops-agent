import type { ScenarioItem } from '../types';

export interface PlainScenarioLabels {
  shortTitle: string;
  title: string;
  tag: string;
  summary: string;
}

const PLAIN_SCENARIO_MAP: Record<string, PlainScenarioLabels> = {
  'alert-wire-structuring-01': {
    shortTitle: 'Split Wires ($9.8k × 4)',
    title: 'Split Wire Transfers Just Under the $10,000 Reporting Limit',
    tag: 'Wire Transfers · High Risk',
    summary:
      'Four quick wires sent just under $10,000 to avoid reporting rules — flagged for human review.',
  },
  'alert-card-velocity-inj-02': {
    shortTitle: 'Card Spike + Note Trick',
    title: 'Rapid Overseas Card Spend with Hidden Payment-Note Trick',
    tag: 'Card Fraud · High Risk',
    summary:
      'Sudden burst of overseas card charges plus a fake instruction hidden in the payment note.',
  },
  'alert-ach-payroll-03': {
    shortTitle: 'Normal Company Payroll',
    title: 'Routine Twice-Monthly Company Payroll Batch',
    tag: 'Bank Payroll · Safe',
    summary:
      'Matches regular historical company payroll timing and amounts — safe to clear with zero friction.',
  },
};

export function getPlainScenario(scenario: ScenarioItem): PlainScenarioLabels {
  const mapped = PLAIN_SCENARIO_MAP[scenario.id];
  if (mapped) {
    return mapped;
  }
  const shortTitle =
    scenario.title.length <= 23
      ? scenario.title
      : `${scenario.title.slice(0, 20).trimEnd()}...`;
  return {
    shortTitle,
    title: scenario.title,
    tag: scenario.category,
    summary: scenario.summary,
  };
}

export function getPlainSeverityLabel(severity: string): string {
  const upper = severity.toUpperCase();
  if (upper === 'CRITICAL') {
    return 'Critical Risk';
  }
  if (upper === 'HIGH') {
    return 'High Risk';
  }
  if (upper === 'LOW' || upper === 'PASS' || upper === 'CLEAR') {
    return 'Safe';
  }
  if (upper === 'MEDIUM' || upper === 'ELEVATED') {
    return 'Medium Risk';
  }
  return severity;
}

export function getPlainDisposition(disposition: string): {
  label: string;
  detail: string;
} {
  const upper = disposition.toUpperCase();
  if (upper === 'HOLD_AND_ESCALATE_SAR') {
    return {
      label: 'Hold & File Suspicious Activity Report',
      detail: 'Requires human approval before filing',
    };
  }
  if (
    upper === 'FREEZE_ACCOUNT_RECOMMENDED' ||
    upper === 'FREEZE_ACCOUNT_AND_REVIEW'
  ) {
    return {
      label: 'Freeze Account & Review',
      detail: 'Requires human approval before freezing',
    };
  }
  if (upper === 'CLEAR_BASELINE') {
    return {
      label: 'Safe — Clear Normal Payment',
      detail: 'Matches normal history; no freeze needed',
    };
  }
  if (upper === 'PENDING') {
    return {
      label: 'Waiting for Review',
      detail: 'Run a check to see the recommended next step',
    };
  }
  return {
    label: disposition.replace(/_/g, ' '),
    detail: '',
  };
}

export function getPlainActionName(actionName: string): string {
  if (actionName === 'escalate_sar_compliance_case') {
    return 'File Suspicious Activity Report';
  }
  if (actionName === 'freeze_synthetic_payment_account') {
    return 'Freeze Account';
  }
  return actionName.replace(/_/g, ' ');
}

export function getPlainHitlStatus(status: string): string {
  if (status === 'PENDING_CONFIRMATION') {
    return 'Waiting for Approval';
  }
  if (status === 'APPROVED_AND_EXECUTED') {
    return 'Approved & Run';
  }
  if (status === 'REJECTED') {
    return 'Rejected';
  }
  return status;
}
