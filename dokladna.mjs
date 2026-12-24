// Dłuższe przejście przez zainstalowaną aplikację na Windows, na wymyślonych osobach: node dokladna.mjs instalator.exe. Zrzuty i pliki w proba/.
// „pulpit-…” to zrzuty całego ekranu, reszta to samo okno aplikacji. Nieudany krok nie przerywa próby, tylko kończy ją błędem.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { _electron } from 'playwright-core'

const kat = resolve('proba'), instalator = resolve(process.argv[2])
mkdirSync(kat, { recursive: true })
const spij = (s) => new Promise((ok) => setTimeout(ok, s * 1000))
const ps = (t) => execFileSync('powershell', ['-NoProfile', '-Command', t]).toString().trim()
const MYSZ = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; Add-Type 'using System;using System.Runtime.InteropServices;public class M{[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern void mouse_event(uint f,int x,int y,uint d,UIntPtr e);}'; [void][M]::SetProcessDPIAware();`
const pulpit = (n) => ps(`${MYSZ} $r=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $r.Width,$r.Height; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size); $b.Save('${join(kat, `pulpit-${n}.png`)}')`)
const wyniki = []
const krok = async (n, f) => {
  try { await f(); wyniki.push(`OK    ${n}`) } catch (e) { wyniki.push(`BŁĄD  ${n}: ${e.message.split('\n').slice(0, 4).join(' | ')}`); process.exitCode = 1; try { pulpit(`blad-${wyniki.length}`) } catch { /* zrzut to dodatek */ } }
  console.log(wyniki.at(-1))
}

try { ps('Set-DisplayResolution -Width 1920 -Height 1080 -Force') } catch { /* zostaje rozdzielczość komputera */ }
await spij(2)
const exe = join(process.env.LOCALAPPDATA, 'Programs/grafik-zebran/Grafik na zebrania.exe')
await krok('instalator z oknem, jak po dwukrotnym kliknięciu', async () => {
  spawn(instalator, { detached: true, stdio: 'ignore' }).unref()
  await spij(4)
  pulpit('1-instalator')
  const jest = () => ps(`(Get-Process 'Grafik na zebrania' -ErrorAction SilentlyContinue | Where-Object MainWindowTitle | Measure-Object).Count`) !== '0'
  for (let i = 0; i < 60 && !jest(); i++) await spij(2)
  assert.ok(jest(), 'aplikacja otwiera się sama po instalacji')
  await spij(5)
  pulpit('2-po-instalacji')
})
await krok('skróty na pulpicie i w menu Start', () => {
  const s = ps(`Get-ChildItem ([Environment]::GetFolderPath('Desktop')),([Environment]::GetFolderPath('Programs')) -Recurse -Filter 'Grafik*.lnk' | ForEach-Object FullName`).split(/\r?\n/).filter(Boolean)
  console.log(s)
  assert.equal(s.length, 2)
})
try { execFileSync('taskkill', ['/F', '/IM', 'Grafik na zebrania.exe']) } catch { /* nie działa */ }
await spij(2)

let app, o
const wlacz = async () => {
  app = await _electron.launch({ executablePath: exe })
  o = await app.firstWindow()
  o.setDefaultTimeout(15_000)
  o.on('pageerror', (e) => { wyniki.push(`BŁĄD  strona: ${e.message}`); process.exitCode = 1 })
}
const zrzut = (n) => o.screenshot({ path: join(kat, `${n}.png`) })
const menu = (n) => o.locator('.bok').getByRole('button', { name: n, exact: true }).click()
const dzial = async (n) => { await menu('Ustawienia'); await o.locator('.dzialy').getByRole('button', { name: n }).click() }
const zapisDo = (p) => app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }) }, p)
const wybor = (p) => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] }) }, p)
const pdf = async (n) => { const p = join(kat, n); await zapisDo(p); await o.getByRole('button', { name: 'Zapisz PDF', exact: true }).click(); await o.getByText('PDF zapisany').waitFor(); assert.equal(readFileSync(p).subarray(0, 5).toString(), '%PDF-') }

await wlacz()
await krok('pierwsze otwarcie i osoby', async () => {
  await zrzut('01-start')
  await o.getByLabel('Nazwa zboru').fill('Zbór Przykładowy')
  await o.getByLabel('Początek zebrania').fill('13:00')
  await o.getByRole('button', { name: 'Zaczynam od zera' }).click()
  await menu('Osoby')
  await o.locator('#nowa-osoba').fill('Piotr Mazur,Tomasz Wrona,Jan Sikora,Michał Dudek,Karol Baran,Filip Lis,Daniel Górski,Igor Pawlak,Szymon Kot,Wiktor Sroka,Oskar Bielak,Leon Czajka,Hubert Nowicki,Norbert Kania,Emil Rak,Robert Wilk,Adam Zieliński'.replaceAll(',', '\n'))
  await o.locator('#nowa-osoba').press('Enter')
  await o.locator('.lista li').getByText('Szymon Kot').click()
  await o.locator('#od').fill('2027-01-10')
  await o.locator('#do').fill('2027-01-20')
  await o.locator('#komentarz').fill('wyjazd')
  await o.locator('.nieobecnosc button').click()
  await zrzut('02-osoby')
})
await krok('polskie litery z klawiatury (AltGr) i Ctrl+V', async () => {
  await o.locator('#komentarz').pressSequentially('żółć ąęśćńź')
  assert.equal(await o.locator('#komentarz').inputValue(), 'żółć ąęśćńź')
  await o.keyboard.press('Control+A'); await o.keyboard.press('Control+X'); await o.keyboard.press('Control+V')
  assert.equal(await o.locator('#komentarz').inputValue(), 'żółć ąęśćńź')
  await o.locator('#komentarz').fill('')
})
await krok('zadania', async () => {
  await menu('Zadania')
  for (const z of ['Przewodniczący', 'Modlitwa początkowa', 'Lektor', 'Modlitwa końcowa', 'Wideo', 'Audio', 'Mikrofony', 'Porządkowy Zoom', 'Audytorium', 'Hol']) { await o.locator('.lista li').getByText(z, { exact: true }).click(); await o.locator('.wszyscy input').click() }
  await o.locator('.lista li').getByText('Prowadzący', { exact: true }).click()
  await o.locator('#stala').selectOption({ label: 'Adam Zieliński' })
  await zrzut('03-zadania')
})
await krok('grafik na styczeń, prawdziwe tytuły z jw.org', async () => {
  await menu('Grafik')
  await o.getByRole('button', { name: 'Styczeń 2027' }).click()
  await o.getByRole('button', { name: 'Ułóż grafik', exact: true }).click()
  await o.getByRole('button', { name: 'Pobierz tytuły Strażnicy' }).click()
  await o.getByText('Tytuły i pieśni ze Strażnicy wpisane.').waitFor({ timeout: 60_000 })
  assert.ok(await o.getByLabel('Tytuł Strażnicy, 2027-01-10').inputValue())
  for (const d of ['03', '10', '17']) { await o.locator(`[id="2027-01-${d}/mowca#0"]`).fill('Konrad Jeleń'); await o.getByLabel(`Temat i numer wykładu, 2027-01-${d}`).fill('Przykładowy wykład (12)') }
  await zrzut('04-grafik')
})
await krok('dymek „dlaczego”', async () => {
  await o.locator('[id="2027-01-17/lektor#0"]').hover()
  await o.locator('.dymek').waitFor()
  await zrzut('05-dymek')
  await o.getByRole('button', { name: 'Zobacz dlaczego' }).click()
  await zrzut('06-dlaczego')
  await o.getByRole('button', { name: 'Wróć' }).click()
})
await krok('niedziele specjalne', async () => {
  await o.locator('[id="2027-01-24/dzien"]').click()
  await o.getByLabel('Nie ma zebrania').check()
  await o.locator('#napis-dnia').fill('Zgromadzenie obwodowe')
  await o.locator('[id="2027-01-31/dzien"]').click()
  await o.getByLabel('Wizyta nadzorcy obwodu').check()
  await zrzut('07-specjalne')
})
await krok('nieobecność i zastępstwo', async () => {
  const kto = await o.locator('[id="2027-01-10/lektor#0"]').innerText()
  await menu('Osoby')
  await o.locator('.lista li').getByText(kto, { exact: true }).click()
  await o.locator('#od').fill('2027-01-10'); await o.locator('#do').fill('2027-01-10')
  await o.locator('.nieobecnosc button').click()
  await menu('Grafik')
  await o.getByRole('button', { name: 'Wymień tylko te osoby' }).click()
  await o.getByText(`Wcześniej: ${kto}`).waitFor()
  assert.notEqual(await o.locator('[id="2027-01-10/lektor#0"]').innerText(), kto)
})
await krok('PDF', () => pdf('grafik.pdf'))
await krok('na Windows nie ma SMS-ów', async () => { assert.equal(await o.getByText('Powiadom SMS-em').count(), 0) })
await krok('mały laptop 1366 × 768 i największe litery', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1366, height: 728 }))
  await spij(1); await zrzut('08-maly-laptop')
  await dzial('Wygląd'); await o.getByLabel('Największa').check(); await o.getByLabel('Ciemny').check()
  await spij(1); pulpit('najwieksze-ciemne')
  await menu('Grafik'); await spij(1); pulpit('najwieksze-grafik')
  await dzial('Wygląd'); await o.getByLabel('Zwykła').check(); await o.getByLabel('Jasny').check()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].maximize())
  await menu('Grafik'); await spij(1)
  pulpit('3-cale-okno')
})
await krok('szablon z Worda', async () => {
  await wybor(resolve('tabela.docx'))
  await menu('Szablony')
  await o.getByRole('button', { name: 'Wgraj PDF lub Word' }).click()
  await o.locator('.arkusz canvas').first().waitFor()
  await spij(2); await zrzut('11-word')
})
await krok('kopia z hasłem: zapis i powrót', async () => {
  const k = join(kat, 'kopia.grafikkopia')
  await zapisDo(k); await wybor(k)
  await dzial('Dane i kopie')
  await o.locator('#haslo-kopii').fill('haslo-do-proby')
  await o.getByRole('button', { name: 'Zapisz jedną kopię' }).click()
  await o.getByText('Kopia zapisana.').waitFor()
  await dzial('Kartka'); await o.getByLabel('Nazwa zboru').fill('Zmieniona nazwa')
  await dzial('Dane i kopie'); await o.locator('#haslo-odczytu').fill('haslo-do-proby')
  await o.getByRole('button', { name: 'Wczytaj kopię z pliku' }).click()
  await o.getByText('Dane przywrócone.').waitFor()
  await zrzut('12-kopie')
  await dzial('Kartka'); assert.equal(await o.getByLabel('Nazwa zboru').inputValue(), 'Zbór Przykładowy')
})
await krok('małe okno i prawdziwe przeciągnięcie pliku myszą do przeglądarki', async () => {
  writeFileSync(join(kat, 'cel.html'), `<meta charset="utf-8"><title>Cel</title><body style="font:40px sans-serif;height:90vh"><p id="p">Upuść plik tutaj</p><script>ondragover=(e)=>e.preventDefault();ondrop=(e)=>{e.preventDefault();const f=e.dataTransfer.files[0];p.textContent='Upuszczono: '+f.name+', '+f.size+' B';document.title='UPUSZCZONO'}</script>`)
  const cel = `file:///${join(kat, 'cel.html').replaceAll('\\', '/')}`
  await app.evaluate(({ shell }) => { shell.openExternal = async () => {} })
  await dzial('Dysk Google')
  await o.locator('#folder').fill('https://drive.google.com/drive/folders/1aB_c-DeFgHiJk')
  await o.locator('#folder').press('Tab')
  await menu('Grafik')
  spawn('cmd', ['/c', 'start', 'msedge', '--no-first-run', '--start-maximized', '--new-window', cel], { detached: true, stdio: 'ignore' }).unref()
  await spij(12)
  const [male] = await Promise.all([app.waitForEvent('window'), o.getByRole('button', { name: 'Wyślij na Dysk' }).click()])
  await male.locator('.plik').waitFor()
  await spij(3)
  await male.screenshot({ path: join(kat, '14-male-okno.png') })
  pulpit('4-przeciaganie-przed')
  const b = await male.locator('.plik').boundingBox()
  const [okno, skala] = await app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop()); return [w.getContentBounds(), screen.getPrimaryDisplay().scaleFactor] })
  const x = Math.round((okno.x + b.x + b.width / 2) * skala), y = Math.round((okno.y + b.y + b.height / 2) * skala)
  ps(`${MYSZ} $z=[UIntPtr]::Zero; [void][M]::SetCursorPos(${x},${y}); Start-Sleep -m 400; [M]::mouse_event(2,0,0,0,$z); Start-Sleep -m 300; for($i=1;$i -le 30;$i++){ [void][M]::SetCursorPos([int](${x}+(500-${x})*$i/30),[int](${y}+(600-${y})*$i/30)); [M]::mouse_event(1,1,0,0,$z); Start-Sleep -m 40 }; Start-Sleep -m 600; [M]::mouse_event(4,0,0,0,$z)`)
  await spij(3)
  pulpit('5-przeciaganie-po')
  assert.ok(ps(`Get-Process msedge | ForEach-Object MainWindowTitle`).includes('UPUSZCZONO'), 'przeglądarka dostała plik')
  await male.getByRole('button', { name: 'Gotowe' }).click()
})
await krok('zapis w folderze programu Dysk Google', async () => {
  const f = join(kat, 'Mój dysk')
  mkdirSync(f, { recursive: true }); await wybor(f)
  await dzial('Dysk Google')
  await o.getByRole('button', { name: 'Wybierz folder' }).first().click()
  await o.getByText(f).waitFor()
  await menu('Grafik')
  await o.getByRole('button', { name: 'Zapisz w folderze Dysku' }).click()
  await o.getByText('Zapisany w folderze').waitFor()
  await zrzut('13-folder-dysku')
  assert.ok(readdirSync(f).some((n) => n.endsWith('.pdf')))
})
await krok('wczytanie starych grafików z Worda i PDF', async () => {
  for (const [plik, ile] of [[resolve('wypelniony.docx'), 6], [join(kat, 'grafik.pdf'), 12]]) {
    await menu('Osoby')
    await o.getByRole('button', { name: 'Wczytaj ze starych grafików' }).click()
    await wybor(plik)
    await o.getByRole('button', { name: 'Wybierz pliki PDF lub Word' }).click()
    await o.locator('.blad, .odczytane li').first().waitFor({ timeout: 30_000 })
    await zrzut(`14-wczytane-${ile}`)
    assert.equal(await o.locator('.blad').count(), 0)
    assert.ok(await o.locator('.odczytane li').count() >= ile)
    await menu('Grafik')
  }
})
await krok('okno zgłoszenia błędu', async () => {
  await o.locator('.bok').getByRole('button', { name: 'Zgłoś błąd lub pomysł' }).click()
  await o.locator('#opis-bledu').fill('Automatyczna próba na Windows. Hubert Nowicki, 600 100 200')
  await o.locator('.podglad-zgloszenia').getByText('[osoba]').waitFor()
  await zrzut('15-zgloszenie')
  if (process.env.ZGLOS === 'true') { await o.getByRole('button', { name: 'Wyślij zgłoszenie' }).click(); await o.getByText('Dziękuję, zgłoszenie dotarło.').waitFor({ timeout: 30_000 }) }
  await o.keyboard.press('Escape')
})
await krok('po zamknięciu program znika, a dane zostają', async () => {
  await app.close()
  await spij(2)
  assert.ok(!execFileSync('tasklist', ['/FI', 'IMAGENAME eq Grafik na zebrania.exe']).toString().includes('Grafik'))
  await wlacz()
  await o.getByRole('button', { name: 'Styczeń 2027' }).click()
  assert.equal(await o.locator('[id="2027-01-17/mowca#0"]').inputValue(), 'Konrad Jeleń')
  await app.close()
})
await krok('ostrzeżenie Windows przy pliku pobranym z internetu', async () => {
  ps(`Set-Content -LiteralPath '${instalator}' -Stream Zone.Identifier -Value "[ZoneTransfer]","ZoneId=3"; explorer.exe '${instalator}'`.replace("explorer.exe", "Start-Process -FilePath explorer.exe -ArgumentList"))
  await spij(10)
  pulpit('6-plik-z-internetu')
})
console.log(`\n${wyniki.join('\n')}`)
writeFileSync(join(kat, 'wyniki.txt'), wyniki.join('\n'))
process.exit()
