# A seven-row walkthrough

Open the dashboard with its default settings. Choose **Import CSV**, select [walkthrough.csv](../examples/walkthrough.csv) and click **Import records**. The sample uses fictional subject IDs. The three schemes are labels for the exercise.

## What to expect

Seven observations produce five rows in the review queue. Two subject IDs appear across schemes. The priority order is reproducible.

| Record | What happened | Points |
| --- | --- | ---: |
| SN-0001 | The same token appears in two distant districts. This row also shares a group with three other subjects. | 75 |
| SN-0211 | This is the second observation of the same token. It has no group ID. | 40 |
| SN-0002, SN-0003, SN-0004 | All three share GRP-0001 with SN-0001. | 35 each |
| SN-0401, SN-0402 | One token appears in two schemes in Surat. No rule matches. | 0 each |

The queue is sorted by points and then by record ID. The chart shows six rule matches because one row contributes twice.

## Follow SN-0001

**Location gap adds 40 points.** The token SUB-0001 appears in Gorakhpur at 08:30 UTC and in Kozhikode at 13:00 UTC on 12 March 2026. The two illustrative district centres are about 1,898 km apart. A 4.5-hour gap satisfies the rule. The observations could reflect different data entry locations.

**Shared group adds 35 points.** GRP-0001 contains four distinct subject IDs. The count reaches the default minimum. Repeating a row for the same subject would not increase that count.

**Uniform batch adds zero points.** All four entries in BAT-0001 show ₹176. The default rule requires 101 entries.

## Change one assumption

1. Choose **Adjust rules**. Change **Minimum batch rows** from 101 to 4 and apply the rules.
2. Open **SN-0001**. The batch now adds 25 points, so its total rises from 75 to 100.
3. The queue still contains five records. The total number of matches rises from six to ten. The four batch entries were already in the queue.
4. In **Review queue**, choose **Uniform batch** and export the results. There should be four data rows.
5. Refresh the page to restore the built-in dataset and default settings.

## A useful question

**Why keep the two Surat records out of the queue?** Linking identifies observations that use the same synthetic token. Entering a second scheme alone supplies no evidence of a data quality issue. Keeping this case in the tests catches changes that would incorrectly treat all overlap as a reason to flag a row.
