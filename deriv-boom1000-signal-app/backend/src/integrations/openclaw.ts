import { config } from "../config.js";

const command = process.argv[2] ?? "signal";
const baseUrl = `http://localhost:${config.api.port}`;

async function main() {
  if (command === "signal") {
    console.log(JSON.stringify(await getJson("/signal/latest"), null, 2));
    return;
  }
  if (command === "backtest") {
    console.log(JSON.stringify(await postJson("/api/backtest", { lookbackTicks: Number(process.argv[3] ?? 5000) }), null, 2));
    return;
  }
  if (command === "explain-latest-signal") {
    const signal = await getJson("/signal/latest") as { recommended_action?: string; entry_reason?: string[]; disclaimer?: string };
    console.log(`${signal.recommended_action ?? "wait"}\n${(signal.entry_reason ?? ["No signal available"]).join("\n")}\n${signal.disclaimer ?? ""}`);
    return;
  }
  throw new Error(`Unknown OpenClaw command: ${command}`);
}

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(`${baseUrl}${path}`);
  return response.json();
}

async function postJson(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`${baseUrl}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return response.json();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
