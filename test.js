
'use strict';
const assert = require('node:assert/strict');
const { solve, analyse } = require('./engine');

function packet({
  cgpa = 7.2,
  backlog = true,
  conflict = false,
  finalPolicy = true,
  missingCgpa = false
} = {}) {
  const docs = [
    {
      id: 'D1',
      type: finalPolicy ? 'final_policy' : 'draft_policy',
      authority: 'official placement office',
      status: finalPolicy ? 'final' : 'draft',
      facts: {
        min_cgpa: 7.0,
        max_active_backlogs: 0
      },
      text: 'Nexa placement policy requires CGPA at least 7.0 and zero active backlogs.'
    },
    {
      id: 'D2',
      type: 'draft_policy',
      authority: 'placement office',
      status: 'draft',
      facts: { min_cgpa: 7.5 },
      text: 'Draft Nexa policy proposes minimum CGPA 7.5.'
    },
    {
      id: 'D3',
      type: 'student_record',
      authority: 'official university record',
      status: 'official',
      facts: missingCgpa ? {} : { cgpa },
      text: missingCgpa
        ? 'Asha academic record is pending.'
        : `Asha CGPA is ${cgpa}.`
    },
    {
      id: 'D4',
      type: 'student_record',
      authority: 'official university',
      status: 'superseded',
      facts: { active_backlogs: 1 },
      text: 'Earlier record showed one active backlog.'
    },
    {
      id: 'D5',
      type: 'correction',
      authority: 'official university correction',
      status: 'corrected',
      replaces: ['D4'],
      facts: backlog ? { active_backlogs: 0 } : {},
      text: backlog
        ? 'Official correction confirms Asha has zero active backlogs.'
        : 'Backlog status is not confirmed.'
    },
    {
      id: 'D6',
      type: 'message',
      authority: 'unknown',
      text: 'Forwarded WhatsApp says CGPA 8.0 is required.'
    }
  ];

  if (conflict) {
    docs.push({
      id: 'D31',
      type: 'student_record',
      authority: 'official university record',
      facts: { cgpa: 6.9 },
      text: 'Asha CGPA is 6.9.'
    });
  }

  while (docs.length < 30) {
    docs.push({
      id: `D${docs.length + 1}`,
      type: 'other',
      authority: 'unknown',
      text: 'Unrelated campus record.'
    });
  }

  return {
    case_id: 'NEXA-TEST',
    question: 'Does Asha qualify for Nexa placement based on CGPA and active backlogs?',
    documents: docs
  };
}

let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exitCode = 1;
  }
}

test('Demo: eligible with exact minimal evidence D1, D3, D5', () =>
  assert.deepEqual(solve(packet()), {
    decision: 'eligible',
    evidence: ['D1', 'D3', 'D5']
  })
);

test('Changed CGPA proves ineligibility', () => {
  const r = solve(packet({ cgpa: 6.8 }));
  assert.equal(r.decision, 'ineligible');
  assert.deepEqual(r.evidence, ['D1', 'D3']);
});

test('Missing backlog proof returns insufficient information', () => {
  const r = solve(packet({ backlog: false }));
  assert.equal(r.decision, 'insufficient_info');
});

test('Official correction replaces earlier backlog record', () => {
  const r = solve(packet());
  assert(!r.evidence.includes('D4'));
  assert(r.evidence.includes('D5'));
});

test('Equal-authority conflicting CGPA records return insufficient information', () =>
  assert.equal(solve(packet({ conflict: true })).decision, 'insufficient_info')
);

test('Draft policy does not override final policy', () =>
  assert.deepEqual(solve(packet()), {
    decision: 'eligible',
    evidence: ['D1', 'D3', 'D5']
  })
);

test('Missing student CGPA returns insufficient information', () =>
  assert.equal(solve(packet({ missingCgpa: true })).decision, 'insufficient_info')
);

test('Proven disqualifier is enough even if another fact is missing', () => {
  const p = packet({ cgpa: 6.8, backlog: false });
  assert.equal(solve(p).decision, 'ineligible');
});

test('Wrong packet length is rejected', () =>
  assert.throws(
    () => solve({
      ...packet(),
      documents: packet().documents.slice(0, 29)
    }),
    /exactly 30/
  )
);

test('Duplicate IDs are rejected', () => {
  const p = packet();
  p.documents[29].id = 'D1';
  assert.throws(() => solve(p), /unique/);
});

test('Preview returns criteria metadata while public output remains strict', () => {
  const p = packet();
  const a = analyse(p);
  assert.equal(a.meta.records_received, 30);
  assert.deepEqual(
    Object.keys(solve(p)).sort(),
    ['decision', 'evidence']
  );
});

console.log(`\n${passed}/11 tests passed.`);
