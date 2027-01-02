import { NextRequest, NextResponse } from 'next/server';
import { getStats, incrementVisitor } from '@/lib/stats-storage';

export const dynamic = "force-dynamic";

// Scraped-link counts are only incremented server-side by /api/scrape and /api/markdown,
// so clients cannot inflate them. POST only records a visit.
export async function GET() {
  try {
    const stats = await getStats();
    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error reading stats:', error);
    return NextResponse.json(
      { visitorCount: 0, totalScrapedLinks: 0, lastUpdated: new Date().toISOString() },
      { status: 200 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    let stats;

    if (action === 'incrementVisitor') {
      stats = await incrementVisitor();
    } else {
      stats = await getStats();
    }

    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error updating stats:', error);
    return NextResponse.json(
      { visitorCount: 0, totalScrapedLinks: 0, lastUpdated: new Date().toISOString() },
      { status: 200 }
    );
  }
}
