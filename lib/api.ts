import "server-only";
import { NextResponse } from "next/server";
import { PaymentsNotConfigured } from "@/lib/stripe";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Runs a route handler and turns thrown errors into friendly JSON responses. */
export async function handle(fn: () => Promise<Response | object>) {
  try {
    const result = await fn();
    return result instanceof Response ? result : NextResponse.json(result);
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof PaymentsNotConfigured) {
      return NextResponse.json({ error: "Payments aren't set up on this site yet." }, { status: 503 });
    }
    console.error(e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
