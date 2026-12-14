import fs from 'fs';
import { NextResponse } from 'next/server';
import { handleApiError, requireAuth } from '@/lib/auth';
import { resolveLocalUploadPath } from '@/lib/storage';

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    await requireAuth();
    const { path: segments } = await context.params;
    const filePath = resolveLocalUploadPath(segments);
    if (!filePath || !fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Không tìm thấy ảnh.' }, { status: 404 });
    }

    const buf = fs.readFileSync(filePath);
    const ext = filePath.split('.').pop()?.toLowerCase();
    const contentType =
      ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=86400',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
