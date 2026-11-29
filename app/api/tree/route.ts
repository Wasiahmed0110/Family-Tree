import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Small health/config endpoint. Family data is read and written directly from the browser to Supabase (protected by row level security). */
export async function GET() {
  return NextResponse.json({
    storage: 'supabase',
    configured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  });
}
