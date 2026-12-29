import assert from 'node:assert/strict';
import test from 'node:test';
import { extractBookMetadata, extractCleanDocumentText, htmlToPlainText } from './documentCleanup';

test('htmlToPlainText strips HTML table tags into clean readable rows', () => {
  const html = `<table>
<thead>
<tr>
<th colspan="5">Phonic Skills</th>
<th>Related Phonograms</th>
</tr>
</thead>
<tbody>
<tr>
<td colspan="5">Short-vowel /ă/ as in &quot;rat&quot;</td>
<td>-am -an -ap -at</td>
</tr>
</tbody>
</table>`;

  const out = htmlToPlainText(html);
  assert.ok(!/<\/?[a-z]/i.test(out));
  assert.ok(out.includes('Phonic Skills | Related Phonograms'));
  assert.ok(out.includes('Short-vowel /ă/ as in "rat" | -am -an -ap -at'));
});

test('extractCleanDocumentText drops image/header/footer/footnote noise and keeps story + image-caption', () => {
  const result = extractCleanDocumentText([
    {
      page_num: 1,
      blocks: [
        { layout_tag: 'image', reading_order: 1, text: 'The image is the cover of a book titled Zac the Rat.' },
      ],
    },
    {
      page_num: 2,
      blocks: [
        { layout_tag: 'header', reading_order: 1, text: 'SB0011' },
        { layout_tag: 'placeholder-text', reading_order: 2, text: 'This book belongs to:' },
        {
          layout_tag: 'table',
          reading_order: 3,
          text: '<table><tr><th>Vocabulary</th></tr><tr><td>Zac</td><td>rat</td></tr></table>',
        },
        { layout_tag: 'footnote', reading_order: 4, text: 'Copyright 2020 Starfall' },
        { layout_tag: 'footer', reading_order: 5, text: 'P.O. Box 359' },
      ],
    },
    {
      page_num: 3,
      blocks: [
        { layout_tag: 'image', reading_order: 1, text: 'Cartoon mouse wearing a shirt.' },
        { layout_tag: 'paragraph', reading_order: 2, text: 'Zac is a rat.' },
        { layout_tag: 'footer', reading_order: 3, text: '1' },
      ],
    },
    {
      page_num: 4,
      blocks: [
        { layout_tag: 'image', reading_order: 1, text: 'Ants on a winding path.' },
        { layout_tag: 'image-caption', reading_order: 2, text: 'The ants ran and ran.' },
        { layout_tag: 'page-number', reading_order: 3, text: '6' },
      ],
    },
  ]);

  assert.equal(result.pagesProcessed, 4);
  assert.ok(!result.text.includes('Cartoon mouse'));
  assert.ok(!result.text.includes('SB0011'));
  assert.ok(!result.text.includes('This book belongs to:'));
  assert.ok(!result.text.includes('Copyright 2020'));
  assert.ok(!result.text.includes('<table'));
  assert.ok(result.text.includes('Vocabulary'));
  assert.ok(result.text.includes('Zac | rat'));
  assert.ok(result.text.includes('Zac is a rat.'));
  assert.ok(result.text.includes('The ants ran and ran.'));
});

test('extractCleanDocumentText falls back to image descriptions if no text blocks exist', () => {
  const result = extractCleanDocumentText([
    {
      page_num: 1,
      blocks: [{ layout_tag: 'image', reading_order: 1, text: 'Scanned diagram description.' }],
    },
  ]);

  assert.equal(result.text, 'Scanned diagram description.');
  assert.equal(result.pagesProcessed, 1);
});

test('extractBookMetadata extracts title and author from cover image description', () => {
  const meta = extractBookMetadata(
    [
      {
        page_num: 1,
        blocks: [
          {
            layout_tag: 'image',
            reading_order: 1,
            text: "The image is the cover of a book titled 'Zac the Rat', written and illustrated by the Starfall Team.",
          },
        ],
      },
    ],
    '1-Zac-by-Starfall.pdf'
  );
  assert.equal(meta.bookTitle, 'Zac the Rat');
  assert.equal(meta.author, 'Starfall Team');
});

test('extractBookMetadata extracts title and author from bibliographic credit line', () => {
  const meta = extractBookMetadata(
    [
      {
        page_num: 1,
        blocks: [
          {
            layout_tag: 'paragraph',
            reading_order: 1,
            text: 'Short Stories for Children / adaptado por Yamila Loscar; Florencia Morales; editado por Virginia Piñón.',
          },
        ],
      },
    ],
    'short-stories-for-children.pdf'
  );
  assert.equal(meta.bookTitle, 'Short Stories for Children');
  assert.equal(meta.author, 'Yamila Loscar');
});

test('extractBookMetadata falls back to filename "X by Y" when pages lack credits', () => {
  const meta = extractBookMetadata([{ page_num: 1, blocks: [] }], '1-Zac-by-Starfall.pdf');
  assert.equal(meta.bookTitle, 'Zac');
  assert.equal(meta.author, 'Starfall');
});

test('extractBookMetadata ignores trademarked marketing slogans in headlines', () => {
  const meta = extractBookMetadata(
    [
      {
        page_num: 2,
        blocks: [
          {
            layout_tag: 'headline',
            reading_order: 1,
            text: 'Where children have fun learning to read!™',
          },
        ],
      },
    ],
    '1-Zac-by-Starfall.pdf'
  );
  assert.equal(meta.bookTitle, 'Zac');
  assert.equal(meta.author, 'Starfall');
});

test('extractCleanDocumentText strips publisher ads, store URLs, and worksheet promos while keeping story text', () => {
  const result = extractCleanDocumentText([
    {
      page_num: 1,
      blocks: [
        {
          layout_tag: 'paragraph',
          reading_order: 1,
          text: 'Visit Zac at Starfall.com® Where children have fun learning to read!™\n• Shop at store.starfall.com for curricula and educational products.\n• Find free worksheets, lesson plans, guides, and more on teach.starfall.com.',
        },
        {
          layout_tag: 'paragraph',
          reading_order: 2,
          text: 'Zac is a rat. Zac sat on a can. The ants ran to the jam.',
        },
      ],
    },
  ]);

  assert.ok(!result.text.includes('store.starfall.com'));
  assert.ok(!result.text.includes('teach.starfall.com'));
  assert.ok(!result.text.includes('Visit Zac at Starfall.com'));
  assert.ok(result.text.includes('Zac is a rat.'));
  assert.ok(result.text.includes('The ants ran to the jam.'));
});
