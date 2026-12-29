# Factory Blueprints

[한국어](README.ko.md) · [Run the first flow](#run-locally) · [Contribute](CONTRIBUTING.md)

Reusable Node-RED flows for manufacturing. Each blueprint includes sample inputs, a result you can check, and the decisions you’ll need to revisit on your own equipment.

## Pump handover

**A pump starts vibrating. What did the sensor pick up, and what had maintenance done by then?**

Run two one-second recordings of the same simulated pump. One includes repeated impacts. The flow pairs the vibration findings with the last work order available when the samples were taken.

```mermaid
flowchart LR
    A[Baseline] --> C[Simulate pump-01]
    B[Bearing impacts] --> C
    C --> D[Check bearing]
    D --> E[Look up service history]
    E --> F[Shift report]
```

### Run locally

Use Node.js 24 and npm. The example runs on your computer with simulated data.

```sh
git clone https://github.com/HanJaemin-kr/factory-blueprints.git
cd factory-blueprints
npm ci --ignore-scripts
npm start
```

1. Open [Node-RED](http://127.0.0.1:1888) and select the **Debug** sidebar.
2. Click the button to the left of **Baseline**, then **Bearing impacts**.
3. Expand the two **Shift report** objects and compare `findings` and `lastService`.

| Input | Expected finding | Last work order at capture |
| --- | --- | --- |
| Baseline | Empty list | WO-102 · Inspect coupling |
| Bearing impacts | `outer-race` at an expected frequency of 90 Hz | WO-102 · Inspect coupling |

Why does the report leave out the bearing replacement? It happened **the next day**. [Read the design notes and adapt the flow](blueprints/pump-handover/README.md).

The editor binds to localhost. Use an isolated development machine with trusted inputs. Stop it with Ctrl+C. Editor changes stay in `.runtime/flows.json`. To contribute changes, export the tab and update the [source flow](blueprints/pump-handover/flows.json).

### Already using Node-RED?

Install [node-red-contrib-vibration](https://github.com/HanJaemin-kr/node-red-contrib-vibration) 0.4.0 in a local Node-RED environment and import [flows.json](blueprints/pump-handover/flows.json) via **Menu → Import**. Open Debug after deploying.

### Where to contribute

A useful next step is to look up the bearing by asset ID in an Asset Administration Shell (AAS). A second pump would let us compare equipment that shares the same bearing model. Later, an ontology could connect those assets to past work orders and an AI agent could cite the observations behind a handover note.

[Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
