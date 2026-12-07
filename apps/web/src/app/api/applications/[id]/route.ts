import { NextRequest } from "next/server";
import { forwardAuthenticatedRequest } from "@/lib/server-proxy";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return forwardAuthenticatedRequest(
    request,
    `/api/applications/${encodeURIComponent(id)}`,
  );
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return forwardAuthenticatedRequest(
    request,
    `/api/applications/${encodeURIComponent(id)}`,
  );
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return forwardAuthenticatedRequest(
    request,
    `/api/applications/${encodeURIComponent(id)}`,
  );
}
