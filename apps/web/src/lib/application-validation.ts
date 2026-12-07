import {
  APPLICATION_STATUSES,
  WORK_MODES,
  type ApplicationStatus,
  type CreateApplicationPayload,
  type JobApplication,
  type UpdateApplicationPayload,
  type WorkMode,
} from "../types/api";

export interface ApplicationFormValues {
  companyName: string;
  jobTitle: string;
  location: string;
  workMode: string;
  jobUrl: string;
  salaryRange: string;
  status: string;
  appliedDate: string;
  notes: string;
}

export interface ApplicationFormErrors {
  companyName?: string;
  jobTitle?: string;
  location?: string;
  workMode?: string;
  jobUrl?: string;
  salaryRange?: string;
  status?: string;
  appliedDate?: string;
  notes?: string;
}

export const EMPTY_APPLICATION_FORM: ApplicationFormValues = {
  companyName: "",
  jobTitle: "",
  location: "",
  workMode: "",
  jobUrl: "",
  salaryRange: "",
  status: "SAVED",
  appliedDate: "",
  notes: "",
};

const VALID_STATUS_SET = new Set<string>(APPLICATION_STATUSES);
const VALID_WORK_MODE_SET = new Set<string>(WORK_MODES);
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}(T.*)?$/;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const datePart = value.slice(0, 10);
  const [yearStr, monthStr, dayStr] = datePart.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function validateApplicationForm(
  values: ApplicationFormValues,
): ApplicationFormErrors {
  const errors: ApplicationFormErrors = {};

  const companyName = values.companyName.trim();
  if (!companyName) {
    errors.companyName = "Company name is required.";
  } else if (companyName.length > 150) {
    errors.companyName = "Company name must not exceed 150 characters.";
  }

  const jobTitle = values.jobTitle.trim();
  if (!jobTitle) {
    errors.jobTitle = "Job title is required.";
  } else if (jobTitle.length > 150) {
    errors.jobTitle = "Job title must not exceed 150 characters.";
  }

  const location = values.location.trim();
  if (location.length > 150) {
    errors.location = "Location must not exceed 150 characters.";
  }

  if (values.workMode && !VALID_WORK_MODE_SET.has(values.workMode)) {
    errors.workMode = "Select a valid work mode (ONSITE, HYBRID, or REMOTE).";
  }

  const jobUrl = values.jobUrl.trim();
  if (jobUrl) {
    if (jobUrl.length > 500) {
      errors.jobUrl = "Job URL must not exceed 500 characters.";
    } else if (!isValidHttpUrl(jobUrl)) {
      errors.jobUrl = "Job URL must be a valid http:// or https:// URL.";
    }
  }

  const salaryRange = values.salaryRange.trim();
  if (salaryRange.length > 100) {
    errors.salaryRange = "Salary range must not exceed 100 characters.";
  }

  if (values.status && !VALID_STATUS_SET.has(values.status)) {
    errors.status = "Select a valid application status.";
  }

  const appliedDate = values.appliedDate.trim();
  if (appliedDate && !isValidIsoDate(appliedDate)) {
    errors.appliedDate = "Enter a valid date (YYYY-MM-DD).";
  }

  if (values.notes.length > 5000) {
    errors.notes = "Notes must not exceed 5000 characters.";
  }

  return errors;
}

export function buildCreateApplicationPayload(
  values: ApplicationFormValues,
): CreateApplicationPayload {
  const payload: CreateApplicationPayload = {
    companyName: values.companyName.trim(),
    jobTitle: values.jobTitle.trim(),
  };

  const location = values.location.trim();
  if (location) {
    payload.location = location;
  }

  if (values.workMode && VALID_WORK_MODE_SET.has(values.workMode)) {
    payload.workMode = values.workMode as WorkMode;
  }

  const jobUrl = values.jobUrl.trim();
  if (jobUrl) {
    payload.jobUrl = jobUrl;
  }

  const salaryRange = values.salaryRange.trim();
  if (salaryRange) {
    payload.salaryRange = salaryRange;
  }

  if (values.status && VALID_STATUS_SET.has(values.status)) {
    payload.status = values.status as ApplicationStatus;
  }

  const appliedDate = values.appliedDate.trim();
  if (appliedDate) {
    payload.appliedDate = appliedDate;
  }

  const notes = values.notes.trim();
  if (notes) {
    payload.notes = notes;
  }

  return payload;
}

export function formatDisplayDate(isoDate: string | null): string {
  if (!isoDate) {
    return "—";
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function toApplicationFormValues(
  application: JobApplication,
): ApplicationFormValues {
  return {
    companyName: application.companyName,
    jobTitle: application.jobTitle,
    location: application.location ?? "",
    workMode: application.workMode ?? "",
    jobUrl: application.jobUrl ?? "",
    salaryRange: application.salaryRange ?? "",
    status: application.status,
    appliedDate: application.appliedDate
      ? application.appliedDate.slice(0, 10)
      : "",
    notes: application.notes ?? "",
  };
}

export function buildUpdateApplicationPayload(
  values: ApplicationFormValues,
  initialValues: ApplicationFormValues,
): UpdateApplicationPayload {
  const payload: UpdateApplicationPayload = {};

  const companyName = values.companyName.trim();
  if (companyName && companyName !== initialValues.companyName.trim()) {
    payload.companyName = companyName;
  }

  const jobTitle = values.jobTitle.trim();
  if (jobTitle && jobTitle !== initialValues.jobTitle.trim()) {
    payload.jobTitle = jobTitle;
  }

  const location = values.location.trim();
  if (location && location !== initialValues.location.trim()) {
    payload.location = location;
  }

  if (
    values.workMode &&
    values.workMode !== initialValues.workMode &&
    VALID_WORK_MODE_SET.has(values.workMode)
  ) {
    payload.workMode = values.workMode as WorkMode;
  }

  const jobUrl = values.jobUrl.trim();
  if (jobUrl && jobUrl !== initialValues.jobUrl.trim()) {
    payload.jobUrl = jobUrl;
  }

  const salaryRange = values.salaryRange.trim();
  if (salaryRange && salaryRange !== initialValues.salaryRange.trim()) {
    payload.salaryRange = salaryRange;
  }

  if (
    values.status &&
    values.status !== initialValues.status &&
    VALID_STATUS_SET.has(values.status)
  ) {
    payload.status = values.status as ApplicationStatus;
  }

  const appliedDate = values.appliedDate.trim();
  if (appliedDate && appliedDate !== initialValues.appliedDate.trim()) {
    payload.appliedDate = appliedDate;
  }

  const notes = values.notes.trim();
  if (notes && notes !== initialValues.notes.trim()) {
    payload.notes = notes;
  }

  return payload;
}
