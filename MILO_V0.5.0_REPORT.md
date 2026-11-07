# Milo v0.5.0 implementation and verification report

## Gate A — model integration audit

Full metadata enumeration completed: 8,830 combined discoverable models, 103 project entries and 51 configured/enabled entries (22 NVIDIA, 29 Google). Every model's exact ID, project eligibility, auth metadata, capabilities and actual variants are in evidence/v0.5.0/model-audit.json. The underlying dated public snapshot remains separate from live native project data. Public metadata confirms NVIDIA key and Google environment connections; no secret value was inspected. No configured Vertex connection was confirmed in this disposable-project inventory.

The user restricted inference to configured models without monetary cost. No Google, paid, unknown-price or unconfigured provider was invoked. A reported-zero NVIDIA google/gemma-4-31b-it#none probe produced no response within 60 seconds, both through Milo's API (Build) and native CLI (Plan). This first comparison differs in agent; it is not proof of an equivalent request or of an external provider fault. No successful live NVIDIA inference is claimed. TLS validation remained enabled. See free-nvidia-comparison.json for measured outcomes. All other entries explicitly record that live inference was not authorized/attempted.

Fixed a reproducible diagnostic false-negative: a completed nonempty response from the requested provider/model/agent/variant is successful inference even if it does not echo Milo's old exact sentinel. Diagnostic records now include first-text and completion latency, available tokens/cost, and timeout phase. Authentication is still distinct from successful inference. Audits expose six user-facing health states: VERIFIED (recent success), CONFIGURED, SETUP_REQUIRED, UNAVAILABLE, ERROR and UNKNOWN. No capabilities/variants/quota are inferred. An explicit sequential batch API validates every proposed choice, rejects nonzero/unknown prices, caps count/time budget and supports cancellation. UI initiation is added at the diagnostics gate.

47 unit checks and type checking pass at this gate. Existing real OpenCode mock-wire evidence will be rerun before final packaging. Live models remain unverified; later UX gates do not claim to repair an unproven provider issue.

## Remaining gates

Session configuration, sidebar/navigation, Chat/Work layout, attachments, contextual tools/settings and packaged regression are in progress. Final results, screenshots, safe limitations, manual verification and commit hashes will be appended after validation. No remote is configured; no push is claimed.
