#!/usr/bin/env python3
"""Build Ọrọ̀.
   dist/Oro.html             single self-contained file (portable)
   mac/Ọrọ̀/                  the Mac install: Ọrọ̀.html + Ọrọ̀.app + app/ (css, js, vendor, icon) + README
   docs/                     the hosted copy for iPhone and iPad (GitHub Pages serves this folder)
"""
import base64, hashlib, json, os, pathlib, re, shutil, unicodedata, urllib.parse

NAME = unicodedata.normalize('NFC', 'Ọrọ̀')   # Ọrọ̀ (file names are written in NFC)
SLUG = 'oro'

root = pathlib.Path(__file__).parent
src = root / "src"
html = (src / "index.html").read_text()
css = "".join(p.read_text() for p in sorted((src / "css").glob("*.css")))   # joined in name order, so later files win ties
def two_looks(css):
    """`@oro` and `@classic` in front of a rule (or of a block whose braces start in the first column) keep it to one look.
    :where() adds no weight, so where a rule sits in the files still decides what wins, as if it had no mark."""
    where = {"oro": ':where(:root:not([data-look="classic"]))', "classic": ':where(:root[data-look="classic"])'}
    css = re.sub(r"(?m)^@(oro|classic) \{$", lambda m: where[m.group(1)] + " {", css)
    css = re.sub(r"(?m)^@(oro|classic) (.+\})$", lambda m: f"{where[m.group(1)]} {{ {m.group(2)} }}", css)
    assert not re.search(r"(?m)^\s*@(oro|classic)\b", css), "an @oro or @classic rule isn't on one line or in a block"
    return css
def dark_once(css):
    """`@dark { … }` holds a look's dark colours, written once. It becomes two rules: one for a device set to dark
    (unless Light is chosen in Settings), one for Dark chosen in Settings. `@dark [data-look="classic"] { … }` does the
    same for that look."""
    def both(m):
        look, body = m.group(1).strip(), m.group(2)
        return (f'@media screen and (prefers-color-scheme: dark) {{ :root{look}:not([data-theme="light"]) {{{body}}} }}\n'
                f'@media screen {{ :root{look}[data-theme="dark"] {{{body}}} }}')
    out = re.sub(r"^@dark\b([^{]*)\{([^{}]*)\}", both, css, flags=re.M)
    assert not re.search(r"^@dark\b", out, flags=re.M), "an @dark block was not expanded"
    return out
css = two_looks(dark_once(css))
js_files = sorted((src / "js").glob("*.js"))
js = "\n".join(p.read_text() for p in js_files)
def classic_script(mod, name, meta_urls, sets):
    """PDF.js ships only as JavaScript modules, which Chrome won't load from file:// (the Mac's folder copy) and which can't
    run from text the way Ọrọ̀ carries the reader inline. So each module becomes a plain script: wrapped in its own
    function (nothing leaks into Ọrọ̀'s globals), its closing `export {…}` dropped (it already sets globalThis.pdfjsLib
    or globalThis.pdfjsWorker, which Ọrọ̀ uses), and `import.meta.url`, which a plain script can't say, replaced with the
    page's address (it's only used by code for Node.js and for image decoders Ọrọ̀ never loads). Every step is checked,
    so a new PDF.js version that changes shape stops the build instead of breaking PDF imports."""
    assert mod.count("import.meta.url") == meta_urls, f"{name}: import.meta.url {mod.count('import.meta.url')} times, expected {meta_urls}"
    assert f"globalThis.{sets}=" in mod, f"{name}: doesn't set globalThis.{sets}"
    tail = re.search(r"export\s*\{[^{}]*\};?\s*$", mod)
    assert tail and len(re.findall(r"(?<![\w$.])export\s*\{", mod)) == 1, f"{name}: expected one export list, at the end"
    assert not re.search(r"(?<![\w$.\"'`])import\s*[{*\"']|(?<![\w$.\"'`])import\s+[\w$]+\s+from", mod), f"{name}: has a static import"
    body = mod[:tail.start()].replace("import.meta.url", "globalThis.location.href")
    return f'(function(){{"use strict";\n{body}\n}})();\n'

vend = root / "vendor" / "pdfjs"   # see vendor/pdfjs/VERSION.txt
pdfjs = classic_script((vend / "pdf.min.mjs").read_text(), "pdf.min.mjs", 2, "pdfjsLib")
worker = classic_script((vend / "pdf.worker.min.mjs").read_text(), "pdf.worker.min.mjs", 2, "pdfjsWorker")
BUILD = hashlib.sha256((js + css + html + pdfjs + worker).encode()).hexdigest()[:7]   # shown in Settings, so you can tell which version a device runs
js = js.replace("__BUILD__", BUILD)
safe = lambda s: s.replace("</script", "<\\/script").replace("</SCRIPT", "<\\/SCRIPT")

# Inline the theme fonts (assets/fonts) and the Ọ mark (assets/mark.svg, drawn by tools/make_icon.py): nothing is fetched at run time
mark = "data:image/svg+xml," + urllib.parse.quote((root / "assets" / "mark.svg").read_text())
font = lambda m: "data:font/woff2;base64," + base64.b64encode((root / "assets" / "fonts" / f"{m.group(1)}.woff2").read_bytes()).decode()
css = re.sub(r"__FONT_([a-z0-9-]+)__", font, css).replace("__MARK_SVG__", mark)
# The cloth, also inlined: the àdìrẹ cloth panel (a picture) and the kente strip (one drawn repeat)
css = css.replace("__KENTE__", "data:image/svg+xml," + urllib.parse.quote((root / "assets" / "kente.svg").read_text()))
css = css.replace("__CLOTH__", "data:image/webp;base64," + base64.b64encode((root / "assets" / "adire-panel.webp").read_bytes()).decode())
html = html.replace("__MARK_SVG__", mark)
assert "__KENTE" not in css and "__CLOTH" not in css
assert "__" + "FONT" not in css and "__MARK" not in css + html

# ---- single file ----
single = (html.replace("<!--__STYLES__-->", f"<style>\n{css}\n</style>")
              .replace("<!--__SCRIPTS__-->",
                       f'<script type="text/plain" id="vendor-pdfworker">{safe(worker)}</script>\n'
                       f'<script type="text/plain" id="vendor-pdfjs">{safe(pdfjs)}</script>\n'
                       f'<script>\n{safe(js)}\n</script>'))
(root / "dist").mkdir(exist_ok=True)
(root / "dist" / "Oro.html").write_text(single)

# ---- Mac folder ----
out = root / "mac" / NAME
if out.exists(): shutil.rmtree(out)
app = out / "app"
(app / "vendor").mkdir(parents=True)
(app / f"{SLUG}.css").write_text(css)
(app / f"{SLUG}.js").write_text(js)
(app / "vendor" / "pdf.min.js").write_text(pdfjs)
(app / "vendor" / "pdf.worker.min.js").write_text(worker)
shutil.copy(root / "launcher" / "icon.png", app / "icon.png")
multi = (html.replace("<!--__STYLES__-->", f'<link rel="stylesheet" href="app/{SLUG}.css">')
             .replace("<!--__SCRIPTS__-->", f'<script src="app/{SLUG}.js"></script>'))
(out / f"{NAME}.html").write_text(multi)
shutil.copy(root / "README.md", out / "README.md")

# Ọrọ̀.app: a tiny launcher bundle that opens Ọrọ̀.html in its own browser window
contents = out / f"{NAME}.app" / "Contents"
(contents / "MacOS").mkdir(parents=True)
(contents / "Resources").mkdir()
shutil.copy(root / "launcher" / "Info.plist", contents / "Info.plist")
shutil.copy(root / "launcher" / "Oro", contents / "MacOS" / "Oro")
os.chmod(contents / "MacOS" / "Oro", 0o755)
shutil.copy(root / "launcher" / "oro.icns", contents / "Resources" / "oro.icns")

# ---- hosted copy for the iPhone Home Screen (GitHub Pages: main branch, /docs) ----
web = root / "docs"
if web.exists(): shutil.rmtree(web)
(web / "app" / "vendor").mkdir(parents=True)
(web / "icons").mkdir()
(web / "app" / f"{SLUG}.css").write_text(css)
(web / "app" / f"{SLUG}.js").write_text(js)
(web / "app" / "vendor" / "pdf.min.js").write_text(pdfjs)
(web / "app" / "vendor" / "pdf.worker.min.js").write_text(worker)
for png in (root / "assets" / "web-icons").glob("*.png"): shutil.copy(png, web / "icons" / png.name)
csp_mac = html.split('content="default-src', 1)[1].split('"', 1)[0]
csp_web = ("'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
           "font-src data:; connect-src https://api.anthropic.com http://127.0.0.1:47321; manifest-src 'self'; worker-src 'self'; form-action 'none'; base-uri 'none'")
head = (f'<meta name="robots" content="noindex, nofollow">\n'
        f'<link rel="manifest" href="manifest.webmanifest">\n'
        f'<link rel="apple-touch-icon" href="icons/icon-180.png">\n'
        f'<meta name="apple-mobile-web-app-capable" content="yes">\n'
        f'<meta name="mobile-web-app-capable" content="yes">\n'
        f'<meta name="apple-mobile-web-app-title" content="{NAME}">\n'
        f'<meta name="apple-mobile-web-app-status-bar-style" content="default">\n'
        f'<meta name="theme-color" content="#F6F3EA" media="(prefers-color-scheme: light)">\n'
        f'<meta name="theme-color" content="#0C1713" media="(prefers-color-scheme: dark)">\n')
page = (html.replace('content="default-src' + csp_mac + '"', 'content="default-src ' + csp_web + '"')
            .replace("<!--__STYLES__-->", head + f'<link rel="stylesheet" href="app/{SLUG}.css">')
            .replace("<!--__SCRIPTS__-->", f'<script src="app/{SLUG}.js"></script>'))
assert csp_web in page
(web / "index.html").write_text(page)
# the privacy policy, linked from Settings › Appearance and privacy (src/privacy.html; same fonts and mark, nothing fetched)
privacy = re.sub(r"__FONT_([a-z0-9-]+)__", font, (src / "privacy.html").read_text()).replace("__MARK_SVG__", mark)
assert "__" + "FONT" not in privacy and "__MARK" not in privacy
(web / "privacy.html").write_text(privacy)
(web / "manifest.webmanifest").write_text(json.dumps({
    "name": NAME, "short_name": NAME, "description": "Ọrọ̀ is Yoruba for wealth. Know your wealth. Keep it close.",
    "start_url": "./", "scope": "./", "display": "standalone", "background_color": "#F6F3EA", "theme_color": "#0B5D3B",
    "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
              {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png"}]}, ensure_ascii=False, indent=1))
files = ["./", "index.html", f"app/{SLUG}.css", f"app/{SLUG}.js", "app/vendor/pdf.min.js", "app/vendor/pdf.worker.min.js",
         "privacy.html", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"]
version = hashlib.sha256((page + css + js + privacy).encode()).hexdigest()[:12]
(web / "sw.js").write_text(f"""/* Ọrọ̀ offline cache: always tries the network first, so updates show up right away; falls back to the cached copy offline. */
const CACHE = 'oro-{version}';
const FILES = {json.dumps(files)};
self.addEventListener('install', e => {{ e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, {{ cache: 'reload' }})))).then(() => self.skipWaiting())); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const fresh = req.mode === 'navigate' ? new Request(req.url, {{ cache: 'no-cache', credentials: 'same-origin' }}) : new Request(req, {{ cache: 'no-cache' }});
  e.respondWith(fetch(fresh).then(res => {{ if (res.ok) {{ const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }} return res; }})
    .catch(() => caches.match(req, {{ ignoreSearch: true }}).then(r => r || caches.match('index.html'))));
}});
""")
(web / ".nojekyll").write_text("")

size = sum(p.stat().st_size for p in app.rglob('*') if p.is_file()) / 1024
print(f"single: {(root/'dist'/'Oro.html').stat().st_size/1024:.0f} KB; mac app: {size:.0f} KB; web: {sum(p.stat().st_size for p in web.rglob('*') if p.is_file())/1024:.0f} KB; js {len(js)//1024} KB")
