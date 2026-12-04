import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Read-only checks: run against a local build or the deployed homepage.
const origin = process.env.BROWSER_TEST_URL ?? 'http://127.0.0.1:4199';
// Registered before the first navigation, so the ordering checks see the first paint.
const probe = fileURLToPath(new URL('./opening-paint-probe.js', import.meta.url));
let session = `wawe-intro-test-${process.pid}`;
function run(...args) {
	const output = execFileSync('agent-browser', ['--session', session, '--json', ...args], { encoding: 'utf8', timeout: 35000 });
	const result = JSON.parse(output);
	if (!result.success) throw new Error(result.error ?? output);
	return result.data;
}
const evaluate = code => run('eval', code).result;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
function nextSession() {
	try { run('close'); } catch { /* the session may already be closed */ }
	session += '-next';
}
/** Fresh browser session with the paint probe registered before that session's first load. */
function sampled(path, { width = 1512, media } = {}) {
	nextSession();
	run('open', '--init-script', probe);
	run('set', 'viewport', String(width), '844');
	if (media) run('set', 'media', media);
	run('navigate', `${origin}${path}`);
}
const trace = () => JSON.parse(evaluate('JSON.stringify(window.__openingTrace.samples)'));

// A reserved opening (gate) or the ASCII wave are both covers: either may darken the whole
// viewport, but neither may arrive after the film or the landing controls were visible.
const covered = entry => entry.gate || entry.wave;
/** When the visitor could first see the film or its controls, and the first cover before it. */
function paintOrder(samples) {
	const coverIndex = samples.findIndex(covered);
	const contentIndex = samples.findIndex(entry => !covered(entry) && (entry.film || entry.controls));
	const laterCover = contentIndex < 0 ? -1
		: samples.findIndex((entry, index) => index > contentIndex && covered(entry));
	return {
		firstCoverAt: coverIndex < 0 ? null : samples[coverIndex].t,
		firstContentAt: contentIndex < 0 ? null : samples[contentIndex].t,
		violation: laterCover < 0 ? null : { contentAt: samples[contentIndex].t, coverAt: samples[laterCover].t }
	};
}
/** Watch a whole window instead of trusting one instant. */
const firstCover = () => evaluate(`new Promise(resolve => {
	const start = performance.now();
	let seen = null;
	const timer = setInterval(() => {
		if (seen === null && (document.getElementById('opening-gate') || document.querySelector('.intro.active'))) seen = Math.round(performance.now());
		if (performance.now() - start > 1800) { clearInterval(timer); resolve(seen); }
	}, 40);
})`);

try {
	for (const width of [390, 1512]) {
		sampled(`/?intro-regression=${width}`, { width });
		run('wait', '--fn', 'document.querySelector(".intro") !== null');
		assert.equal(evaluate('document.querySelector(".intro button") === null'), true,
			'Loading must not display the unwanted Skip animation button');
		const visibleWithReadyFilm = evaluate('new Promise(resolve => { const deadline=performance.now()+4000; const timer=setInterval(() => { const intro=document.querySelector(".intro"), logo=intro?.querySelectorAll("canvas")[1], video=document.querySelector("video"); if (intro?.classList.contains("active") && logo?.dataset.cellSize && video?.readyState >= 2) { clearInterval(timer); resolve(true); } else if (performance.now() >= deadline) { clearInterval(timer); resolve(false); } }, 16); })');
		assert.equal(visibleWithReadyFilm, true, 'Fast video readiness must not skip the painted ASCII wave');
		const started = Date.now();
		run('wait', '--fn', 'document.querySelector(".intro.active") === null');
		assert.ok(Date.now() - started < 27000, 'Intro must fail open within its 25-second deadline');
		run('wait', '--fn', 'getComputedStyle(document.querySelector(".intro")).visibility === "hidden"');
		assert.equal(evaluate('document.querySelectorAll("video").length'), 1, 'Intro must reveal the same native film');
		assert.equal(evaluate('document.querySelector(".film-toggle") !== null'), true, 'Film controls must remain available');

		const samples = trace();
		const { firstCoverAt, firstContentAt, violation } = paintOrder(samples);
		assert.deepEqual(violation, null, `The film and landing controls were visible before a cover: ${JSON.stringify(samples)}`);
		assert.ok(firstCoverAt !== null && firstContentAt !== null, `The load must cover the page, then reveal it: ${JSON.stringify(samples)}`);
		assert.ok(firstCoverAt < firstContentAt, `A reserved opening keeps the page covered until the wave takes over: ${JSON.stringify(samples)}`);
		assert.equal(samples.some(entry => entry.gate), true, 'An eligible homepage load must reserve the opening surface before the first paint');
		assert.equal(samples.every(entry => entry.inert === entry.gate), true, `Only the reserved cover may keep page content out of the tab order: ${JSON.stringify(samples)}`);
		const lastWave = samples.map(entry => entry.wave).lastIndexOf(true);
		assert.ok(samples.slice(0, lastWave + 1).some(entry => entry.wavePainted), 'The wave must paint before the film is revealed');
		const background = evaluate('getComputedStyle(document.querySelector("#showreel video")).backgroundColor');
		for (const [phase, sampleKey] of [['Startup cover', 'gateBackground'], ['ASCII wave', 'waveBackground']]) {
			const observed = [...new Set(samples.map(entry => entry[sampleKey]).filter(Boolean))];
			assert.deepEqual(observed, [background], `${phase} must share the Showreel background`);
		}
		console.log(`PASS: ${width}px ready film retains a painted ASCII wave before automatic reveal, and nothing was visible first`);
	}

	// Deliberately slow startup: the field cannot paint its first wave inside the gate's
	// deadline, so the page must be revealed and the opening skipped for that visit, even
	// though the deferred font resolves (and the wave becomes paintable) three seconds in.
	sampled('/?intro-delay=font');
	await pause(2600);
	const late = trace();
	const slow = paintOrder(late);
	assert.equal(late.some(entry => entry.gate), true, 'The delayed load must still reserve the opening surface');
	assert.deepEqual(slow.violation, null, `Slow startup may not cover visible content: ${JSON.stringify(late)}`);
	assert.ok(slow.firstCoverAt !== null && slow.firstContentAt !== null && slow.firstCoverAt < slow.firstContentAt,
		`The delayed load must reserve the surface and then hand it back: ${JSON.stringify(late)}`);
	assert.ok(slow.firstContentAt < 2600, `A startup that cannot paint the wave in time must reveal the page: ${JSON.stringify(late)}`);
	await pause(1600);
	const settled = trace();
	assert.equal(settled.some(entry => entry.wave), false, `The opening must not appear after the page was revealed: ${JSON.stringify(settled)}`);
	assert.equal(evaluate('document.querySelector(".film-toggle") !== null && document.querySelector(".intro.active") === null'), true);
	console.log('PASS: a startup slower than its deadline reveals the page and never covers it later');

	// No hydration at all: the gate is armed by the bootstrap and must hand the page back.
	nextSession();
	run('open', '--init-script', probe);
	run('network', 'route', '*', '--abort', '--resource-type', 'script');
	run('navigate', `${origin}/?intro-regression=noscripts`);
	await pause(2600);
	const unhydrated = trace();
	const stalled = paintOrder(unhydrated);
	assert.equal(unhydrated.some(entry => entry.gate), true, 'The bootstrap must reserve the opening even when no app script runs');
	assert.deepEqual(stalled.violation, null, `An unhydrated load may not be left covered: ${JSON.stringify(unhydrated)}`);
	assert.ok(stalled.firstCoverAt !== null && stalled.firstContentAt !== null && stalled.firstCoverAt < stalled.firstContentAt,
		`The unhydrated load must reserve the surface and then hand it back: ${JSON.stringify(unhydrated)}`);
	assert.ok(stalled.firstContentAt < 2600, `An unhydrated load must reveal the page at the deadline: ${JSON.stringify(unhydrated)}`);
	assert.equal(unhydrated.some(entry => entry.wave), false, 'An unhydrated load must never start the wave');
	console.log('PASS: a load that never hydrates reveals the native page instead of holding the cover');

	// A direct section link is not the opening: the page stays visible and no wave follows.
	sampled('/?intro-regression=hash#projects');
	run('wait', '--fn', 'document.querySelector(".film-toggle") !== null');
	assert.equal(await firstCover(), null, 'A direct section link must not be gated');
	assert.equal(trace().some(entry => covered(entry)), false, 'A direct section link must not paint the wave later');
	console.log('PASS: deep links are not gated and never get a late wave');

	// Reduced motion decided before navigation: no cover, no wave.
	sampled('/?intro-regression=reduced-first', { media: 'reduced-motion' });
	run('wait', '--fn', 'document.querySelector(".film-toggle") !== null');
	assert.equal(evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'), true, 'Reduced-motion emulation must apply before navigation');
	assert.equal(await firstCover(), null, 'A reduced-motion load must not be gated');
	assert.equal(trace().some(entry => covered(entry)), false, 'A reduced-motion load must not paint the wave later');
	console.log('PASS: reduced motion decided before navigation is never gated');

	// Restored history: Back to the homepage is not a fresh opening.
	sampled('/?intro-regression=back');
	run('wait', '--fn', 'document.querySelector(".intro.active") === null && document.querySelector(".film-toggle") !== null');
	evaluate('window.__openingTrace.samples.length = 0; window.__openingTrace.last = ""; true');
	run('navigate', `${origin}/contact`);
	run('wait', '--fn', 'document.querySelector("form") !== null');
	run('back');
	run('wait', '--fn', 'document.querySelector("video") !== null');
	assert.equal(await firstCover(), null, 'Back to the homepage must not reserve a new opening');
	assert.equal(trace().some(entry => covered(entry)), false, 'Back to the homepage must not paint a late wave');
	console.log('PASS: restored navigation is never gated');

	nextSession();
	run('set', 'viewport', '1512', '844');
	run('open', `${origin}/?intro-regression=escape`);
	run('wait', '--fn', 'document.querySelector(".intro.active") !== null');
	run('press', 'Escape');
	run('wait', '--fn', 'document.querySelector(".intro.active") === null');
	assert.equal(evaluate('document.activeElement === document.querySelector(".film-toggle")'), true, 'Escape must still bypass the wave and focus playback');
	nextSession();
	run('set', 'viewport', '1512', '844');
	run('open', `${origin}/?intro-regression=error`);
	run('wait', '--fn', 'document.querySelector(".intro.active") !== null');
	evaluate('document.querySelector("video").dispatchEvent(new Event("error")); true');
	run('wait', '--fn', 'document.querySelector(".intro.active") === null');
	nextSession();
	run('open', `${origin}/?intro-regression=reduced`);
	run('set', 'media', 'reduced-motion');
	run('wait', '--fn', 'document.querySelector(".film-toggle") !== null');
	assert.equal(evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'), true, 'Browser must retain reduced-motion emulation across navigation');
	run('wait', '--fn', 'document.querySelector(".intro.active") === null');
	assert.equal(evaluate('document.querySelector(".intro.active") === null'), true, 'Reduced motion must not wait for the wave');
	console.log('PASS: Escape, media failure and reduced motion bypass the minimum wave');
} finally {
	try { run('close'); } catch { /* Preserve the assertion failure. */ }
}
