import fs from 'fs'
import path from 'path'
import pkg from '../../package.json' with { type: 'json' }
import type { PluginOption } from 'vite'

/**
 * Custom build plugin to write the version in a dedicated release_info.json file after bundling
 */

export default function buildReleaseInfo(): PluginOption {
    const version = pkg.version

    return {
        name: 'build-release_info',
        writeBundle: () => {
            setImmediate(async () => {
                const releaseInfoFile = await fs.promises.open(
                    path.resolve(import.meta.dirname, '../../dist/release_info.json'),
                    'w'
                )
                await releaseInfoFile.writeFile(
                    JSON.stringify({
                        project_name: 'mainsail',
                        // fork build: Moonraker's web updater treats project_owner as authoritative
                        // and overrides the configured `repo:`, so this MUST be the fork owner.
                        project_owner: 'packerlschupfer',
                        version: `v${version}`,
                    })
                )
                await releaseInfoFile.close()
            })
        },
    }
}
