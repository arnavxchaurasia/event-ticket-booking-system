import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";

type GlobalSetupContext = {
  provide: <T extends string>(key: T, value: unknown) => void;
};

let container: StartedPostgreSqlContainer;

export async function setup({ provide }: GlobalSetupContext) {
  container = await new PostgreSqlContainer("postgres:16").start();
  const uri = container.getConnectionUri();
  provide("databaseUrl", uri);
  process.env.DATABASE_URL = uri;
}

export async function teardown() {
  await container?.stop();
}
