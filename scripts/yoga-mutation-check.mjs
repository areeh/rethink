import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../', import.meta.url))
const tests = ['tests/cloud/devices/RAC_056905_WW.test.ts', 'tests/cloud/devices/feature_info.test.ts']
const gate = 'cloud/devices/feature_info.ts'
const filter = 'if (shouldResend && !shouldResend(value)) continue'
const mutations = [
    ['replay Jet OFF', 'cloud/devices/ac/features/jet.ts', "{ shouldResend: (value) => value === 'ON' }", '{}'],
    [
        'replay Energy Saving OFF',
        'cloud/devices/ac/features/energy.ts',
        ", shouldResend: (value) => value === 'ON'",
        '',
    ],
    [
        'block explicit OFF',
        gate,
        'write_callback: () => this.met(req),',
        "write_callback: () => this.met(req) && (!opts.shouldResend || opts.shouldResend(memory.value ?? '')),",
    ],
    [
        'skip OFF for unrelated features',
        gate,
        filter,
        "if (value === 'OFF' || (shouldResend && !shouldResend(value))) continue",
    ],
    ['skip remembered ON as well', gate, filter, 'if (shouldResend) continue'],
    ['replay without an eligibility edge', gate, 'if (onEdges && prev && req.allows(prev.state)) continue', ''],
]

// Run actual Rethink tests against one deliberately broken behavior at a time.
// Never edit the checkout, and don't count build/loader failures as killed mutants.
const work = await mkdtemp(join(tmpdir(), 'rethink-mutations-'))
function runTests() {
    const { error, status, stdout, stderr } = spawnSync(
        process.execPath,
        ['--import', 'tsx', '--test', '--test-reporter=spec', ...tests],
        { cwd: work, encoding: 'utf8', timeout: 30_000 },
    )
    if (error) throw error
    assert.match(stdout, /(?:^|\n)ℹ tests [1-9]\d*/u, stdout + stderr)
    return { status, output: stdout + stderr }
}

try {
    await cp(source, work, {
        recursive: true,
        filter: (path) => !['.git', 'node_modules', 'dist'].includes(basename(path)),
    })
    await symlink(join(source, 'node_modules'), join(work, 'node_modules'), 'dir')
    const baseline = runTests()
    assert.equal(baseline.status, 0, baseline.output)
    for (const [name, file, original, replacement] of mutations) {
        const path = join(work, file)
        const content = await readFile(path, 'utf8')
        assert.equal(content.split(original).length, 2, `Expected exactly one mutation site: ${name}`)
        await writeFile(path, content.replace(original, replacement))
        try {
            const result = runTests()
            assert.equal(result.status, 1, `Mutation not rejected: ${name}\n${result.output}`)
            assert.match(result.output, /code: 'ERR_ASSERTION'/u, result.output)
            console.log(`Killed: ${name}`)
        } finally {
            await writeFile(path, content)
        }
    }
} finally {
    await rm(work, { recursive: true, force: true })
}
