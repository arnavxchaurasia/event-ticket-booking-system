import { inject, describe, it, expect, beforeAll, afterAll } from "vitest";
import { Client } from "pg";

describe("database (integration)", () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ connectionString: inject("databaseUrl") });
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it("connects to a real Postgres container and runs a query", async () => {
    const result = await client.query("SELECT 1 as value");
    expect(result.rows[0].value).toBe(1);
  });
});
