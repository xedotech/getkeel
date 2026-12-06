import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const SHIM_URL = new URL("./bun-test-shim.mjs", import.meta.url).href;

function resolveTsCandidate(specifier, parentURL) {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    return null;
  }
  if (/\.(mjs|cjs|js|json|ts|tsx)$/.test(specifier)) {
    return null;
  }
  const parentPath = parentURL ? fileURLToPath(parentURL) : process.cwd();
  const basePath = path.resolve(path.dirname(parentPath), specifier);
  for (const candidate of [`${basePath}.ts`, `${basePath}.tsx`, path.join(basePath, "index.ts")]) {
    if (fs.existsSync(candidate)) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "bun:test") {
      return { url: SHIM_URL, shortCircuit: true };
    }
    const tsUrl = resolveTsCandidate(specifier, context.parentURL);
    if (tsUrl) {
      return { url: tsUrl, shortCircuit: true };
    }
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
        return nextResolve(`${specifier}.js`, context);
      }
      throw err;
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".ts") || url.endsWith(".tsx")) {
      const filePath = fileURLToPath(url);
      if (!filePath.includes(`${path.sep}node_modules${path.sep}`)) {
        const source = fs.readFileSync(filePath, "utf8");
        const { outputText } = ts.transpileModule(source, {
          fileName: filePath,
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
            esModuleInterop: true,
          },
        });
        return { format: "module", shortCircuit: true, source: outputText };
      }
    }
    return nextLoad(url, context);
  },
});
