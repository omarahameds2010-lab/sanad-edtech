# Sanad Arabic type system

Four families, four jobs. We do **not** pick a font per page, course, teacher,
assignment or notification — that fragments the brand. A surface picks a
**role**, and the role always maps to the same voice.

| Role | Variable | Family | Used for | Never used for |
| --- | --- | --- | --- | --- |
| UI | `--font-ui` | Fustat (variable 200–800) | Navigation, buttons, forms, tables, notifications, settings, prices, metadata | Long exam prose |
| Reading | `--font-reading` | Amiri (400/700) | Lesson text, exam questions, assignment prompts and answers, certificate body | Buttons or dense tables |
| Display | `--font-display` | Aref Ruqaa (400/700) | Teacher name, landing hero, certificate student/course name, signature moments | Body copy, labels, controls |
| Accent | `--font-accent` | Reem Kufi (variable 400–700) | Section eyebrows, course titles, small display labels, chips | Paragraphs |

Rules:

- **Fustat is the default.** Unless a surface is explicitly a reading surface
  or a signature moment, it inherits the UI face.
- **Amiri never appears at less than 15px.** Long-form Arabic needs air:
  `line-height` is at least `1.9`.
- **Aref Ruqaa is a spice, not a base.** One or two moments per screen.
- **No letter-spacing on Arabic.** It breaks letter joining. The only
  letter-spaced text is Latin (`SANAD`, code numbers).
- Latin still uses Inter / Space Grotesk / Cormorant Garamond from Google
  Fonts; these four local faces are for Arabic.

## Source and licence

The files were selected from the local
`Arabic-Fonts-Mega-Archive-main.zip` archive (13,882 files, 9 December 2026),
then converted from TTF to WOFF2 with `fontTools 4.69.1` without subsetting.
All four families are published under the **SIL Open Font License 1.1**:

- Fustat — The Fustat Project Authors
- Amiri — Khaled Hosny / The Amiri Project Authors
- Aref Ruqaa — The Aref Ruqaa Project Authors
- Reem Kufi — The Reem Kufi Project Authors

The complete licence texts are in `licenses/`, fetched from the official
Google Fonts repositories. Keep them with the font files when redistributing.

Sizes: 68 + 48 + 146 + 137 + 52 + 60 = **511 KB** for all six WOFF2 files.
Only Fustat is preloaded; the other roles load when a screen actually uses
them (`font-display: swap`).
