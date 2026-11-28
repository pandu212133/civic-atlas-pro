import MiniSearch from 'minisearch';
import { db } from '../db/database';
import type { AIAnalysisRecord, NewsEventRecord } from '../types/domain';

export interface LocalSearchHit {
  id: string;
  kind: 'event' | 'pyq' | 'scheme' | 'constitution' | 'place';
  title: string;
  subtitle: string;
  score: number;
  targetId: string;
}

export async function searchKnowledgeBaseLocal(query: string): Promise<LocalSearchHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const [events, analyses, pyqs, schemes, articles, places] = await Promise.all([
    db.newsEvents.toArray(),
    db.aiAnalyses.toArray(),
    db.pyqs.toArray(),
    db.governmentSchemes.toArray(),
    db.constitutionalProvisions.toArray(),
    db.placesInNews.toArray(),
  ]);

  const analysisByEvent = new Map(analyses.map((a) => [a.eventId, a]));

  interface IndexedDoc {
    uid: string;
    kind: LocalSearchHit['kind'];
    targetId: string;
    title: string;
    body: string;
    subtitle: string;
  }

  const docs: IndexedDoc[] = [
    ...events.map((e) => {
      const a = analysisByEvent.get(e.id);
      return {
        uid: `ev:${e.id}`,
        kind: 'event' as const,
        targetId: e.id,
        title: e.title,
        subtitle: `${e.geography} · UPSC ${e.upscScore} · APPSC ${e.appscScore}`,
        body: `${e.syllabusTags.join(' ')} ${e.apTopics.join(' ')} ${a?.sections.executiveSummary ?? ''} ${a?.sections.prelimsFacts.join(' ') ?? ''}`,
      };
    }),
    ...pyqs.map((p) => ({
      uid: `pyq:${p.id}`,
      kind: 'pyq' as const,
      targetId: p.id,
      title: `${p.exam} (${p.year}) — ${p.subject}`,
      subtitle: p.sourceCitation,
      body: `${p.questionText} ${p.topics.join(' ')} ${p.officialAnswerNote ?? ''}`,
    })),
    ...schemes.map((s) => ({
      uid: `sch:${s.id}`,
      kind: 'scheme' as const,
      targetId: s.id,
      title: s.name,
      subtitle: `${s.level} · ${s.ministryOrDepartment}`,
      body: `${s.objective} ${s.keyFeatures.join(' ')}`,
    })),
    ...articles.map((c) => ({
      uid: `con:${c.id}`,
      kind: 'constitution' as const,
      targetId: c.id,
      title: `${c.articleOrSchedule}: ${c.title}`,
      subtitle: c.part,
      body: `${c.summary} ${c.landmarkCases.join(' ')}`,
    })),
    ...places.map((pl) => ({
      uid: `plc:${pl.id}`,
      kind: 'place' as const,
      targetId: pl.id,
      title: pl.name,
      subtitle: pl.region,
      body: `${pl.significance} ${pl.mapCue}`,
    })),
  ];

  const mini = new MiniSearch<IndexedDoc>({
    idField: 'uid',
    fields: ['title', 'body', 'subtitle'],
    storeFields: ['kind', 'targetId', 'title', 'subtitle'],
    searchOptions: {
      boost: { title: 2 },
      prefix: true,
      fuzzy: 0.2,
    },
  });
  mini.addAll(docs);

  const hits = mini.search(trimmed);
  return hits.slice(0, 30).map((h) => ({
    id: String(h.id),
    kind: h.kind as LocalSearchHit['kind'],
    targetId: String(h.targetId),
    title: String(h.title),
    subtitle: String(h.subtitle),
    score: h.score,
  }));
}

export type CompilationType =
  | 'Morning briefing'
  | 'Afternoon update'
  | 'Evening update'
  | 'Night consolidation'
  | 'Daily Andhra Pradesh briefing'
  | 'Daily national briefing'
  | 'International affairs briefing'
  | 'Weekly revision'
  | 'Monthly magazine'
  | 'Quarterly revision'
  | 'Annual prelims compilation'
  | 'Annual mains compilation'
  | 'Union Budget special'
  | 'Economic Survey special'
  | 'AP Budget special'
  | 'AP Socio-Economic Survey special'
  | 'Government schemes special'
  | 'Important judgments special'
  | 'Environment special'
  | 'Reports and indices special';

export const ALL_COMPILATION_TYPES: CompilationType[] = [
  'Morning briefing',
  'Afternoon update',
  'Evening update',
  'Night consolidation',
  'Daily Andhra Pradesh briefing',
  'Daily national briefing',
  'International affairs briefing',
  'Weekly revision',
  'Monthly magazine',
  'Quarterly revision',
  'Annual prelims compilation',
  'Annual mains compilation',
  'Union Budget special',
  'Economic Survey special',
  'AP Budget special',
  'AP Socio-Economic Survey special',
  'Government schemes special',
  'Important judgments special',
  'Environment special',
  'Reports and indices special',
];

export interface GeneratedCompilation {
  type: CompilationType;
  generatedAt: string;
  events: NewsEventRecord[];
  analyses: Record<string, AIAnalysisRecord>;
  markdown: string;
}

export async function buildPeriodicCompilation(
  type: CompilationType,
  maxItems = 25
): Promise<GeneratedCompilation> {
  const allEvents = await db.newsEvents.orderBy('upscScore').reverse().toArray();
  const now = Date.now();

  const filtered = allEvents.filter((ev) => {
    const ageDays = (now - (Date.parse(ev.eventDate) || now)) / (1000 * 3600 * 24);
    const hay = `${ev.title} ${ev.syllabusTags.join(' ')} ${ev.apTopics.join(' ')}`.toLowerCase();

    switch (type) {
      case 'Morning briefing':
      case 'Afternoon update':
      case 'Evening update':
      case 'Night consolidation':
        return ageDays <= 2;
      case 'Daily Andhra Pradesh briefing':
        return ev.isAndhraPradesh && ageDays <= 3;
      case 'Daily national briefing':
        return ev.geography === 'India' && ageDays <= 3;
      case 'International affairs briefing':
        return ev.geography === 'International' && ageDays <= 7;
      case 'Weekly revision':
        return ageDays <= 7;
      case 'Monthly magazine':
        return ageDays <= 31;
      case 'Quarterly revision':
        return ageDays <= 92;
      case 'Annual prelims compilation':
      case 'Annual mains compilation':
        return ageDays <= 366;
      case 'Union Budget special':
        return /budget|fiscal|finance bill|tax|capex/i.test(hay);
      case 'Economic Survey special':
        return /economic survey|gdp|inflation|rbi|growth/i.test(hay);
      case 'AP Budget special':
        return ev.isAndhraPradesh && /budget|fiscal|revenue|gsdp/i.test(hay);
      case 'AP Socio-Economic Survey special':
        return ev.isAndhraPradesh;
      case 'Government schemes special':
        return /scheme|yojana|mission|welfare|subsidy/i.test(hay);
      case 'Important judgments special':
        return /supreme court|high court|bench|constitution|article|judgment/i.test(hay);
      case 'Environment special':
        return /environment|climate|biodiversity|wildlife|ramsar|wetland|forest/i.test(hay);
      case 'Reports and indices special':
        return /report|index|ranking|survey|undp|world bank|imf/i.test(hay);
      default:
        return true;
    }
  });

  const selected = filtered.slice(0, maxItems);
  const analysesList = await db.aiAnalyses.toArray();
  const analyses: Record<string, AIAnalysisRecord> = {};
  for (const ev of selected) {
    if (ev.latestAnalysisId) {
      const found = analysesList.find((a) => a.id === ev.latestAnalysisId);
      if (found) analyses[ev.id] = found;
    }
  }

  const lines: string[] = [
    `# Civic Atlas Pro — ${type}`,
    `Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`,
    `Included Events: ${selected.length}`,
    '',
  ];

  selected.forEach((ev, idx) => {
    const ana = analyses[ev.id];
    lines.push(`## ${idx + 1}. ${ev.title}`);
    lines.push(
      `- **Scores:** UPSC ${ev.upscScore}/100 (${ev.upscPriority}) | APPSC ${ev.appscScore}/100 (${ev.appscPriority})`
    );
    lines.push(`- **Tags:** ${ev.syllabusTags.join(' • ') || 'General Studies'}`);
    if (ana) {
      lines.push(`- **Why in News:** ${ana.sections.whyInNews}`);
      lines.push(`- **Core Concept:** ${ana.sections.coreConcept}`);
      lines.push(`- **Summary:** ${ana.sections.executiveSummary}`);
      if (ana.sections.prelimsFacts.length > 0) {
        lines.push(`- **Prelims Facts:** ${ana.sections.prelimsFacts.join('; ')}`);
      }
      if (ana.sections.sourceReferences.length > 0) {
        lines.push(
          `- **Sources:** ${ana.sections.sourceReferences.map((s) => `${s.label} (${s.url})`).join(', ')}`
        );
      }
    } else {
      lines.push(`- **Status:** ${ev.processingState} (Unlock AI Vault or run analysis for full editorial note)`);
    }
    lines.push('');
  });

  return {
    type,
    generatedAt: new Date().toISOString(),
    events: selected,
    analyses,
    markdown: lines.join('\n'),
  };
}
