// Gotowa aplikacja, nie wersja z kodu. Windows: node testy/instalacja.mjs instalator.exe [aktualizuj]
// Mac: node testy/instalacja.mjs "/ścieżka/Grafik na zebrania.app" [aktualizuj]; podmienia wskazaną aplikację, więc podawać tylko próbną kopię poza Programami.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron } from 'playwright-core'

const mac = process.platform === 'darwin', kat = resolve('proba'), [plik, tryb] = process.argv.slice(2)
rmSync(join(kat, 'dom'), { recursive: true, force: true })
mkdirSync(join(kat, 'dom/Library/Application Support'), { recursive: true })
const spij = (s) => new Promise((ok) => setTimeout(ok, s * 1000))
let exe, wersja, zamknij, dziala
if (mac) {
  const a = resolve(plik)
  assert.ok(!a.startsWith('/Applications'), 'tylko próbna kopia')
  exe = join(a, 'Contents/MacOS/Grafik na zebrania')
  wersja = () => execFileSync('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', join(a, 'Contents/Info.plist')]).toString().trim()
  dziala = () => { try { return !!execFileSync('pgrep', ['-f', exe]).length } catch { return false } }
  zamknij = () => execFileSync('pkill', ['-f', exe])
} else {
  execFileSync(resolve(plik), ['/S'])
  exe = join(process.env.LOCALAPPDATA, 'Programs/grafik-zebran/Grafik na zebrania.exe')
  for (let i = 0; i < 60 && !existsSync(exe); i++) await spij(1)
  wersja = () => execFileSync('powershell', ['-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`]).toString().trim().split('.').slice(0, 3).join('.')
  dziala = () => execFileSync('tasklist', ['/FI', 'IMAGENAME eq Grafik na zebrania.exe']).toString().includes('Grafik')
  zamknij = () => execFileSync('taskkill', ['/F', '/IM', 'Grafik na zebrania.exe'])
}
const wlacz = async () => {
  const app = await _electron.launch({ executablePath: exe, args: mac ? ['--use-mock-keychain'] : [], env: { ...process.env, ...(mac && { CFFIXED_USER_HOME: join(kat, 'dom') }) } })
  if (mac) assert.ok((await app.evaluate(({ app }) => app.getPath('userData'))).startsWith(kat), 'osobne dane')
  const o = await app.firstWindow()
  o.setDefaultTimeout(20_000)
  return [app, o]
}
let [app, o] = await wlacz()
await o.getByLabel('Nazwa zboru').fill('Zbór Przykładowy')
await o.getByLabel('Początek zebrania').fill('13:00')
await o.getByRole('button', { name: 'Zaczynam od zera' }).click()
// Od osób do gotowego PDF, na wymyślonych nazwiskach.
const menu = (n) => o.locator('.bok').getByRole('button', { name: n, exact: true }).click()
await menu('Osoby')
await o.locator('#nowa-osoba').fill('Piotr Mazur,Tomasz Wrona,Jan Sikora,Michał Dudek,Karol Baran,Filip Lis,Daniel Górski,Igor Pawlak,Szymon Kot,Wiktor Sroka,Oskar Bielak,Leon Czajka,Hubert Nowicki,Norbert Kania,Emil Rak,Robert Wilk'.replaceAll(',', '\n'))
await o.locator('#nowa-osoba').press('Enter')
await o.locator('.lista li').getByText('Szymon Kot').click()
await o.screenshot({ path: join(kat, '1-osoby.png') })
await menu('Zadania')
for (const z of ['Przewodniczący', 'Modlitwa początkowa', 'Lektor', 'Modlitwa końcowa', 'Wideo', 'Audio', 'Mikrofony', 'Porządkowy Zoom', 'Audytorium', 'Hol']) {
  await o.locator('.lista li').getByText(z, { exact: true }).click()
  await o.locator('.wszyscy input').click()
}
await o.screenshot({ path: join(kat, '2-zadania.png') })
await menu('Grafik')
await o.getByRole('button', { name: 'Ułóż grafik', exact: true }).click()
await o.locator('.kartka').first().waitFor()
const pdf = join(kat, 'grafik.pdf')
await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }) }, pdf)
await o.getByRole('button', { name: 'Zapisz PDF', exact: true }).click()
await o.getByText('PDF zapisany').waitFor()
assert.equal(readFileSync(pdf).subarray(0, 5).toString(), '%PDF-')
await o.screenshot({ path: join(kat, '3-grafik.png') })
const przed = wersja()
if (tryb === 'aktualizuj') {
  await o.getByRole('button', { name: /^Nowa wersja/ }).click()
  await o.screenshot({ path: join(kat, '4-aktualizacja.png') })
  const koniec = app.waitForEvent('close', { timeout: 300_000 })
  await o.getByRole('button', { name: 'Zainstaluj i otwórz ponownie' }).click()
  await Promise.race([koniec, o.getByRole('alert').innerText({ timeout: 300_000 }).then((t) => { throw new Error(t) }, () => koniec)])
  let po = przed
  for (let i = 0; i < 90 && po === przed; i++) { await spij(2); try { po = wersja() } catch { /* instalator właśnie podmienia pliki */ } }
  assert.notEqual(po, przed, 'wersja się nie zmieniła')
  // Pierwsze otwarcie bywa wolne, bo system sprawdza nową aplikację.
  for (let i = 0; i < 60 && !dziala(); i++) await spij(1)
  assert.ok(dziala(), 'nowa wersja sama się nie otworzyła')
  await spij(5)
  zamknij()
  for (let i = 0; i < 20 && dziala(); i++) await spij(1)
  assert.ok(!dziala(), 'program został włączony po zamknięciu')
  console.log(`${przed} → ${po}`)
} else await app.close()
;[app, o] = await wlacz()
await o.getByRole('button', { name: 'Ustawienia', exact: true }).click()
await o.locator('.dzialy').getByText('Zbór Przykładowy').waitFor()
await o.locator('.dzialy').getByText(`Wersja ${wersja()}`).waitFor()
await o.screenshot({ path: join(kat, '5-po-ponownym-otwarciu.png') })
await app.close()
console.log('OK')
