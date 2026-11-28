import { Readability } from '@mozilla/readability';
import DOMPurify from 'dompurify';
import type { ExtractedArticleRecord, ExtractionQuality } from '../types/domain';
import { canonicalizeUrl, sha256Hex } from './feedParser';

const PAYWALL_MARKERS = [
  'subscribe to continue reading',
  'subscription required',
  'already a subscriber',
  'sign in to read the full',
  'for subscribers only',
  'unlock this article',
  'paywall',
  'premium content',
];

const BLOCK_MARKERS = [
  'access denied',
  'enable javascript and cookies',
  'attention required! | cloudflare',
  'verify you are human',
  'captcha',
  '403 forbidden',
];

export function sanitizeHtmlFragment(unsafeHtml: string): string {
  const cleaned = DOMPurify.sanitize(unsafeHtml, {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'svg'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i,
  });

  // Extra defense: strip javascript: or data: hrefs if any slipped through
  const doc = new DOMParser().parseFromString(cleaned, 'text/html');
  for (const anchor of Array.from(doc.querySelectorAll('a'))) {
    const href = anchor.getAttribute('href') ?? '';
    if (href && !/^https?:\/\//i.test(href) && !href.startsWith('/')) {
      anchor.removeAttribute('href');
    } else if (href) {
      anchor.setAttribute('rel', 'noopener noreferrer');
      anchor.setAttribute('target', '_blank');
    }
  }
  return doc.body.innerHTML;
}

export function detectLanguage(text: string): 'en' | 'te' | 'hi' {
  const teluguChars = (text.match(/[\u0C00-\u0C7F]/g) ?? []).length;
  const devanagariChars = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  if (teluguChars > 20 && teluguChars > devanagariChars) return 'te';
  if (devanagariChars > 20) return 'hi';
  return 'en';
}

export async function extractArticleFromHtml(options: {
  articleId: string;
  html: string;
  url: string;
  fallbackTitle: string;
  fallbackSnippet: string;
  maxBytes?: number;
}): Promise<ExtractedArticleRecord> {
  const maxBytes = options.maxBytes ?? 524_288;
  const truncatedHtml = options.html.slice(0, maxBytes);
  const lower = truncatedHtml.toLowerCase();

  const isBlocked = BLOCK_MARKERS.some((marker) => lower.includes(marker));
  const isPaywalled = PAYWALL_MARKERS.some((marker) => lower.includes(marker));

  const parser = new DOMParser();
  const doc = parser.parseFromString(truncatedHtml, 'text/html');

  // Set base URL safely via DOM for Readability
  const baseEl = doc.createElement('base');
  baseEl.href = options.url;
  doc.head.appendChild(baseEl);

  // Extract metadata before Readability mutates DOM
  const canonicalMeta = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? options.url;
  const canonicalUrl = canonicalizeUrl(canonicalMeta) || canonicalizeUrl(options.url) || options.url;
  const publishedAt =
    doc.querySelector('meta[property="article:published_time"]')?.getAttribute('content') ??
    doc.querySelector('meta[name="publish-date"]')?.getAttribute('content') ??
    undefined;
  const modifiedAt =
    doc.querySelector('meta[property="article:modified_time"]')?.getAttribute('content') ?? undefined;

  const relatedLinks: string[] = [];
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = a.getAttribute('href');
    if (!href) continue;
    try {
      const resolved = canonicalizeUrl(new URL(href, canonicalUrl).toString());
      if (resolved && resolved !== canonicalUrl && !relatedLinks.includes(resolved)) {
        relatedLinks.push(resolved);
      }
      if (relatedLinks.length >= 15) break;
    } catch {
      // ignore invalid URL
    }
  }

  let parsedArticle: ReturnType<Readability['parse']> = null;
  try {
    const reader = new Readability(doc);
    parsedArticle = reader.parse();
  } catch {
    parsedArticle = null;
  }

  const sanitizedHtml = parsedArticle?.content
    ? sanitizeHtmlFragment(parsedArticle.content)
    : sanitizeHtmlFragment(`<p>${options.fallbackSnippet}</p>`);
  const plainText = (parsedArticle?.textContent ?? options.fallbackSnippet)
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;

  let extractionQuality: ExtractionQuality;
  if (isBlocked) {
    extractionQuality = 'Blocked';
  } else if (isPaywalled && wordCount < 280) {
    extractionQuality = 'Paywalled';
  } else if (wordCount >= 260) {
    extractionQuality = 'Full accessible content';
  } else if (wordCount >= 90) {
    extractionQuality = 'Partial content';
  } else if (options.fallbackSnippet.length >= 40) {
    extractionQuality = 'RSS excerpt';
  } else {
    extractionQuality = 'Metadata only';
  }

  const contentHash = await sha256Hex(`${canonicalUrl}|${plainText.slice(0, 4000)}`);

  return {
    id: options.articleId,
    canonicalUrl,
    title: parsedArticle?.title?.trim() || options.fallbackTitle,
    author: parsedArticle?.byline?.trim() || undefined,
    publishedAt,
    modifiedAt,
    language: detectLanguage(plainText || options.fallbackTitle),
    sanitizedHtml,
    plainText,
    wordCount,
    extractionQuality,
    relatedLinks,
    extractedAt: new Date().toISOString(),
    contentHash,
  };
}
