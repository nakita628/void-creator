import { defineConfig } from 'vite-plus'

// oxlint-disable-next-line import/no-default-export -- Vite resolves the config through its default export
export default defineConfig({
  // Single source of truth for formatting style: Vite+ merges this root config into every
  // workspace config. `examples/*/routes`, `examples/*/src` and `examples/*/db` hold generator
  // output, formatted by void-creator itself.
  fmt: {
    printWidth: 100,
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
    experimentalSortImports: {},
    ignorePatterns: ['examples/*/routes/**', 'examples/*/src/**', 'examples/*/db/**'],
  },
})
