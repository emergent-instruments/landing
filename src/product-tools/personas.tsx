import { Users, Files, BookOpen } from "lucide-react";
import { AdminSummary } from "./AdminSummary";
import { useEffect, useMemo, useState } from "react";
import {
	api,
	type PersonaDepth,
	type ClientRecord,
	type JobRecord,
	type PersonaDetailResponse,
	type PersonaRecord,
} from "../lib/api";
import {
	BasisMark,
	DepthMark,
	DetailPanel,
	DeviceMark,
	FilterSelect,
	FitMark,
	KindMark,
	KeyValues,
	LoadError,
	Loading,
	Pager,
	PERSONA_KIND_LABEL,
	RawJson,
	ReadViewer,
	ScopeFilters,
	SearchBox,
	Section,
	SkeletonTable,
	SortTh,
	TableEmpty,
	ValueView,
	formatDate,
	humanize,
	inScope,
	uniqueOptions,
	usePaged,
	useSorted,
	type KeyValueRow,
	type PanelTab,
	type Scope,
	type SortValue,
	type WorkbenchNav,
} from "./shared";

const ACCESSORS: Record<string, (row: PersonaRecord) => SortValue> = {
	id: (p) => p.id,
	name: (p) => p.name,
	location: (p) => p.location,
	snapshots: (p) => p.snapshots,
	kind: (p) => p.kind,
	label: (p) => p.label,
	fit: (p) => p.is_poor_fit,
	device: (p) => p.device,
	words: (p) => p.word_count ?? 0,
	entry: (p) => p.entry_page,
	reads: (p) => p.read_count,
};

const kindLabel = (kind: string) => PERSONA_KIND_LABEL[kind] ?? humanize(kind);

/** Which saved fields go on which tab. Anything not listed lands on Profile. */
const STORY_KEYS = ["purchase_stories", "lived_moment", "episodic_stories", "on_their_mind_this_month", "what_they_are_proud_of"];
const INTERVIEW_KEYS = ["interview", "interview_qa"];
const DECISION_KEYS = [
	"how_they_decide",
	"how_they_talk",
	"current_alternative",
	"budget_reality",
	"decides_alone",
	"co_decider",
	"forwards_to",
	"shows_message_to",
	"spending_authority_and_habits",
	"view_of_cold_outreach",
	"outreach_attitude",
	"inbox_habits",
];
const SOURCE_KEYS = ["sources", "public_facts_used", "assumed"];
// Already shown in the panel header or the first rows.
const HIDDEN_ON_PROFILE = ["format", "written_from", "id", "name", "device", "entry_page", "is_anti_persona", "is_poor_fit", "customer_type", "role"];

function pick(content: Record<string, unknown>, keys: string[]): Array<[string, unknown]> {
	return keys.filter((key) => key in content && content[key] != null).map((key) => [key, content[key]]);
}

export function PersonasView({
	personas,
	clients,
	jobs,
	scope,
	onScope,
	selectedId,
	onSelect,
	nav,
	loading,
	error,
	onRetry,
}: {
	loading: boolean;
	error: string | null;
	onRetry: () => void;
	personas: (PersonaRecord & {tags?:string[]})[];
	clients: ClientRecord[];
	jobs: JobRecord[];
	scope: Scope;
	onScope: (scope: Scope) => void;
	selectedId: string | null;
	onSelect: (id: string | null) => void;
	nav: WorkbenchNav;
}) {
	const [kind, setKind] = useState("");
	const [tag,setTag]=useState("");
	const [readiness,setReadiness]=useState("");
	const [collection,setCollection]=useState(selectedId?.startsWith("archive:")?"history":"general");
	const [query, setQuery] = useState(() => new URLSearchParams(location.search).get("q") || "");

	const filtered = useMemo(() => {
		const needle = query.trim().toLowerCase();
		return personas.filter((p) => {
			if ((collection==="history") !== p.id.startsWith("archive:")) return false;
			if (collection==="general" && tag && !p.tags?.includes(tag)) return false;
			if (collection==="general" && readiness && Number(p.qualified)!==Number(readiness)) return false;
			if (kind && p.kind !== kind) return false;
			if (needle) {
				const hay = `${p.id} ${p.name} ${p.label?.replaceAll("_"," ")} ${p.location} ${p.summary}`.toLowerCase();
				if (!hay.includes(needle)) return false;
			}
			return true;
		});
	}, [personas, kind, query, collection, readiness, tag]);

	const { sorted, sort, toggle } = useSorted(filtered, ACCESSORS, { key: "id", dir: "asc" });
	const paged = usePaged(sorted);
	const clearFilters = () => {
		setKind("");
		setReadiness("");
		setTag("");
		setQuery("");
	};

	return (
		<div className="wb-list-col">
			{!error && <AdminSummary busy={loading} cards={[
				{ label: "Personas", icon: Users, value: filtered.length },
				{ label: "Saved job profiles", icon: Files, value: filtered.reduce((sum,p)=>sum+p.snapshots,0) },
				{ label: "Simulation reads", icon: BookOpen, value: filtered.reduce((sum,p)=>sum+p.read_count,0) },
			]} />}
		<div className={`wb-split ${selectedId ? "has-panel" : ""}`}>
			<div className="wb-list-col">
				<div className="wb-filters">
					<FilterSelect
						label="Collection"
						allLabel="General personas"
						value={collection === "general" ? "" : collection}
						onChange={value => setCollection(value || "general")}
						options={[{ value: "history", label: "Historical snapshots" }]}
					/>
					<FilterSelect
						label="Kind"
						value={kind}
						onChange={setKind}
						options={uniqueOptions(personas.map((p) => p.kind), kindLabel)}
					/>
					{collection==="general" && <FilterSelect label="Tag" value={tag} onChange={setTag} options={uniqueOptions(personas.flatMap(p=>p.tags||[]),v=>v.replaceAll("_"," "))} />}
					{collection==="general" && <FilterSelect label="Readiness" value={readiness} onChange={setReadiness} options={[{value:"1",label:"Ready to simulate"},{value:"0",label:"Needs more evidence"}]} />}
					<SearchBox value={query} onChange={setQuery} placeholder="Name, type, background" />
					<span className="wb-count">
						{sorted.length} {collection==="history"?"historical entries":"general profiles"}
					</span>
				</div>

				{error && <LoadError what="personas" message={error} onRetry={onRetry} />}
				<div className="table-wrap wb-table">
					{loading && personas.length === 0 ? (
						<SkeletonTable columns={8} />
					) : sorted.length === 0 ? (
						<TableEmpty
							total={personas.length}
							noneText={error ? "No personas to show." : "No personas stored yet."}
							onClear={clearFilters}
						/>
					) : (
						<table>
							<thead>
								<tr>
									<SortTh label="ID" sortKey="id" sort={sort} onToggle={toggle} />
									<SortTh label="Name" sortKey="name" sort={sort} onToggle={toggle} />
									<SortTh label="Location" sortKey="location" sort={sort} onToggle={toggle} />
									<SortTh label="Saved job profiles" sortKey="snapshots" sort={sort} onToggle={toggle} />
									<SortTh label="Kind" sortKey="kind" sort={sort} onToggle={toggle} />
									<SortTh label="Type / role" sortKey="label" sort={sort} onToggle={toggle} />
									<SortTh label="Words" sortKey="words" sort={sort} onToggle={toggle} align="right" />
									<SortTh label="Reads" sortKey="reads" sort={sort} onToggle={toggle} align="right" />
								</tr>
							</thead>
							<tbody>
								{paged.rows.map((p) => (
									<tr
										key={p.id}
										className={`wb-row ${selectedId === p.id ? "selected" : ""}`}
										onClick={() => onSelect(p.id)}
										tabIndex={0}
										onKeyDown={(e) => {
											if (e.key === "Enter") onSelect(p.id);
										}}
									>
										<td className="mono">{p.id}</td>
										<td style={{ fontWeight: 500 }}>{p.name}</td>
										<td>{p.location || "—"}</td>
										<td className="mono">{p.snapshots}</td>
										<td>
											<KindMark kind={p.kind} withText />{" "}
											<BasisMark writtenFrom={p.written_from} ownerType={p.owner_type} />
										</td>
										<td className="wb-clip" title={p.label?.replaceAll("_"," ")}>
											{p.label?.replaceAll("_"," ")}
										</td>
										<td className="wb-num">{p.word_count?.toLocaleString() ?? "—"}</td>
										<td className="wb-num">{p.read_count}</td>
									</tr>
								))}
							</tbody>
						</table>
					)}
				</div>
				<Pager page={paged.page} pageCount={paged.pageCount} total={sorted.length} onPage={paged.setPage} />
			</div>

			{selectedId && (
				<PersonaPanel key={selectedId} id={selectedId} onClose={() => onSelect(null)} nav={nav} />
			)}
		</div>
		</div>
	);
}

function PersonaPanel({ id, onClose, nav }: { id: string; onClose: () => void; nav: WorkbenchNav }) {
	const [data, setData] = useState<PersonaDetailResponse | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [tab, setTab] = useState("profile");
	const [context, setContext] = useState(() => {
		const url = new URL(parent.location.href);
		return url.searchParams.get('id') === id ? url.searchParams.get('context') || '' : '';
	});
	function selectContext(value) {
		setContext(value);
		setTab('profile');
		setReadId(null);
		const url = new URL(parent.location.href);
		if (value) url.searchParams.set('context',value);
		else url.searchParams.delete('context');
		parent.history.replaceState(null,'',url);
	}
	const [readId, setReadId] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		api
			.getPersona(id,context)
			.then((res) => {
				if (!cancelled) setData(res);
			})
			.catch((err: unknown) => {
				if (!cancelled) setError(err instanceof Error ? err.message : "Could not load persona");
			});
		return () => {
			cancelled = true;
		};
	}, [id,context]);

	const content = data?.content ?? {};
	const stories = pick(content, STORY_KEYS);
	const interview = pick(content, INTERVIEW_KEYS);
	const decision = pick(content, DECISION_KEYS);
	const sources = pick(content, SOURCE_KEYS);
	const used = new Set([...STORY_KEYS, ...INTERVIEW_KEYS, ...DECISION_KEYS, ...SOURCE_KEYS, ...HIDDEN_ON_PROFILE]);
	const profile = Object.entries(content).filter(([key, value]) => !used.has(key) && value != null);

	const tabs: PanelTab[] = [
		{ id: "profile", label: "Profile" },
		{ id: "stories", label: "Stories", count: stories.length },
		...(interview.length > 0 ? [{ id: "interview", label: "Interview" }] : []),
		{ id: "decision", label: "Decision" },
		{ id: "sources", label: "Sources" },
		{ id: "reads", label: "Reads", count: data?.reads.length },
		{ id: "raw", label: "Raw" },
	];

	const persona = data?.persona;

	return (
		<DetailPanel
			title={persona ? `${persona.name} · ${persona.id}` : id}
			subtitle={persona?.label}
			badges={
				persona && (
					<>
						<span className="pill pill-warn">Simulated persona</span>
						<span className="pill">
							<KindMark kind={persona.kind} withText />
						</span>
						{content.written_from === "owner_type" && (
							<span className="pill pill-warn">
								<BasisMark writtenFrom={content.written_from} ownerType={content.owner_type} withText />
							</span>
						)}
						{persona.is_poor_fit != null && <span className="pill"><FitMark poor={persona.is_poor_fit} withText /></span>}
						{persona.job_ref && <span className="pill mono">{persona.job_ref}</span>}
					</>
				)
			}
			tabs={tabs}
			activeTab={tab}
			onTab={(next) => {
				setTab(next);
				setReadId(null);
			}}
			onClose={onClose}
		>
			{error && <div className="alert alert-error">{error}</div>}
			{!data && !error && <Loading what="persona" />}
			{data?.situations?.length > 0 && <FilterSelect label="Profile" value={context} onChange={selectContext} allLabel="General profile" options={data.situations} />}
			{data && persona && (
				<>
					{tab === "profile" && (
						<>
                            {persona.qualified === 0 && !context && <p className="muted">The general profile needs more depth before it can run alone.</p>}
                            {persona.qualified == null && !context && <p className="muted">Open a saved job profile above for the original interview, stories and source material.</p>}
							<KeyValues
								rows={[
									...(persona.client_name ? [["Source client",persona.client_name]] : []),
									...(persona.job_ref ? [["Source job",persona.job_ref]] : []),
									...(persona.device || persona.entry_page
										? ([
												["Device", persona.device],
												["Entry page", persona.entry_page],
											] as KeyValueRow[])
										: []),
									...(persona.source_path ? [["Saved in", <span className="mono">{persona.source_path}</span>, "wide"]] : []),
								]}
							/>
							{data.depth && <DepthTable depth={data.depth} />}
							{profile.map(([key, value]) => (
								<Section key={key} title={humanize(key)}>
									<ValueView value={value} />
								</Section>
							))}
						</>
					)}

					{tab === "stories" &&
						(stories.length === 0 ? (
							<p className="muted">No stories saved for this persona.</p>
						) : (
							stories.map(([key, value]) => (
								<Section key={key} title={humanize(key)}>
									{Array.isArray(value) ? (
										<ol className="wb-stories">
											{value.map((story, index) => (
												<li key={index}>
													<ValueView value={story} />
												</li>
											))}
										</ol>
									) : (
										<ValueView value={value} />
									)}
								</Section>
							))
						))}

					{tab === "interview" &&
						interview.map(([key, value]) => (
							<div key={key} className="wb-qa">
								{Array.isArray(value) &&
									value.map((item, index) => {
										const qa = item as { q?: string; a?: string; follow_up?: boolean };
										return (
											<div key={index} className="wb-qa-item">
												<div className="wb-q">
													{qa.follow_up && <span className="wb-followup">Follow-up</span>}
													{qa.q}
												</div>
												<div className="wb-a">{qa.a}</div>
											</div>
										);
									})}
							</div>
						))}

					{tab === "decision" &&
						(decision.length === 0 ? (
							<p className="muted">Nothing saved here for this persona.</p>
						) : (
							decision.map(([key, value]) => (
								<Section key={key} title={humanize(key)}>
									<ValueView value={value} />
								</Section>
							))
						))}

					{tab === "sources" &&
						(sources.length === 0 ? (
							<p className="muted">
								No sources saved. Invented personas are written from the brief and have none.
							</p>
						) : (
							sources.map(([key, value]) => (
								<Section key={key} title={humanize(key)}>
									<ValueView value={value} />
								</Section>
							))
						))}

					{tab === "reads" &&
						(readId ? (
							<ReadViewer readId={readId} onBack={() => setReadId(null)} nav={nav} />
						) : data.reads.length === 0 ? (
							<p className="muted">This persona has not been used in a run.</p>
						) : (
							<table className="wb-mini">
								<thead>
									<tr>
										<th>Read</th>
										<th>Result</th>
										<th>Saved</th>
									</tr>
								</thead>
								<tbody>
									{data.reads.map((read) => (
										<tr key={read.id} className="wb-row" onClick={() => setReadId(read.id)}>
											<td>
												<div className="wb-strong">
													{humanize(read.read_kind)} · <span className="mono">{read.stimulus}</span>
												</div>
												<button
													type="button"
													className="wb-link wb-sub"
													onClick={(e) => {
														e.stopPropagation();
														nav.openRun(read.run_id);
													}}
												>
													{read.run_title ?? read.run_id}
												</button>
											</td>
											<td>{humanize(read.outcome)}</td>
											<td className="muted wb-nowrap">{formatDate(read.saved_at)}</td>
										</tr>
									))}
								</tbody>
							</table>
						))}

					{tab === "raw" && <RawJson value={{ ...persona, content }} />}
				</>
			)}
		</DetailPanel>
	);
}

/** Words per section against the minimum for this kind of persona. */
function DepthTable({ depth }: { depth: PersonaDepth }) {
	const short = depth.status !== "meets";
	const sections = depth.sections ?? [];
	return (
		<Section title="Depth">
			<p className={short ? "wb-depth-line wb-depth-short" : "wb-depth-line"}>
				{(depth.words ?? 0).toLocaleString()} of {(depth.min_words ?? 0).toLocaleString()} words.{" "}
				{!short
					? "Meets the depth table."
					: (depth.words ?? 0) >= (depth.min_words ?? 0) && sections.some((section) => !section.ok)
						? "Enough words in all, but a section is below its minimum."
						: "Below the minimum for this kind of persona."}
				{depth.format === "earlier" && " Written before personas had sections, so there is no breakdown."}
			</p>
			{sections.length > 0 && (
				<table className="wb-mini">
					<thead>
						<tr>
							<th>Section</th>
							<th className="wb-num">Words</th>
							<th className="wb-num">At least</th>
							<th className="wb-num">Items</th>
							<th className="wb-num">At least</th>
						</tr>
					</thead>
					<tbody>
						{sections.map((section) => (
							<tr key={section.key} className={section.ok ? undefined : "wb-depth-short"}>
								<td>{section.label}</td>
								<td className="wb-num">{section.words.toLocaleString()}</td>
								<td className="wb-num">{section.min_words.toLocaleString()}</td>
								<td className="wb-num">{section.min_items != null ? section.items : "—"}</td>
								<td className="wb-num">
									{section.min_items != null
										? section.min_words_each
											? `${section.min_items} of ${section.min_words_each}+ words`
											: section.min_items
										: "—"}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</Section>
	);
}
