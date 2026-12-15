// oxlint-disable no-console -- the plugin reports generation to the Vite terminal
import path from 'node:path'

import * as NodeFileSystem from '@effect/platform-node/NodeFileSystem'
import { Effect } from 'effect'

import type { VoidCreatorConfig } from '../config/index.js'
import { DEFAULT_CONFIG_FILE, parseConfig, readConfig } from '../config/index.js'
import { voidCreator } from '../core/index.js'

type ViteDevServer = {
  watcher: {
    add: (paths: string | readonly string[]) => void
    on: (event: 'all', callback: (eventType: string, filePath: string) => void) => void
  }
}

/** One run: the config given to the plugin, or the config file as it is now. */
function generate(inline: VoidCreatorConfig | undefined, reload: boolean) {
  return Effect.gen(function* () {
    const config =
      inline === undefined
        ? yield* readConfig(DEFAULT_CONFIG_FILE, reload)
        : yield* parseConfig(inline)
    const written = yield* voidCreator(config)
    return { config, written }
  })
}

/**
 * Regenerates the routes when the dev server or a build starts, and whenever the document or
 * `void-creator.config.ts` changes. List it before `voidPlugin()`, so Void scans the routes that
 * were just written. Without an argument it runs `./void-creator.config.ts`.
 *
 * The return type is `any` so that consumers need no Vite types of a matching version.
 */
export function voidCreatorVite(inline?: VoidCreatorConfig): any {
  const state: { input: string | undefined; pending: Promise<void> } = {
    input: undefined,
    pending: Promise.resolve(),
  }
  async function regenerate(reload: boolean) {
    try {
      const { config, written } = await Effect.runPromise(
        generate(inline, reload).pipe(Effect.provide(NodeFileSystem.layer)),
      )
      state.input = /^https?:\/\//u.test(config.input)
        ? undefined
        : path.resolve(process.cwd(), config.input)
      console.log(`🌌 void-creator: ${config.input} → ${String(written.length)} files ✅`)
    } catch (error) {
      console.error(`🌌 void-creator: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // One run at a time: a second change waits for the run before it.
  function enqueue(reload: boolean) {
    state.pending = state.pending.then(() => regenerate(reload))
    return state.pending
  }
  const configFile = path.resolve(process.cwd(), DEFAULT_CONFIG_FILE)
  return {
    name: 'void-creator',
    enforce: 'pre',
    async buildStart() {
      await enqueue(false)
    },
    configureServer(server: ViteDevServer) {
      server.watcher.add(configFile)
      void state.pending.then(() => {
        if (state.input !== undefined) server.watcher.add(state.input)
        return undefined
      })
      server.watcher.on('all', (_eventType, filePath) => {
        const changed = path.resolve(filePath)
        if (changed !== configFile && changed !== state.input) return
        void enqueue(true).then(() => {
          if (state.input !== undefined) server.watcher.add(state.input)
          return undefined
        })
      })
    },
  }
}
