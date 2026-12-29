export interface DocAiBlock {
  text?: string;
  layout_tag?: string;
  reading_order?: number;
}

export interface DocAiPage {
  page_num?: number;
  blocks?: DocAiBlock[];
}

const NOISE_LAYOUT_TAGS = new Set([
  'image',
  'header',
  'footer',
  'page-number',
  'footnote',
  'placeholder-text',
  'advertisement',
  'watermark',
  'signature',
  'logo',
]);

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_match, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

/**
 * Converts HTML blocks (especially Document AI <table> output) into clean readable text.
 */
export function htmlToPlainText(raw: string): string {
  if (!/<[a-z][\s\S]*>/i.test(raw)) {
    return decodeHtmlEntities(raw);
  }

  const withBreaks = raw
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(tr|thead|tbody|tfoot|table|p|div|li|h[1-6])>/gi, '\n')
    .replace(/<\/(th|td)>/gi, ' | ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(withBreaks)
    .split('\n')
    .map((line) =>
      line
        .replace(/\s*\|\s*/g, ' | ')
        .trim()
        .replace(/^(?:\|\s*)+|(?:\s*\|)+$/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim()
    )
    .filter((line) => line.length > 0 && !/^[|\s-]+$/.test(line))
    .join('\n');
}

function cleanBlockText(block: DocAiBlock): string {
  const raw = (block.text || '').trim();
  if (!raw) return '';

  const tag = (block.layout_tag || '').toLowerCase();
  const isHtmlBlock = tag === 'table' || /<\/?(table|thead|tbody|tr|th|td|div|span|p|br)\b/i.test(raw);

  if (isHtmlBlock) {
    return htmlToPlainText(raw).trim();
  }

  return raw
    .split('\n')
    .map((line) => line.replace(/\s{2,}/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
}

const BOILERPLATE_LINE_RE =
  /(?:\b(?:shop at|visit\b.{0,40}\.(?:com|org|net)|find free worksheets|lesson plans,\s*guides|discover even more interactive|curricula and educational products|all rights reserved|p\.o\. box|isbn\b|this book belongs to)\b|copyright\s*(?:\u00a9|\d{4})|©\s*\d{4})/i;

export function isBoilerplateLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  return BOILERPLATE_LINE_RE.test(trimmed);
}

function collectPagesText(
  pages: DocAiPage[],
  skipNoiseTags: boolean,
  skipBoilerplate = skipNoiseTags
): string {
  const pageTexts: string[] = [];

  for (const page of pages) {
    const sorted = [...(page.blocks ?? [])].sort(
      (a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0)
    );

    const lines = sorted
      .filter((block) => {
        if (!skipNoiseTags) return true;
        const tag = (block.layout_tag || '').toLowerCase();
        return !NOISE_LAYOUT_TAGS.has(tag);
      })
      .map(cleanBlockText)
      .flatMap((blockText) =>
        skipBoilerplate
          ? blockText
              .split('\n')
              .map((l) => l.trim())
              .filter((l) => l.length > 0 && !isBoilerplateLine(l))
          : [blockText]
      )
      .filter((line) => line.length > 0);

    if (lines.length > 0) {
      pageTexts.push(lines.join('\n'));
    }
  }

  return pageTexts.join('\n\n').trim();
}

/**
 * Extracts clean reading text from Sarvam Document AI pages:
 * - Preserves reading_order and keeps real captions (e.g. `image-caption`)
 * - Drops noisy layout tags (`image` descriptions, `header`, `footer`, `page-number`, `footnote`, `placeholder-text`)
 * - Filters publisher ad, store URL, and copyright boilerplate lines
 * - Converts HTML tables into clean plain-text lines
 * - Falls back progressively if filtering removes every block
 */
export function extractCleanDocumentText(pages: DocAiPage[]): {
  text: string;
  pagesProcessed: number;
} {
  const filtered = collectPagesText(pages, true, true);
  if (filtered.length > 0) {
    return { text: filtered, pagesProcessed: pages.length };
  }

  const noNoiseTags = collectPagesText(pages, true, false);
  if (noNoiseTags.length > 0) {
    return { text: noNoiseTags, pagesProcessed: pages.length };
  }

  const fallback = collectPagesText(pages, false, false);
  return { text: fallback, pagesProcessed: pages.length };
}

export interface ExtractedBookMetadata {
  bookTitle?: string;
  author?: string;
}

function cleanMetaValue(value: string, maxLen = 80): string | undefined {
  const cleaned = value
    .replace(/^['"“”‘’]+|['"“”‘’.,:;]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > maxLen) return undefined;
  if (/(?:https?:\/\/|www\.|\.com\b|\.org\b|copyright|\u00a9)/i.test(cleaned)) return undefined;
  return cleaned;
}

function parseMetadataFromFileName(fileName?: string): ExtractedBookMetadata {
  if (!fileName) return {};
  const stem = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/^\d+\s+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!stem) return {};

  const byMatch = stem.match(/^(.+?)\s+by\s+(.+)$/i);
  if (byMatch) {
    return {
      bookTitle: cleanMetaValue(byMatch[1]),
      author: cleanMetaValue(byMatch[2]),
    };
  }

  return { bookTitle: cleanMetaValue(stem) };
}

/**
 * Extracts best-effort bookTitle and author from the first two pages of a Document AI parse
 * (including cover image captions) with filename fallback.
 */
export function extractBookMetadata(pages: DocAiPage[], fileName?: string): ExtractedBookMetadata {
  let bookTitle: string | undefined;
  let author: string | undefined;

  const frontBlocks = pages.slice(0, 2).flatMap((page) =>
    [...(page.blocks ?? [])].sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0))
  );

  for (const block of frontBlocks) {
    const raw = (block.text || '').replace(/\s+/g, ' ').trim();
    if (!raw) continue;
    const tag = (block.layout_tag || '').toLowerCase();

    if (!bookTitle) {
      const titledMatch = raw.match(/\b(?:titled|called)\s+['"“]([^'"”\n]{2,100})['"”]/i);
      if (titledMatch) {
        bookTitle = cleanMetaValue(titledMatch[1]);
      }
    }

    if (!bookTitle && tag === 'image') {
      const quotedCoverMatch = raw.match(/['"“]([^'"”\n]{2,80})['"”]\s*(?:,|written\b|illustrated\b|by\b|in\b)/i);
      if (quotedCoverMatch) {
        bookTitle = cleanMetaValue(quotedCoverMatch[1]);
      }
    }

    if (!bookTitle) {
      const slashCreditMatch = raw.match(/^([^/\n]{3,90})\s*\/\s*(?:by|adaptado por|adapted by|edited by)\b/i);
      if (slashCreditMatch) {
        bookTitle = cleanMetaValue(slashCreditMatch[1]);
      }
    }

    if (!author) {
      const creditMatch = raw.match(
        /\b(?:written and illustrated by|written by|authored by|adaptado por|adapted by|illustrated by)\s+(?:the\s+)?([^.;,\n(]{2,80})/i
      );
      if (creditMatch) {
        author = cleanMetaValue(creditMatch[1]);
      }
    }

    if (
      !bookTitle &&
      (tag === 'title' || tag === 'headline') &&
      !/[!™®]/.test(raw) &&
      !/\b(?:visit|welcome|learning to read)\b/i.test(raw)
    ) {
      bookTitle = cleanMetaValue(raw);
    }

    if (bookTitle && author) break;
  }

  const fromFile = parseMetadataFromFileName(fileName);
  return {
    bookTitle: bookTitle || fromFile.bookTitle,
    author: author || fromFile.author,
  };
}
