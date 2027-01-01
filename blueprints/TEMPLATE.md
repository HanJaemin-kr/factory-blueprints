# [Name the task]

What question does the operator need to answer? Give one example of a decision the output can support.

Register the workflow in [the searchable catalog](../catalog/README.md#add-an-entry) with a bilingual title, a decision it supports and a runnable command.

## Try it

- Link the runnable example and list its runtime and dependencies. For Node-RED, include the exported flow and palette versions.
- Describe how to run it with synthetic data and where to see the result.
- Show one normal case and one case where the result changes or data is missing.

## Adapt it

| Input field | Example | Unit or time zone | Where it comes from |
| --- | --- | --- | --- |
| `msg.topic` | `pump-01` | Asset ID | Equipment register |

Identify which nodes to replace and what assumptions to revisit for another site.

## Design decisions

Explain one choice, the trade-off you observed and how someone can check it. Include known limits.

## Verification

Give the test command and expected output. Credit the source and license of any shared data.
