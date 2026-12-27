import { readdir, readFile } from "node:fs/promises";
import { relative } from "node:path";
import { noServiceWorker, serviceWorker, type Shell } from "@/features/shell/service-worker";

/** Written once, while the app is built. */
export const dynamic = "force-static";

export async function GET() {
  const script =
    process.env.NODE_ENV === "production"
      ? `(${serviceWorker})(${JSON.stringify(await shell())});`
      : `(${noServiceWorker})();`;
  return new Response(script, {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

async function shell(): Promise<Shell> {
  const [version, routes, files] = await Promise.all([
    readFile(".next/BUILD_ID", "utf8"),
    filesIn("src/app"),
    filesIn(".next/static"),
  ]);
  return {
    version,
    pages: routes.filter((file) => /(^|\/)page\.tsx$/.test(file)).map(pathOf),
    files: files.map((file) => `/_next/static/${file}`),
  };
}

async function filesIn(folder: string) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, `${entry.parentPath}/${entry.name}`))
    .sort();
}

/** "(app)/(tabs)/training/page.tsx" is opened as "/training". */
const pathOf = (file: string) =>
  `/${file
    .split("/")
    .slice(0, -1)
    .filter((folder) => !folder.startsWith("("))
    .join("/")}`;
