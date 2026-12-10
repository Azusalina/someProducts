# What is it?

A Windows-friendly version of the local toolkit, based on toolkit commit
`6d8e098`. It previews Markdown/TeX, edits PDF pages, combines photos, converts
files, generates JS/MJS flowchart SVGs, and includes optional URL-audio and Scribd
PDF tools. Use Firefox, Edge or Chrome. See [description.md](description.md) for
architecture, supported formats, limitations and validation.

# How to use

Requires **Node.js 22.12 or newer**. Open PowerShell in this directory:

```powershell
npm.cmd ci
npm.cmd run ffmpeg:setup
npm.cmd run doctor
npm.cmd start
```

Open **http://127.0.0.1:4177**. Using `npm.cmd` avoids PowerShell's restrictions
on the separate `npm.ps1` wrapper. You can also double-click `start.cmd` after
installation. Keep that console open; Ctrl+C stops toolkit. If another toolkit
already uses this port, run `npm.cmd start -- --port 4178`.

**JS / MJS → SVG** works directly in Firefox/Edge/Chrome without installing a
second browser. Choose a file or paste code, generate the preview, edit the
filename and download SVG. **PDF pages** and **Photos to PDF** also run in your
browser. Each tab keeps its own input. **Customize tools** remembers hidden tools
and their order. **Zen mode** focuses the document; Esc exits.

For saved Markdown or TeX, enter a Windows path such as
`C:\Users\Alice\Documents\notes.md`. Paths with spaces, quoted Explorer paths,
`~/Documents/notes.md` and `~\Documents\notes.md` are supported. Saving changes in
your editor updates the preview. Use the explicit PDF export button to download.

Markdown PDF export and Markdown Mermaid diagrams require a server-side browser.
Windows Edge, Chrome and Chromium are detected in their usual installation
folders, independently of your default browser. If none is available:

```powershell
npm.cmd run browser:setup
```

Or set an explicit browser path before starting:

```powershell
$env:TOOLKIT_CHROMIUM = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm.cmd start
```

Audio/video processing uses **only this project's FFmpeg and ffprobe** in
`tools/ffmpeg/win32-x64/bin`. `npm.cmd run ffmpeg:setup` downloads and verifies
both programs; system PATH and external FFmpeg overrides are not used. Windows
x64 and Linux x64 builds are supported. Re-run setup to replace the local build.
The binaries are intentionally excluded from Git, so run setup after cloning.

Optional converters require Python **3.12+**. The setup launcher finds `python`,
`python3` or the Windows `py -3` launcher. It creates project-local environments
and does not require activation:

```powershell
npm.cmd run formats:setup
npm.cmd run pdfmd:setup
npm.cmd run media:setup
```

These enable photo/TIFF/DNG conversion, PDF → Markdown, and URL audio respectively.
Audio outputs include ALAC/M4A, FLAC and WAV; video includes ProRes HQ/MOV. Select
a local file, output format and filename, then convert/download. Originals remain
unchanged. Linear DNG export cannot recover camera sensor data from a JPEG.

For Scribd PDF support, place the supplied downloader checkout under
`src/scribd-downloader`, then run `npm.cmd run scribd:setup`. Install matching
ChromeDriver and set `TOOLKIT_CHROMEDRIVER` to its executable if it is not on PATH.
Paste a Scribd document URL and generate a local preview/download link. Access
restrictions or browser verification can prevent export; errors are shown.

For TeX install MiKTeX/TeX Live (XeLaTeX). OMR preparation additionally needs
Poppler, Pillow and NumPy. Optional tool paths can be set using `TOOLKIT_PYTHON`,
`TOOLKIT_TEX_ENGINE`, `TOOLKIT_PDFINFO`, `TOOLKIT_PDFIMAGES` and
`TOOLKIT_PDFTOPPM`. Poppler can also be placed in `tools/poppler/bin`.
`npm.cmd run doctor` reports detected tools without installing anything.

Login startup is optional:

```powershell
npm.cmd run autostart:install
npm.cmd run autostart:remove
```

On Windows this manages a current-user Startup entry; it requires Windows Script
Host and does not require administrator access. On Linux the fork uses its own
`toolkit-win.service`, preserving the original toolkit service. Startup installation
does not start a second server immediately. To remove the product, remove login
startup, stop its console and delete this directory. Documents and downloads
outside the project are retained.

On Linux use `npm` instead of `npm.cmd`; the same web application and optional
setup commands work. KDE native desktop integration is a separate Linux product
and is not installed by this Windows-oriented fork.


**URL audio:** choose the listed items and MP3/FLAC/original, then download.
Progress shows the background download and conversion stages; **Cancel** stops
the task. The ready link downloads directly through your browser and stays
available for 15 minutes, including retries. **Check progress** reconnects after
a temporary status connection failure in the same page. Source limit: 1 GiB per
item; result: 2 GiB; processing: 60 minutes; temporary working space: up to 4 GiB
per active task. FLAC can be much larger than the source; choose original audio
to avoid re-encoding or MP3 for a smaller file.


**Word / Excel to PDF:** select a `.doc`, `.docx`, `.xls` or `.xlsx` file, set the
PDF filename, then **Convert to PDF**. Review pages in the right-hand preview and
click **Download PDF** to save. Excel defaults to **Keep print settings**;
**One page per sheet** includes hidden sheets and ignores print ranges. Each
browser tab has its own file and result. **Cancel** stops the conversion.
Input and output limit: 100 MB each; processing limit: 3 minutes.

Install [LibreOffice](https://www.libreoffice.org/download/download-libreoffice/)
with Writer and Calc for this optional tool. Linux packages: `libreoffice-fresh`
on Arch, or `libreoffice-writer libreoffice-calc` on Debian/Ubuntu/Fedora.
LibreOffice is already installed on this development machine. Windows detects
`C:\Program Files\LibreOffice\program\soffice.com` (preferred for headless
conversion) and `soffice.exe`; Linux searches PATH. If installed elsewhere, set
`TOOLKIT_LIBREOFFICE` to the executable before starting toolkit. For PowerShell:

```powershell
$env:TOOLKIT_LIBREOFFICE = 'C:\Program Files\LibreOffice\program\soffice.com'
npm.cmd start
```

Keep the fonts used by the document installed for the closest PDF layout.


Markdown preview and PDF export render common HTML both inside table cells and
outside tables: `<br>`, `<span>`, `<div>`, `<p>`, lists, `<sub>`/`<sup>`, and native
HTML tables with `rowspan`/`colspan`. Inline colors, fonts, spacing, borders,
dimensions and alignment are supported. For example, write
`| Label | First<br>Second |` in a Markdown table row. Local HTML `<img>` sources
use the same relative-image rules as Markdown images. Wrap HTML in backticks or
a fenced code block when you want to display its source literally.


In **URL audio**, **Download filename** sets the audio filename (or ZIP name for
multiple items). Leave it empty to use the source name. The correct extension is
added automatically. You can edit the name after the audio is ready and use the
same download link again without another conversion.

Use the top-right **Light mode / Dark mode** button to switch the interface and
Markdown preview. Your browser remembers the choice. PDF paper color remains a
separate export setting.

Markdown math supports inline `$E=mc^2$` or `\(E=mc^2\)`, display `$$...$$` or
`\[...\]`, and fenced `math` blocks. For example:

```markdown
$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$
```

Formulas render in the live preview and exported PDF, including Markdown tables.
Use backticks/code fences for literal syntax and `\$` for a literal dollar sign.
See [examples/math.md](examples/math.md) for more examples.

Use **Page breaks** beside Zen mode to switch between continuous reading and
actual paper pages with print margins. A4 is the default; the existing paper and
background selectors also update this preview. Saved-file changes update the
pages automatically. The switch stays local to the current page, works with
Source/Zen, and starts off. Paged preview needs the same Edge/Chrome/Chromium
installation as PDF export; continuous Markdown/math preview works without it.

Use **Edit layout** to select a rendered text block, image or table. Its **Drag**
handle moves it; **Move up / Move down** changes document order. X/Y are offsets
in millimetres. Images and tables have a **Resize** handle and width (%) / height
(mm) controls; image corner resizing keeps the natural aspect ratio unless a
height was explicitly set. **Start new page** controls which content begins the
next page; **Keep with next** avoids separating adjacent content. The left pane is editable and the right pane shows the actual
PDF after each completed edit. Narrow windows stack the two panes. **Export PDF**
downloads the result.

Toolkit automatically saves layout adjustments to a local JSON file. Reopening
the same Markdown path and content restores them, including after a restart.
Use **Saved layouts** to see the storage directory, browse saved versions and
delete a record. **Reset selected** clears the selection’s adjustments.
**Reset layout** restores the original order and removes this version’s record.

To put a persistent page boundary in your Markdown, place `<!-- pagebreak -->`
(or `\newpage`) on its own line outside code. SVG can be a relative image
(`![Diagram](drawing.svg)`), an HTML `<img>`, inline `<svg>...</svg>`, or a fenced
`svg` block. SVG should be self-contained: embed images/fonts instead of linking
external resources. See [examples/layout.md](examples/layout.md).

Use `[content](#Title Link)` to jump to `## Title Link` in the exported PDF.
The generated anchor `[content](#title-link)` also works. Each outline entry's
**Copy link** button copies its exact Markdown link, including duplicate/CJK
heading IDs. Links work in the continuous preview, paginated preview and the
exported PDF. `#Subtitle` also resolves a matching heading label.
