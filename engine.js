
'use strict';

const norm = value =>
  String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

const textOf = d =>
  [d.text, d.content, d.description, d.message]
    .filter(Boolean).join(' ');

const arr = v =>
  Array.isArray(v) ? v : v == null || v === '' ? [] : [v];

const isDraft = d =>
  /draft|proposed|unofficial|rumou?r|whatsapp|old notice|outdated/i
    .test(`${d.status || ''} ${d.type || ''}`);

const isCorrection = d =>
  /correction|corrected|amended/i
    .test(`${d.status || ''} ${d.type || ''} ${textOf(d)}`);

function authority(d) {
  const a = norm(d.authority || d.source || '');

  if (
    d.official === true ||
    /official|registrar|placement office|placement cell|coordinator|university|company hr|\bhr\b|approved|controller of examination/.test(a)
  ) return 3;

  if (/department|faculty|teacher|student affairs/.test(a)) return 2;

  if (/student|friend|whatsapp|rumou?r|unknown|unofficial|social media/.test(a)) return 0;

  return 1;
}

function topicOf(d) {
  const s = norm(`${d.type || ''} ${textOf(d)}`);

  for (const [k, re] of Object.entries({
    cgpa: /cgpa|gpa|grade point/,
    backlog: /backlog|arrear/,
    attendance: /attendance/,
    branch: /branch|department|stream/,
    batch: /batch|graduation year|passing year/,
    registration: /registration|register/,
    disciplinary: /disciplin|misconduct/
  })) {
    if (re.test(s)) return k;
  }

  return norm(d.type || 'general');
}

function activeDocs(docs) {
  const removed = new Set();

  for (const d of docs) {
    for (const id of arr(d.replaces || d.supersedes || d.corrects)) {
      removed.add(String(id));
    }
  }

  // Final policy wins over draft policy for the same topic.
  for (const draft of docs.filter(isDraft)) {
    const topic = topicOf(draft);

    const replacement = docs.some(d =>
      d.id !== draft.id &&
      !isDraft(d) &&
      authority(d) >= authority(draft) &&
      topicOf(d) === topic &&
      (
        /final|approved|official|published|current|revised/i
          .test(`${d.status || ''} ${d.type || ''}`) ||
        d.final === true
      )
    );

    if (replacement) removed.add(String(draft.id));
  }

  return docs.filter(d =>
    !removed.has(String(d.id)) &&
    !isDraft(d) &&
    !/superseded|obsolete|archived|expired/i.test(String(d.status || ''))
  );
}

function extract(d) {
  const f = {
    ...(d.facts && typeof d.facts === 'object' ? d.facts : {})
  };

  const t = norm(textOf(d));
  const num = '(\\d+(?:\\.\\d+)?)';
  let m;

  if (f.cgpa == null && (
    (m = t.match(new RegExp(`(?:cgpa|gpa)\\s*(?:is|of|:|=)?\\s*${num}`))) ||
    (m = t.match(new RegExp(`${num}\\s*(?:cgpa|gpa)`)))
  )) {
    f.cgpa = Number(m[1]);
  }

  if (f.min_cgpa == null && (
    (m = t.match(new RegExp(`(?:minimum|min(?:imum)?|at least|required)\\s*(?:cgpa|gpa)?\\s*${num}`))) ||
    (m = t.match(new RegExp(`(?:cgpa|gpa)\\s*(?:of|>=|at least|minimum|min)\\s*${num}`)))
  )) {
    f.min_cgpa = Number(m[1]);
  }

  const policyDoc =
    /policy|notice|rule|criteria|eligibility/.test(norm(d.type || ''));

  if (
    policyDoc &&
    f.max_active_backlogs == null &&
    /zero active backlogs|no active backlogs|backlog[- ]free/.test(t)
  ) {
    f.max_active_backlogs = 0;
  }

  if (
    !policyDoc &&
    f.active_backlogs == null &&
    /no active backlogs|zero active backlogs|backlog[- ]free|no backlogs/.test(t)
  ) {
    f.active_backlogs = 0;
  }

  if (
    !policyDoc &&
    f.active_backlogs == null &&
    (m = t.match(/(\d+)\s+active\s+backlog/))
  ) {
    f.active_backlogs = Number(m[1]);
  }

  if (
    !policyDoc &&
    f.active_backlogs == null &&
    /active backlog|active arrear/.test(t)
  ) {
    f.active_backlogs = 1;
  }

  if (
    f.min_attendance == null &&
    (m = t.match(new RegExp(`(?:minimum|min(?:imum)?|at least|required)\\s*${num}\\s*%?\\s*attendance`)))
  ) {
    f.min_attendance = Number(m[1]);
  }

  if (
    f.attendance == null &&
    (m = t.match(/attendance\s*(?:is|of|:|=)?\s*(\d+(?:\.\d+)?)\s*%?/)) &&
    !/minimum|min|at least|required/.test(
      t.slice(Math.max(0, m.index - 20), m.index + 20)
    )
  ) {
    f.attendance = Number(m[1]);
  }

  if (
    f.graduation_year == null &&
    (m = t.match(/(?:graduation|passing)\s*year\s*(?:is|:)?\s*(20\d{2})/))
  ) {
    f.graduation_year = Number(m[1]);
  }

  if (
    f.branch == null &&
    (m = t.match(/(?:branch|department)\s*(?:is|:)?\s*([a-z][a-z &-]{2,40})/))
  ) {
    f.branch = m[1].trim();
  }

  if (f.registration == null) {
    if (/registration\s*(?:is\s*)?(?:complete|confirmed|successful)|successfully registered/.test(t)) {
      f.registration = true;
    }

    if (/not registered|registration pending|registration incomplete/.test(t)) {
      f.registration = false;
    }
  }

  if (f.disciplinary_clear == null) {
    if (/no active disciplinary|disciplinary clearance|no disciplinary action|no disciplinary case/.test(t)) {
      f.disciplinary_clear = true;
    }

    if (/active disciplinary|disciplinary action pending/.test(t)) {
      f.disciplinary_clear = false;
    }
  }

  return f;
}

function choose(records, field, kind) {
  const candidates = records.filter(x =>
    x.auth > 0 &&
    x.f[field] != null &&
    (
      kind !== 'student' ||
      !/policy|notice|rule|criteria/.test(norm(x.d.type || ''))
    )
  );

  if (!candidates.length) return { state: 'missing' };

  const top = Math.max(...candidates.map(x => x.auth));

  const best = candidates.filter(x => x.auth === top);

  const values = new Set(
    best.map(x => JSON.stringify(x.f[field]))
  );

  if (values.size > 1) {
    return {
      state: 'conflict',
      ids: best.map(x => x.d.id)
    };
  }

  return {
    state: 'ok',
    record: best[0]
  };
}

function analyse(payload) {
  if (!payload || !payload.case_id || !payload.question) {
    throw new Error('case_id and question are required');
  }

  const docs = payload.documents;

  if (!Array.isArray(docs) || docs.length !== 30) {
    throw new Error('documents must contain exactly 30 records');
  }

  const ids = docs.map(d =>
    String(d && d.id != null ? d.id : '')
  );

  if (
    ids.some(x => !x) ||
    new Set(ids).size !== ids.length
  ) {
    throw new Error('Every document must have a unique, non-empty id');
  }

  const live = activeDocs(docs);

  const records = live.map(d => ({
    d,
    f: extract(d),
    auth: authority(d)
  }));

  const policyRecords = records.filter(x =>
    /policy|notice|rule|criteria|eligibility/.test(norm(x.d.type || '')) ||
    [
      'min_cgpa',
      'max_active_backlogs',
      'min_attendance',
      'allowed_branches',
      'allowed_batches',
      'registration_required',
      'disciplinary_clear_required'
    ].some(k => x.f[k] != null)
  );

  const studentRecords = records.filter(x =>
    !policyRecords.includes(x)
  );

  const q = norm(payload.question);
  const rules = [];

  const add = (key, policyField, studentField, compare, shouldRun) => {
    if (!shouldRun) return;

    const p = choose(policyRecords, policyField, 'policy');
    const s = choose(studentRecords, studentField, 'student');

    if (p.state !== 'ok' || s.state !== 'ok') {
      rules.push({
        key,
        state:
          p.state === 'conflict' || s.state === 'conflict'
            ? 'conflict'
            : 'missing',
        ids: [...(p.ids || []), ...(s.ids || [])]
      });
      return;
    }

    const pass = compare(
      p.record.f[policyField],
      s.record.f[studentField]
    );

    rules.push({
      key,
      state: pass ? 'pass' : 'fail',
      ids: [p.record.d.id, s.record.d.id],
      policy_id: p.record.d.id,
      student_id: s.record.d.id
    });
  };

  const has = field =>
    policyRecords.some(x => x.f[field] != null);

  add(
    'cgpa',
    'min_cgpa',
    'cgpa',
    (min, val) => Number(val) >= Number(min),
    has('min_cgpa') || /cgpa|gpa/.test(q)
  );

  add(
    'backlog',
    'max_active_backlogs',
    'active_backlogs',
    (max, val) => Number(val) <= Number(max),
    has('max_active_backlogs') || /backlog|arrear/.test(q)
  );

  add(
    'attendance',
    'min_attendance',
    'attendance',
    (min, val) => Number(val) >= Number(min),
    has('min_attendance') || /attendance/.test(q)
  );

  if (has('allowed_branches') || /branch|department/.test(q)) {
    const p = choose(policyRecords, 'allowed_branches', 'policy');
    const s = choose(studentRecords, 'branch', 'student');

    if (p.state === 'ok' && s.state === 'ok') {
      rules.push({
        key: 'branch',
        state: arr(p.record.f.allowed_branches)
          .map(norm)
          .includes(norm(s.record.f.branch))
          ? 'pass'
          : 'fail',
        ids: [p.record.d.id, s.record.d.id]
      });
    } else {
      rules.push({
        key: 'branch',
        state:
          p.state === 'conflict' || s.state === 'conflict'
            ? 'conflict'
            : 'missing',
        ids: [...(p.ids || []), ...(s.ids || [])]
      });
    }
  }

  if (has('allowed_batches') || /batch|graduation year|passing year/.test(q)) {
    const p = choose(policyRecords, 'allowed_batches', 'policy');
    const s = choose(studentRecords, 'graduation_year', 'student');

    if (p.state === 'ok' && s.state === 'ok') {
      rules.push({
        key: 'batch',
        state: arr(p.record.f.allowed_batches)
          .map(Number)
          .includes(Number(s.record.f.graduation_year))
          ? 'pass'
          : 'fail',
        ids: [p.record.d.id, s.record.d.id]
      });
    } else {
      rules.push({
        key: 'batch',
        state:
          p.state === 'conflict' || s.state === 'conflict'
            ? 'conflict'
            : 'missing',
        ids: [...(p.ids || []), ...(s.ids || [])]
      });
    }
  }

  for (const [key, requiredField, studentField] of [
    ['registration', 'registration_required', 'registration'],
    ['disciplinary', 'disciplinary_clear_required', 'disciplinary_clear']
  ]) {
    if (has(requiredField)) {
      const p = choose(policyRecords, requiredField, 'policy');
      const s = choose(studentRecords, studentField, 'student');

      if (
        p.state === 'ok' &&
        s.state === 'ok' &&
        p.record.f[requiredField] === true
      ) {
        rules.push({
          key,
          state: s.record.f[studentField] === true ? 'pass' : 'fail',
          ids: [p.record.d.id, s.record.d.id]
        });
      } else if (p.state === 'conflict' || s.state === 'conflict') {
        rules.push({
          key,
          state: 'conflict',
          ids: [...(p.ids || []), ...(s.ids || [])]
        });
      } else if (
        p.state === 'ok' &&
        p.record.f[requiredField] === false
      ) {
        continue;
      } else {
        rules.push({
          key,
          state: 'missing',
          ids: [...(p.ids || []), ...(s.ids || [])]
        });
      }
    }
  }

  const failed = rules.find(r =>
    r.state === 'fail' && r.ids.length === 2
  );

  let decision;

  if (failed) {
    decision = 'ineligible';
  } else if (
    !rules.length ||
    rules.some(r => r.state === 'missing' || r.state === 'conflict')
  ) {
    decision = 'insufficient_info';
  } else if (rules.every(r => r.state === 'pass')) {
    decision = 'eligible';
  } else {
    decision = 'insufficient_info';
  }

  const evidence = [];

  const selected = failed
    ? [failed]
    : rules.filter(r => r.state === 'pass');

  for (const rule of selected) {
    for (const id of rule.ids || []) {
      if (!evidence.includes(String(id))) {
        evidence.push(String(id));
      }
    }
  }

  if (evidence.length > 5) {
    decision = 'insufficient_info';
    evidence.length = 0;

    for (const rule of selected) {
      for (const id of rule.ids || []) {
        if (
          !evidence.includes(String(id)) &&
          evidence.length < 5
        ) {
          evidence.push(String(id));
        }
      }
    }
  }

  if (!evidence.length) {
    for (const rule of rules) {
      for (const id of rule.ids || []) {
        if (
          !evidence.includes(String(id)) &&
          evidence.length < 5
        ) {
          evidence.push(String(id));
        }
      }
    }
  }

  return {
    decision,
    evidence: evidence.slice(0, 5),
    meta: {
      case_id: payload.case_id,
      records_received: docs.length,
      active_records: live.length,
      criteria: rules.map(({ key, state, ids }) => ({
        key,
        state,
        evidence_ids: (ids || []).slice(0, 5)
      }))
    }
  };
}

function solve(payload) {
  const { decision, evidence } = analyse(payload);
  return { decision, evidence };
}

module.exports = {
  solve,
  analyse,
  activeDocs,
  extract,
  authority
};
