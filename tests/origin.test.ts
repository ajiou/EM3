import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { b64, randomBytes } from "../worker/crypto.ts";
import worker from "../worker/index.ts";
import { appOrigin } from "../worker/notify/index.ts";

// Reminder links follow the address EM3 is opened at, with every migration applied to a real SQLite.

function database() {
	const db = new DatabaseSync(":memory:");
	const dir = new URL("../migrations/", import.meta.url);
	for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), "utf8"));
	const stmt = (sql: string, args: unknown[] = []) => ({
		bind: (...a: unknown[]) => stmt(sql, a),
		first: async () => db.prepare(sql).get(...(args as never[])) ?? null,
		run: async () => db.prepare(sql).run(...(args as never[]))
	});
	return { db, DB: { prepare: (sql: string) => stmt(sql) } };
}

test("the site's address is stored at sign-in and follows a domain change", async t => {
	const { db, DB } = database();
	t.mock.method(globalThis, "fetch", async () => Response.json({ userid: 7, fullname: "Student" }));
	const env = { DB, TOKEN_KEY: b64.encode(randomBytes(32)) };
	const pending: Promise<unknown>[] = [];
	const exec = { waitUntil: (p: Promise<unknown>) => pending.push(p) };
	const origin = () => (db.prepare("SELECT origin FROM users").get() as { origin: string }).origin;

	const signIn = await worker.fetch(
		new Request("https://em3.me.workers.dev/api/session", { method: "POST", body: JSON.stringify({ site: "https://e3p.nycu.edu.tw", token: "a".repeat(32) }) }),
		env,
		exec
	);
	assert.equal(signIn.status, 200);
	assert.equal(origin(), "https://em3.me.workers.dev");

	const cookie = signIn.headers.get("set-cookie")!.split(";")[0];
	assert.equal((await worker.fetch(new Request("https://e3.example.com/api/session", { headers: { cookie } }), env, exec)).status, 200);
	await Promise.all(pending);
	assert.equal(origin(), "https://e3.example.com");
});

test("a local DEV_ORIGIN wins over the stored address", () => {
	assert.equal(appOrigin({}, { origin: "https://em3.me.workers.dev" }), "https://em3.me.workers.dev");
	assert.equal(appOrigin({ DEV_ORIGIN: "http://localhost:5173" }, { origin: "http://localhost:8787" }), "http://localhost:5173");
});
