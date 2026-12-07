import type { ApplicationStatus, WorkMode } from "@/types/api";

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  SAVED: "Saved",
  APPLIED: "Applied",
  OA: "Online Assessment",
  SCREEN: "Screening",
  TECH: "Technical",
  HM: "Hiring Manager",
  OFFER: "Offer",
  REJECT: "Rejected",
  WITHDRAWN: "Withdrawn",
  ACCEPTED: "Accepted",
};

export const STATUS_BADGE_CLASSES: Record<ApplicationStatus, string> = {
  SAVED: "bg-slate-100 text-slate-700 border-slate-200",
  APPLIED: "bg-blue-100 text-blue-700 border-blue-200",
  OA: "bg-indigo-100 text-indigo-700 border-indigo-200",
  SCREEN: "bg-cyan-100 text-cyan-700 border-cyan-200",
  TECH: "bg-violet-100 text-violet-700 border-violet-200",
  HM: "bg-amber-100 text-amber-800 border-amber-200",
  OFFER: "bg-emerald-100 text-emerald-700 border-emerald-200",
  REJECT: "bg-rose-100 text-rose-700 border-rose-200",
  WITHDRAWN: "bg-gray-100 text-gray-600 border-gray-200",
  ACCEPTED: "bg-green-100 text-green-800 border-green-300",
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  ONSITE: "On-site",
  HYBRID: "Hybrid",
  REMOTE: "Remote",
};
