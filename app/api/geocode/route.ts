import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/queries";

/**
 * Looks up a venue address with OpenStreetMap's Nominatim service, limited to
 * Washington State. Only signed-in organizers can use it, and only when they
 * press "Find on map", which keeps us well inside Nominatim's usage policy.
 */
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (!viewer || (viewer.role !== "organizer" && viewer.role !== "admin")) {
    return NextResponse.json({ error: "Sign in as an organizer to look up addresses." }, { status: 401 });
  }
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 5 || q.length > 200) return NextResponse.json({ error: "Enter the full street address." }, { status: 400 });

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q,
    format: "jsonv2",
    limit: "1",
    countrycodes: "us",
    // Washington State, roughly
    viewbox: "-124.85,49.0,-116.9,45.5",
    bounded: "1",
  }).toString();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "MilanEvents/1.0 (South Asian events in Seattle; event address lookup)", "Accept-Language": "en" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(String(res.status));
    const results = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    if (!results[0]) return NextResponse.json({ error: "Couldn't find that address. Tap the map to place the pin instead." }, { status: 404 });
    return NextResponse.json({ lat: Number(results[0].lat), lng: Number(results[0].lon), label: results[0].display_name });
  } catch {
    return NextResponse.json({ error: "Address lookup isn't available right now. Tap the map to place the pin instead." }, { status: 502 });
  }
}
