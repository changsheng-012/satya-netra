# CSV input reference

Download a full sample from **Import CSV** or edit [walkthrough.csv](../examples/walkthrough.csv). Use only fictional records in this exercise. The parser checks the structure of identifiers but cannot verify where the data came from.

## Format

Use a UTF-8 CSV with exactly these columns in this order.

```csv
record_id,scheme,subject_id,district,observed_at,group_id,batch_id,amount_inr
SN-0001,MGNREGA,SUB-0001,Gorakhpur,2026-03-12T08:30:00Z,GRP-0001,BAT-0001,176.00
SN-0211,PM-KISAN,SUB-0001,Kozhikode,2026-03-12T13:00:00Z,,,2000
```

| Field | Accepted values |
| --- | --- |
| record_id | A unique SN- prefix followed by four to six digits, such as SN-0001 |
| scheme | MGNREGA, PM-KISAN or Ration Card |
| subject_id | SUB- and four to six digits. Reuse a token to link fictional observations. |
| district | Gorakhpur, Kozhikode, Indore, Jaipur, Patna, Surat, Nagpur or Ranchi |
| observed_at | A valid UTC date and time in YYYY-MM-DDTHH:mm:ssZ format |
| group_id | GRP- and four to six digits, or an empty cell. A group labels related demo records. |
| batch_id | BAT- and four to six digits, or an empty cell. Only MGNREGA rows enter the batch rule. |
| amount_inr | A number between 0 and 9999999.99 with up to two decimal places. Omit currency symbols, grouping commas and leading zeros. |

The limit is 10,000 rows and 2 MiB, with up to 512 characters per line. Keep each observation on a single line. The parser supports quoted fields, a UTF-8 byte order mark and Windows or Unix line endings. If validation fails, correct the indicated row and import again. The active review session remains intact.

## Matching details

- When Web Crypto is available, the app computes the full SHA-256 digest of `satya-netra/v1|` followed by the subject ID. If Web Crypto is unavailable, matching uses the fictional token directly. **How it works** displays the active method.
- Each subject’s observations are sorted by UTC timestamp, then record ID. The engine checks consecutive pairs using the Haversine formula with Earth radius 6,371 km. Both rows receive a location match when the pair qualifies. If two pairs share a row, the first qualifying pair supplies that row’s explanation.
- Empty group and batch cells are skipped. The group rule counts distinct subject IDs. The batch rule compares all amounts for a district, UTC day and batch ID within MGNREGA.
- The engine evaluates rules before filtering. A filtered record may refer to evidence outside the current view.

## Exports

**Export CSV** downloads the entire flagged queue. **Export results** in the queue downloads every filtered row across all pages. A review report includes additional columns for points, status, linked schemes, rule matches, evidence and thresholds. Reports are intended for review. Use the original eight-column sample when importing data.
