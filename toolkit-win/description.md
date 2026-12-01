# Local Toolkit

## Scope and behavior

The first module turns a local `.md` or `.markdown` file into a formatted browser document and a manually downloaded PDF. The app reads the original file; it never edits it. A saved version is checked every 300 ms by default and sent to the browser through an authenticated event stream. Polling the pathname supports ordinary writes and atomic editor saves. Missing files keep the last preview visible with a warning and recover when the same path returns. Opening an invalid new path preserves the current document.

The document preview persists only layout adjustments and their file and revision metadata. Only navigation visibility/order preferences use localStorage; document data does not. Source text, rendered HTML, embedded images, and export PDF bytes live in process/browser memory. HTTP responses use `Cache-Control: no-store`. Export rereads the original saved file at click time. The browser downloads the resulting PDF only after that explicit action. Chromium uses its normal temporary browser profile during export; this is browser infrastructure, not a saved target document. Operating systems and browsers may retain their own process or download metadata.

Each browser page owns an independent document session: file path, watcher, render revisions, current state, event subscribers, and export-in-progress flag. Pages share the loopback server and authentication cookie, but changing a path, losing a file, or rendering Markdown in one page never changes another page's state. Pages watching the same physical file naturally both reflect saved edits to that file. PDF exports run independently across pages and snapshot the respective page's selected file.

Every page load creates a fresh server-side view. Browser history stores only an opaque view ID (no Markdown, path, rendered content, or authentication token), allowing a refresh or duplicated tab to fork the prior selected file while creating an independent watcher. Document state does not use localStorage or sessionStorage; only navigation preferences use localStorage. Disconnected views remain in server memory for up to 30 minutes, then release their watcher and document state; active event streams retain their views. After this expiry or a server restart, a fresh load uses the CLI's initial file, or starts empty. A still-open page reconnecting to an expired view can reopen its current in-memory path. There is no persistent per-tab document history.

A file supplied to the CLI is the initial default for newly opened pages. It does not force already open pages back to that file. Separate toolkit processes and ports remain available, but are no longer needed for independent documents.

## PDF to Markdown

The optional MarkItDown 0.1.8 worker converts uploaded PDFs on the loopback server.
`npm run pdfmd:setup` installs only `markitdown[pdf]==0.1.8` into the ignored
`.venv-markitdown` environment. `TOOLKIT_MARKITDOWN_PYTHON` can select an alternative
Python with the converter installed. No cloud/OCR provider is configured.

The worker disables built-ins and plugins, registers only `PdfConverter`, calls
`convert_local()` with an application-generated local path and reads
`result.markdown`. Socket connection APIs are disabled in the worker. User file
names are never used as a path or polymorphic conversion URI. The PDF header is
checked before conversion. Original files remain untouched; uploaded bytes exist
only in a temporary work directory which is removed on success/error/cancel.
Converted Markdown is returned in memory and displayed with `textContent`.
Instructions and HTML within PDFs remain data, never executed by the UI.

The endpoint requires the existing session cookie and page-view ID. Limits are
25 MB input, 5 MB converted UTF-8 Markdown, 180 seconds, one conversion per view
and two across the process. Cancel, disconnection and server shutdown terminate
the worker. PDF-only operation requires no browser-side Chromium.

This is existing-text extraction, not OCR, image export, or visual reconstruction.
Image-only scans return an explicit OCR-needed message and no empty download.
Complex tables, columns, mathematical notation and PDF reading order may require
manual cleanup. Font ligatures and compatibility characters are left as emitted
by MarkItDown; tests compare Unicode-normalized text without silently normalizing
user output. Compare important conversions with the original authoritative PDF.

Implementation: `src/pdfmd/{worker.py,service.js}`, `public/pdfmd.js`,
`scripts/setup-pdfmd.py`. `npm test` covers real English/CJK PDFs, authenticated
conversion and invalid/no-text inputs; `npm run test:pdfmd` verifies browser
conversion, Markdown download, tool customization and independent page state.

## Customizable navigation

Customize tools exposes visibility checkboxes and earlier/later controls for all
tools, including hidden ones. At least one tool remains visible. Hiding the active
tool selects the first visible tool without clearing any current documents.
Restore defaults returns the standard visibility/order. Preferences are remembered
under `localStorage['toolkit-tools-v1']` as tool IDs in `hidden` and `order` arrays,
shared by tabs at the same local origin. No filenames, Markdown, PDFs or tokens
enter this storage. A new tool added by an update is visible by default. Malformed
or unavailable storage falls back to a usable toolbar; saving failures are shown
in the customization dialog. Hidden tools are a navigation preference, not an
access control or API-disable feature.

## Login startup

`scripts/autostart.py install` creates the current user's
`~/.config/systemd/user/toolkit.service`, enables it for `default.target`, and
uses the current absolute Node.js executable and product directory. It does not
open a browser, require root, alter VPN settings, or change login lingering.
The installer preserves a pre-existing service without its managed marker.
Removal disables/stops only this managed unit and leaves product/document files.
`systemctl --user start/stop/restart toolkit.service` controls the process.
The installer enables the service but leaves start explicit so an existing manual
process can be stopped before handing over port 4177. Reinstall if paths change.

Validation on 2026-10-21: `systemd-analyze --user verify` passed; the service was
enabled and active and HTTP responded at port 4177. The existing manual process
was stopped after verifying its working directory and CLI. Actual logout/login
or reboot validation was not performed.

## Conversion references

- [Microsoft MarkItDown](https://github.com/microsoft/markitdown), pinned local PDF extra 0.1.8.
- The MarkItDown procedural skill informed the PDF-only API, local processing and
  conversion-quality checks: Kassis, T., Agarwal, V., He, Y., Patel, D., & Brueckner,
  A. M. (2026). *Scientific Agent Skills: A Library of Procedural Knowledge for
  Research Agents*. Latest arXiv record v2, verified 2026-10-21.
  https://doi.org/10.48550/arXiv.2609.00065

## Photo, audio and video format converters

Three separately manageable tools provide local file conversion through
`POST /api/formats/convert?kind=…&format=…`. Each saves a new download and keeps
its selected input/options in page memory while navigating. Only tool visibility
and ordering preferences persist. Formats are validated against the shared
`public/format-options.js` catalog; user-provided command strings and paths are
not accepted.

| Tool | Output formats | Implementation |
| --- | --- | --- |
| Photo formats | JPG, PNG, WebP, AVIF, TIFF, linear DNG | Pillow 13.0.0 in `.venv-formats` |
| Audio formats | MP3, FLAC, WAV, ALAC/M4A, M4A/AAC, AAC, Opus, OGG | Local FFmpeg/ffprobe |
| Video formats | MP4, WebM, MKV, MOV/H.264, ProRes/MOV, AVI | Local FFmpeg/ffprobe |

`npm run formats:setup` installs Pillow, RawPy, tifffile and NumPy in an ignored product-local venv.
`TOOLKIT_FORMATS_PYTHON`, `TOOLKIT_FFMPEG` and `TOOLKIT_FFPROBE` override the
executables if needed. Available input decoding and output encoding depend on
the installed versions/builds. The current machine was verified for all listed
target formats; no cloud service or extra yt-dlp dependency is involved.

Photos accept JPEG/PNG/WebP/AVIF/BMP/TIFF/GIF/DNG inputs, normalize EXIF orientation,
and convert the first image frame to the chosen output. RGB-compatible ICC and
remaining EXIF data are copied where supported. JPG flattens transparent pixels
onto white at quality 95; WebP uses quality 95 and AVIF 90. PNG is lossless. Alpha
is retained in PNG/WebP/AVIF/TIFF. Conversion is not a guarantee of identical metadata
or color management for unusual color spaces. Inputs are limited to 25 MB and
32 megapixels; processing times out after two minutes.

Audio converts the first audio stream. MP3 uses LAME quality 0 VBR; FLAC uses
lossless encoding; ALAC uses an M4A container and 24-bit integer encoding; WAV uses 24-bit PCM; M4A/AAC use 256 kbps AAC; Opus uses
192 kbps at 48 kHz; OGG uses Vorbis quality 6. Multichannel MP3 sources are mixed
to stereo. Uncompressed/lossless containers do not upgrade a lossy input.
Input is capped at 100 MB with a ten-minute timeout.

Video transcodes the first non-cover-art video and optional first audio stream.
MP4/MOV/MKV use H.264 CRF 20 and AAC 192 kbps; WebM uses VP9 CRF 30 and Opus
160 kbps; AVI uses MPEG-4 Part 2 quality 3 and MP3 192 kbps. These outputs use 8-bit
YUV420 for compatibility; the separate ProRes 422 HQ/MOV option uses 10-bit
YUV422 and PCM audio. Odd dimensions gain at most a one-pixel padded edge;
no cropping or requested resizing is applied. Multiple audio tracks, subtitles,
attachments, HDR color management, and lossless video remuxing are outside this
conversion workflow. Video input is capped at 250 MB and runs for at most
15 minutes; FFmpeg encoding uses two threads.

Authenticated uploads stream into fresh temporary directories rather than being
accumulated in Node memory. Media-processing limits remain one operation per page
and two across the process. URL audio uses its separate 4 GiB working-data limit;
format conversion can specify its own periodic quota (250 MB for
photo/audio, 1 GB for video, including input and output files). Binary results
stream back with a matching MIME type; temporary work is deleted on completion,
errors and cancellation. Source files are never rewritten. FFmpeg inputs restrict
protocols to local file/pipe and use a demuxer allowlist. Still-image conversion
allows only the selected raster decoders and blocks socket connections.

Implementation: `public/formats.js`, `public/format-options.js`,
`src/formats/{service.js,photo.py}` and `scripts/setup-formats.py` reuse the existing
media process and temporary-work helpers through backward-compatible options.
The URL audio tool keeps its existing MP3/FLAC quick conversion controls.

Validation on 2026-10-25: all 16 output formats were decoded/probed for their
actual format or codec, dimensions, audio presence and duration. Tests covered
EXIF normalization, alpha/white backgrounds, invalid inputs, auth, working-data
quota, and unchanged originals. `npm run test:formats` checked real downloads in
all three tools, output naming, toolbar preferences, independent page state,
mobile layout and cancellation across tool switches. Evidence is under
`/tmp/toolkit-validation/formats`. FFmpeg-decoded video and image output were
visually inspected.

## URL media and audio conversion

The URL audio tool uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) for public media
and playlist discovery/download, and FFmpeg for audio-only extraction and local
conversion. `npm run media:setup` creates `.venv-media` and installs/updates yt-dlp
there; the environment is ignored by Git. Python 3 and FFmpeg/ffprobe are optional
media dependencies, independent of ordinary Markdown/photo/PDF page tools.
`TOOLKIT_MEDIA_PYTHON` can select a Python with yt-dlp installed;
`TOOLKIT_FFMPEG` can select the FFmpeg executable. No browser cookies, account
credentials or third-party relays are imported. Sites that require login,
unsupported extractors, DRM, georestrictions, or current anti-bot checks can fail;
errors remain visible, and no restriction-bypass workflow is included.

Scanning is explicit and returns selectable media titles, type and duration where
available. Generic HTML audio/video entries retain their individual resource URLs;
HTML links to common audio/video extensions are also detected. Relative URLs use
the fetched page's location. Alternate encodings of one video are not separate
tracks. A scan is capped at 100 items, HTML fallback at 2 MB. A failed scan retains
the prior results; their source URL stays visible. Results are stored in memory
per page view, with independent browser selections. The server accepts only IDs
from that page's scan, rather than arbitrary client-supplied download URLs.

Downloads select the best available audio-only format where supported, otherwise
extract audio from a muxed video. Output choices are MP3 (`libmp3lame` quality 0
VBR), FLAC (lossless encoding of decoded source audio), or source audio without
re-encoding where the source codec permits extraction/remuxing. Lossless output
does not upgrade a lossy source. A single selection downloads one audio file;
2–20 selections become one ZIP containing separate numbered audio files. If a
selected item fails, the batch fails rather than silently omitting that item.
Local conversion accepts a file up to 100 MB and produces a new MP3 or FLAC from
its first audio stream; its source remains unchanged.

Requests retain cookie, Host/Origin and per-view checks. Worker URLs allow only
HTTP(S) without embedded credentials. Python sockets validate actual destination
IPs at connect time, blocking loopback/private/link-local destinations including
redirects and DNS rebinding. Private-network media and private proxy endpoints are
not supported. Only native HTTP/HLS/DASH download protocols are selected. FFmpeg
post-processing reads local files, with protocol and local-conversion demuxer
allowlists; browser-provided paths or shell commands are never executed.

Each view runs one operation at a time, with two concurrent operations across the
process. Scans time out after 90 seconds. URL audio uses a background job with
incremental progress, a 60-minute processing deadline, a 1 GiB source limit per
item, a 2 GiB result limit and a recursive 4 GiB working-directory quota. Local
conversion retains its separate 10-minute/250 MB working limit. Completed URL
results stay in temporary files for 15 minutes; at most four results are retained
across pages, with oldest-result eviction. Failed/cancelled work is removed.
Downloads stream directly through the browser download manager and support HEAD
and single HTTP byte ranges, so an interrupted transfer can reuse the ready
result without re-encoding. Polling disconnections do not cancel processing;
Check progress reconnects within the same page. Files are removed on expiration,
replacement and shutdown, after any in-flight reader finishes. Temporary media exists on disk while processing (unlike
in-memory PDF/photo previews). Input local audio is sent only to the loopback
server; remote media requests originate from this computer. No media library,
persistent download cache, or browser storage is maintained. Ctrl+C/shutdown
aborts active media subprocesses, including FFmpeg children.

Implementation: `public/media.js`, shared `public/tools.js`, `src/media/service.js`
`src/media/jobs.js` and `src/media/worker.py`; optional dependency setup is `scripts/setup-media.py`.
Run `npm test` for request/auth/conversion/process/temporary-file cleanup checks and
`npm run test:media` for real local-HTML yt-dlp fixtures plus browser interaction.
The browser test stubs external metadata/download responses, while the Python
fixture verifies actual multi-item discovery, extraction and ZIP contents with
FFmpeg/ffprobe. Separate live smoke checks confirmed scanning/downloading a
public MP3 and extracting audio-only MP3 from a public MP4 at W3Schools. Website
support beyond these fixtures/live samples is not implied.

## Photos to PDF

The browser-local Photos to PDF tool appends multiple JPEG, PNG, WebP or AVIF
files in picker order. Thumbnail rows allow reordering/removal before an explicit
save-as download. Each photo produces one page. A4 and Letter use a 12 mm margin,
center the whole image, preserve its aspect ratio, and choose landscape for wide
photos. Fit photo maps decoded pixels to points at 96 DPI without margins. There
is no cropping, OCR, automatic export, or upload. A photo-only PDF can subsequently
be opened in PDF pages for ordinary page extraction/removal.

Browser decoding and Canvas normalization apply EXIF orientation before PDF
embedding. JPEG photos are re-encoded at quality 0.92; other accepted formats
become PNG, preserving alpha. Transparent image areas appear against the PDF's
normal white page. Browser support is required for decoding the selected format;
HEIC and animated/multi-frame image import are outside this tool's scope. A bad
image is skipped with a filename-specific message while valid photos remain.

The current tab retains normalized image bytes and blob thumbnail URLs in memory,
independently of Markdown and PDF page selections. Limits: 100 photos, 25 MB and
32 megapixels per photo, 100 MB aggregate source files and 100 MB normalized image
data. Images are normalized one at a time; a save embeds them sequentially.
Remove/clear revokes thumbnail URLs. Reload clears the selection. Shared tool
navigation is in `public/tools.js`, photo controls in `public/photos.js`, and PDF
layout/embedding in `public/photo-pdf.js`. The server serves these modules and the
existing local PDF-LIB distribution; no new dependency is needed.

Validation: `npm test` checks portrait/landscape fit and aspect ratios.
`npm run test:photos` verifies actual PNG/JPEG imports, append/reorder/remove/clear,
EXIF orientation, invalid-image recovery, A4/Letter/Fit photo output geometry,
rendered PDF page color order, immutable sources, independent tabs, tool switching,
mobile width and absence of image uploads or external network requests. Evidence
is in `/tmp/toolkit-validation/photos`.

## PDF page editor

The right-hand PDF viewer stretches to fill its grid column and available row
height. Native viewer hints request page-width fitting and a collapsed navigation
pane; individual browsers may handle these hints differently. Enter in the page
range field or action selector applies a valid selection and immediately renders
the result. Invalid ranges leave the existing selection and preview intact.

2026-10-26 validation: the PDF-pages browser workflow passed with Enter-applied
page ordering checked from the generated PDF bytes, invalid/empty selections,
right-column width and bottom-edge alignment, downloads and mobile overflow.
Desktop and mobile screenshots are in `/tmp/toolkit-validation/pdf-pages/`.

The PDF pages tool runs locally in the browser using the installed
[PDF-LIB](https://pdf-lib.js.org/) library, served by the toolkit without a CDN.
It accepts one PDF through the browser file picker and keeps it in page-local
memory. PDF bytes never enter the server API or browser storage. Loading is
explicit rather than watched: reopen a PDF to read subsequent disk changes.
Switching back to Markdown preserves both tools' state; reloading clears the
PDF selection. Limits are 100 MB and 5000 original pages per PDF.

Ranges use one-based original page numbers, inclusive endpoints, comma
separators, and either ascending or descending order. For example `5-3, 1`
produces pages 5, 4, 3, 1. Duplicate, nonnumeric and out-of-range entries are
rejected without replacing the existing selection. Keep/reorder replaces the
selection; delete removes those original pages from the current selection.
Individual up/down/delete controls operate on output order. At least one page
must remain to preview or save. A result preview is updated only when requested;
the heading and status distinguish it from the original or pending edits.

Saving copies the selected PDF page objects into a new PDF, preserving their
content, dimensions and rotation rather than rasterizing them. The output has a
separate filename (an identical source filename receives an `-edited` suffix).
Downloads use browser-managed save behavior; the application never writes or
overwrites the selected file. Preview uses a memory-only blob URL in the native
browser PDF viewer, with an open-in-new-tab link for browsers that cannot embed
PDFs. Blob frame URLs are allowed by the outer CSP; Markdown's
script-free iframe policy is unchanged. Preview support depends on the browser.

This is whole-page editing, not text editing, redaction, or rectangular cropping
within a page. Encrypted files and interactive forms are rejected. Document-level
bookmarks, signatures, metadata, attachments and cross-page link destinations are
not guaranteed to survive page extraction. Export does not preserve signatures.
Only ordinary visual PDF page content is in scope.

## OMR scan preparation

The OMR scan view sends a locally selected PDF to the toolkit's loopback server
for one-page-at-a-time raster inspection. The server renders at the embedded
image's native sampling (clamped to 300–900 DPI), or 400 DPI when the page is
vector-only. Processing is limited to 40 megapixels per page and 100 MB per
source PDF. The source PDF is held in a temporary directory for the request and
removed when it completes; no score bytes are written into toolkit storage.
The browser receives two downscaled previews, an explicit provenance report,
and can request a separate one-page candidate PDF. A candidate is rasterized;
it is not a replacement for the original or a lossless edit. It includes the
selected page's source hash, page and profile in its PDF metadata. The JSON
report includes the same SHA-256, image dimensions, native/render DPI, action,
warnings and candidate-image hash.

Profiles are conservative. Preserve pixels keeps the rendered page unchanged.
Contrast normalization adjusts grayscale range but has little or no effect on
already-binary scans. Manual deskew rotates by a user-specified angle from -5°
to +5°, uses bicubic resampling, and may blur fine notation; always compare the
result. The CLI prototype also has an experimental beam-gap function requiring
an explicit region, but it is intentionally not exposed in the interface: beam
changes can alter rhythmic meaning and must not run automatically. The UI does
not guess an angle, erase staff lines, despeckle, sharpen, split systems, or
modify note symbols. Such transformations need a ground-truthed score and
recognition evaluation before they can be recommended. Output does not measure
OMR accuracy.

The server needs Python 3, Poppler (`pdfinfo`, `pdfimages`, `pdftoppm`), Pillow
and NumPy for this module. The original and candidate previews are transient in
page memory. The source PDF never leaves the machine. The selected candidate
page can be sent to another local workflow through the browser download; the
tool does not train or run an OMR model.

Validation: `npm test` includes range parsing, geometry/rotation and source
immutability checks. `npm run test:pdf-pages` exercises real browser imports,
ordered extraction and deletion, preview/download, empty selections, invalid
input recovery, independent tabs, and mobile width. Poppler text extraction and
rendered pages verify actual output order and appearance. The original Markdown,
Zen, Mermaid and PDF download workflow is covered by `npm run test:browser`.

## Markdown module

Supports headings with unique anchors and an outline, paragraphs, emphasis, links, ordered and unordered lists, task checkboxes, tables, blockquotes, rules, fenced code with syntax highlighting, Mermaid diagrams, and local raster images. English and Chinese content use installed system fonts. A4 and US Letter PDF output share the preview's document stylesheet and use print-specific margins and typography.

Common formatting HTML is rendered through a server-side allowlist in both table cells and standalone blocks (see Embedded HTML below). Scripts, embedded websites, remote image fetches, user-supplied SVG images, LaTeX/math rendering, custom Markdown extensions, and YAML front matter are not interpreted in this version. External HTTP(S) and email links can be opened explicitly. Relative document links are inert; in-document anchors work. Heading slugs use the heading's inline text without formatting tags; complex anchors can still differ from GitHub's.

Image paths must be relative to the Markdown file and remain inside its folder after symlink resolution. Supported formats: PNG, JPEG, GIF, WebP, AVIF; base64 data images of those types also work. Images are embedded in memory for both preview and PDF. Unsupported, missing, remote, or out-of-folder images become labeled placeholders and warnings. Source files and each local image are limited to 5 MB. Image-only edits are reflected on the next Markdown change or reopening the document, and always reread during export. Preview follows saved disk content, not unsaved keystrokes in another editor.

## Mermaid diagrams

Fenced `mermaid` blocks render through the locally installed Mermaid library in a separate headless Chromium context. Flowcharts, sequence diagrams, class diagrams, state diagrams, and other built-in Mermaid syntax are available without a CDN or internet connection after installation. Diagrams use neutral grayscale styling and invert for the dark preview or black PDF paper. Their generated SVG is embedded as inert image data; the Markdown preview and PDF document still run no scripts. User-supplied SVG files remain unsupported.

Diagram source is passed as data to Mermaid's strict rendering API. Click callbacks are disabled, protected security settings cannot be overridden by diagram directives, and all renderer network requests are blocked. Each diagram is limited to 50,000 characters and 500 edges, with a 10-second rendering deadline. Invalid syntax, missing Chromium, or rendering failures produce a warning and preserve the original fenced source in place. Valid diagrams in the same document still render after syntax errors. Source view always shows the original Markdown. Documents with no Mermaid fences do not launch a diagram browser.

Diagram output and source remain in memory. A browser is opened per document rendering batch and closed afterward. Saved-file updates may take longer when diagrams are present; PDF export rereads and rerenders the latest saved source. Diagram images scale to the available page width and existing image-height limits; very large diagrams may have small labels. Explicit custom colors are displayed in grayscale to match the black-and-white interface.

## Pagination and appearance

Each top-level Markdown heading (`#` through `######`, including Setext headings) starts a print section ending immediately before the next heading of any level, or at the document end. The heading level does not create a nested keep-together hierarchy. Headings inside a list or blockquote remain inside that block and do not divide the document; heading-like text in code fences is code. Text before the first heading uses ordinary pagination.

The renderer wraps each section, and print CSS applies `break-inside: avoid-page`. If a section fits a full page but not the space remaining on the current page, Chromium moves the whole section to the next page. A section longer than the printable page may split naturally; content is neither shrunk nor discarded. Existing heading, table-row, paragraph widow/orphan, and image break rules remain active. Printable space accounts for 18 mm margins on every side. Both A4 and Letter use this behavior. Browser preview stays continuous: section wrappers use `display: contents` outside print.

The interface, source view, and Markdown preview use a dark black-and-white theme. Buttons, focus rings, status indicators, headings, links, borders, and code highlighting use neutral grayscale accents instead of green. PDF paper is selected independently: white (`#ffffff`, default), warm yellow (`#fff4cc`), or dark black (`#161616`). Text, headings, code, tables, and quotations receive corresponding readable colors. Backgrounds cover the page margins too; embedded image colors are preserved. The Hide sidebar button hides the entire sidebar and gives its width back to the workspace, with an accessible button to reopen it on both desktop and mobile. These interface choices remain in the current page only; no preference storage is added.

## Zen mode

Zen mode fills the browser viewport with the existing rendered preview and hides
the outline, file controls, toolbar, metadata and status messages. It requires an
open document and creates no PDF or extra render. Escape exits from either the
outer page or the focused preview iframe; the listener is reattached after each
saved-file update. Previous Preview/Source selection, sidebar visibility and PDF
settings are preserved. Reading position and live watching remain active. The
mode belongs to the current page, resets on reload, and does not request browser
fullscreen. On a touch device, exiting requires an Escape-capable keyboard.

## Architecture and file inventory

| File | Responsibility |
| --- | --- |
| `src/cli.js` | Startup options, bare local URL, shutdown |
| `src/server.js` | Loopback HTTP API, page-view allocation/expiry, scoped event streams and exports |
| `src/core/document-session.js` | Per-page file watching, render revisions, state, event clients and cleanup |
| `src/core/files.js` | Bounded source reading and local image containment |
| `src/core/watcher.js` | Serialized pathname polling and recovery |
| `src/core/registry.js` | Format discovery and module metadata |
| `src/core/mermaid.js` | Offline Mermaid rendering, bounded work, inert SVG image output |
| `src/core/pdf.js` | Chrome discovery, memory-only HTML rendering and PDF bytes |
| `src/modules/markdown/index.js` | Markdown parsing, image embedding, outline, highlighting |
| `public/index.html`, `style.css`, `app.js` | Responsive browser interface and reconnecting event client |
| `public/document.css` | Shared preview/print typography |
| `examples/welcome.md` | Editable sample document |
| `tests/core.test.js`, `tests/mermaid.test.js`, `tests/browser.js`, `tests/tabs.js`, `tests/pdf.js` | Functional, browser, and rendered PDF validation |

Modules expose `{ id, name, extensions, outputs, async render(source, { filename }) }`. Rendering returns `{ html, outline, warnings, title }`; outline entries contain `{ id, label, level }`. Add a format under `src/modules/`, import it into `ModuleRegistry`'s default module array, and keep file watching and PDF export shared. New modules must produce safe HTML compatible with the restricted preview and local-only export. The first UI exposes the Markdown module; a module picker can accompany future formats.

## Local access and dependencies

The server binds only to IPv4 loopback `127.0.0.1`. Opening the bare local URL establishes a random per-process session through an `HttpOnly; SameSite=Strict` cookie; no token is shown in the URL or exposed to page JavaScript. The cookie has no expiry or Max-Age and follows the browser's session-cookie lifecycle (including any browser session restoration). Cookie names include the port so separate toolkit processes can coexist. Refreshing the main page after a server restart renews the cookie. Cookies must be enabled for the local address. Host, Origin, and cross-site Fetch Metadata checks reject access from unrelated sites. The preview iframe prohibits scripts; document CSP permits styles and embedded images only. PDF rendering blocks network requests, disables page JavaScript and Chromium's network cache, and never navigates to the source file. File access follows the current OS user's read permissions and requires explicitly opening a target path.

Runtime dependencies are installed by npm with a committed lockfile. Once installed, the app works offline. `playwright-core` uses an existing Chrome/Chromium executable and does not download a browser. Chromium is required for Mermaid preview as well as PDF export. It launches a temporary headless browser using Playwright's default launch settings. PDF layout and available glyphs depend on installed browser and fonts. Install suitable CJK fonts if Chinese characters are missing. Very wide tables or unusually large blocks may require editing the source or document stylesheet for publication layout.

API routes: `POST /api/views` with `{}` creates a page view (optional `previousView` forks an existing view; optional `path` opens a file). It returns module metadata, state and `viewId`. Subsequent `GET /api/info`, `GET /api/events`, `POST /api/open` with `{ "path": "…" }`, and `POST /api/export/pdf` with `{ "paper": "A4", "background": "white" }` (paper: `A4` or `Letter`; background: `white`, `yellow`, or `black`, default `white`). Every API route requires the automatically established session cookie. Document routes additionally require `X-Toolkit-View: <viewId>`; unscoped `GET /api/info` returns only server metadata and no document. Unknown/expired views return HTTP 410. PDF exports run one at a time per page, and different pages may export concurrently. No global settings, telemetry, cloud account, file writes, or Git operations are part of the application workflow.

## Development and maintenance

Run `npm test` for core checks, `npm run test:browser` for the real Chromium workflow, `npm run test:tabs` for independent tabs/refresh/duplicate/concurrent exports, and `npm run test:pdf` for exported page-break and background-pixel checks. The PDF checks additionally require Poppler's `pdftotext` and `pdftoppm` commands; these are test-only dependencies. Browser and PDF checks write temporary validation screenshots and explicitly requested test PDFs under `/tmp/toolkit-validation`; this is test evidence, not application caching. Test fixtures are temporary and removed after each run. Use `TOOLKIT_CHROMIUM` when Chrome lives elsewhere. Keep UI, preview, and PDF behavior in sync when changing `document.css`.

References: [markdown-it options](https://markdown-it.github.io/markdown-it/interfaces/MarkdownItOptions.html), [markdown-it architecture](https://markdown-it.github.io/markdown-it/documents/Architecture.html), [Playwright PDF API](https://playwright.dev/docs/api/class-page#page-pdf), [Playwright launch options](https://playwright.dev/docs/api/class-browsertype#browser-type-launch), [CSS fragmentation and break-inside](https://www.w3.org/TR/css-break-3/#break-within), [Mermaid rendering API](https://mermaid.js.org/config/usage), [Mermaid strict security level](https://mermaid.js.org/config/schema-docs/config-properties-securitylevel.html). Libraries retain their licenses in their npm distributions.

## Validation and history

2026-10-05: initial implementation following the requested local web workflow, saved-file updates, modular renderer structure, and manual PDF export without work-in-progress document files.

Validation on Node.js 24.20.0 and system Chromium 153:

- All five core tests passed: file update/replacement/recovery, safe Markdown formatting, local image embedding and symlink containment, module registration, and authenticated local API behavior.
- The real browser workflow passed source/preview switching, atomic saves, file deletion and recreation, invalid-path handling, A4 and Letter downloads, and original-source preservation. Test saves became visible in 130–240 ms with a 100 ms test polling interval; normal startup uses 300 ms. Timing is environment-dependent.
- Verified the document folder contained no generated preview/cache files before or after export. No external browser requests or page errors were observed.
- Inspected desktop and 390 px mobile screenshots; the narrow interface had no horizontal page overflow.
- PDF metadata confirmed A4 and Letter sizes. Rendered and visually inspected the one-page test and both pages of the example's Letter PDF, including the table, highlighted code, checkboxes, and Traditional Chinese text; no clipping or missing glyphs was observed.
- Verified empty startup and the example-document button against the running CLI app. Temporary evidence is in `/tmp/toolkit-validation`, outside the product folder.


2026-10-06: added heading-section pagination, direct access through the bare local address with automatic cookie sessions, a dark interface and preview, white/yellow/black PDF paper, and a fully collapsible sidebar.

- All seven core tests passed, covering section boundaries, nested headings, cookie authentication, independent ports, and existing file/rendering behavior.
- Chromium browser checks passed bare-address opening and refresh, dark appearance, desktop/mobile sidebar collapse and reopening, all three PDF paper selections, live saved-file updates, and existing export workflows. No external requests, browser errors, or 390 px page overflow were observed.
- Actual A4 and Letter PDF text extraction verified sections moved intact where the equivalent ungrouped output split, short sections shared a page, final sections were included, mixed tables/code/tasks/images stayed together, and oversized sections preserved every line without blank pages.
- Raster pixel checks verified all three A4 backgrounds including the margins. Rendered example PDFs and desktop/mobile screenshots were inspected for legibility, clipping, and pagination. Evidence remains in `/tmp/toolkit-validation`, with detailed pagination cases in its `pagination/` subfolder.

2026-10-06: replaced green and tinted interface/document accents with a neutral black-and-white palette. Kept the explicit yellow PDF paper option and embedded image colors. Browser and PDF regression checks passed; the final desktop screenshot was inspected for contrast and layout.

2026-10-06: simplified the interface to its file controls, outline, saved-file status, preview/source tabs, and PDF export controls. Removed branding decorations, slogans, badges, ornamental icons, shadows, and the redundant footer/word count. Added subtle translucent grayscale surfaces with backdrop blur; document and PDF typography remain unchanged. The local service must use the current server code for automatic sessions at the bare address.

Validation: Chromium browser regression checks passed for the simplified glass interface, sidebar collapse, saved-file updates, and PDF controls. Desktop and 390 px screenshots were inspected. Restarted the outdated toolkit process on port 4177 and verified the bare URL returns the new interface, establishes its session automatically, and permits API access without a URL token.

2026-10-06: added Mermaid 12 rendering for fenced diagram blocks, local-only Chromium rendering, inert SVG images, grayscale light/dark display, and invalid-source fallback. The sample document now includes a working flowchart. All 11 core/diagram tests passed, including flowchart, sequence, class, state, CJK, invalid syntax, bounded input, and inert callback output. Chromium workflow verified save-triggered diagram updates and Mermaid diagrams in white/yellow/black PDFs; existing pagination/background tests passed. Inspected actual diagram previews and exported pages under `/tmp/toolkit-validation`.

2026-10-07: replaced the process-wide document with per-page sessions. Added scoped file watching, revision guards, event streams, warning states, and exports; refreshing/duplicating pages forks independent sessions with only opaque IDs in browser history. Browser checks used pages sharing one browser context/cookie and verified independent path selection, saved edits, refresh, duplicate isolation, concurrent PDF content, missing-file warnings, and continued watching after another tab closes. Existing browser/Mermaid/export checks passed. PDF evidence is in `/tmp/toolkit-validation/tabs`.

Additional validation: a deliberately slow renderer in one page did not block another page or overwrite a newer missing-file state. The running port-4177 service was restarted with the previously selected file retained as its initial default; live API checks confirmed independent view IDs and document states.

2026-10-15: added page-local Zen mode for an edge-to-edge document preview, with
Escape handling in both the page and the script-free preview iframe. Browser
checks verified desktop/mobile viewport coverage, saved-file updates while in
Zen, restored Source/sidebar choices and focus, and existing PDF/Mermaid export
workflows. All 13 core/diagram tests passed. Screenshots were inspected at
`/tmp/toolkit-validation/zen-desktop.png` and `zen-mobile.png`.


2026-10-16: added browser-local PDF page extraction, removal and reordering,
explicit result previews and save-as downloads. All 15 core/diagram/page tests
and the existing Markdown/Zen browser workflow passed. PDF editor browser checks
verified page ranges, downloads, text order, geometry and rotation, original file
immutability, invalid-file recovery, mobile width and independent tabs without
PDF uploads. Exported pages and the desktop preview were visually inspected in
`/tmp/toolkit-validation/pdf-pages`.

2026-10-21: shipped MarkItDown PDF-to-Markdown, persistent tool visibility/order,
and optional systemd login startup. All 22 core tests passed. Browser checks
covered real conversion/download, customization persistence/reset, Markdown/Zen,
PDF page editing and photo-to-PDF. Desktop/mobile customization screenshots and
source-vs-extracted text were inspected. The running login service also converted
the English/CJK fixture successfully through the live port-4177 API. Login startup
is enabled; no logout or reboot was performed for validation.

## 2026-10-25: Live TeX preview and native file actions

The renderer registry now includes `.tex`. `src/modules/tex/index.js` compiles a
saved source snapshot with XeLaTeX (or `TOOLKIT_TEX_ENGINE`) in two passes.
The compiler's working directory, logs, auxiliary files, recorder output and
font caches are confined to a temporary work directory; cleanup runs after
success, compiler errors and cancellation. `TEXINPUTS` permits local document
assets. Shell escape is disabled. This is local compilation, not a sandbox for
untrusted TeX; existing local TeX packages are used and no packages are downloaded.
At most two compilations run at once, with a 45-second limit per pass, a 2 MB
compiler-output limit and a 20 MB preview-PDF limit. Two passes cover common
cross-references; bibliography/index tools and more involved build chains are
not automatically run.

The complete preview PDF stays in the page session's memory and is rendered
locally with PDF.js on a canvas (one page at a time, with page navigation). A
blob URL also supports opening the completed PDF in the browser viewer. The document folder receives no generated log, aux
or draft PDF. Explicit **Save PDF** downloads a copy; when source and tracked
dependencies are unchanged, it reuses the complete in-memory preview. Source
changes, atomic replacements and up to 200 local recorded dependency files are
watched. Compiler errors retain the last successful preview and expose the
current saved source/error. Closing or changing documents aborts obsolete work.
Abrupt process termination/power loss can leave an OS temporary directory; cleanup
on an ordinary completion, error or cancellation is tested. System package and
font changes are not tracked dependencies.

`src/desktop/worker.mjs` is a private stdin/stdout bridge for the adjacent native
[FileX + KDE integration](../integrate-toolkit-arch/description.md), reusing the
existing file tools without adding an HTTP write-to-path API. It also supports
explicit TeX-to-PDF export.

Validation: the full Node suite passed 28 tests after adding TeX and native-bridge
coverage. Real XeLaTeX tests covered included-file changes, readable PDFs, invalid
drafts, preserving the previous PDF, cancellation and compiler-artifact cleanup.
The TeX browser test passed live updates, Source, explicit PDF download, error
recovery and no generated files next to the source. The existing full Markdown
browser suite also passed, including Zen, atomic save, Mermaid, independent
preview behavior and PDF exports. No actual held-modifier desktop click is claimed;
that integration is awaiting accessibility approval and physical desktop validation.

TeX temporary work can be relocated with `TOOLKIT_TEX_TMPDIR` (an existing directory). PDF.js and its worker, fonts and character maps are served locally from the pinned npm dependency, with no runtime CDN requests. Renderer source: [Mozilla PDF.js examples](https://mozilla.github.io/pdf.js/examples/).

## Independent repository migration (2026-10-27)

Source and existing local data moved to `/home/a/Documents/products/toolkit`, retaining the product commit history. This checkout now owns its `.git` and `origin`; commit and push here independently. This supersedes the earlier hub-only or root-forwarded publication arrangement. Existing configuration locations, command names, and user data are preserved.


## JavaScript flowcharts

**JS / MJS → SVG** parses JavaScript using pinned Acorn, then renders a neutral
flowchart through the existing offline Mermaid/Chromium renderer. Code is never
executed or imported. File input and editable pasted code are supported, with an
inert image preview, editable SVG download name, independent page state and the
existing hide/reorder navigation preferences. No explanatory paragraphs are added
to this tool's interface or the generated diagram.

Each function, arrow/callback or class method has a separate flow section, alongside
module/script initialization. Structured if/else, for/while/do/for-in/for-of loops,
switch case fallthrough, break/continue, return and explicit throw are represented.
Expressions, calls, class declarations and try/catch/finally stay atomic source
blocks; this is static structural visualization, not interprocedural analysis or
an exhaustive exception/async runtime graph. Long source labels are truncated at
160 characters. Unsupported labeled jumps report an error; JSX/TypeScript are not
accepted. The parser tries module syntax first, with script fallback for `.js`.

Limits: 100 KB code, 250 nodes, 480 edges, 40 functions and two active renderer
jobs (one per view). Seven private-use characters U+E000–U+E006 are reserved for
safe operator/quote rendering. SVG text is XML-escaped after layout. No code or
SVG files are written by the server; explicit browser download saves the result.

Run `node --test tests/flowchart.test.js` for graph-path, syntax, size, label and
API checks, and `npm run test:flowchart` for the real browser file/preview/download,
Unicode filenames, stale-output invalidation, separate tabs and mobile workflow.


2026-10-28 validation: all 31 Node tests passed. The final flowchart graph/API
checks and browser download workflow also passed after unreachable-path pruning.
Actual SVG output and desktop/mobile screenshots are in
`/tmp/toolkit-validation/flowchart/`. Parser API reference:
[Acorn documentation](https://github.com/acornjs/acorn/tree/master/acorn).


## Extended archival/editing formats (2026-10-28)

Photo outputs include TIFF and 16-bit linear RGB DNG. TIFF uses Deflate lossless
compression, preserves alpha, and retains 16-bit grayscale and supported 16-bit
RGB/RGBA TIFF data. Camera DNG files are detected by their TIFF DNGVersion tag,
not filenames or embedded previews, and developed using RawPy/LibRaw at 16-bit
sRGB with camera white balance and auto-brightening disabled. DNG-to-TIFF retains
those 16 bits; ordinary PNG/JPG/WebP/AVIF paths output 8-bit rendered RGB.
TIFF and DNG inputs use their first image. Unsupported LibRaw variants report an
error. TIFF encodings requiring additional imagecodecs are not guaranteed.

Linear DNG export decodes the rendered sRGB transfer function and writes
LinearRaw photometric data, DNG version/white/black/crop/color-matrix tags and
16-bit samples. It does not invent Bayer sensor measurements or recover RAW
latitude lost in JPEG. Alpha is flattened onto white. Tagged 8-bit images are
color-converted to sRGB; 16-bit TIFF input with a non-sRGB ICC profile must first
be converted to sRGB. DNG import/export does not preserve all camera metadata.
The output is independently read by LibRaw in validation; Adobe Camera Raw and
other desktop applications have not been tested.

ALAC is a distinct audio output encoded by FFmpeg's `alac` encoder in an M4A
container, with 24-bit integer encoding. FLAC and WAV remain available; WAV uses
24-bit PCM. These formats cannot recover source information already discarded.
ProRes is a distinct ProRes 422 HQ video output (`prores_ks`, profile 3,
10-bit 4:2:2, MOV container, optional 24-bit PCM audio). The ordinary MOV option
retains H.264/AAC and is labeled accordingly. Existing geometry, limits,
cancellation, temporary cleanup and source-preservation behavior remain in place.
ProRes is lossy intra-frame encoding and can create large outputs; it does not
create detail or dynamic range absent from the source.

Format IDs are distinct from extensions: `alac` downloads `.m4a`, `prores`
downloads `.mov`; shared `formatExtension()` keeps server output and editable
browser download names consistent. Install photo dependencies with
`npm run formats:setup`: Pillow 13.0.0, RawPy 0.27.1, tifffile 2026.10.15 and
NumPy 2.5.4. Existing installations need to rerun setup for DNG support.

Implementation references: [RawPy API](https://letmaik.github.io/rawpy/api/rawpy.RawPy.html),
[tifffile DNG tag example](https://github.com/cgohlke/tifffile/blob/master/examples/write_dng.py).
DNG linear RGB implementation uses its own color matrix and no synthetic mosaic.


Validation includes all 20 output choices, LibRaw decoding of linear and synthetic
CFA DNG, 16-bit TIFF pixels/orientation, DNG color roundtrip, lossless PCM equality
for ALAC/FLAC/WAV, ProRes HQ profile/pixel format/audio, reverse media conversion,
and real browser TIFF/DNG/M4A/MOV downloads. Original files remain unchanged.

The full 31-test Node suite, three Python pixel/RAW checks and browser conversion
workflow passed in the isolated review copy.


## Scribd PDF adapter

The **Scribd PDF** tool adapts the user-provided separate Git checkout at
`src/scribd-downloader/scribd-downloader.py` (upstream
[themrsami/scribd-downloader](https://github.com/themrsami/scribd-downloader),
locally inspected commit `0396d95`). Its source remains in that separate checkout;
toolkit does not stage it as an accidental embedded-repository Git link.
`npm run scribd:setup` installs Selenium 4.51.0 and pypdf 6.21.3 in ignored
`.venv-scribd`. ChromeDriver must match the installed Chromium; the adapter uses
local binaries rather than Selenium Manager downloads. `TOOLKIT_CHROMIUM` and
`TOOLKIT_CHROMEDRIVER` override `/usr/bin/chromium` and `/usr/bin/chromedriver`.

The worker imports the repository's module, opens the canonical Scribd embed,
uses its print preparation and bounded page-batch export functions, then checks
that the resulting PDF contains every detected document page. It reconstructs a
PDF from rendered pages; it does not retrieve or guarantee the original uploaded
PDF bytes. No ordinary browser profile, password or login cookie is accessed.
The upstream `--no-sandbox` argument is removed. No CAPTCHA-solving flow is added;
unavailable/restricted pages or verification screens produce an error.

Jobs are independent per toolkit view with one export globally. Progress is
polled, cancellation kills the full subprocess group (including browser/driver),
and work uses temporary folders. Limits: 500 pages, 15 minutes, 100 MB PDF, 512 MB
temporary data. Expired, failed, cancelled and shutdown jobs release their files.
Successful PDFs are retained for 15 minutes. Preview/download links use random
48-hex IDs, require the existing local HttpOnly session cookie and local-origin
checks, and are never public internet links. Source paths are not exposed.
The same PDF endpoint serves inline previews and explicit attachment downloads.

The interface contains URL, optional output filename, Generate/Cancel, progress,
PDF preview and Open/Download links. Existing customizable navigation and
independent-page inputs are retained. The source checkout is a local prerequisite;
clone it into `src/scribd-downloader` on a new installation before setup.


Validation: 33 Node tests passed, including authenticated inline/download links,
per-view state, expiry, cancellation and error paths. The supplied exporter was
run with Selenium against an offline five-page fixture in three batches; PDF
page count, extracted text, portrait/landscape geometry and profile cleanup were
verified. The browser workflow checked actual PDF downloads, filename handling,
embedded preview, separate tabs and mobile layout. Test artifacts are in
`/tmp/toolkit-validation/scribd/`.

Live-source boundary: the previously supplied document
`970481430/2025-HKDSE-Economics-Paper-1` returned no printable pages in the fresh
headless session. No successful real Scribd PDF download is claimed for that URL.
Scribd-side access or verification behavior may vary by document and environment.


## Original toolkit usage guide

### What is it?

A local, modular file-rendering toolkit. Convert PDF to Markdown with MarkItDown, preview saved Markdown with live updates, export a formatted PDF, combine photos into one PDF, extract/delete/reorder PDF pages, or download audio from a URL and convert audio formats. Preview content stays in memory; no rendered document or work-in-progress cache is saved. See [description.md](description.md) for architecture, limitations, and development details.

### How to use

Requires Node.js 22 or newer and npm. Chrome or Chromium is needed for Markdown PDF export and Mermaid diagrams; ordinary Markdown preview works without it.

```bash
cd /home/a/Documents/products/toolkit
npm install
npm start
```

Open **http://127.0.0.1:4177** (or the local address printed in the terminal if you chose another port). No token or URL fragment is needed; allow cookies for this local address. Enter an absolute Markdown path, a `~/` path, or a path relative to the directory where you started the app. Click **Open file**, or **Open example**. Edit the original file in your usual editor and **save** it: the preview updates automatically. Use **Source** to inspect the saved Markdown, or the outline to jump to a heading. The interface and preview use a dark black-and-white theme. Use **Hide sidebar** or **Show sidebar** to completely hide or reopen the outline.

Use **Customize tools** to hide tools you are not using (for example OMR scan),
move tools earlier/later, or **Restore defaults**. These choices are remembered
in this browser; only toolbar preferences are saved. Hidden tools keep their
current content and can be shown again at any time.

For **JS / MJS → SVG**, choose a `.js`/`.mjs` file or paste code, click
**Generate SVG**, enter a filename and click **Download SVG**. Chrome/Chromium
is required.

For **Scribd PDF**, keep the downloader checkout in `src/scribd-downloader`,
install matching Chromium and ChromeDriver, then run `npm run scribd:setup`.
Paste a document URL, optionally set the filename and click **Generate PDF**.
When ready, use the preview, **Open PDF**, or **Download PDF**. **Cancel** stops
an export. Links stay local to this toolkit session and expire after 15 minutes.

For **PDF to Markdown**, install the optional local converter once:

```bash
npm run pdfmd:setup
```

Choose a PDF, click **Convert to Markdown**, review the result, then **Download
Markdown**. MarkItDown extracts existing text; it does not OCR image-only scans
or guarantee the original visual layout. PDFs are processed on the local toolkit
server without cloud services. The original PDF is unchanged.

Open the same local address in additional tabs or windows to work on different Markdown files. Each page keeps its own path, outline, preview, file watching, and export settings. Changing a path in one page does not affect another. Refreshing or duplicating an active page starts an independent view of its selected file.

Click **Zen mode** to fill the window with only the rendered document. Press **Esc** to return to the controls, including when the document has keyboard focus. Saved-file changes continue to update while reading. Your previous Preview/Source view and sidebar state return when you exit.

For an existing PDF, click **PDF pages** and **Open PDF** to choose a local file.
Enter original page numbers such as `1-3, 7, 5`, choose **Keep / reorder these
pages** or **Delete these pages**, then click **Apply**. Press **Enter** in the
page-number field to apply the selection and preview the result immediately. The page list also has
earlier/later and delete buttons; **Restore all pages** resets it. Use **Preview
result**, choose a new filename and click **Save as new PDF**. The browser downloads
a separate PDF; the original stays unchanged. Editing runs in the current browser
page without uploading the PDF. Each tab has its own PDF selection. The preview
uses your browser's PDF viewer; **Open preview in new tab** is available if it
cannot display embedded PDFs. Page editing also works without Chromium installed
on the server. Password-protected PDFs and interactive forms are not supported.

To combine photos, click **Photos to PDF**, then **Add photos** and select several
JPEG, PNG, WebP or AVIF files. You can add more batches, move photos earlier/later,
remove individual photos, or clear the list. Choose **A4**, **Letter** or **Fit
photo**, enter a filename, then click **Save photos as PDF**. Each photo becomes
one page in list order. A4/Letter pages automatically use portrait or landscape
orientation and fit the whole image without cropping; Fit photo has no margins.
Photo processing stays in the current browser tab and leaves the originals
unchanged. No uploads or server-side Chromium are needed for this tool.

For scanned scores, Python 3, Poppler (`pdfinfo`, `pdfimages`, `pdftoppm`),
Pillow and NumPy are also needed. Click **OMR scan**, choose a PDF page, and compare the
source-resolution render with **Preserve pixels**, **Contrast normalization**,
or a small **Manual deskew** rotation. Save the selected page as a separate
candidate PDF to try in an OMR engine; save the JSON report to keep its source
hash and processing details. The original stays unchanged. This tool does not
recognize notes or establish that a candidate is more accurate. See
[description.md](description.md) for the local processing and limitations.

For local file format conversion, open **Photo formats**, **Audio formats**, or
**Video formats**. Select a file, choose the output format and filename, then click
**Convert … and download**. Each result is saved separately; originals are not
changed. The three tools can be hidden/reordered with **Customize tools**.

- Photos: JPG, PNG, WebP, AVIF, TIFF, linear DNG. EXIF direction is applied; JPG uses white behind
  transparency. Animated image inputs use only their first frame.
- Audio: MP3, FLAC, WAV, ALAC (`.m4a`), M4A/AAC, AAC, Opus, OGG.
- Video: MP4, WebM, MKV, MOV/H.264, ProRes 422 HQ (`.mov`), AVI; includes the first audio track when present.

Install or update photo support with `npm run formats:setup` (Python 3/venv required).
DNG inputs are developed locally; TIFF output retains their 16-bit RGB data.
DNG export produces linear RGB, not recovered camera sensor RAW; transparency
is flattened onto white.
Audio/video conversion requires FFmpeg and ffprobe on PATH. Files are processed
on this computer by the local toolkit server. Input limits: photos 25 MB and
32 megapixels, audio 100 MB, video 250 MB. **Cancel current conversion** works
even after switching between these three tools. Lossy formats re-encode the
source; converting to a lossless format cannot recover discarded information.

For URL audio downloads and local audio conversion, install the optional media
support once (Python 3 with venv support, plus FFmpeg on PATH):

```bash
npm run media:setup
```

Open **URL audio**, paste a public video/audio/page/playlist URL, then click **Find
media**. Select one or more listed items, choose **MP3**, **FLAC** or **Original
audio**, and click **Download selected audio**. One item downloads as an audio
file; multiple items download together as a ZIP. Videos are reduced to their
soundtrack. The scanner lists at most 100 items; download up to 20 at a time.
Supported websites depend on yt-dlp; login-only or protected media may fail.

Use **Convert local audio** to convert an existing file to MP3 or FLAC. FLAC keeps
lossless encoding of the decoded source; it cannot restore details missing from
a compressed original. Conversion uses the local toolkit server and preserves
the input file. **Cancel** stops processing. URL requests happen only after an
explicit scan/download; audio work uses temporary files which are removed after
completion, cancellation or errors. Re-run `npm run media:setup` to update yt-dlp.

Select **A4** or **Letter** and **White paper**, **Yellow paper**, or **Black paper**, then click **Export PDF** to download the current saved version. PDF background defaults to white and is independent of the dark preview. A heading and its content up to the next heading move together to the next page when they do not fit; sections longer than a full page can span pages. No PDF is generated automatically. Your browser controls the download location.

Use a fenced `mermaid` block for diagrams in both preview and PDF:

````markdown
```mermaid
flowchart LR
    A[Open file] --> B[Save changes] --> C[Export PDF]
```
````

Save the file to update the diagram. Invalid diagrams show their source and an error message; other content remains readable. **Open example** includes a working diagram.

You can also start with a target file:

```bash
npm start -- /path/to/notes.md
npm start -- /path/to/notes.md --port 4180 --interval 500
```

The default address is `127.0.0.1:4177`, with a 300 ms file check interval. `--port 0` selects an available port. Set `TOOLKIT_CHROMIUM` to your Chrome/Chromium executable if it is not detected:

```bash
TOOLKIT_CHROMIUM=/path/to/chromium npm start
```

For login startup on Linux with systemd, run:

```bash
npm run autostart:install
systemctl --user start toolkit.service
```

The user service starts toolkit at **http://127.0.0.1:4177** when you log in. Stop
an existing manually launched toolkit before starting the service on the same
port. Use `systemctl --user stop toolkit.service` to stop it, or
`npm run autostart:remove` to remove login startup. Re-run the installer after
moving the product or changing the Node.js installation path.

A manually launched `npm start` stops with **Ctrl+C**. To remove the toolkit,
remove its login service if installed, stop it and delete this folder; original
Markdown/PDF files and downloads elsewhere remain yours.

For **live TeX → PDF**, use **Markdown / TeX to PDF** and open a saved `.tex`
path. Install XeLaTeX (`texlive-xetex` on Arch); set `TOOLKIT_TEX_ENGINE` to another
installed TeX engine if needed. Save edits in your editor to update the preview,
including local files referenced by `\input` and local graphics. **Source** shows
the saved source; **Open PDF preview in new tab** is available if the embedded
viewer does not display it. **Save PDF** is the explicit download step. Paper
size and colors come from the TeX document. Compiler logs, auxiliary files and
intermediate PDFs use a temporary directory that is removed after success,
errors or cancellation; no compiler files are placed beside your source. A
failed compile keeps the last successful preview and disables saving until fixed.
Bibliography/index processors and automatic missing-package installation are not
run. See [description.md](description.md) for limits.

For native circular desktop tools, the held Super+Alt+click integration and
FileX's **T** vertical tool menu, install the adjacent
[Arch/KDE integration](https://github.com/Azusalina/integrate-toolkit-arch/blob/master/README.md). Its native save dialog
lets you choose the result directory and filename. This integration is separate
from the existing local web login service.

This is an independent repository at `/home/a/Documents/products/toolkit`, published as [Azusalina/toolkit](https://github.com/Azusalina/toolkit). Run `git add`, `git commit`, and `git push` here. Its source has moved out of `someProducts`; hub pushes no longer publish this project.


## Toolkit Win compatibility work (2026-10-29)

This independent working copy is based on original toolkit commit `6d8e098`.
The original Linux toolkit received only the separately requested project-local
FFmpeg integration. Windows work is in this directory.

JS/MJS flowcharts now request generated Mermaid syntax and render it in the
current browser, including Firefox; the SVG is displayed as an inert blob image
and downloaded explicitly. No server Chromium is launched by this path. The
existing server-rendered API is retained for compatibility. Local assets and
strict Mermaid rendering are retained; code is parsed rather than executed.
The renderer is bundled at npm install time from Mermaid's core entry and current
installed DOMPurify/KaTeX. This avoids serving the vendor's prebuilt bundle,
which still embedded an older sanitizer despite a clean npm advisory report.

Windows changes include Edge/Chrome/Chromium installation-folder discovery,
optional Playwright Chromium discovery, quoted browser paths, Python executable
and py-launcher discovery, native venv Scripts/python.exe paths, shell-free
subprocess invocation, hidden helper windows and taskkill /T cancellation.
Quoted Explorer file paths, Unicode/spaces, home shorthand without HOME and
Windows file-URL conversion are handled. Optional Poppler supports project-local
binaries and explicit overrides. Scribd still needs Chromium/Chrome plus matching
ChromeDriver; Edge PDF rendering does not imply ChromeDriver can drive Edge.

Npm setup/test commands use a Node-based Python launcher rather than requiring
python3 or Unix venv paths. `start.cmd`, a read-only dependency doctor and
current-user Windows Startup registration are included. Login startup is never
automatically installed. The Linux fallback uses toolkit-win.service, preserving
the original toolkit service. The Windows startup entry uses Windows Script Host;
enterprise policies can disable this optional host.

FFmpeg and ffprobe live under `tools/ffmpeg/<platform>-<arch>/bin`; both Linux and
Windows x64 builds were downloaded and SHA256-verified in this working copy.
Runtime and URL-audio postprocessing use project-local paths only, ignoring
system PATH and external FFmpeg overrides. Binaries, source checkout, virtual
environments and generated renderer are ignored by Git. Fresh clones run npm ci,
then npm run ffmpeg:setup. The installer downloads BtbN's GPL 8.1 builds linked by
[FFmpeg](https://ffmpeg.org/download.html), validates the release asset digest,
keeps licenses/build metadata and replaces an existing install only after
validation. Linux uses tar/xz (unzip only to prepare a Windows archive); Windows
11 uses its built-in tar. Only x64 Linux/Windows are currently supported.

Verification includes 40 existing/platform Node checks, an additional cleared-PATH
conversion check, and actual Firefox SVG file/preview/download, Unicode name,
syntax error, separate-tab and mobile checks. The original Linux toolkit's 33
regression tests passed with its downloaded FFmpeg build. Windows path/startup
logic was tested with simulated Windows inputs on Linux; native Windows behavior
is separately covered by the added Windows GitHub Actions workflow. Until that
workflow succeeds, no native Windows end-to-end pass is claimed.

References: [Mermaid browser API](https://mermaid.js.org/config/usage.html),
[Playwright browsers](https://playwright.dev/docs/browsers),
[Node subprocess behavior](https://nodejs.org/api/child_process.html).

Native Windows validation subsequently passed in
[GitHub Actions run 40806981427](https://github.com/Azusalina/someProducts/actions/runs/40806981427)
for code commit `30dd60f`: clean npm ci/postinstall bundling, npm audit, local
Windows FFmpeg download, compatibility/PDF core tests, a cleared-PATH audio
conversion, and the actual Firefox SVG preview/download workflow. Optional
Python converters, Scribd access and TeX/Poppler tools were not exercised on that
Windows runner. The local Linux regression runs remain the evidence for those
optional-tool pipelines.

A second native Windows run also passed
[40807391905](https://github.com/Azusalina/someProducts/actions/runs/40807391905),
including actual PDF generation through the automatically discovered installed
Edge/Chrome executable and stopping an owned process using Windows taskkill.
The optional Scribd adapter retains ChromeDriver's default browser discovery
when invoked directly without TOOLKIT_CHROMIUM; its offline Selenium and browser
integration checks passed locally after this fallback adjustment.


## Long URL audio pipeline (2026-10-29)

The former URL path kept download/conversion inside a single POST and buffered
its result as a browser Blob. Its 250 MB working/output limits also counted source,
FLAC and ZIP files together. For long recordings these limits could raise an
exception, returned by the generic handler as HTTP 400. The supplied three-hour
YouTube sample produced a 1,512,007,580-byte FLAC, making that limit insufficient.

The current browser uses POST `/api/media/start` (202), GET `/api/media/status`
and POST `/api/media/cancel`. Background tasks snapshot the selected rows, share
the existing operation slots with scans/local conversions, and send incremental
extraction/download/conversion/packaging/retry status. GET/HEAD
`/api/media/file/<random-id>` uses the existing HttpOnly session plus an
unguessable local link. Status and cancellation remain scoped to the page view;
expired links return 410 and concurrent operations return 409. The synchronous
`/api/media/audio` endpoint remains compatible with existing callers.

Only audio streams are selected where available. HTTP downloads use 8 MiB ranges,
resume yt-dlp partial files and retry network/fragment failures with bounded
backoff. Native HLS/DASH uses two concurrent fragments and fails on missing
fragments rather than silently producing incomplete audio. A separate three-attempt
loop covers transient extraction errors (408/429/500/502/503/504, timeouts and
connection failures); it refreshes extracted URLs on retries. Permanent 400/403
errors are preserved. Completed batch files use ZIP_STORED to avoid recompressing
already encoded audio, then remove individual working copies. FFmpeg/ffprobe
remain strictly project-local. SSRF checks and local-file FFmpeg restrictions
remain in effect. A retry uses the same format selection, not a quality downgrade.

Validation: the supplied video `OMnCTAZz2-E` completed full source download,
FLAC encoding and streamed result download on this Linux host. ffprobe verified
10,965.205333 seconds, FLAC, 48 kHz stereo, 24-bit and 1,512,007,580 bytes (about
1.41 GiB). FLAC preserves decoded source precision; it does not make YouTube's
lossy source lossless. Local HTTP fixtures verify transient 503 recovery and no
retry of permanent 400, multi-item ZIP, MP3/FLAC/original extraction and the
production private-network guard. Node tests exercise a sparse result larger than
250 MB, HEAD/ranges, interrupted-download retry, cancellation, slot release,
retention/eviction, authentication and bounded progress parsing. Firefox tests
exercise polling, native download links, repeated download, local conversion and
cancellation. Windows CI runs the background-job tests and Firefox UI; the live
YouTube conversion was performed on Linux, not on Windows. Upstream site changes,
access restrictions, disk capacity and network availability can still cause
failures, which retain their specific error text.

Regression result for this change: Linux toolkit 39/39 Node tests passed;
toolkit-win 46 Node tests passed with two Windows-only tests skipped on Linux.
Both products passed the six real media-worker fixture tests. The toolkit-win
Firefox UI and Linux toolkit Chromium UI passed. Native Windows execution of the
new job/Firefox tests is covered by the updated Windows workflow.

The first native Windows run caught a cleanup-test timing assumption: aborting an
HTTP transfer can leave its server-side reader active briefly. Links are revoked
immediately while files are intentionally retained until readers close. The test
now waits (bounded to three seconds) for that asynchronous cleanup; recursive
removal also retries transient Windows file locks. The Linux production service
additionally completed the supplied source-audio download using the final 8 MiB
HTTP chunks (213,796,221-byte Opus output), without another FLAC encode.


## Word and Excel to PDF (2026-11-11)

The **Word / Excel to PDF** tool accepts DOC/DOCX/XLS/XLSX uploads and converts
them locally using LibreOffice Writer/Calc. It has a PDF filename field, explicit
Convert/Cancel/Download actions, a full right-column PDF.js canvas preview with
page navigation, and a browser-native Open PDF link. Inputs, result Blob URLs
and PDF preview state remain independent in each browser tab. The tool participates
in existing navigation hide/reorder preferences. File/format changes clear stale
results. Saving is explicit; source files are never rewritten.

`src/office/runtime.js` discovers LibreOffice from TOOLKIT_LIBREOFFICE, Windows
Program Files/LocalAppData, macOS's standard application directory, or PATH.
Windows prefers soffice.com for console/headless operation. Each conversion uses
an exclusive temporary directory, copied source, output subdirectory and a unique
file-URL UserInstallation profile. It therefore does not send a conversion into
an existing desktop LibreOffice session. The temporary profile disables macro
execution, active OLE/DDE content and untrusted referer links. This is not an OS
sandbox; linked resources and platform fonts can affect rendering.

`src/office/service.js` streams the authenticated upload to disk, accepts fixed
format names and verifies OOXML ZIP / legacy compound-file signatures. The fixed
source filename and argument-array invocation avoid interpreting uploaded names
as paths or shell commands. Limits: 100 MB input, 100 MB PDF, recursive 512 MB
working-data quota, 180-second conversion deadline, one operation per view and
two Office operations per server. Client disconnect, cancel, page expiration or
shutdown aborts owned work. Process-group termination on Unix and taskkill /T on
Windows stop the converter tree. Temporary files/profile are removed on success,
failure and cancellation, with retries for Windows file locks. No result library
or persistent document cache is created.

POST `/api/office/convert?extension=docx&sheets=print` returns PDF bytes under the
existing local cookie/Host/Origin/view checks. Errors retain useful messages;
unsupported formats use 415, size/quota 413, busy 409, missing LibreOffice 503 and
timeout 504. Failed/encrypted files that LibreOffice does not export produce an
error rather than an empty download. Password entry is not supported.

Excel uses calc_pdf_Export and the original print/page settings by default.
The explicit One page per sheet mode sets SinglePageSheets: this deliberately
includes hidden sheets and ignores print ranges/paper sizes, as stated beside
the control. It can produce large custom-sized pages. Word uses writer_pdf_Export
and its existing page settings. LibreOffice rendering and available fonts can
produce differences from Microsoft Office. No cloud relay, Microsoft Office
installation or Chromium server is required for this tool.

Sources: [LibreOffice startup parameters](https://help.libreoffice.org/latest/en-US/text/shared/guide/start_parameters.html)
and [PDF export parameters](https://help.libreoffice.org/latest/en-US/text/shared/guide/pdf_params.html).
Tests use self-authored OOXML fixtures under tests/fixtures/office, reproducible
with Python's standard-library generate.py. The Word fixture includes formatted
text, Traditional Chinese, a table and a page break; the Excel fixture includes
formulas, a wide multi-page sheet, another visible sheet and a hidden sheet.
Legacy DOC/XLS fixtures are generated temporarily through LibreOffice itself.
`npm test` covers real four-format conversion, PDF page counts/layout modes,
original-byte preservation, profile cleanup, cancellation/timeouts and session
checks. `npm run test:office` runs actual conversion and browser preview/download
checks; use `node tests/office-browser.js --firefox` for Firefox. On Linux,
LibreOffice 26.8.2.2 successfully converted all four formats. Extracted PDF text
preserved Chinese/table content and spreadsheet formula values; first-page render
and desktop/mobile screenshots were visually inspected. The Windows workflow
installs LibreOffice and runs the same converter/API and Firefox checks.

Regression validation for this feature: Linux toolkit 43/43 Node tests passed;
toolkit-win 50 Node tests passed with two Windows-only checks skipped on Linux.
The final Office API subset also passed two-view concurrency, a rejected third
job and active-conversion shutdown cleanup. Actual Office browser workflows
passed in Linux Chromium and Firefox, including PDF canvas/page controls,
Unicode output filenames, per-tab isolation, mobile width, cancellation, stale
result clearing and navigation customization. Windows native validation is
run by `.github/workflows/toolkit-win.yml` in the someProducts repository.


## Embedded HTML in Markdown (2026-11-12)

Markdown's `html` option is now enabled. Previously literal HTML was escaped,
including common `<br>` line breaks inside pipe-table cells. HTML inline tokens
and HTML blocks now go through the same shared preview/export pipeline. Ordinary
Markdown, highlighted code, task checkboxes, Mermaid and heading section grouping
continue to work. Markdown heading labels/IDs omit HTML formatting tags. Native
HTML headings render as HTML; the outline and keep-section grouping still follow
Markdown heading tokens. Fenced/inline code retains literal HTML source.

`src/modules/markdown/html.js` uses sanitize-html 2.18.2, with explicit tag,
attribute and CSS value allowlists. Supported content includes headings, spans,
paragraphs/divs, emphasis, underline/deletion/highlight, sub/sup, lists,
blockquote/code, details/summary, links, images and HTML tables including merged
cells. Inline CSS covers text color/background-color, font family/size/weight,
line height, spacing, dimensions, borders and table/text alignment. Legacy align,
valign, width and height attributes also become permitted inline styles so the
shared document stylesheet does not override them. Existing inline styles take
precedence over these attribute fallbacks. Arbitrary stylesheet blocks, scripts,
frames/objects, raw SVG/MathML, event handlers, forms and non-checkbox inputs are
filtered. CSS properties that can load URLs or install behavior are not allowed.
No arbitrary style sheet, external font, external image or document script is
needed to render this feature; existing iframe/PDF CSP and PDF network blocking
remain in place. HTML inside raw HTML blocks follows markdown-it/CommonMark
parsing rules: use HTML tags for their contents rather than assuming Markdown
syntax inside every HTML block will be expanded.

HTML is sanitized as a complete rendered fragment, preserving tag pairs that
span separate Markdown tokens. A first parse collects image references, then
relative raster images are resolved by the existing localImage helper with the
same realpath, symlink containment, format and 5 MB bounds as Markdown images.
A second pass substitutes the embedded image data; failures become inert
missing-image text and warnings. Duplicate image URLs are loaded once per render.
Only SVG image data generated by the trusted Mermaid renderer bypasses the
raster-input restriction; user-provided SVG is still excluded. Sanitization
applies equally to Markdown-generated and raw HTML links: document anchors stay
local, HTTP(S)/email links open only after explicit activation with noopener/
noreferrer, and other schemes cannot turn into active links. Task checkboxes
remain disabled. Preview rendering and fresh PDF exports use this exact HTML;
source files are unchanged and no automatic PDF cache is introduced.

Validation adds `tests/markdown-html.test.js` and
`tests/markdown-html-browser.js` (`npm run test:html`, or append `--firefox` to
the Node script). Unit checks cover table-cell and standalone HTML, native tables,
colspan/rowspan, formatting/alignment, literal code, local HTML image embedding and
filtering of scripts/events/unsafe CSS/remote resources. Real Chromium and Firefox
checks open a saved Markdown file, inspect DOM and computed styles, export PDF,
extract PDF text with local PDF.js and verify that `<br>` produced different text
y-coordinates. The exported PDF also contains its embedded raster image. Saved
edits update HTML preview correctly; code stays literal, filenames/sources remain
unchanged and no remote browser requests occur. The Windows workflow runs the
same HTML unit and Firefox preview/PDF checks on its native runner.

Sanitizer reference: [maintained sanitize-html package](https://github.com/apostrophecms/apostrophe/tree/main/packages/sanitize-html).

HTML regression result: Linux toolkit 46/46 Node tests passed; toolkit-win
53 passed with two native Windows checks skipped on Linux. Actual Firefox and
Chromium preview/PDF workflows passed, including printed line breaks, HTML table
cell merges, style/alignment, sub/sup, lists, embedded images and saved-file updates.
The Windows variant npm audit reported zero vulnerabilities after installing the
HTML sanitizer. Screenshots and PDF page rendering were visually inspected.


## Editable URL audio download names (2026-11-20)

URL audio includes an optional Download filename field. Enter a name before
starting a download, or edit it after the result is ready and click its download
link again. Empty input keeps the source filename. The actual result extension is
preserved: MP3, FLAC, the discovered Original audio extension, or ZIP for multiple
selected items. A supplied old audio/ZIP suffix is replaced by the actual suffix,
so changing a name does not imply transcoding. With multiple items the custom name
applies to the ZIP; its numbered audio members retain their source names.

`public/media.js` updates the ready attachment URL with an optional filename query
parameter. `MediaJobs.send()` reads that display name independently of the stored
working filename, emits it as a UTF-8 Content-Disposition filename and keeps the
content length, range behavior and file bytes. Opus attachments use the generic
binary content type to prevent Windows Firefox from replacing `.opus` with `.oga`. It does not
rename temporary files, restart extraction or re-encode audio. Names are bounded,
retain Unicode, replace path/control/Windows-invalid characters, and avoid
Windows reserved basenames. They stay independent in each page's form state;
no filename preferences are persisted to localStorage.

Focused verification: seven media-job tests pass in each toolkit, including custom
Unicode names over real HTTP range/HEAD requests and unchanged stored filenames.
Chromium and Firefox UI checks cover default names, custom audio/ZIP names,
extension correction, Original Opus, edits after readiness, clearing a custom
name, page isolation, real local FLAC conversion and cancellation. Attachment
fixtures use real HTTP responses to include older Chromium/Playwright download
manager behavior in the check.


## Interface theme switch (2026-11-21)

The top-right Light mode / Dark mode button switches every tool's interface and
Markdown preview. Dark remains the default. The browser remembers the explicit
choice under `toolkit-theme`; other open toolkit tabs synchronize their theme.
When localStorage is unavailable, switching still works for the current page.
The small CSP-compatible external `theme.js` restores the choice before the
stylesheet loads. Shared CSS palette variables keep both themes monochrome and
retain the existing glass surfaces and layout. Markdown preview changes its body
class without reloading the iframe, preserving scroll and the loaded document;
subsequent saved-file renders use the current theme. PDF export paper selection
(white, yellow or black), rendered PDF pages, photos and generated SVG contents
keep their independent settings.

Validation: Chromium (Linux) and Firefox checks passed for both modes across all
tools, preview scroll preservation, saved-file updates, reload persistence,
cross-tab synchronization, mobile width and blocked localStorage. The existing
Linux browser/PDF regression also passed, including Zen, Mermaid, source
watching and white/yellow/black PDF export.


## Markdown LaTeX math and paper-page preview (2026-11-21)

Markdown uses KaTeX 0.19.1 with `@mdit/plugin-tex` 1.0.2, compatible with the
existing Markdown-it 14 renderer. Both dollar and LaTeX bracket delimiters, math
fences, and Markdown-table formulas are supported; ordinary code remains literal.
This is KaTeX's supported math syntax, not a complete LaTeX document compiler;
standalone `.tex` files still use the existing TeX module. Escape currency dollars
with `\$` when delimiters would otherwise be ambiguous. Invalid formulas retain
escaped source and add a warning without losing the rest of the document.

The parser assigns unpredictable markers to generated formulas, sanitizes the
complete ordinary HTML fragment using the existing policy, then restores only
those exact KaTeX results. Raw source SVG/MathML remains filtered. KaTeX runs with
`trust:false`, isolated formula macros, `maxExpand:1000` and `maxSize:20`.
`documentStyle()` embeds the installed KaTeX stylesheet and only local WOFF2 font
sources as data URLs. Both preview CSP layers and the print document allow these
embedded fonts, with no external resources or preview scripts. Export waits for
fonts to load. Mermaid and ordinary HTML share the same existing render path.

`Page breaks` is an off-by-default page-local switch. It displays the actual
in-memory PDF from the current rendered Markdown snapshot via local PDF.js,
rather than drawing approximate fixed-height rules over HTML. Thus A4/Letter
geometry, 18 mm print margins, section keep-together behavior and white/yellow/
black paper match PDF export for the same saved revision and options. Explicit
Export PDF still rereads the saved file at click time and is independent of the
preview. Reading mode continues to follow the dark/light interface theme.

The authenticated, view-scoped `POST /api/preview/pdf` accepts paper/background,
cancels the previous preview for that view, and cancels Chromium when its HTTP
response disconnects or the view closes. The client debounces saved-file/option
changes, aborts superseded requests and rejects stale results. PDF.js creates
page placeholders and renders canvases only near the scroll viewport; distant
canvases are released. Resize re-renders nearby pages. The paper view preserves
its reading position for the same file, supports heading-outline navigation,
Source and Zen/Escape, and keeps its state independent between browser tabs.
Disabling it releases the PDF worker/canvases and restores the existing HTML
preview. Missing-browser errors leave continuous reading available.

Sources: [KaTeX options](https://katex.org/docs/options.html),
[KaTeX security](https://katex.org/docs/security.html),
[Markdown TeX parser](https://mdit-plugins.github.io/tex.html).

Validation commands: `node --test tests/markdown-math.test.js`,
`node tests/markdown-pages-browser.js`, and the same browser script with
`--firefox`. Windows CI includes both new checks. The tests compare actual preview
and exported PDF page counts/text, A4/Letter dimensions, section boundaries,
embedded fonts, paper pixels, live updates, Source/Zen, mobile, cancellation and
page-local mode. PDF pages were rendered with Poppler for visual inspection.

Verified locally: Linux 53/53 tests; Windows variant on Linux 60 passed and
2 native-only tests skipped. Chromium and Firefox math/page browser checks and
the existing Firefox HTML/PDF check passed. Both npm audits reported zero
vulnerabilities. Linux renderer dependencies were updated within their declared
compatible ranges, and the Node minimum is 22.12 to match the math CLI dependency.


## Interactive content layout, SVG and heading references (2026-11-26)

The Markdown preview has an Edit layout mode. Clicking a rendered block selects
it and shows position, size, alignment, ordering and page controls. The selected
item's Drag handle adjusts X/Y offsets in mm; Move up/down reorders its flow
block. Text movement operates on paragraphs/headings/list blocks rather than
individual characters. Images and tables expose Resize handles plus width as a
percentage of their content area and optional height in mm. Image corner resizing
changes width and normally retains its aspect ratio. Relative offsets do not
reflow surrounding text; use ordering and Start new page for page membership.
Source/Zen and paper-page view remain available; editing shows HTML beside the live PDF and
Done returns to paper view when that was active before editing.

`src/core/layout.js` assigns renderer-owned content IDs after source sanitization,
math restoration and heading-link resolution. It flattens/rebuilds generated
heading groups, preserving automatic section keep-together behavior while
splitting groups at manual page boundaries. Metadata includes nested image/table
targets and their owning flow block. Only numeric offsets/sizes, alignment,
boolean page flags and a complete unique permutation of known flow IDs are
accepted by authenticated view-scoped `POST /api/layout`; arbitrary HTML/CSS is
never accepted. Changes apply to a private original HTML snapshot, preventing
style accumulation. Revision hashes include the source filename and exact
Markdown content. A stale update returns 409; a Markdown save resets adjustments
rather than applying old IDs to unrelated content. Referenced-image changes keep
layout because the Markdown revision remains the same.

Each completed edit atomically replaces one JSON record for the exact path and
source revision. Linux uses `$XDG_DATA_HOME/toolkit/layouts` (default
`~/.local/share/toolkit/layouts`), and Windows uses `%LOCALAPPDATA%\toolkit\layouts`.
Records contain the source path, time, block order and adjustments. The Markdown,
rendered HTML and preview PDF stay out of the records. New views restore the
latest matching record. Open tabs retain independent working layouts. When two
tabs edit the same revision, the last completed save is restored on reopening.
Saved layouts lists all recorded versions and can delete them individually.
Deleting the displayed version also resets the requesting tab. The page-mode
cache includes layoutVersion; preview uses the adjusted current snapshot, while
explicit export rereads saved Markdown and reapplies only a matching layout.
Pending edits are flushed before export or leaving edit mode. Reset selected
clears styling/page flags; Reset layout also restores the original order.

`<!-- pagebreak -->`, `<!-- page-break -->`, `<!-- newpage -->` and `\newpage`
on their own Markdown line create an explicit page boundary; code remains
literal. Leading/repeated/trailing markers do not create empty pages. The
continuous preview shows a small boundary marker; print output contains only the
actual page break.

SVG support covers relative `.svg` images, base64 SVG image URIs, HTML img tags,
inline SVG and fenced svg blocks. `src/core/svg.js` reads one bounded SVG root,
adds its XML namespaces, preserves viewBox/gradient/style/foreign-content data,
and embeds it as a data-URL img. It is never inserted as an active SVG document,
iframe or object. This uses browser SVG-image restrictions (scripts, interaction
and external resources are disabled), preserving complex self-contained drawings
without expanding the ordinary source-HTML allowlist. Relative image reads retain
folder/symlink/size restrictions and are watched as dependencies. Existing Mermaid
and KaTeX output keep their separate renderer-controlled paths. Unsupported SVG
fences fall back to literal source with a warning. Self-contained SVG is needed
for referenced raster images/fonts; external SVG resources are not fetched.

`src/core/heading-links.js` resolves a hash matching a heading label to its exact
ID while preserving already exact IDs and ordinary custom anchors. The outline
copies ready-to-paste Markdown references, with a selectable-field fallback if
clipboard access is blocked. The iframe handles local heading clicks directly.
PDF.js page preview exposes PDF Link annotations as transparent focusable links;
internal named/direct destinations resolve to the target page/position and
external HTTP/mail links open with noopener. Focus is set without cancelling
Chromium's smooth scroll. PDF exports retain native internal links.

Primary reference: [SVG as an image (MDN)](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_as_an_image).

Validation: Linux 57/57 unit/integration tests; Windows variant on Linux 64 passed,
2 native-only tests skipped. Both Chromium and Firefox layout/SVG browser checks
passed real pointer movement and resizing, table dimensions, flow reordering,
manual page membership, heading-link copying and PDF jumps, live SVG updates,
view isolation, original-source preservation and mobile width. Existing math/page
and HTML/PDF browser workflows also passed in both browsers. Poppler rendered all
three edited PDF pages for visual review; SVG text/gradients, resized tables,
positioned text and forced page starts were intact. Windows CI runs the new
`tests/layout-svg.test.js` and `tests/layout-svg-browser.js --firefox` checks.
