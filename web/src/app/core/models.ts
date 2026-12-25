export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected',
};

export interface User { name: string; email: string; demo: boolean }
export interface Session { token: string; user: User }

export interface Cv {
  id: string; label: string; fileName: string; sizeBytes: number; createdAt: string;
  sentCount: number; interviewCount: number;
}

export interface ApplicationSummary {
  id: string; company: string; position: string; source: string | null; location: string | null;
  status: Status; appliedAt: string | null; followedUpAt: string | null; createdAt: string;
  resumeId: string | null; resumeLabel: string | null; needsFollowUp?: boolean;
}

export interface ApplicationDetail extends ApplicationSummary {
  jdText: string; jobUrl: string | null; notes: string; resumeFileName: string | null;
  history: { from: Status | null; to: Status; at: string }[];
}

export type Counts = Record<Status, number> & { total: number; followUp: number };

export interface ApplicationForm {
  company: string; position: string; jdText: string; jobUrl: string; source: string; location: string;
  notes: string; resumeId: string; status: Status; appliedAt: string;
}

/** The person's own calendar date as YYYY-MM-DD (not UTC). */
export function today(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
