import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { execSync } from "node:child_process";

type GlobalSetupContext = {
  provide: <T extends string>(key: T, value: unknown) => void;
};

let container: StartedPostgreSqlContainer;

export async function setup({ provide }: GlobalSetupContext) {
  container = await new PostgreSqlContainer("postgres:16").start();
  const uri = container.getConnectionUri();
  process.env.DATABASE_URL = uri;
  // Apply Prisma migrations to the throwaway container so the schema exists.
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: uri },
    stdio: "inherit",
  });
  provide("databaseUrl", uri);
}

export async function teardown() {
  await container?.stop();
}
