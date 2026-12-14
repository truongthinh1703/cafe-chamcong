import crypto from 'crypto';
import { inArray } from 'drizzle-orm';
import { auditLogs, notifications, users, type AppDb } from '@/db';
import type { SessionUser } from './auth';

export async function logAudit(
  db: AppDb,
  params: {
    actor?: Pick<SessionUser, 'id' | 'fullName'> | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary: string;
    oldValue?: unknown;
    newValue?: unknown;
  }
) {
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    actorId: params.actor?.id ?? null,
    actorName: params.actor?.fullName ?? 'Hệ thống',
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    summary: params.summary,
    oldValue: params.oldValue ?? null,
    newValue: params.newValue ?? null,
  });
}

export async function createNotification(
  db: AppDb,
  params: {
    userId: string;
    title: string;
    message: string;
    link?: string;
  }
) {
  await db.insert(notifications).values({
    id: crypto.randomUUID(),
    userId: params.userId,
    title: params.title,
    message: params.message,
    link: params.link ?? null,
  });
}

export async function notifyManagers(
  db: AppDb,
  params: {
    title: string;
    message: string;
    link?: string;
  }
) {
  const managers = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.role, ['ADMIN', 'MANAGER']));

  if (managers.length === 0) return;

  await db.insert(notifications).values(
    managers.map((m) => ({
      id: crypto.randomUUID(),
      userId: m.id,
      title: params.title,
      message: params.message,
      link: params.link ?? null,
    }))
  );
}

export async function sendTelegramAlert(
  botToken: string | null | undefined,
  chatId: string | null | undefined,
  text: string
) {
  if (!botToken?.trim() || !chatId?.trim()) return;
  try {
    await fetch(`https://api.telegram.org/bot${botToken.trim()}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text,
        parse_mode: 'HTML',
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Non-blocking: never fail attendance/request due to Telegram network timeout
  }
}
