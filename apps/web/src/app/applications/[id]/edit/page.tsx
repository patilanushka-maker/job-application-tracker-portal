"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ApplicationForm } from "@/components/ApplicationForm";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ApiClientError, getApplication, updateApplication } from "@/lib/api";
import {
  ApplicationFormValues,
  buildUpdateApplicationPayload,
  toApplicationFormValues,
} from "@/lib/application-validation";

export default function EditApplicationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const applicationId = params?.id ?? "";

  const [initialValues, setInitialValues] =
    useState<ApplicationFormValues | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [apiErrors, setApiErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadApplication = useCallback(async () => {
    if (!applicationId) {
      setNotFound(true);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setNotFound(false);
    setLoadError(null);

    try {
      const { application } = await getApplication(applicationId);
      setInitialValues(toApplicationFormValues(application));
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.status === 401) {
          router.replace("/login");
          return;
        }
        if (error.status === 404 || error.status === 400) {
          setNotFound(true);
          return;
        }
        setLoadError(error.message);
      } else {
        setLoadError("Unable to load application for editing.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [applicationId, router]);

  useEffect(() => {
    loadApplication();
  }, [loadApplication]);

  async function handleUpdate(values: ApplicationFormValues) {
    if (isSubmitting || !initialValues) {
      return;
    }

    setApiErrors([]);
    const payload = buildUpdateApplicationPayload(values, initialValues);
    if (Object.keys(payload).length === 0) {
      setApiErrors([
        "No changes detected. Update at least one field before saving.",
      ]);
      return;
    }

    setIsSubmitting(true);
    try {
      await updateApplication(applicationId, payload);
      router.push(`/applications/${applicationId}?updated=1`);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.status === 401) {
          router.replace("/login");
          return;
        }
        setApiErrors(error.messages);
      } else {
        setApiErrors(["Unable to update job application. Please try again."]);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link
            href={
              applicationId ? `/applications/${applicationId}` : "/dashboard"
            }
            className="text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
          >
            &larr; Back to Details
          </Link>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Edit Job Application
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Update details or progress for this job application.
          </p>
        </div>

        {isLoading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <p className="text-sm text-slate-500">Loading application...</p>
          </div>
        ) : notFound ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">
              Application not found
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              This job application does not exist or you do not have access to
              it.
            </p>
            <Link
              href="/dashboard"
              className="mt-4 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Return to Dashboard
            </Link>
          </div>
        ) : loadError || !initialValues ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700"
          >
            <p className="font-medium">
              {loadError || "Unable to load application."}
            </p>
            <button
              type="button"
              onClick={loadApplication}
              className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <ApplicationForm
              initialValues={initialValues}
              submitLabel="Save Changes"
              submittingLabel="Saving..."
              cancelHref={`/applications/${applicationId}`}
              apiErrors={apiErrors}
              isSubmitting={isSubmitting}
              onSubmit={handleUpdate}
            />
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
