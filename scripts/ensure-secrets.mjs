// Runs at the end of `pnpm run deploy`: gives a new Worker its server keys, so the Deploy to
// Cloudflare button needs no setup. Keys that exist are never replaced (a new TOKEN_KEY makes
// stored tokens unreadable and a new VAPID key drops every push subscription), and no value is printed.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const wrangler = (args, input) => execFileSync("wrangler", args, { encoding: "utf8", input, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "inherit"], shell: process.platform === "win32" });

// Throws, and so fails the deploy, when the list can't be read: never guess that keys are missing.
const listed = wrangler(["secret", "list", "--format", "json"]);
const existing = new Set(JSON.parse(listed.slice(listed.indexOf("["))).map(s => s.name));

const keys = Object.fromEntries(
	execFileSync(process.execPath, [fileURLToPath(new URL("./server-keys.mjs", import.meta.url))], { encoding: "utf8" })
		.trim()
		.split("\n")
		.map(line => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)])
);

const PUSH = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"];
const missingPush = PUSH.filter(name => !existing.has(name));
if (missingPush.length === 1) throw new Error(`${missingPush[0]} is missing but its other half is set. Set the matching key, or delete both to get a new pair.`);

const missing = ["TOKEN_KEY", ...PUSH].filter(name => !existing.has(name));
if (missing.length) {
	wrangler(["secret", "bulk"], JSON.stringify(Object.fromEntries(missing.map(name => [name, keys[name]]))));
	console.log(`Created server keys: ${missing.join(", ")}`);
} else console.log("Server keys are already set.");
