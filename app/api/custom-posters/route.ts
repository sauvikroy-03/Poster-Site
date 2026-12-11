import { NextResponse } from "next/server";
import { getCustomPosterTiers } from "@/lib/custom-poster-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sizes = await getCustomPosterTiers();
    return NextResponse.json({ success: true, sizes }, { status: 200 });
  } catch (err) {
    console.error("❌ Custom Posters GET Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to fetch custom poster sizes." },
      { status: 500 }
    );
  }
}
