import { readFile } from "node:fs/promises";
import { join } from "node:path";
export const dynamic = "force-static";
export async function GET() {
  if (process.env.NODE_ENV !== "development")
    return new Response(null, { status: 404 });
  const data = await readFile(join(process.cwd(), "src/learner.png"));
  return new Response(new Uint8Array(data), {
    headers: { "content-type": "image/png" },
  });
}
