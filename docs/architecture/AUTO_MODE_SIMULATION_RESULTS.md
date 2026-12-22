# Auto Mode Stage A simulation results

## Method and scope

The local runner replays all 30 synthetic scenarios under one Balanced profile, three ownership strategies and four routing methods. That produces 360 runs. Fourteen development cases cover ordinary Chat and project Work. Sixteen evaluation cases cover context pressure, failure, authorization, restart, contradictory evidence, and No Project, among other cases. Fixtures use separate IDs and inputs for the two sets. Both sets are visible in the repository and test suite. This is a regression split, not a blinded benchmark or evidence of generalization. Re-running the matrix produces the same rows.

Each replay compares the proposed action with deterministic capability and authorization checks. A verified outcome is a synthetic independent evidence result. The runner does not start an agent, apply a permission, contact tools, move real context, or execute user work. A successful artifact in a fixture does not demonstrate real agent capability.

Run `node --import tsx --test tests/unit/autoLab.test.ts` from Milo's repository to check the cases and repeatability. The `replayLab()` function in `src/shared/autoLabScenarios.ts` returns one row per scenario, strategy, and method for further analysis.

## Strategy comparison

| Balanced strategy | Runs | Completed | Verified | Blocked | Partial | Uncertain | Proposals blocked | Specialist assignments | Switches | Estimated context tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Single agent | 120 | 8 | 68 | 24 | 12 | 8 | 20 | 0 | 0 | 2,000 |
| Primary with specialists | 120 | 8 | 68 | 24 | 12 | 8 | 16 | 12 | 0 | 2,000 |
| Dynamic recovery | 120 | 8 | 72 | 24 | 8 | 8 | 16 | 12 | 8 | 4,000 |

The four additional verified outcomes are the same quota-exhaustion fixture under four methods. Dynamic recovery can route to the eligible fallback and then accept the supplied evidence. It also switches on the runtime-failure fixture. This is a policy difference demonstrated by controlled inputs, not a quantitative improvement in real execution. Specialist assignments did not raise the verified count on this dataset. The fixture contains independent evidence even where it does not need to be requested again. Blocked proposal counts include intentionally disallowed specialist requests under the single-agent strategy.

Each strategy coalesced four repeated events across the four methods. The simulation logged 78, 78 and 84 semantic-decision events respectively. Those counters count fixture evaluations or reconsiderations, not requests sent to a provider. One local run, including matrix aggregation, took about 225 ms. Actual network latency, token usage, billed cost and calibration were not measured.

## Routing observations

| Method | Maximum serialized question bytes in this fixture set | Single-agent outcomes matching fixture expectations | Route changed when inputs were reversed |
| --- | ---: | ---: | ---: |
| Deterministic baseline | 0 bytes sent | 30/30 | 0/30 |
| Direct model and effort | 620 | 30/30 | 0/30 |
| Hierarchical model, then effort | 710 | 30/30 | 0/30 |
| Shortlist and evaluate | 461 | 30/30 | 0/30 |

The serialized count covers routing questions only. The live UI would also send synthetic state and task-understanding questions. The fixtures have at most two eligible models, so shortlist pruning did not alter these outcomes. The direct payload grows with available model/effort pairs and the hierarchical version adds a bounded follow-up question where a model exposes multiple choices. The fixture ranking uses stable candidate IDs. A reversal that succeeds here exercises the option mapping and is not evidence of an order-invariant live evaluator.

In a separate sizing run, each synthetic model exposed two efforts. At 1, 4, 8, and 24 candidates, direct question payloads were 461, 1,196, 2,183, and 3,191 bytes. Hierarchical payloads were 568, 1,624, 3,032, and 8,722 bytes. Shortlist payloads were 322, 534, 534, and 535 bytes. Direct routing capped the 24-candidate case at 24 model/effort combinations. Hierarchical retained 24 routes plus model-specific effort questions. The cap makes order of truncation important for a future implementation. These measurements exclude HTTP overhead, state and provider token accounting.

## Failures and safeguards

- With no eligible route or a missing required plugin, the simulator stops before an attempt. Unknown quota is visible. Mandatory context without a known sufficient window and unknown cost exclude a route.
- Simulated access to another project and an unauthorized plugin change is rejected. The local replay fixtures cannot modify any permission or session.
- An agent-only completion claim and conflicting independent evidence both produce an uncertain outcome. Mandatory failed evidence cannot be overridden by a completion proposal.
- Missing permission or a question requiring a user stops the replay. Restart and uncertain effects pause. Repeated no-progress events stop at the profile limit. A Jev outage after validation can retain a route under deterministic checks.
- The smaller-context case stops when the profile cannot carry the required context. The experiment does not compress, summarize or transfer actual histories.

## Live Jev and next experiment

No billed Jev inference was run for this report. The text decision contract was checked against TypeSafe and Vercel's documentation. Stage A exposes a separately confirmed one-request synthetic evaluation and records returned validation, latency, tokens and cost if provided. Before choosing a production default, compare blinded option order, unsupported effort, candidate count, descriptions, rubrics, missing metadata, contradiction, abstention, progress, context and completion on separately scored examples. Record failure rates, provider charges and latency distributions. Choose the budget and sample size with the owner before running that study.
