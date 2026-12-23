# Notices and credits

## Texts

Toldot Shem fetches texts from [Sefaria](https://www.sefaria.org) while it runs. It stores none of them, with one exception described below. Each passage on screen names its edition and that edition's licence, as Sefaria reports them.

How the app treats a licence (`src/lib/license.ts`):

| Licence Sefaria reports | What the app does |
|---|---|
| Public Domain, CC0 | Shows the text. |
| CC-BY, CC-BY-SA | Shows the text with the edition named beside it. |
| CC-BY-NC and its variants | Shows the text with credit in a free build; links only in a build made with `VITE_COMMERCIAL=true`. |
| unknown, copyright, or none stated | Links to Sefaria. The words are not copied. |

Editions the app asks for by name:

- **The Zohar; London, Soncino Press, 1933** (English). Public domain. Used for the account of the letters and wherever Sefaria has it for a passage of the Zohar.
- **Miqra according to the Masorah** (Hebrew Tanakh), by Dovi and contributors at Hebrew Wikisource. CC-BY-SA. Source: <https://he.wikisource.org/wiki/משתמש:Dovi/מקרא_על_פי_המסורה>.

### The bundled Tanakh index

`public/data/tanakh.json` is a derived work of *Miqra according to the Masorah*, obtained through the Sefaria Export. It was changed as follows: vowel points and cantillation marks were removed; editors' footnotes and layout marks were removed; words were split at punctuation. It is shared under the same licence, **CC-BY-SA**, and may be reused on those terms with credit to Dovi and contributors.

## Data about people

`public/data/lineage.json` records which biblical figure Sefaria lists as a parent of which. These are facts taken from Sefaria's topic pages on the date written in the file. Descriptions of people are not stored; they are fetched from Sefaria when shown and credited there.

## Calendar

Hebrew dates, Torah portions and birthday rules come from **@hebcal/core** (Hebcal), licensed GPL-2.0. <https://github.com/hebcal/hebcal-es6>

## Fonts

- **Frank Ruhl Libre**, SIL Open Font Licence 1.1
- **Newsreader**, SIL Open Font Licence 1.1
- **DM Sans**, SIL Open Font Licence 1.1

All three are bundled through Fontsource.

## Code

Copyright (C) 2026 the Toldot Shem authors. This program is free software; you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation; either version 2 of the License, or (at your option) any later version. It is distributed without any warranty. See [LICENSE](LICENSE).
