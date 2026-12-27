import type { FreeKind } from '../../../shared/freeSources';

/** Says in the list of models which ones cost nothing, and which of those run on this computer. */
export const FreeMark = ({ kind }: { kind?: FreeKind | null }) => (kind ? <em className="free-mark">{kind === 'here' ? 'On this PC' : 'Free'}</em> : null);
