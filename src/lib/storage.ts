import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { formatVnMonth } from './time';

const MAX_IMAGE_BYTES = 1_500_000; // 1.5MB safety ceiling (client compresses to ~80-150KB)

export async function saveSelfieImage(dataUrl: string): Promise<string> {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error('Định dạng ảnh Selfie không hợp lệ (chỉ chấp nhận JPEG/PNG/WebP).');
  }

  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Dung lượng ảnh quá lớn (tối đa 1.5MB).');
  }

  const monthFolder = formatVnMonth();
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const relativePath = `${monthFolder}/${fileName}`;

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'attendance-selfies';

  if (supabaseUrl && supabaseKey) {
    const uploadEndpoint = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${bucket}/${relativePath}`;
    const headers: Record<string, string> = {
      apikey: supabaseKey,
      'Content-Type': mime,
      'x-upsert': 'true',
    };
    if (!supabaseKey.startsWith('sb_secret_')) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    const res = await fetch(uploadEndpoint, {
      method: 'POST',
      headers,
      body: buffer,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Không thể tải ảnh lên Supabase Storage (${res.status}): ${errText}`);
    }

    return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/${relativePath}`;
  }

  // Local file storage fallback
  const targetDir = path.join(process.cwd(), '.data', 'uploads', monthFolder);
  fs.mkdirSync(targetDir, { recursive: true });
  const targetFile = path.join(targetDir, fileName);
  fs.writeFileSync(targetFile, buffer);

  return `/api/uploads/${relativePath}`;
}

export function resolveLocalUploadPath(segments: string[]): string | null {
  if (segments.length !== 2) return null;
  const [monthFolder, fileName] = segments;
  if (!/^\d{4}-\d{2}$/.test(monthFolder)) return null;
  if (!/^[a-f0-9-]+\.(jpg|jpeg|png|webp)$/i.test(fileName)) return null;
  const baseDir = path.resolve(process.cwd(), '.data', 'uploads');
  const resolved = path.resolve(baseDir, monthFolder, fileName);
  if (!resolved.startsWith(baseDir)) return null;
  return resolved;
}
