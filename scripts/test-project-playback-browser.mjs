// Read-only catalogue fixtures covering 4:3, widescreen and portrait playback.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const origin = process.env.BROWSER_TEST_URL ?? 'http://127.0.0.1:4198';
const session = `wawe-playback-${process.pid}`;
function run(...args) {
	const response = JSON.parse(execFileSync('agent-browser', ['--session', session, '--json', ...args], { encoding: 'utf8', timeout: 35000 }));
	assert.ok(response.success, response.error);
	return response.data;
}
function checkFrame(ratio) {
	run('wait', '--fn', 'document.querySelector(".project-media video")?.videoHeight > 0');
	const frame = run('eval', `(() => {
		const video = document.querySelector('.project-media video');
		const { width, height, left, top, bottom } = video.getBoundingClientRect();
		return { width, height, left, top, bottom, ratio: video.videoWidth / video.videoHeight, fit: getComputedStyle(video).objectFit,
			viewport: document.documentElement.clientWidth, screenHeight: innerHeight,
			container: video.closest('article').getBoundingClientRect().width,
			controls: video.controls, noDownload: video.controlsList.contains('nodownload'),
			bar: document.querySelector('.identity-bar').getBoundingClientRect().bottom };
	})()`).result;
	assert.ok(Math.abs(frame.ratio - ratio) < .01, 'Unexpected fixture aspect ratio');
	assert.ok(Math.abs(frame.top - frame.bar) < 1 && frame.bottom <= frame.screenHeight + 1, `Film and controls must fit directly below navigation: ${JSON.stringify(frame)}`);
	const available = frame.screenHeight - frame.bar;
	const expectedHeight = Math.min(available, frame.container / frame.ratio);
	assert.ok(Math.abs(frame.height - expectedHeight) < 1, 'Film should use all available height unless width-limited');
	assert.ok(frame.width >= frame.height * frame.ratio - 1, 'Frame must not be squeezed horizontally');
	assert.equal(frame.fit, 'contain');
	assert.ok(frame.controls && frame.noDownload, 'Keep native controls without Download');
	assert.ok(Math.abs(2 * frame.left + frame.width - frame.viewport) < 2, 'Player must be centred');
	console.log(`PASS: ${frame.viewport}×${frame.screenHeight} → ${Math.round(frame.width)}×${Math.round(frame.height)}`);
}
try {
	run('set', 'media', 'reduced-motion');
	for (const [slug, ratio] of [['meta-muse-ashok-reddy', 4 / 3], ['outskill-barber-ad', 1920 / 814], ['puma-spec-ad', 9 / 16]]) {
		run('set', 'viewport', '1440', '850');
		if (slug === 'meta-muse-ashok-reddy') {
			run('open', origin + '/#projects');
			run('wait', '--fn', 'document.querySelector(".film-toggle") !== null');
			run('click', `.grid a[href^="/project/${slug}"]`);
			run('wait', '--url', `**/project/${slug}*`);
		} else {
			run('open', origin + '/project/' + slug);
		}
		checkFrame(ratio);
		run('eval', '(() => { const v = document.querySelector(".project-media video"); v.muted = true; return v.play(); })()');
		run('wait', '--fn', 'document.querySelector(".project-media video").currentTime > 0');
		for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
			run('set', 'viewport', String(width), String(height));
			checkFrame(ratio);
		}
		run('reload');
		checkFrame(ratio);
	}
	run('click', '.identity-bar .back-link');
	run('wait', '--url', '**/#projects');
} finally {
	run('close');
}
