# Contributing to Factory Blueprints

[Roadmap](docs/ROADMAP.md) · [한국어 로드맵](docs/ROADMAP.ko.md) · [Pump example](blueprints/pump-handover/README.md)

Start with a decision someone needs to make. You can [suggest a scenario](.github/ISSUE_TEMPLATE/blueprint.md) in English or Korean without writing code. Include the question, one safe example, the expected answer and a condition that would change it.

## Choose a contribution

| Contribution | Include | How to check it |
| --- | --- | --- |
| Field scenario or diagnostic counterexample | A synthetic observation, assumptions and missing evidence | Explain what can be concluded and what remains unknown |
| Dataset or site mapping | A small permitted sample, units, timestamps and source-to-target fields | Give the expected normalized values and one invalid case |
| Knowledge model | A question, definitions and a relationship or constraint | Supply an example that satisfies it and one that violates it |
| Connector, analyzer or agent tool | Input, output and failure behavior | Add an offline test for a good input and a failure |
| Validation or documentation | Reproduction steps, version and expected result | Report what you tried, including any mismatch |
| Complete blueprint | A folder under `blueprints/` with a README, runnable example and synthetic inputs | Follow the [template](blueprints/TEMPLATE.md) and include an importable flow for Node-RED examples |

Check the [step status](docs/ROADMAP.md) before proposing a dependency on a future service. A standalone fixture or a design note can come first.

## Before sharing

- Use synthetic or licensed inputs. Remove credentials, internal addresses, site identifiers and personal information. Obtain permission before sharing field feedback.
- For code changes run `npm ci --ignore-scripts` on Node.js 24 and then `npm test`. If the pump model, resolver or decoder changed, run `node blueprints/pump-handover/sync-flow.js` before testing and include the updated flow.
- For scenarios and docs, describe a manual check or provide an expected result. The maintainer can help turn a counterexample into a regression test.
- Include the roadmap step, if applicable, and what you checked in the pull request.

## First contributions

For a new example, copy the [blueprint template](blueprints/TEMPLATE.md) into your folder as `README.md`. For a change to the existing pump example, see the [design notes](blueprints/pump-handover/README.md).

- Add a test for a pump with no matching work order.
- Add an example that splits a longer MQTT recording into one-second frames with distinct capture times.
- Extend the local AAS example with a second bearing position and a test for selecting the correct position.

For a larger change, open an issue with the use case and a sample result so we can agree on the scope.
