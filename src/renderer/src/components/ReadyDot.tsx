import { readinessTitle, type Readiness } from '../../../shared/readiness';

/**
 * A small connection-readiness dot; the tooltip lists each layer (installed, account, runtime,
 * model, answered). It sits inside buttons whose names must stay the model or runtime name, so it
 * is hidden from the accessibility tree and its state is exposed through `data-readiness` and the
 * tooltip instead.
 */
export function ReadyDot({ readiness }: { readiness: Readiness }) {
  return <span className="ready-dot" data-level={readiness.level} data-readiness={readiness.label} aria-hidden="true" title={readinessTitle(readiness)} />;
}
