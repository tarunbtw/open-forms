import { spawnSync, execFileSync } from "node:child_process";
import { join } from "node:path";

const data = process.env.LOCAL_PG_DATA;
const ctl = process.env.LOCAL_PG_CTL;
if (data && ctl) {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Local PostgreSQL requires a loopback development URL");
  const status = spawnSync(ctl, ["-D", data, "status"], { stdio: "ignore" });
  if (status.error) throw status.error;
  if (status.status === 3) {
    execFileSync(
      ctl,
      [
        "-D",
        data,
        "-l",
        join(data, "server.log"),
        "-o",
        "-h 127.0.0.1 -p " + url.port,
        "-w",
        "start",
      ],
      { stdio: "inherit" },
    );
  } else if (status.status !== 0)
    throw Error("Could not check the local PostgreSQL server");
}
