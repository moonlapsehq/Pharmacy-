import { desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, t } from '@/db';
import { assertAllowedOrigin, jsonWithCors, preflight } from '@/features/members/cors';
import { generateRxRef } from '@/features/members/orders';
import { RX_MAX_BYTES, RX_MAX_FILES, RX_STATUS_LABEL, cleanFileName, type RxStatus } from '@/features/members/prescriptions';
import { checkRateLimit } from '@/features/members/rate-limit';
import { clearSessionCookie, getAuthenticatedMember } from '@/features/members/session';
import { BadImage, makeDocumentImage, sniff } from '@/features/products/image-processing';
import { remove, upload } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const OPTIONS = (req: Request) => preflight(req);

const rx = t.memberPrescriptionsInJaimini;
const rf = t.memberPrescriptionFilesInJaimini;

const Fields = z.object({
  name: z.string().trim().min(1, 'Please enter the patient name.').max(120),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v.replace(/\D/g, '').length >= 7, 'Please enter a valid mobile number.'),
  orderRef: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(500, 'Keep the notes under 500 characters.').optional(),
});

type Row = typeof rx.$inferSelect;
type FileRow = typeof rf.$inferSelect;

/** What the member sees about their own prescription: no storage paths, no staff identity. */
function serialize(row: Row, files: FileRow[]) {
  const status = row.status as RxStatus;
  return {
    rxRef: row.rxRef,
    status,
    statusLabel: RX_STATUS_LABEL[status] ?? row.status,
    name: row.patientName,
    phone: row.phone,
    orderRef: row.orderRef,
    notes: row.notes,
    staffNote: row.staffNote,
    createdAt: row.createdAt.toISOString(),
    files: files.sort((a, b) => a.position - b.position).map((f) => ({ name: f.originalName, kind: f.kind })),
  };
}

export async function GET(req: Request) {
  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) {
    return jsonWithCors(req, { error: 'Please sign in to see your prescriptions.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }
  const rows = await db.select().from(rx).where(eq(rx.memberId, member.id)).orderBy(desc(rx.createdAt)).limit(50);
  const files = rows.length ? await db.select().from(rf).where(inArray(rf.prescriptionId, rows.map((r) => r.id))) : [];
  return jsonWithCors(req, { prescriptions: rows.map((r) => serialize(r, files.filter((f) => f.prescriptionId === r.id))) }, { setCookie });
}

export async function POST(req: Request) {
  const blocked = assertAllowedOrigin(req);
  if (blocked) return blocked;

  const { member, setCookie, clearCookie } = await getAuthenticatedMember(req);
  if (!member) {
    return jsonWithCors(req, { error: 'Please sign in to send a prescription.' }, { status: 401, setCookie: clearCookie ? clearSessionCookie() : null });
  }

  // Refuse oversized bodies before reading them (5 files of 10 MB plus the form fields).
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > RX_MAX_FILES * RX_MAX_BYTES + 1024 * 1024) {
    return jsonWithCors(req, { error: `Send at most ${RX_MAX_FILES} files of 10 MB each.` }, { status: 413, setCookie });
  }

  const limit = await checkRateLimit(`member:rx:${member.id}`, { windowMs: 60 * 60_000, max: 15 });
  if (!limit.ok) return jsonWithCors(req, { error: 'Too many prescriptions sent. Please wait a little and try again.' }, { status: 429, setCookie });

  const form = await req.formData().catch(() => null);
  if (!form) return jsonWithCors(req, { error: 'The upload did not arrive. Please try again.' }, { status: 400, setCookie });

  const parsed = Fields.safeParse({
    name: form.get('name') ?? '',
    phone: form.get('phone') ?? '',
    orderRef: form.get('orderRef') || undefined,
    notes: form.get('notes') || undefined,
  });
  if (!parsed.success) return jsonWithCors(req, { error: parsed.error.issues[0]?.message ?? 'Please check the form.' }, { status: 400, setCookie });

  const files = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return jsonWithCors(req, { error: 'Please attach at least one prescription photo or PDF.' }, { status: 400, setCookie });
  if (files.length > RX_MAX_FILES) return jsonWithCors(req, { error: `Send at most ${RX_MAX_FILES} files at a time.` }, { status: 400, setCookie });

  const rxRef = generateRxRef();
  const folder = `members/${member.id}/${rxRef}`;
  const stored: { path: string; kind: 'image' | 'pdf'; originalName: string; bytes: number; width: number | null; height: number | null }[] = [];

  try {
    for (const [i, file] of files.entries()) {
      const originalName = cleanFileName(file.name);
      if (file.size > RX_MAX_BYTES) throw new BadImage(`"${originalName}" is larger than 10 MB.`);
      const buf = Buffer.from(await file.arrayBuffer());
      // The real type comes from the file's first bytes, never its name or the browser's claim.
      if (sniff(buf) === 'pdf') {
        const path = `${folder}/${i}.pdf`;
        await upload('jaimini-rx', path, buf, 'application/pdf');
        stored.push({ path, kind: 'pdf', originalName, bytes: buf.length, width: null, height: null });
      } else {
        const img = await makeDocumentImage(buf).catch((e) => {
          throw e instanceof BadImage ? new BadImage(`"${originalName}" is not a JPG, PNG or PDF file.`) : e;
        });
        const path = `${folder}/${i}.webp`;
        await upload('jaimini-rx', path, img.data, 'image/webp');
        stored.push({ path, kind: 'image', originalName, bytes: img.data.length, width: img.width, height: img.height });
      }
    }

    const saved = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(rx)
        .values({
          rxRef,
          memberId: member.id,
          patientName: parsed.data.name,
          phone: parsed.data.phone,
          orderRef: parsed.data.orderRef || null,
          notes: parsed.data.notes || null,
        })
        .returning();
      const fileRows = await tx
        .insert(rf)
        .values(stored.map((f, position) => ({ prescriptionId: row.id, position, ...f })))
        .returning();
      return serialize(row, fileRows);
    });
    return jsonWithCors(req, { prescription: saved }, { status: 201, setCookie });
  } catch (e) {
    // Nothing half-saved: files already in storage go if anything after them failed.
    await remove('jaimini-rx', stored.map((f) => f.path)).catch(() => {});
    if (e instanceof BadImage) return jsonWithCors(req, { error: e.message }, { status: 400, setCookie });
    console.error('prescription upload failed', e);
    return jsonWithCors(req, { error: 'Could not save your prescription. Please try again.' }, { status: 500, setCookie });
  }
}
