import { Prisma, PrismaClient } from "./generated/prisma/index.js";

import { createApplicationRepository, type ApplicationRecordStore } from "./application-repository.ts";

export function createPrismaApplicationRepository(client: PrismaClient = new PrismaClient()): ReturnType<
  typeof createApplicationRepository
> {
  return createApplicationRepository(createPrismaApplicationStore(client));
}

function createPrismaApplicationStore(client: PrismaClient): ApplicationRecordStore {
  return {
    async save(record) {
      const document = record.document as Prisma.InputJsonValue;
      await client.applicationRecord.upsert({
        where: { id: record.id },
        create: {
          id: record.id,
          jobPostingId: record.jobPostingId,
          status: record.status,
          appliedAt: record.appliedAt,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
          document,
        },
        update: {
          jobPostingId: record.jobPostingId,
          status: record.status,
          appliedAt: record.appliedAt,
          updatedAt: record.updatedAt,
          document,
        },
      });
    },
    async findById(id) {
      const row = await client.applicationRecord.findUnique({ where: { id } });
      return row === null ? null : { document: row.document };
    },
    async findByJobPostingId(jobPostingId) {
      const row = await client.applicationRecord.findUnique({ where: { jobPostingId } });
      return row === null ? null : { document: row.document };
    },
    async list() {
      const rows = await client.applicationRecord.findMany({ orderBy: { updatedAt: "desc" } });
      return rows.map((row) => ({ document: row.document }));
    },
    async delete(id) {
      await client.applicationRecord.deleteMany({ where: { id } });
    },
  };
}
