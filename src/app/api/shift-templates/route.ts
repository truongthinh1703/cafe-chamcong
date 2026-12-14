import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, shiftTemplates } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { logAudit } from '@/lib/audit';

const createSchema = z.object({
  name: z.string().min(1, 'Nhập tên ca làm việc.'),
  code: z.string().min(1).max(20).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Giờ bắt đầu dạng HH:mm'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Giờ kết thúc dạng HH:mm'),
  isOvernight: z.boolean().default(false),
  requiredStaff: z.number().int().min(1).max(50).default(2),
  color: z.string().default('#b07847'),
});

export async function GET() {
  try {
    await requireAuth();
    const db = await getDb();
    const templates = await db
      .select()
      .from(shiftTemplates)
      .where(eq(shiftTemplates.isActive, true))
      .orderBy(asc(shiftTemplates.startTime));
    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth(['ADMIN', 'MANAGER']);
    const body = createSchema.parse(await req.json());
    const db = await getDb();
    const id = crypto.randomUUID();
    const code =
      body.code?.trim().toUpperCase() ||
      `CA_${Date.now().toString(36).toUpperCase().slice(-5)}`;

    const [sh, sm] = body.startTime.split(':').map(Number);
    const [eh, em] = body.endTime.split(':').map(Number);
    const isOvernight = body.isOvernight || eh * 60 + em <= sh * 60 + sm;

    await db.insert(shiftTemplates).values({
      id,
      name: body.name.trim(),
      code,
      startTime: body.startTime,
      endTime: body.endTime,
      isOvernight,
      requiredStaff: body.requiredStaff,
      color: body.color,
      isActive: true,
    });

    await logAudit(db, {
      actor,
      action: 'CREATE_SHIFT_TEMPLATE',
      entityType: 'shift_templates',
      entityId: id,
      summary: `Tạo mẫu ca ${body.name} (${body.startTime}-${body.endTime})`,
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
