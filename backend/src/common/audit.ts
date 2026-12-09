import { Prisma } from '@prisma/client';

type AuditEntry = {
  mosqueId?: string;
  userId?: string;
  membershipId?: string;
  action: string;
  entity: string;
  entityId?: string;
  details?: Prisma.InputJsonValue;
};

export async function writeAudit(
  prisma: Prisma.TransactionClient,
  entry: AuditEntry,
) {
  await prisma.auditLog.create({
    data: {
      ...entry,
      details: entry.details ?? Prisma.JsonNull,
    },
  });
}
