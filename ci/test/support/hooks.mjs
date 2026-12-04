// Module hooks for the tests: `import ... from "herdr"` in a mod resolves to
// the fake above, and a mod's .js files load as ES modules, as Herdr loads them.

const FAKE = new URL("./fake-herdr.mjs", import.meta.url).href;

export async function resolve(specifier, context, next) {
  if (specifier === "herdr") return { url: FAKE, shortCircuit: true };
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (/\/mods\/[^/]+\/[^/]+\.js$/.test(url)) return next(url, { ...context, format: "module" });
  return next(url, context);
}
