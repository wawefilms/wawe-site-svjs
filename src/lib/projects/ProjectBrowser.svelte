<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Client, Domain, Tag } from '$lib/payload-types';
	import ProjectCard from '$lib/components/ProjectCard.svelte';
	import ProjectFilters from '$lib/components/ProjectFilters.svelte';
	import ProjectSortControl from './ProjectSort.svelte';
	import { filterProjects, sortProjects, parseProjectQuery, projectQueryParams, type ProjectQuery, type ProjectSummary, type ProjectSort } from './model';
	import { createSectionTransition, REORDER_DURATION } from './transitions';

	let { projects, tags, domains, clients, initialQuery, unavailable = false }: {
		projects: ProjectSummary[]; tags: Tag[]; domains: Domain[]; clients: Client[];
		initialQuery: ProjectQuery; unavailable?: boolean;
	} = $props();
	let query = $state<ProjectQuery>({ ...untrack(() => initialQuery) });
	let selectedTag = $state<string | null>(untrack(() => initialQuery).tag === null ? '' : String(untrack(() => initialQuery).tag));
	let selectedDomain = $state<string | null>(untrack(() => initialQuery).domain === null ? '' : String(untrack(() => initialQuery).domain));
	let selectedClient = $state<string | null>(untrack(() => initialQuery).client === null ? '' : String(untrack(() => initialQuery).client));
	let selectedSort = $state<ProjectSort>(untrack(() => initialQuery).sort);
	let section: HTMLElement;
	let content: HTMLDivElement;
	let pending = $state(false);
	let reduced = $state(true);
	let mounted = $state(false);
	let generation = 0;
	let transition: ReturnType<typeof createSectionTransition> | undefined;
	const visible = $derived(sortProjects(filterProjects(projects, query, clients), query.sort));
	const cleared = $derived({ ...query, tag: null, domain: null, client: null });
	const context = $derived(projectHref(query));

	function projectHref(query: ProjectQuery) {
		const params = projectQueryParams(query);
		return `/${params.size ? `?${params}` : ''}#projects`;
	}

	function assign(next: ProjectQuery) {
		query = { ...next };
		selectedTag = next.tag === null ? '' : String(next.tag);
		selectedDomain = next.domain === null ? '' : String(next.domain);
		selectedClient = next.client === null ? '' : String(next.client);
		selectedSort = next.sort;
	}
	async function change(next: ProjectQuery) {
		if (pending) return;
		pending = true;
		const version = ++generation;
		try {
			if (transition) await transition.run(() => assign(next), tick, reduced || document.hidden);
			else { assign(next); await tick(); }
			if (version !== generation) return;
			const url = new URL(page.url);
			for (const key of ['view', 'tag', 'domain', 'client', 'sort']) url.searchParams.delete(key);
			for (const [key, value] of projectQueryParams(next)) url.searchParams.set(key, value);
			url.hash = 'projects';
			// Keep SvelteKit's loaded URL and history in sync for Back/SSR restoration.
			await goto(url, { replaceState: true, noScroll: true, keepFocus: true });
		} finally { pending = false; }
	}
	function apply(form: HTMLFormElement) {
		const params = new URLSearchParams();
		for (const [key, value] of new FormData(form)) if (typeof value === 'string') params.append(key, value);
		void change(parseProjectQuery(params, tags, domains, clients));
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		apply(event.currentTarget as HTMLFormElement);
	}
	function selectionChanged(event: Event) { apply(event.currentTarget as HTMLFormElement); }

	// Cached loader data can precede the restored browser URL. initialQuery is
	// only the SSR seed; keep controls aligned with the live catalogue query.
	$effect(() => {
		// Read page.url to react to SvelteKit navigation, but cached Page data/URL
		// can precede the history entry. location is authoritative on this browser-only effect.
		page.url;
		const next = parseProjectQuery(new URL(location.href).searchParams, tags, domains, clients);
		untrack(() => {
			if (next.tag === query.tag && next.domain === query.domain && next.client === query.client && next.sort === query.sort) return;
			generation++; transition?.finish(); assign(next);
		});
	});
	onMount(() => {
		mounted = true;
		const preference = matchMedia('(prefers-reduced-motion: reduce)');
		const motion = () => { reduced = preference.matches; if (reduced) transition?.finish(); };
		motion();
		transition = createSectionTransition(section, content);
		const resize = new ResizeObserver(() => transition?.layoutChanged());
		resize.observe(content);
		const layout = () => transition?.layoutChanged();
		const visibility = () => { if (document.hidden) transition?.finish(); };
		document.addEventListener('visibilitychange', visibility);
		const restore = () => { generation++; transition?.finish(); assign(parseProjectQuery(new URL(location.href).searchParams, tags, domains, clients)); };
		window.addEventListener('popstate', restore);
		window.addEventListener('resize', layout);
		preference.addEventListener('change', motion);
		document.fonts?.addEventListener('loadingdone', layout);
		return () => {
			generation++;
			transition?.dispose(); resize.disconnect();
			window.removeEventListener('popstate', restore); window.removeEventListener('resize', layout);
			preference.removeEventListener('change', motion); document.fonts?.removeEventListener('loadingdone', layout);
			document.removeEventListener('visibilitychange', visibility);
		};
	});
</script>

<section id="projects" class="site-container projects" bind:this={section} aria-labelledby="projects-title">
	<div class="projects-content" bind:this={content}>
		<header>
			<div class="heading-copy">
				<h2 id="projects-title" class="site-heading">All Projects</h2>
				<p class="section-intro">An AI-native production house for brands and agency partners.</p>
			</div>
			{#if !unavailable && projects.length}
				<span class="count" aria-live="polite">{visible.length === projects.length ? projects.length : `${visible.length} of ${projects.length}`} {projects.length === 1 ? 'project' : 'projects'}</span>
			{/if}
		</header>
		{#if unavailable}
			<p class="empty">Projects are temporarily unavailable. <a href="/contact">Contact us</a> to discuss your film.</p>
		{:else if !projects.length}
			<p class="empty">There are no Projects to show yet. <a href="/contact">Contact us</a>.</p>
		{:else}
			<form method="GET" action="/#projects" onsubmit={submit} onchange={selectionChanged} aria-label="Filter and sort Projects">
				<ProjectFilters {tags} {domains} {clients} bind:selectedClient bind:selectedTag bind:selectedDomain disabled={pending} />
				<ProjectSortControl bind:value={selectedSort} disabled={pending} />
				{#if !mounted}<button type="submit" disabled={pending}>Apply</button>{/if}
				{#if query.tag !== null || query.domain !== null || query.client !== null}
					<a class="clear" href={projectHref(cleared)} onclick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); void change(cleared); } }}>Clear filters</a>
				{/if}
			</form>
			<div id="project-grid" class="grid">
				{#each visible as project (project.id)}
					<div class="grid-item" data-project-id={project.id} animate:flip={{ duration: reduced ? 0 : REORDER_DURATION, easing: cubicOut }} in:fade={{ duration: reduced ? 0 : 160 }}>
						<ProjectCard {project} returnTo={context} />
					</div>
				{/each}
			</div>
			{#if !visible.length}
				<p class="empty" role="status">No Projects match these filters. Clear the filters to explore the catalogue.</p>
			{/if}
		{/if}
	</div>
</section>

<style>
	.projects { margin-block: var(--section-space); color: var(--color-surface-text); }
	.projects-content { display: flow-root; }
	header { display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: 1.5rem 3rem; margin-bottom: clamp(2rem, 4vw, 3rem); }
	h2 { margin: 0; font: var(--type-section-title); text-wrap: balance; }
	.heading-copy { flex: 1 1 22rem; min-width: 0; }
	.section-intro { margin: 1rem 0 0; max-width: 48ch; color: var(--color-surface-muted); font: var(--type-body); }
	.count { color: var(--color-surface-muted); font: var(--type-caption); font-variant-numeric: tabular-nums; white-space: nowrap; padding-bottom: .25rem; }
	form { display: flex; align-items: end; flex-wrap: wrap; gap: 1rem; margin-bottom: 2.5rem; }
	form :global(label) { flex: 1 1 12rem; }
	button { min-height: 44px; border: 1px solid var(--color-action); border-radius: .4rem; padding: .75rem 1.25rem; background: var(--color-action); color: var(--color-on-action); font: var(--type-control); }
	.clear { min-height: 44px; display: inline-flex; align-items: center; color: inherit; font: var(--type-control); }
	.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(2rem, 4vw, 4rem) clamp(1rem, 2vw, 2rem); }
	.grid-item { min-width: 0; }
	.empty { color: var(--color-surface-muted); max-width: 65ch; font: var(--type-body); margin: 2rem 0; }
	.empty a { color: var(--color-surface-text); }
	@media (max-width: 1000px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
	@media (max-width: 560px) {
		.grid { grid-template-columns: minmax(0, 1fr); }
		header { gap: .75rem; margin-bottom: 1.5rem; }
		form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); margin-bottom: 2rem; }
		form :global(label:last-of-type:nth-of-type(odd)) { grid-column: 1 / -1; }
	}
</style>
