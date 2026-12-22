// Requires the portrait Puma film in the read-only catalogue. No form submissions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const origin = process.env.BROWSER_TEST_URL ?? 'http://127.0.0.1:4198';
const session = `wawe-portrait-${process.pid}`;
function run(...args) {
	const response = JSON.parse(execFileSync('agent-browser', ['--session', session, '--json', ...args], { encoding: 'utf8', timeout: 35000 }));
	assert.ok(response.success, response.error);
	return response.data;
}
function checkFrame() {
	run('wait', '--fn', 'document.querySelector(".project-media video")?.videoHeight > 0');
	const frame = run('eval', `(() => {
		const video = document.querySelector('.project-media video');
		const { width, height, left, top, bottom } = video.getBoundingClientRect();
		return { width, height, left, top, bottom, ratio: video.videoWidth / video.videoHeight, fit: getComputedStyle(video).objectFit,
			viewport: document.documentElement.clientWidth, screenHeight: innerHeight,
			bar: document.querySelector('.identity-bar').getBoundingClientRect().bottom };
	})()`).result;
	assert.ok(frame.ratio < 1, 'Fixture must be a portrait film');
	assert.ok(frame.top >= frame.bar && frame.bottom <= frame.screenHeight + 1, `Film and controls must fit: ${JSON.stringify(frame)}`);
	assert.equal(frame.fit, 'contain');
	assert.ok(Math.abs(frame.width - Math.max(288, frame.height * frame.ratio)) < 1, 'Fit the film with room for native controls');
	assert.ok(Math.abs(2 * frame.left + frame.width - frame.viewport) < 2, 'Player must be centred');
	console.log(`PASS: ${frame.viewport}×${frame.screenHeight} → ${Math.round(frame.width)}×${Math.round(frame.height)}`);
}
try {
	run('set', 'viewport', '1440', '850');
	run('set', 'media', 'reduced-motion');
	run('open', origin + '/#projects');
	run('wait', '--fn', 'document.querySelector(".film-toggle") !== null');
	run('click', '.grid a[href^="/project/puma-spec-ad"]');
	run('wait', '--url', '**/project/puma-spec-ad*');
	checkFrame();
	for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
		run('set', 'viewport', String(width), String(height));
		checkFrame();
	}
	run('reload');
	run('wait', '--fn', 'document.querySelector(".menu-trigger") && document.querySelector(".project-media video")?.readyState >= 1');
	checkFrame();
} finally {
	run('close');
}
