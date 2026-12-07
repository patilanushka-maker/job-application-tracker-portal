import { NextRequest } from "next/server";
import { forwardAuthenticatedRequest } from "@/lib/server-proxy";

export async function GET(request: NextRequest) {
  return forwardAuthenticatedRequest(request, "/api/auth/me");
}
