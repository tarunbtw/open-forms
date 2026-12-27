import { lookup } from "node:dns";
import { isIPv4, Socket, type LookupFunction } from "node:net";
import { z } from "zod";

const answer = z.object({
  Status: z.literal(0),
  Answer: z.array(z.object({ type: z.number(), data: z.string() })),
});

async function resolvePublicAddress(host: string) {
  const url = new URL("https://dns.google/resolve");
  url.searchParams.set("name", host);
  url.searchParams.set("type", "A");
  const response = await fetch(url, { signal: AbortSignal.timeout(3500) });
  if (!response.ok) throw Error("DNS lookup failed");
  const records = answer.parse(await response.json());
  const ip = records.Answer.find((r) => r.type === 1 && isIPv4(r.data));
  if (!ip) throw Error("No IPv4 address for Neon");
  return ip.data;
}

const lookupNeon: LookupFunction = (host, _, done) => {
  lookup(host, 4, (error, address) => {
    if (!error || error.code !== "ENOTFOUND" || !host.endsWith(".neon.tech")) {
      done(error, address, 4);
      return;
    }
    resolvePublicAddress(host).then(
      (ip) => done(null, ip, 4),
      () => done(error, "", 4),
    );
  });
};

export class NeonSocket extends Socket {
  override connect(...args: unknown[]): this {
    const [port, host] = args;
    if (typeof host !== "string" || typeof port !== "number")
      throw Error("Expected PostgreSQL TCP connection");
    return super.connect({ port, host, family: 4, lookup: lookupNeon });
  }
}
