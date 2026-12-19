import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/api-guard";

/** Family portal linking is removed from the admin desk. */
export async function POST() {
  const auth = await requirePermission("patients.write");
  if ("error" in auth) return auth.error;
  return NextResponse.json(
    { error: "Family portal linking is no longer available" },
    { status: 410 },
  );
}
