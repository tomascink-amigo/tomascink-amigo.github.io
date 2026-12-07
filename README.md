# Web skautského střediska Rotunda Hradec Králové

Jednoduchý statický web (čisté HTML5, CSS a vanilla JavaScript, bez build kroku) připravený pro hostování zdarma na **GitHub Pages**.

## Struktura projektu
- `index.html` – kompletní jednostránkový web včetně fotogalerie a Lightboxu
- `assets/` – lokálně uložené fotky, znaky oddílů, logo města a dokumenty
- `google-apps-script.js` – kód pro automatické načítání fotoalb z Google Disku

---

## Jak zapojit dynamickou fotogalerii z Google Disku (10 kroků)

1. Na Google Disku vytvořte hlavní složku pro webovou galerii (např. `Rotunda – Fotogalerie web`).
2. Klikněte na hlavní složku pravým tlačítkem → **Sdílet** → v sekci *Obecný přístup* nastavte **Kdokoli s odkazem** a roli **Čtenář**.
3. Do hlavní složky vytvářejte podsložky pro jednotlivá alba (pro řazení od nejnovějšího doporučujeme názvy typu `2026-07 Letní tábor Kačerov` nebo `2026-10-12 Výprava Nová Paka`) a nahrajte do nich fotky (JPG/PNG/WebP).
4. Otevřete hlavní složku v prohlížeči a zkopírujte její **ID z adresního řádku** (text za `/folders/`, např. `1AbCdeFgHiJkLmNoPqRsTuVwXyZ`).
5. Otevřete [script.google.com](https://script.google.com/) a klikněte na **Nový projekt**.
6. Smažte výchozí kód, vložte celý obsah souboru [`google-apps-script.js`](google-apps-script.js) a na začátku kódu nahraďte `"SEM_VLOZTE_ID_HLAVNI_SLOZKY"` za zkopírované ID složky.
7. Projekt uložte (ikona diskety nebo `Ctrl+S`), vpravo nahoře klikněte na **Nasadit → Nové nasazení**.
8. Klikněte na ozubené kolečko u *Vybrat typ* → zvolte **Webová aplikace**, nastavte *Spustit jako:* **Já** a *Kdo má přístup:* **Kdokoli**, a klikněte na **Nasadit** (při prvním spuštění povolte přístup k Google Disku).
9. Zkopírujte vygenerovanou adresu **Webová aplikace (URL)** (končí na `/exec`).
10. V souboru [`index.html`](index.html) najděte proměnnou `const GALLERY_API_URL = "";`, vložte adresu mezi uvozovky, uložte a nahrajte změnu do repozitáře (GitHub Pages web automaticky aktualizuje).

> **Tip:** Nové fotky pak stačí kdykoli jen nahrát do nové podsložky na Google Disku – web je sám zobrazí bez jakýchkoli zásahů do kódu (mezipaměť se obnovuje každých 10 minut).
