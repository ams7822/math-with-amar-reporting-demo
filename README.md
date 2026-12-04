# Math With Amar campaign reporting demo

A tutoring business reviewing its posts has two questions. Which posts were published? For which posts do we actually have a view count? This standalone Node.js example demonstrates how the Math With Amar reporting workflow answers both. It uses three fictional posts and runs locally with Node's built-in modules.

## Run the example

From this directory, using Node.js 22 or later, run:

```sh
node report.mjs sample-input.json
node --test report.test.mjs
```

The first command prints a JSON report. The second checks the report against the input and exercises error cases.

| Post | Publication status | Views | When the views were observed (UTC) |
| --- | --- | ---: | --- |
| demo-alpha | published | 12 | April 3, 2025 at 09:00 |
| demo-bravo | published | 0 | April 4, 2025 at 10:30 |
| demo-charlie | published | null | Unavailable |

**12 known views across 2 of 3 posts.** The zero for `demo-bravo` is a measurement. For `demo-charlie`, there is a publication record but no measurement, so its view count and observation time are both `null`. The report was generated on April 4 at 18:00 UTC. The older observation on `demo-alpha` keeps its April 3 timestamp.

## Check how the total changes

1. In a copy of `sample-input.json`, reverse the two entries in `measurements` and run the report on that copy. The rows keep their original counts because the lookup uses the post ID.
2. Set `measurements` to an empty array and run it again. All three posts still show as published. The total becomes `{"knownViews":null,"measuredPosts":0,"totalPosts":3}`.
3. Restore the sample and change one measurement ID to `demo-outside`. The command exits with an error identifying the unexpected ID.
