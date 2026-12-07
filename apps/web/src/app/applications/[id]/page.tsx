"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StatusBadge } from "@/components/StatusBadge";
import { ApiClientError, deleteApplication, getApplication } from "@/lib/api";
import { formatDisplayDate } from "@/lib/application-validation";
import { WORK_MODE_LABELS } from "@/lib/status";
import type { JobApplication } from "@/types/api";

function ApplicationDetailsContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const applicationId = params?.id ?? "";

  const [application, setApplication] = useState<JobApplication | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showUpdatedBanner, setShowUpdatedBanner] = useState(
    searchParams.get("updated") === "1",
  );

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadApplication = useCallback(async () => {
    if (!applicationId) {
      setNotFound(true);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setNotFound(false);
    setErrorMessage(null);

    try {
      const { application: data } = await getApplication(applicationId);
      setApplication(data);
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
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to load this application. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [applicationId, router]);

  useEffect(() => {
    loadApplication();
  }, [loadApplication]);

  async function handleConfirmDelete() {
    if (isDeleting || !application) {
      return;
    }

    setIsDeleting(true);
    setDeleteError(null);

    try {
      await deleteApplication(application.id);
      router.push("/dashboard?deleted=1");
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.status === 401) {
          router.replace("/login");
          return;
        }
        setDeleteError(error.message);
      } else {
        setDeleteError("Unable to delete this application. Please try again.");
      }
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
        >
          &larr; Back to Dashboard
        </Link>
      </div>

      {showUpdatedBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>Job application updated successfully.</span>
          <button
            type="button"
            onClick={() => setShowUpdatedBanner(false)}
            className="ml-4 text-xs font-medium text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <p className="text-sm text-slate-500">
            Loading application details...
          </p>
        </div>
      ) : notFound ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">
            Application not found
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            This job application does not exist or you do not have access to it.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Return to Dashboard
          </Link>
        </div>
      ) : errorMessage || !application ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700"
        >
          <p className="font-medium">
            {errorMessage || "Unable to load application details."}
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
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-bold text-slate-900">
                    {application.companyName}
                  </h1>
                  <StatusBadge status={application.status} />
                </div>
                <p className="mt-1 text-base text-slate-700">
                  {application.jobTitle}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/applications/${application.id}/edit`}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Edit
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setIsDeleteModalOpen(true);
                  }}
                  className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
                >
                  Delete
                </button>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Location
                </dt>
                <dd className="mt-1 text-slate-900">
                  {application.location || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Work Mode
                </dt>
                <dd className="mt-1 text-slate-900">
                  {application.workMode
                    ? WORK_MODE_LABELS[application.workMode]
                    : "—"}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Salary Range
                </dt>
                <dd className="mt-1 text-slate-900">
                  {application.salaryRange || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Applied Date
                </dt>
                <dd className="mt-1 text-slate-900">
                  {formatDisplayDate(application.appliedDate)}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Job URL
                </dt>
                <dd className="mt-1 break-all text-slate-900">
                  {application.jobUrl ? (
                    <a
                      href={application.jobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      {application.jobUrl}
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Notes
                </dt>
                <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-100 bg-slate-50 p-3 text-slate-800">
                  {application.notes || "No notes added."}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Created
                </dt>
                <dd className="mt-1 text-slate-600">
                  {formatDisplayDate(application.createdAt)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Last Updated
                </dt>
                <dd className="mt-1 text-slate-600">
                  {formatDisplayDate(application.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>

          <ConfirmDeleteModal
            isOpen={isDeleteModalOpen}
            companyName={application.companyName}
            jobTitle={application.jobTitle}
            isDeleting={isDeleting}
            errorMessage={deleteError}
            onCancel={() => {
              if (!isDeleting) {
                setIsDeleteModalOpen(false);
                setDeleteError(null);
              }
            }}
            onConfirm={handleConfirmDelete}
          />
        </>
      )}
    </div>
  );
}

export default function ApplicationDetailsPage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="flex min-h-[50vh] items-center justify-center">
            <p className="text-sm text-slate-500">
              Loading application details...
            </p>
          </div>
        }
      >
        <ApplicationDetailsContent />
      </Suspense>
    </ProtectedRoute>
  );
}
