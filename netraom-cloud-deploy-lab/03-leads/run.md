# Run

## Questions
- How do you start a run (manual, schedule, event)? How do you rerun the same one safely?
- What is a "run id", and where is it logged and stored?
- What do you do with partial failure (some inputs fail)? Keep stale data? Mark it?
- How long can a run take, and what is the timeout/memory that fits?

## Leads
- Idempotency: the same input twice yields the same state, not duplicates.
- Backpressure and retries: SQS visibility timeout ≥ function timeout; set a max receive count and a DLQ.
- Start schedules **disabled**; enable when ready; disable when you stop.
- Limit blast radius while testing: small fixtures first, then bigger.
- Cold start vs warm: measure, do not guess.

## Pitfalls
- Unbounded retries burning money.
- Timeouts silently killing a run halfway.
- Loading everything into memory when streaming would work.
