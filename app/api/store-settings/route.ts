import { NextResponse } from "next/server";
import { getDeliverySettings } from "@/lib/store-settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const deliverySettings = await getDeliverySettings();
    return NextResponse.json(
      { success: true, deliverySettings },
      { status: 200 }
    );
  } catch (err) {
    console.error("❌ Store Settings GET Error:", err);
    return NextResponse.json(
      { success: false, message: "Failed to fetch store settings." },
      { status: 500 }
    );
  }
}
