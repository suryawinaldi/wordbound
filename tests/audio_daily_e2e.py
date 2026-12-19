from playwright.sync_api import sync_playwright,expect
import os
url=os.getenv('HUNT_BASE_URL','http://localhost:5173')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 decks=[]
 for _ in range(2):
  t=b.new_page(viewport={"width":320,"height":568})
  t.set_default_timeout(8000)
  t.goto(url)
  t.get_by_text("Tantangan harian",exact=True).click()
  t.locator(".active-clue").wait_for()
  decks.append(t.evaluate("JSON.parse(sessionStorage.getItem('hero-hunt.session.v1')).heroIds"))
 assert decks[0]==decks[1]
 t.goto(url+'/play/audio')
 t.get_by_label('Pengaturan suara').click()
 t.locator('input[type=range]').first.fill("55")
 t.get_by_label('Pengaturan suara').click()
 t.get_by_label("Matikan suara").click()
 t.reload()
 t.get_by_label("Aktifkan suara",exact=True).click()
 expect(t.locator('input[type=range]').first).to_have_value("55")
 for i in range(5):
  t.get_by_text("Putar suara",exact=True).click()
  t.get_by_text("Putar ulang",exact=True).wait_for()
  if i==1:
   t.reload()
   t.get_by_text("Putar suara",exact=True).click()
   t.get_by_text("Putar ulang",exact=True).wait_for()
  name=t.evaluate("JSON.parse(sessionStorage.getItem('hunt.audio.session')).deck["+str(i)+"].name")
  t.get_by_label("Nama hero").fill(name)
  t.get_by_text("Tebak",exact=True).click()
  t.get_by_text("Ronde berikutnya" if i<4 else "Lihat hasil",exact=True).click()
 t.get_by_text("5 dari 5 hero tertebak").wait_for()
 print("Daily, volume, mute, audio playback + reload 5/5 OK")
