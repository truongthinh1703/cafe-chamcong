import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { handleApiError } from '@/lib/auth';
import { getShopSettings } from '@/lib/settings';

const schema = z.object({
  pin: z.string().min(1, 'Vui lòng nhập mã PIN.'),
});

export async function POST(req: Request) {
  try {
    const body = schema.parse(await req.json());
    const db = await getDb();
    const settings = await getShopSettings(db);

    const a = Buffer.from(body.pin.trim());
    const b = Buffer.from(settings.kioskPin.trim());
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!matched) {
      return NextResponse.json({ error: 'Mã PIN Kiosk không đúng.' }, { status: 401 });
    }

    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' || req.url.startsWith('https://');
    const res = NextResponse.json({ ok: true });
    res.cookies.set('cafe_kiosk_unlocked', '1', {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
