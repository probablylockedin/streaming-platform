import { parentPort, workerData } from "node:worker_threads";
import pg from "pg";

pg.types.setTypeParser(20, (value) => Number(value));

const client = new pg.Client({
  connectionString: workerData.connectionString,
  application_name: "lumen-render",
  keepAlive: true,
});
const connected = client.connect();

function respond(sab, value) {
  const header = new Int32Array(sab, 0, 2);
  const bytes = new Uint8Array(sab, 8);
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  if (encoded.length > bytes.length) {
    const error = new TextEncoder().encode(JSON.stringify({ ok: false, error: "Database response exceeded the safe transfer limit." }));
    bytes.set(error);
    Atomics.store(header, 1, error.length);
  } else {
    bytes.set(encoded);
    Atomics.store(header, 1, encoded.length);
  }
  Atomics.store(header, 0, 1);
  Atomics.notify(header, 0);
}

parentPort.on("message", async ({ sql, params, sab }) => {
  try {
    await connected;
    const result = await client.query(sql, params);
    respond(sab, { ok: true, rows: result.rows, rowCount: result.rowCount });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    respond(sab, { ok: false, error: err.message, code: err.code, constraint: err.constraint });
  }
});
