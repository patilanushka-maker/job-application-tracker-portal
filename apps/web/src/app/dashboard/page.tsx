"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StatusBadge } from "@/components/StatusBadge";
import { ApiClientError, listApplications } from "@/lib/api";
import { formatDisplayDate } from "@/lib/application-validation";
import { WORK_MODE_LABELS } from "@/lib/status";
import type { JobApplication } from "@/types/api";

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showCreatedBanner, setShowCreatedBanner] = useState(
    searchParams.get("created") === "1",
  );
  const [showDeletedBanner, setShowDeletedBanner] = useState(
    searchParams.get("deleted") === "1",
  );

  const loadApplications = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const { applications: items } = await listApplications();
      setApplications(items);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.status === 401) {
          router.replace("/login");
          return;
        }
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to load your applications. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            My Job Applications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track every application you have saved or submitted.
          </p>
        </div>

        <Link
          href="/applications/new"
          className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          + Add Application
        </Link>
      </div>

      {showCreatedBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>Job application saved successfully.</span>
          <button
            type="button"
            onClick={() => setShowCreatedBanner(false)}
            className="ml-4 text-xs font-medium text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {showDeletedBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-800"
        >
          <span>Job application deleted.</span>
          <button
            type="button"
            onClick={() => setShowDeletedBanner(false)}
            className="ml-4 text-xs font-medium text-slate-600 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <p className="text-sm text-slate-500">
            Loading your applications...
          </p>
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700"
        >
          <p className="font-medium">{errorMessage}</p>
          <button
            type="button"
            onClick={loadApplications}
            className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            Try again
          </button>
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            No job applications yet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Add your first job application to start tracking your progress.
          </p>
          <Link
            href="/applications/new"
            className="mt-4 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Add Your First Application
          </Link>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Job Title</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Work Mode</th>
                  <th className="px-4 py-3">Applied Date</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <Link
                        href={`/applications/${app.id}`}
                        className="hover:text-blue-600 hover:underline"
                      >
                        {app.companyName}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <Link
                        href={`/applications/${app.id}`}
                        className="hover:text-blue-600 hover:underline"
                      >
                        {app.jobTitle}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {app.location || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {app.workMode ? WORK_MODE_LABELS[app.workMode] : "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatDisplayDate(app.appliedDate)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/applications/${app.id}`}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {applications.map((app) => (
              <Link
                key={app.id}
                href={`/applications/${app.id}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-slate-900">
                      {app.companyName}
                    </h2>
                    <p className="text-sm text-slate-700">{app.jobTitle}</p>
                  </div>
                  <StatusBadge status={app.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div>
                    <dt className="text-slate-400">Location</dt>
                    <dd className="mt-0.5 font-medium text-slate-700">
                      {app.location || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Work Mode</dt>
                    <dd className="mt-0.5 font-medium text-slate-700">
                      {app.workMode ? WORK_MODE_LABELS[app.workMode] : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Applied Date</dt>
                    <dd className="mt-0.5 font-medium text-slate-700">
                      {formatDisplayDate(app.appliedDate)}
                    </dd>
                  </div>
                </dl>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="flex min-h-[50vh] items-center justify-center">
            <p className="text-sm text-slate-500">
              Loading your applications...
            </p>
          </div>
        }
      >
        <DashboardContent />
      </Suspense>
    </ProtectedRoute>
  );
}
