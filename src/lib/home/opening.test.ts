import test from 'node:test';
import assert from 'node:assert/strict';
import { openingGate, takeOverOpening, type OpeningGate } from './opening.ts';

/** Mirrors src/app.html: the bootstrap owns the surface until it is taken over or released. */
function bootstrap() {
	let armed = true, takeovers = 0;
	const gate: OpeningGate = {
		get armed() { return armed; },
		takeover() {
			if (!armed) return false;
			armed = false; takeovers++;
			return true;
		}
	};
	return {
		gate,
		install() { (globalThis as { __waweOpeningGate?: OpeningGate }).__waweOpeningGate = gate; },
		remove() { delete (globalThis as { __waweOpeningGate?: OpeningGate }).__waweOpeningGate; },
		release() { armed = false; },
		get takeovers() { return takeovers; }
	};
}

test('a load without the pre-paint bootstrap never starts the wave', () => {
	const context = bootstrap();
	context.remove();
	assert.equal(openingGate(), null);
	assert.equal(takeOverOpening(), false, 'no reserved surface means no cover may appear later');
});

test('an armed gate hands the surface over once, for the first wave frame', () => {
	const context = bootstrap();
	context.install();
	try {
		assert.equal(openingGate(), context.gate);
		assert.equal(takeOverOpening(), true);
		assert.equal(context.takeovers, 1);
	} finally { context.remove(); }
});

test('a gate released by its startup deadline is terminal', () => {
	const context = bootstrap();
	context.install();
	try {
		context.release();
		assert.equal(openingGate(), null);
		assert.equal(takeOverOpening(), false, 'late imports, fonts and callbacks must not re-cover the page');
		assert.equal(context.takeovers, 0);
	} finally { context.remove(); }
});

test('a second takeover after the first is refused', () => {
	const context = bootstrap();
	context.install();
	try {
		assert.equal(takeOverOpening(), true);
		assert.equal(takeOverOpening(), false);
		assert.equal(context.takeovers, 1);
	} finally { context.remove(); }
});
