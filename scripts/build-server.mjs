import { build } from 'esbuild'
import { isBuiltin } from 'node:module'

const { metafile } = await build({
  entryPoints: ['server/index.ts'],
  outfile: 'dist-server/index.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['node:*'],
  metafile: true,
})
for (const output of Object.values(metafile.outputs)) {
  for (const dep of output.imports) {
    if (!isBuiltin(dep.path)) throw new Error('Unexpected dependency: ' + dep.path)
  }
}
