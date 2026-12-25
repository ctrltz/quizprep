/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Parsed by the yaml plugin in vite.config.ts; validated by src/engine/annotations.ts. */
declare module "*.yaml" {
  const value: unknown;
  export default value;
}
