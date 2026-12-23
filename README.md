# Toldot Shem · תולדות שם

Study a Hebrew name: letter by letter in the Zohar, word by word through Tanakh, and by the day it was given.

**Use it: https://belchonen123.github.io/toldot-shem/**

You write a name. The app returns a study of it, with every passage fetched live from [Sefaria](https://www.sefaria.org) and shown with its reference, edition and licence.

## What a study contains

| Section | What it shows | Where it comes from |
|---|---|---|
| The letters | The name set in large letters. Choose one to read how that letter came before the Holy One asking that the world be created through her. | Zohar, Introduction 6:22-39, fetched live. English: Soncino, 1933, public domain. |
| The whole name | The name as written, how it is taken apart, and its letters as numbers. | Computed in the browser. |
| Each word | How many verses of Tanakh hold the word, book by book; where it first stands; forms with a prefix; other spellings. | A bundled index of the Tanakh (see below). Verses themselves are fetched live. |
| Who carried the name | The person or place Sefaria files under that name, the family, and the line of descent Sefaria records. | Sefaria topic pages and their parent and child links. |
| In the Zohar, Mishnah, Talmud, Midrash | The passages Sefaria's search ranks first for the exact spelling. | Sefaria search, then each passage fetched live. |
| Where the names meet | Verses that hold two words of the name, or neighbouring verses that hold one each; and how the people stand to each other by descent. | The bundled index and the lineage data. |
| A verse for the name | Verses that open with the first letter of the name and close with its last, with the source of the custom. | Rashi on Micah 6:9, fetched live; candidates from the bundled index. |
| The day of birth | The Hebrew date, the Torah portion of that week, how the Zohar opens that portion, coming Hebrew birthdays (with a calendar file), and the age of mitzvot. | [Hebcal](https://github.com/hebcal/hebcal-es6), running in the browser. |
| How the name was checked | The method, the counts, and the licence of every part. | |

## Rules the app keeps

1. **Nothing from memory.** Every Torah passage is pulled from Sefaria while you read and carries its reference. The only prose the app writes about a source is the two-line summary beside each letter, which is marked as adapted and always sits above the full passage.
2. **The licence decides.** Each edition Sefaria returns carries a licence. Public domain and CC0 are shown; CC-BY and CC-BY-SA are shown with credit; CC-BY-NC is shown with credit in this free build only; anything unknown or copyrighted is linked and not copied. That is why the Aramaic of the Zohar is a link and its 1933 English is on the page. See `src/lib/license.ts`.
3. **One request at a time.** All calls to Sefaria go through one queue: serial, spaced, cached for the session, retried when the server is busy, and slowed down when Sefaria answers "too many requests". See `src/lib/sefaria.ts`.
4. **The birth date stays on the device.** Dates are computed locally. The page address holds the name, so a study can be shared; it never holds the date.
5. **Counts are not claims.** A count shows where a spelling occurs. It does not establish anyone's ancestry, and nothing in the app is a ruling of halakhah.

## The checks

```
npm test             # 127 offline checks of the logic
npm run verify:live  # 7 checks against Sefaria itself, about 30 seconds
npm run test:e2e     # the published build in five browser profiles, about 10 minutes
```

**Offline.** The suite starts from a printed name study used as the reference for this build. That study reports, for one edition of the Tanakh, 23,206 verse records and these counts: ציון 108, חזקיהו 66, יחזקיהו 36, חזקיה 8, אברהם 128, בני ציון 2, and no verse with the phrase בן ציון. `tests/tanakh.test.ts` asserts every one of them against the index this app builds.

**Live.** Fetches each of the sixteen Zohar paragraphs the app points to and confirms that all twenty-two letters are named where the app says they are, that the editions still carry the licences the app relies on, and that Hebcal and Sefaria name the same Torah portion this week.

**In browsers.** `e2e/` drives the published folder (`docs/`), served under a sub-path with gzip as GitHub Pages serves it, in Chromium, Firefox and WebKit on the desktop, and in an iPhone 14 profile (WebKit) and a Pixel 7 profile (Chromium). Each profile types a name into the real form, reads the study that comes back, uses it from the keyboard, saves the calendar file, checks that a birth date stays with its own study, and prints. `e2e/aria.spec.ts` then reads each page the way a screen reader does, from the accessibility tree: landmarks, heading order, the name of every button and link, which language each piece is marked as, and what is announced when something changes. Answers from Sefaria are kept on disk between profiles so each distinct request is made once; one request per study is always sent by the browser itself, so every engine proves it can reach Sefaria across origins.

| Measured on the published build | Result |
|---|---|
| Browser profiles | 5 of 5 pass: Chromium, Firefox, WebKit, iPhone 14 (WebKit), Pixel 7 (Chromium) |
| Accessibility audit (axe-core, WCAG 2.2 A and AA) on the first page, the first page with its letter board, a suggestion and an error showing, and a loaded study with everything opened | 0 violations in every profile |
| Lighthouse, first page, phone profile (slow 4G, CPU slowed 4x) | Performance 99, Accessibility 100, Best Practices 100, SEO 100. First paint 1.2 s, largest paint 1.7 s, layout shift 0.009 |
| Lighthouse, first page, desktop profile | 100, 100, 100, 100 |
| Lighthouse, a shared study link, desktop profile | Performance 98, Accessibility 100, Best Practices 100, SEO 100 |
| Lighthouse, a shared study link, phone profile with the slow network and CPU really applied (five runs) | Performance 71 to 76, Accessibility 100, Best Practices 100, SEO 100. First paint 1.2 to 1.4 s, largest paint 2.3 to 2.5 s, layout shift 0. The score is held down by blocking time of 1.0 to 1.6 s: on a CPU slowed fourfold, laying out the name, its letters and each part of the report takes about a second in all, in steps of up to 0.4 s. That figure did not come down in this round; what did is the total work (about a quarter less) and the wait for the report (about four seconds sooner on the slow connection) |
| What a screen reader is given | One banner, one navigation list and one main region that holds the name and the report; one top heading and no skipped heading level; no button or link without a name; no two links with one name that go to different places; Hebrew marked as Hebrew and English as English; the chart offers the books that have the word (3 of 39 for רחל) and the same numbers as a table. Asserted in every profile from the page, and in Chromium also from the tree the browser hands to a screen reader |
| First load | 146 KB over the wire: the page with its styles inside it, a 25 KB script and three fonts. The Tanakh index (724 KB as GitHub serves it) is fetched after the first paint and read one book at a time while it is still downloading, in slices of a few milliseconds, so the page never freezes and the first books are indexed before the last have arrived. The calendar code loads only when a birth date is given. A shared link shows the name and its letters at once and fills in the report when the index arrives. |
| On the public address, the day it was published (2026-12-23) | A full study run through the form in Chromium, Firefox and WebKit (iPhone 14 profile) with nothing cached or stood in for: the counts and passages are right, the birth date is not in the address, no console errors, no failed requests. Lighthouse there: first page 99 on the phone profile and 100 on desktop; a study 98 on desktop and 81 on the slow-phone profile (one run); accessibility, best practices and SEO 100 on all four |
| When the connection fails | Every part says so in plain words with a "Try again" button; the Tanakh counts still work; trying again after the connection returns succeeds |
| Printed | A full-page cover, a page listing each letter of the name with what the Zohar says of it, each part of the report on its own sheet, page numbers. Checked by rendering every page of the PDF. |

**Not covered by these checks:** a physical phone (the phone runs are browser profiles on a PC), Safari itself (WebKit is its engine, not the same build), and a screen reader read aloud (what a screen reader is given is asserted in detail, as above; nobody has listened to NVDA, JAWS, VoiceOver or TalkBack speak it).

## Data that ships with the app

| File | Contents | Source and licence |
|---|---|---|
| `public/data/tanakh.json` | The Tanakh reduced to consonants: vowel and cantillation marks removed, editors' footnotes removed, words split at punctuation. Ordinary JSON, written one book to a line so the app can read it as it downloads. | *Miqra according to the Masorah* (Dovi and contributors, Hebrew Wikisource), **CC-BY-SA**, taken from the Sefaria Export. The reduced text is a derived work under the same licence. |
| `public/data/lineage.json` | 229 biblical figures with their recorded parents. | Parent and child links from Sefaria's topic pages. |
| `public/data/zohar-sections.json` | The sections of the Zohar as Sefaria arranges them. | Sefaria's index record for the Zohar. |

Rebuild them with `npm run data:tanakh`, `npm run data:lineage` and `npm run data:zohar`. The lineage build makes about 250 requests to Sefaria, one at a time and more than a second apart; run it rarely.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
npx playwright install chromium firefox webkit   # once, before npm run test:e2e
```

The build is a static site with a relative base, so it runs from any folder.

### Publish

```
npm run build:pages   # runs the tests, builds, and rewrites docs/
```

GitHub Pages serves the `docs/` folder of the `main` branch, so the site changes when a commit that touches `docs/` is merged. Commit `docs/` together with the source change that produced it.

### One file, no server

```
npm run build:single  # dist-single/Toldot Shem.html
```

The whole app in one HTML file that opens with a double-click. It still fetches passages from Sefaria, so it needs a connection.

### A paid build

Set `VITE_COMMERCIAL=true` at build time. Editions under a non-commercial licence then become links instead of text. Nothing else changes.

## Licences

- **Code:** GPL-2.0-or-later, because the app bundles `@hebcal/core`, which is GPL-2.0.
- **Fonts:** Frank Ruhl Libre, Newsreader and DM Sans, each under the SIL Open Font Licence 1.1.
- **Texts:** each passage is shown under the licence of its edition, named beside it. See [NOTICE.md](NOTICE.md).

Texts from Sefaria. Dates from Hebcal. Free and open source.
