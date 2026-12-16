import { Effect, FileSystem } from 'effect'

// Every function below reads `FileSystem` out of the environment, so a program that uses
// them provides Node's once at its boundary: the CLI through `NodeServices.layer`, the Vite
// plugin through `NodeFileSystem.layer`.

/** Removes a file. A path that is already gone is not an error. */
export function unlink(path: string) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    yield* fs.remove(path, { force: true })
  })
}

/** Creates the directory and its parents. An existing directory is not an error. */
export function mkdir(dir: string) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    yield* fs.makeDirectory(dir, { recursive: true })
  })
}

/** Contents of a UTF-8 file, or `null` when the file does not exist. */
export function readFile(path: string) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    return yield* fs.readFileString(path).pipe(
      Effect.catchIf(
        (error) => error.reason._tag === 'NotFound',
        () => Effect.succeed(null),
      ),
    )
  })
}

/**
 * Writes a UTF-8 file, leaving it untouched when the contents already match.
 *
 * Skipping the identical write is what keeps the Vite plugin's own watcher from seeing a
 * change it just caused, so it is part of the contract, not an optimization.
 */
export function writeFile(path: string, content: string) {
  return Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const existing = yield* fs.readFileString(path).pipe(Effect.orElseSucceed(() => null))
    if (existing === content) return
    yield* fs.writeFileString(path, content)
  })
}

/**
 * Writes a text or a binary file, leaving it untouched when the contents already match, as
 * `writeFile` does for text.
 */
export function writeOutput(path: string, content: string | Uint8Array) {
  return Effect.gen(function* () {
    if (typeof content === 'string') {
      yield* writeFile(path, content)
      return
    }
    const fs = yield* FileSystem.FileSystem
    const existing = yield* fs.readFile(path).pipe(Effect.orElseSucceed(() => null))
    const isSame =
      existing !== null &&
      existing.length === content.length &&
      existing.every((byte, index) => byte === content[index])
    if (!isSame) yield* fs.writeFile(path, content)
  })
}
