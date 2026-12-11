import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL;
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || !password) { console.log('No admin bootstrap env set; skipping.'); return; }
  const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (existing) { console.log('Admin already exists; skipping.'); return; }
  await prisma.user.create({
    data: { id: randomUUID(), email: email.toLowerCase(), passwordHash: await argon2.hash(password), role: 'admin' },
  });
  console.log('Admin user created.');
}
main().finally(() => prisma.$disconnect());
