# Contributing to Factory Blueprints

Start with a manufacturing question someone else can reproduce. A small change to an existing flow is welcome.

- Add sample inputs, expected output and a test that runs offline.
- Explain which settings depend on the equipment and what can go wrong.
- Give each new blueprint its own folder under `blueprints/` with a README and an importable Node-RED flow.
- Use synthetic or licensed inputs. Remove credentials, internal addresses and site identifiers before exporting.
- Run `npm ci --ignore-scripts` on Node.js 24, then `npm test`. Include the steps you ran in your PR.

## First contributions

For a new example, copy the [blueprint template](blueprints/TEMPLATE.md) into your folder as `README.md`. For a change to the existing pump example, see the [design notes](blueprints/pump-handover/README.md).

- Add a test for a pump with no matching work order.
- Supply a sample MQTT payload and document its units and time reference.
- Propose an AAS mapping for the asset ID and installed bearing with a small JSON example.

For a larger change, open an issue with the use case and a sample result so we can agree on the scope.
