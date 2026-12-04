/**
 * Bridge to the pre-paint bootstrap in src/app.html, which reserves the accepted dark opening
 * surface for an eligible homepage load and owns its short startup deadline.
 */
export interface OpeningGate {
	armed: boolean;
	/** Claim the reserved surface for the first wave frame; false once the page was revealed. */
	takeover(): boolean;
}

/** A load without the bootstrap, or one the gate already released, must never be covered later. */
export function openingGate(): OpeningGate | null {
	const gate = (globalThis as { __waweOpeningGate?: OpeningGate }).__waweOpeningGate;
	return gate?.armed === true ? gate : null;
}

/** Terminal: a refused takeover skips the opening for this visit instead of covering the page. */
export function takeOverOpening(): boolean {
	return openingGate()?.takeover() === true;
}
