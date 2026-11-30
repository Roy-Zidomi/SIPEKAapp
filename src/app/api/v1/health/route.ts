import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      data: {
        status: "ok",
        service: "sipeka-campus",
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
