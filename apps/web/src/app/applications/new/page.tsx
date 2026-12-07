"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApplicationForm } from "@/components/ApplicationForm";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ApiClientError, createApplication } from "@/lib/api";
import {
  ApplicationFormValues,
  buildCreateApplicationPayload,
} from "@/lib/application-validation";

export default function NewApplicationPage() {
  const router = useRouter();
  const [apiErrors, setApiErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleCreate(values: ApplicationFormValues) {
    if (isSubmitting) {
      return;
    }

    setApiErrors([]);
    setIsSubmitting(true);

    try {
      const payload = buildCreateApplicationPayload(values);
      await createApplication(payload);
      router.push("/dashboard?created=1");
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.status === 401) {
          router.replace("/login");
          return;
        }
        setApiErrors(error.messages);
      } else {
        setApiErrors(["Unable to save job application. Please try again."]);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ProtectedRoute>
      <div className="mx-auto max-w-2xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Add Job Application
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Save a new role to track its status and interview progress.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <ApplicationForm
            submitLabel="Save Application"
            submittingLabel="Saving..."
            cancelHref="/dashboard"
            apiErrors={apiErrors}
            isSubmitting={isSubmitting}
            onSubmit={handleCreate}
          />
        </div>
      </div>
    </ProtectedRoute>
  );
}
