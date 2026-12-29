import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))
const text = async path => readFile(new URL(path, root), 'utf8')

test('package is a DSH bundle with a client half and display resources', async () => {
  const manifest = await json('package.json')
  assert.equal(manifest.name, 'dsh-deepseek-tariff')
  assert.equal(manifest.version, '0.7.0')
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.1')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.exports['./client'], './client.js')
  assert.equal(manifest.exports['./icon'], './icon.svg')
  for (const file of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'test']) {
    assert.ok(manifest.files.includes(file), `missing from package files: ${file}`)
  }
})

test('patch inserts the client bundle under its own row id', async () => {
  const patch = await text('cordis.patch.yml')
  assert.match(patch, /^\s*-\s+id:\s+deepseek-tariff\s*$/m)
  assert.match(patch, /^\s*name:\s+dsh-deepseek-tariff\s*$/m)
})

test('locale metadata is present in both languages without a detail-image declaration', async () => {
  for (const language of ['ru', 'en']) {
    const locale = await json(`locale/${language}.json`)
    assert.equal(typeof locale.meta.title, 'string')
    assert.ok(locale.meta.title.length > 0)
    assert.equal(typeof locale.meta.description, 'string')
    assert.ok(locale.meta.description.length > 40)
    assert.equal(locale.meta.detail, undefined)
  }
  const ru = await json('locale/ru.json')
  const en = await json('locale/en.json')
  assert.match(ru.meta.description, /×2/)
  assert.match(ru.meta.description, /×1/)
  assert.match(en.meta.description, /×2/)
  assert.match(en.meta.description, /×1/)
})

test('icon is a small self-contained SVG and documentation is Russian', async () => {
  const icon = await text('icon.svg')
  assert.match(icon, /^<svg /)
  assert.match(icon, /viewBox="0 0 36 36"/)
  assert.doesNotMatch(icon, /<script|<style|<image|foreignObject/i)
  assert.ok((await stat(new URL('icon.svg', root))).size < 256 * 1024)

  const readme = await text('README.md')
  assert.match(readme, /# .*DeepSeek Harness/)
  assert.match(readme, /dsh-deepseek-tariff/)
  assert.match(readme, /04:00–07:00/)
  assert.match(readme, /09:00–13:00/)
  assert.match(readme, /node --test/)
})
