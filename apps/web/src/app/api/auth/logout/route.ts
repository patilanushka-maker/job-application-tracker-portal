import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookie,
  isSameOriginRequest,
} from "@/lib/server-proxy";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { message: "Invalid request origin" },
      { status: 403 },
    );
  }

  const response = NextResponse.json({ loggedOut: true }, { status: 200 });
  clearSessionCookie(response);
  return response;
}
