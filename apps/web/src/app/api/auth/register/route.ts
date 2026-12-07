import { NextRequest } from "next/server";
import { forwardAuthMutation } from "@/lib/server-proxy";

export async function POST(request: NextRequest) {
  return forwardAuthMutation(request, "/api/auth/register");
}
