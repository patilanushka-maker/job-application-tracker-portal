export const APPLICATION_STATUSES = [
  "SAVED",
  "APPLIED",
  "OA",
  "SCREEN",
  "TECH",
  "HM",
  "OFFER",
  "REJECT",
  "WITHDRAWN",
  "ACCEPTED",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const WORK_MODES = ["ONSITE", "HYBRID", "REMOTE"] as const;

export type WorkMode = (typeof WORK_MODES)[number];

export interface User {
  id: string;
  email: string;
  fullName: string;
  createdAt: string;
}

export interface JobApplication {
  id: string;
  userId: string;
  companyName: string;
  jobTitle: string;
  location: string | null;
  workMode: WorkMode | null;
  jobUrl: string | null;
  salaryRange: string | null;
  status: ApplicationStatus;
  appliedDate: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface CreateApplicationPayload {
  companyName: string;
  jobTitle: string;
  location?: string;
  workMode?: WorkMode;
  jobUrl?: string;
  salaryRange?: string;
  status?: ApplicationStatus;
  appliedDate?: string;
  notes?: string;
}

export type UpdateApplicationPayload = Partial<CreateApplicationPayload>;
