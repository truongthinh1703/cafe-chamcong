import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { allowanceTypes, getDb, userAllowances } from '@/db';
import { handleApiError, requireAuth } from '@/lib/auth';
import { formatVnDate } from '@/lib/time';

const createTypeSchema = z.object({
  mode: z.literal('TYPE'),
  name: z.string().min(1, 'Nhập tên phụ cấp.'),
  calcType: z.enum(['PER_SHIFT', 'FIXED_MONTHLY']),
  defaultAmount: z.number().int().min(0),
});

const assignUserSchema = z.object({
  mode: z.literal('ASSIGN'),
  userId: z.string().min(1),
  allowanceTypeId: z.string().min(1),
  amount: z.number().int().min(0),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().nullable().optional(),
});

const bodySchema = z.discriminatedUnion('mode', [createTypeSchema, assignUserSchema]);

export async function GET() {
  try {
    await requireAuth(['ADMIN', 'MANAGER']);
    const db = await getDb();
    const [types, assigned] = await Promise.all([
      db.select().from(allowanceTypes).where(eq(allowanceTypes.isActive, true)).orderBy(asc(allowanceTypes.name)),
      db.select().from(userAllowances).where(eq(userAllowances.isActive, true)),
    ]);
    return NextResponse.json({ allowanceTypes: types, userAllowances: assigned });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireAuth(['ADMIN']);
    const body = bodySchema.parse(await req.json());
    const db = await getDb();

    if (body.mode === 'TYPE') {
      const id = crypto.randomUUID();
      await db.insert(allowanceTypes).values({
        id,
        name: body.name.trim(),
        calcType: body.calcType,
        defaultAmount: body.defaultAmount,
        isActive: true,
      });
      return NextResponse.json({ id }, { status: 201 });
    }

    const id = crypto.randomUUID();
    await db.insert(userAllowances).values({
      id,
      userId: body.userId,
      allowanceTypeId: body.allowanceTypeId,
      amount: body.amount,
      effectiveFrom: body.effectiveFrom || formatVnDate(),
      effectiveTo: body.effectiveTo || null,
      isActive: true,
    });
    return NextResponse.json({ id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
