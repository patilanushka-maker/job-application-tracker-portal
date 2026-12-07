"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import {
  ApplicationFormErrors,
  ApplicationFormValues,
  EMPTY_APPLICATION_FORM,
  validateApplicationForm,
} from "@/lib/application-validation";
import { STATUS_LABELS, WORK_MODE_LABELS } from "@/lib/status";
import { APPLICATION_STATUSES, WORK_MODES } from "@/types/api";

interface ApplicationFormProps {
  initialValues?: ApplicationFormValues;
  submitLabel: string;
  submittingLabel: string;
  cancelHref: string;
  apiErrors: string[];
  isSubmitting: boolean;
  onSubmit: (values: ApplicationFormValues) => Promise<void> | void;
}

export function ApplicationForm({
  initialValues = EMPTY_APPLICATION_FORM,
  submitLabel,
  submittingLabel,
  cancelHref,
  apiErrors,
  isSubmitting,
  onSubmit,
}: ApplicationFormProps) {
  const [values, setValues] = useState<ApplicationFormValues>(initialValues);
  const [fieldErrors, setFieldErrors] = useState<ApplicationFormErrors>({});

  function updateField<K extends keyof ApplicationFormValues>(
    field: K,
    value: ApplicationFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const errors = validateApplicationForm(values);
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    await onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {apiErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <ul className="list-disc space-y-1 pl-4">
            {apiErrors.map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="companyName"
            className="block text-sm font-medium text-slate-700"
          >
            Company name <span className="text-rose-600">*</span>
          </label>
          <input
            id="companyName"
            name="companyName"
            type="text"
            required
            disabled={isSubmitting}
            value={values.companyName}
            onChange={(e) => updateField("companyName", e.target.value)}
            placeholder="e.g., Google"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          />
          {fieldErrors.companyName && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.companyName}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="jobTitle"
            className="block text-sm font-medium text-slate-700"
          >
            Job title <span className="text-rose-600">*</span>
          </label>
          <input
            id="jobTitle"
            name="jobTitle"
            type="text"
            required
            disabled={isSubmitting}
            value={values.jobTitle}
            onChange={(e) => updateField("jobTitle", e.target.value)}
            placeholder="e.g., Software Engineer Intern"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          />
          {fieldErrors.jobTitle && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.jobTitle}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="status"
            className="block text-sm font-medium text-slate-700"
          >
            Application status
          </label>
          <select
            id="status"
            name="status"
            disabled={isSubmitting}
            value={values.status}
            onChange={(e) => updateField("status", e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          >
            {APPLICATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]} ({status})
              </option>
            ))}
          </select>
          {fieldErrors.status && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.status}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="workMode"
            className="block text-sm font-medium text-slate-700"
          >
            Work mode
          </label>
          <select
            id="workMode"
            name="workMode"
            disabled={isSubmitting}
            value={values.workMode}
            onChange={(e) => updateField("workMode", e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          >
            <option value="">Select work mode (optional)</option>
            {WORK_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {WORK_MODE_LABELS[mode]}
              </option>
            ))}
          </select>
          {fieldErrors.workMode && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.workMode}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="location"
            className="block text-sm font-medium text-slate-700"
          >
            Location
          </label>
          <input
            id="location"
            name="location"
            type="text"
            disabled={isSubmitting}
            value={values.location}
            onChange={(e) => updateField("location", e.target.value)}
            placeholder="e.g., Bengaluru, India"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          />
          {fieldErrors.location && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.location}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="appliedDate"
            className="block text-sm font-medium text-slate-700"
          >
            Applied date
          </label>
          <input
            id="appliedDate"
            name="appliedDate"
            type="date"
            disabled={isSubmitting}
            value={values.appliedDate}
            onChange={(e) => updateField("appliedDate", e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          />
          {fieldErrors.appliedDate && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.appliedDate}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="jobUrl"
            className="block text-sm font-medium text-slate-700"
          >
            Job URL
          </label>
          <input
            id="jobUrl"
            name="jobUrl"
            type="url"
            disabled={isSubmitting}
            value={values.jobUrl}
            onChange={(e) => updateField("jobUrl", e.target.value)}
            placeholder="https://company.com/careers/job-123"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          />
          {fieldErrors.jobUrl && (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.jobUrl}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="salaryRange"
            className="block text-sm font-medium text-slate-700"
          >
            Salary range
          </label>
          <input
            id="salaryRange"
            name="salaryRange"
            type="text"
            disabled={isSubmitting}
            value={values.salaryRange}
            onChange={(e) => updateField("salaryRange", e.target.value)}
            placeholder="e.g., 18-24 LPA"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
          />
          {fieldErrors.salaryRange && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.salaryRange}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="notes"
          className="block text-sm font-medium text-slate-700"
        >
          Notes
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          disabled={isSubmitting}
          value={values.notes}
          onChange={(e) => updateField("notes", e.target.value)}
          placeholder="Referral details, recruiter contact, interview prep notes..."
          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-slate-100"
        />
        {fieldErrors.notes && (
          <p className="mt-1 text-xs text-rose-600">{fieldErrors.notes}</p>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <Link
          href={cancelHref}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-blue-400"
        >
          {isSubmitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
