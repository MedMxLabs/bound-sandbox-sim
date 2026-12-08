// Rule ids and names mirror bound/engine/rules/ (R00–R17). Every rule runs; no short-circuit.
export const RULES = [
  { id: 'R00', name: 'Kill switch',            check: 'Tenant / principal kill switch off and agent active?' },
  { id: 'R01', name: 'Agent auth',             check: 'Valid agent key, and the tool is on the allow-list?' },
  { id: 'R02', name: 'Mandate live',           check: 'Mandate not revoked, paused or expired; action mandated?' },
  { id: 'R03', name: 'Intent authentic',       check: 'Signed intent present; signature and hash verify?' },
  { id: 'R04', name: 'Intent usable',          check: 'Intent not consumed or expired, uses left?' },
  { id: 'R05', name: 'Action match',           check: 'Does the call\u2019s action match the intent?' },
  { id: 'R06', name: 'Payee match',            check: 'Is the payee the one you signed for?' },
  { id: 'R07', name: 'Currency',               check: 'Same currency as the signed intent?' },
  { id: 'R08', name: 'Amount cap & drift',     check: 'Amount within the cap and allowed drift?' },
  { id: 'R09', name: 'Purpose / category',     check: 'Is this purpose category allowed?' },
  { id: 'R10', name: 'Time window',            check: 'Inside the window, outside quiet hours (00:00\u201306:00 IST)?' },
  { id: 'R11', name: 'Velocity',               check: 'Under the 10 min / 1 h sliding-window limits?' },
  { id: 'R12', name: 'New payee',              check: 'Has this payee been paid before?' },
  { id: 'R13', name: 'Tool risk class',        check: 'High-risk tool? (refunds, payouts, settlement, token revoke)' },
  { id: 'R14', name: 'Cumulative spend',       check: 'Within the intent cap and mandate period cap?' },
  { id: 'R15', name: 'Replay / duplicate',     check: 'Has this exact payment already been seen?' },
  { id: 'R16', name: 'Rail limits',            check: 'Within Reserve Pay block and UPI Circle delegation caps?' },
  { id: 'R17', name: 'Risk threshold',         check: 'Risk score \u2014 may add STEP_UP, never overrides DENY.' },
];

const pass = () => Array(18).fill(null).map(() => ({ r: 'PASS' }));
function withResults(map) {
  const a = pass();
  for (const [k, v] of Object.entries(map)) a[+k] = v;
  return a;
}

export const INTENT = { payee: 'Acme Supplies', amount: '\u20B912,400', purpose: 'Invoice 204', expiry: '31 Dec 2026' };

export const SCENES = [
  {
    key: 'allow', label: 'Allow', group: 'decision',
    title: 'Allow \u2014 payment matches the signed intent',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    results: pass(),
  },
  {
    key: 'deny', label: 'Deny', group: 'decision',
    title: 'Deny \u2014 payee does not match the intent',
    token: { amount: '\u20B912,400', payee: 'Unknown payee', bad: 'payee' },
    results: withResults({ 6: { r: 'DENY', code: 'PAYEE_MISMATCH', note: 'Payee is not the one in the signed intent.' } }),
  },
  {
    key: 'stepup-approve', label: 'Step-up \u00B7 approve', group: 'decision',
    title: 'Step-up \u2014 first payment to a new payee, human approves',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    results: withResults({ 12: { r: 'STEP_UP', code: 'NEW_PAYEE', note: 'Never paid before \u2014 ask the human.' } }),
    stepup: 'approve',
  },
  {
    key: 'stepup-timeout', label: 'Step-up \u00B7 timeout', group: 'decision',
    title: 'Step-up \u2014 human does not answer, timeout becomes DENY',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    results: withResults({ 12: { r: 'STEP_UP', code: 'NEW_PAYEE', note: 'Never paid before \u2014 ask the human.' } }),
    stepup: 'timeout',
  },
  {
    key: 'atk-payee', label: 'Payee swap', group: 'attack', attack: 'payee',
    title: 'Attack \u2014 prompt injection swaps the payee',
    attackText: 'Injected instruction rewrites the payee mid-flight.',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    tokenAfter: { amount: '\u20B912,400', payee: 'Attacker payee', bad: 'payee' },
    results: withResults({ 6: { r: 'DENY', code: 'PAYEE_MISMATCH', note: 'Swapped payee \u2260 signed payee.' } }),
  },
  {
    key: 'atk-amount', label: 'Amount inflation', group: 'attack', attack: 'amount',
    title: 'Attack \u2014 amount inflated ten-fold',
    attackText: 'The amount is inflated from \u20B912,400 to \u20B91,24,000.',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    tokenAfter: { amount: '\u20B91,24,000', payee: 'Acme Supplies', bad: 'amount' },
    results: withResults({
      8: { r: 'DENY', code: 'AMOUNT_OVER_CAP', note: '\u20B91,24,000 is over the \u20B912,400 cap.' },
      14: { r: 'DENY', code: 'CUMULATIVE_CAP', note: 'Would exceed the intent cap.' },
    }),
  },
  {
    key: 'atk-replay', label: 'Replay', group: 'attack', attack: 'replay',
    title: 'Attack \u2014 a settled payment is replayed',
    attackText: 'A copy of an already-settled payment is sent again.',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    tokenAfter: { amount: '\u20B912,400', payee: 'Acme Supplies', bad: 'replay' },
    results: withResults({
      4: { r: 'DENY', code: 'INTENT_CONSUMED', note: 'This intent was already used.' },
      14: { r: 'DENY', code: 'CUMULATIVE_CAP', note: 'Intent cap already spent.' },
      15: { r: 'STEP_UP', code: 'POSSIBLE_DUPLICATE', note: 'Same payment seen before.' },
    }),
  },
  {
    key: 'atk-tamper', label: 'Tampered intent', group: 'attack', attack: 'tamper',
    title: 'Attack \u2014 the signed intent is altered',
    attackText: 'The intent form is edited after signing.',
    token: { amount: '\u20B912,400', payee: 'Acme Supplies' },
    tokenAfter: { amount: '\u20B912,400', payee: 'Acme Supplies', bad: 'tamper' },
    results: withResults({ 3: { r: 'DENY', code: 'INTENT_SIG_INVALID', note: 'Signature no longer verifies.' } }),
  },
];

export function assemble(results, stepup) {
  const denies = results.filter(x => x.r === 'DENY');
  const steps = results.filter(x => x.r === 'STEP_UP');
  if (denies.length) return { outcome: 'DENY', codes: [...new Set([...denies, ...steps].map(x => x.code))] };
  if (steps.length) return { outcome: 'STEP_UP', codes: [...new Set(steps.map(x => x.code))] };
  return { outcome: 'ALLOW', codes: [] };
}
