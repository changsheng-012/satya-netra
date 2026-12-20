# Satya Netra

**A browser-based review queue for synthetic welfare records.** A reviewer can start with a district, open a single record and trace every point back to the observations that triggered it.

This portfolio version extends a hackathon dashboard prototype. It uses plain JavaScript, HTML and CSS. All calculations run in the browser, including when you open the app offline.

![Satya Netra overview with district counts, a breakdown of the three rules and the highest-priority record](docs/dashboard.jpg)

## Try it in a minute

1. Extract the complete project folder. Open **index.html** in a modern browser. You can also use the standalone HTML build.
2. Under **Highest priority**, choose **SN-0001**. This record has a location gap, a shared group token and a uniform payment batch.
3. Select **Mark as checked**. The pending count falls from 374 to 373. Open the record again to reverse this step.
4. Open **Districts** and select **112** under **MGNREGA** for **Gorakhpur**. In the queue, choose **Checked** to find the record you just reviewed.
5. Select **Export results** to download all filtered rows. Each includes the review status, evidence and rule settings.

To try a smaller example, import [walkthrough.csv](examples/walkthrough.csv) and follow the [seven-row walkthrough](docs/walkthrough.md).

## What the dashboard measures

The built-in sample contains 2,400 fictional observations from eight districts across MGNREGA, PM-KISAN and Ration Card. A subject token can appear across multiple schemes. This overlap adds zero points.

| Default rule | Trigger | Points | Matching rows |
| --- | --- | ---: | ---: |
| Location gap | Consecutive observations of the same token are over 500 km apart within 24 hours | 40 | 62 |
| Shared group | Four or more distinct subject tokens share a mock group ID | 35 | 107 |
| Uniform batch | At least 101 MGNREGA rows share one district, UTC date, batch ID and identical positive amount | 25 | 210 |

The sample produces **379 matches across 374 distinct records**. A record can trigger each rule once. Three matches on one row add up to 100 review points. These points set the review order. They do not estimate the probability of fraud.

**Adjust rules** changes the thresholds and point values. The three weights must total 100. Changing a rule, successfully importing a new file or refreshing the page clears review progress. Export your report first if you want to keep it.

## Technical design

| File | Responsibility |
| --- | --- |
| [src/csv.js](src/csv.js) | Validate schema, token formats, timestamps and amounts. Serialise samples and reports. |
| [src/sample.js](src/sample.js) | Generate the same 2,400 observations on every run, including cases that should stay out of the queue. |
| [src/engine.js](src/engine.js) | Link tokens, compare consecutive locations, group records, score matches and calculate district counts. |
| [src/app.js](src/app.js) | Render views, manage filters and review status, and handle local file actions. |
| [tests](tests) | Check the rule boundaries, negative cases, input validation and export behaviour. |

The engine groups observations using maps and sorts each subject’s timeline. For *n* rows, the worst-case running time is **O(n log n)** and the working memory is **O(n)**. Amounts are stored in whole paise to avoid rounding errors in equality checks.

## Development

No package installation is needed. With Node.js 20 or later, run these commands from the project folder.

```sh
node --test
node scripts/bundle.cjs
```

The second command generates `dist/Satya_Netra_Demo.html` with the CSS, scripts and sample generator embedded. The equivalent npm commands are `npm test` and `npm run bundle`.

## Scope and limitations

- Use synthetic CSVs only. The [input reference](docs/data-format.md) lists the accepted fields and limits. The app has no service endpoint, database, analytics tracker or government integration.
- Web Crypto hashes mock subject tokens for exact matching when available. This does not anonymise personal information. The app never needs names, government ID numbers or biometric data.
- Approximate district centres represent locations. Travel, centralised data entry and standard rates can explain the sample patterns. A reviewer would need independent evidence to interpret a real event.
- All counts describe generated data. The prototype has no validated detection accuracy, financial savings estimate or role in eligibility decisions.
