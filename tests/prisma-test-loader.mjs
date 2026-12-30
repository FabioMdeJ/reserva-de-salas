import { existsSync } from "node:fs";
import { extname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export function resolve(specifier, context, nextResolve) {
  let targetPath;
  if (specifier.startsWith("@/")) {
    targetPath = resolvePath(process.cwd(), specifier.slice(2));
  } else if (specifier === "next/server") {
    targetPath = resolvePath(process.cwd(), "node_modules/next/server.js");
  } else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
    targetPath = fileURLToPath(new URL(specifier, context.parentURL));
  }

  if (targetPath) {
    if (extname(targetPath) && existsSync(targetPath)) {
      return { url: pathToFileURL(targetPath).href, shortCircuit: true };
    }
    if (!extname(targetPath)) {
      for (const candidate of [
        `${targetPath}.ts`,
        `${targetPath}.js`,
        `${targetPath}.mjs`,
        `${targetPath}.json`,
        `${targetPath}/index.ts`,
        `${targetPath}/index.js`,
      ]) {
        if (existsSync(candidate)) {
          return {
            url: pathToFileURL(candidate).href,
            shortCircuit: true,
          };
        }
      }
    }
  }

  return nextResolve(specifier, context);
}
