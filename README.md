# InnerScope (心镜)

A lightweight, self-hosted mental health self-assessment site with a dark, hand-drawn pixel aesthetic. It includes 21 tests and 590 questions, and turns your answers into a readable result card you can review and save. There is no account system and no backend: answers and records stay only in your browser.

The interface is available in **English (default)** and **Chinese**, with a language switch in the top-right corner. Your choice is remembered locally.

Keywords: `dark terminal` / `pixel-style accents` / `chalky outlines` / `colored tags` / `hand-drawn doodles`.

## Getting started

### Option 1: Open the file directly

Open `index.html` in a browser. The site is plain HTML, CSS, and JavaScript and works offline.

### Option 2: Local server (recommended)

```bash
node server.js
```

Then visit <http://127.0.0.1:5178>. To use a different port:

```bash
PORT=8080 node server.js
```

## Included tests

| Test | Topic | Items | Result format |
| --- | --- | --- | --- |
| MBTI Personality Tendencies | Personality | 48 | 16 types + four dimensions |
| Big Five Personality Profile | Personality | 20 | Five-factor radar + interpretation |
| Stress & Mood Check | Mood | 12 | Stress index + recovery resources |
| Relationship Patterns | Relationships | 16 | Attachment style + relationship advice |
| Career Interest Spectrum | Career | 24 | Holland code + direction exploration |
| SCL-90 Symptom Self-Assessment | Screening | 90 | Nine-factor radar + total symptom score |
| PHQ-9 Depression Screening | Screening | 9 | 0–27 + five severity levels |
| PDQ-4+ Personality Screening | Screening | 107 | 12 dimensions + cutoff flags |
| GAD-7 Anxiety Screening | Screening | 7 | 0–21 + four severity levels |
| MDQ Bipolar Screening | Screening | 15 | Three-condition rule + symptom distribution |
| ITQ Trauma Reaction Screening | Screening | 13 | ICD-11 algorithm for PTSD / CPTSD |

### Notes on the screening modules

- **SCL-90**: 90 symptoms rated 1–5. Produces a total score, global severity index, positive item count, and nine factor scores, plus seven sleep/appetite items. Screening flags use common references: total > 160, positive items > 43, or any factor mean > 2.
- **PHQ-9**: Nine items about the past two weeks, scored 0–3 for a total of 0–27, split into 0–4 / 5–9 / 10–14 / 15–19 / 20–27. Item 9 asks about self-harm thoughts; when endorsed, the result page shows a safety message.
- **PDQ-4+**: The Chinese revision contains 107 yes/no items across 12 dimensions (items 106–107 are combined items). Common cutoffs: antisocial ≥ 3; paranoid, schizoid, avoidant, obsessive-compulsive, and passive-aggressive ≥ 4; schizotypal, borderline, histrionic, narcissistic, dependent, and depressive ≥ 5.
- **GAD-7**: Seven items about the past two weeks, scored 0–3 for a total of 0–21, split into 0–4 / 5–9 / 10–14 / 15–21. A score of ≥10 is the commonly used cutoff; a Cochrane review reports sensitivity ≈ 0.64 and specificity ≈ 0.91.
- **MDQ**: Thirteen manic/hypomanic symptom items plus two judge items (co-occurrence and functional impact). A common positive screen requires all three: ≥7 symptoms, co-occurrence = yes, and functional impact = yes. Specificity is about 93%–95% but sensitivity about 43%–58%, so a positive result is fairly reliable while a negative result cannot rule out bipolar disorder.
- **ITQ**: Twelve ICD-11 symptom items plus one functional-impairment item. It does not use a total-score cutoff. A symptom counts only at "moderate" severity (≥2); PTSD requires at least one item each from re-experiencing, avoidance, and threat, plus functional impairment. CPTSD additionally requires one item each from affect regulation, self-concept, and relationships. The result says "probable case", not "diagnosis".

Screening results are for reflection only and are not diagnoses. PDQ-4+ items are deliberately extreme and positive rates vary across cultures; SCL-90 and PHQ-9 scores also fluctuate with recent life events. If you are struggling, please seek professional support.

> Copyright note: The SCL-90 and PDQ-4+ items and their Chinese revisions belong to their original authors and publishers. PHQ-9 and GAD-7 are free to use; MDQ and ITQ usage should follow their rights holders. This project is for personal learning and self-reflection, not commercial or clinical diagnosis. For formal clinical use, obtain an authorized version through proper channels.

## Features

- Filter by topic, pick a random test, answer with number keys, go back one question, and confirm before quitting
- Result pages with pixel-style radar / gauge / bar charts, dimension interpretation, strengths, blind spots, and suggestions
- Extra grading, factor comparisons, and crisis resources for clinical screenings
- Save an A4-ratio result card as a PNG (1680 × 2376), designed for readable text on phones
- Copy result text to the clipboard
- My Records: stored in `localStorage`, reviewable and clearable; only complete records are shown
- Clicking a record expands the full result in place instead of navigating away
- Responsive layout for phones, tablets, and desktops
- Honors `prefers-reduced-motion`, with keyboard focus and semantic labels
- English / Chinese interface with a persistent language preference

## Project structure

```text
.
├── index.html                 # Page shell, mascot, icons, language switch
├── css/styles.css             # Visual system and responsive rules
├── js/
│   ├── data.js                # Test library, type profiles, result copy
│   ├── scales.js              # Scale definitions and items
│   ├── engine.js              # Scoring and result generation
│   ├── i18n.en.js             # English translation dictionary
│   ├── i18n.fragments.js      # Static Chinese fragments for dynamic text
│   ├── i18n.js                # Runtime i18n, toggle, persistence
│   └── app.js                 # Routing, quiz, results, records, share card
├── assets/
│   ├── favicon.svg
│   └── fonts/
│       ├── fusion-pixel.woff2
│       └── OFL.txt
├── server.js                  # Zero-dependency local preview server
├── tests/engine.test.js       # Scoring tests
└── README.md
```

## Fonts

Body text uses the system sans-serif stack (Microsoft YaHei on Windows, PingFang on macOS, falling back to Noto Sans SC / system UI). The design favors large, legible text: body text starts at 16px, common text is 18–20px, and headings scale up responsively. The exported card uses the same large-type approach. Earlier releases used the Fusion Pixel Font, but it was designed for 12px integer sizes and became blurred at 13/15px, especially for Chinese, so it is no longer used in the interface or exported cards. The original font files remain in `assets/fonts/`; see [OFL.txt](assets/fonts/OFL.txt) and [TakWolf/fusion-pixel-font](https://github.com/TakWolf/fusion-pixel-font).

## Tests

```bash
node --test tests/engine.test.js
```

The suite covers library counts, all 16 MBTI types, reverse scoring, stress band extremes, attachment patterns, Holland codes, and the scoring boundaries, algorithms, safety messages, and invalid-input handling of SCL-90 / PHQ-9 / PDQ-4+ / GAD-7 / MDQ / ITQ.

## Disclaimer

These tests are tools for self-exploration. They are not psychological diagnoses or medical advice. If you are experiencing ongoing distress, please seek professional help. In mainland China, the national mental health support hotline is 12356 (subject to local availability); in an emergency, call 120 or 110.
