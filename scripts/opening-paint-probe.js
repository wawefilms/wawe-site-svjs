// Installed before navigation by scripts/test-intro-browser.mjs.
// The in-page checks start after `.intro` mounts, so they cannot see whether the film or the
// landing controls were already visible first. This probe samples from document start and
// keeps a per-frame transition log: only state changes are recorded, so the log is a paint-order
// trace of what could be seen, not of transient DOM moments between two writes in one task.
//
// `?intro-delay=font` makes startup deliberately slow: the accepted ASCII field waits for the
// Plex font before it can paint its first wave, and this defers that request by three seconds.
(() => {
	const trace = { samples: [], last: '' };
	window.__openingTrace = trace;

	if (new URLSearchParams(location.search).get('intro-delay') === 'font') {
		const load = document.fonts.load.bind(document.fonts);
		document.fonts.load = (...args) => new Promise(resolve => setTimeout(() => resolve(load(...args)), 3000));
	}

	const sample = () => {
		const intro = document.querySelector('.intro');
		const video = document.querySelector('video');
		const cover = document.getElementById('opening-gate');
		const gate = cover !== null;
		const wave = !!intro && intro.classList.contains('active');
		const wavePainted = wave && !!intro.querySelectorAll('canvas')[1]?.dataset.cellSize;
		// A poster paints before the first decoded frame; the SSR player also shows its
		// native bar until hydration takes it over.
		const film = !!video && (video.readyState >= 2 || video.currentTime > 0 || !!video.poster);
		const controls = document.querySelector('.film-toggle') !== null || !!video?.controls;
		// Page content stays out of the tab order while the reserved cover is up.
		const inert = document.body?.inert === true;
		const key = `${gate}|${wave}|${wavePainted}|${film}|${controls}|${inert}`;
		if (key === trace.last) return;
		trace.last = key;
		trace.samples.push({
			t: Math.round(performance.now()), gate, wave, wavePainted, film, controls, inert,
			gateBackground: gate ? getComputedStyle(cover).backgroundColor : null,
			waveBackground: wave ? getComputedStyle(intro).backgroundColor : null
		});
	};
	// Sampled once per frame: a state that never reaches a frame was never visible, so the
	// log records what the visitor could actually see, including the first paint.
	sample();
	const loop = () => { sample(); requestAnimationFrame(loop); };
	requestAnimationFrame(loop);
})();
