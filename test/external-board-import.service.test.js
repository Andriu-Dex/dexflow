const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const externalImportService = require('../src/services/external-board-import.service');

function readExample() {
  return JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', 'docs', 'examples', 'dexflow-board-v1.example.json'),
    'utf8'
  ));
}

test('external project normalizer preserves project dimensions and normalizes label colors', () => {
  const { normalized } = externalImportService.parseExternalProjectDocument(readExample());

  assert.equal(normalized.phases.length, 7);
  assert.equal(normalized.cards.filter((card) => card.source === 'control_card').length, 5);
  assert.equal(normalized.cards.filter((card) => card.source === 'project_card').length, 53);
  assert.match(normalized.labels[0].color, /^#[0-9a-f]{6}$/);
  assert.equal(normalized.members.some((member) => member.email === null), true);
});

test('external project conversion creates phase lists, status labels and concrete checklists', () => {
  const { document } = externalImportService.parseExternalProjectDocument(readExample());
  const converted = externalImportService.buildNativeImportDocument(document);
  const cards = converted.document.board.lists.flatMap((list) => list.cards);
  const completedLabel = converted.document.board.labels.find((label) => label.name === 'COMPLETADA');
  const completedCard = cards.find((card) => card.completedAt);

  assert.equal(converted.document.board.lists.length, 7);
  assert.equal(cards.length, 58);
  assert.equal(converted.document.board.members.length, 4);
  assert.equal(converted.projectReferences.participants.length, 5);
  assert.equal(converted.projectReferences.cardAssignments.length, 200);
  assert.equal(converted.projectReferences.customFields.length, 16);
  assert.equal(converted.projectReferences.cardCustomFieldValues.length, 617);
  assert.equal(converted.projectReferences.sprints.length, 5);
  assert.equal(converted.projectReferences.cardPlanning.length, 58);
  assert.equal(converted.projectReferences.cardDependencies.length, 63);
  assert.equal(converted.projectReferences.resources.length, 8);
  assert.equal(converted.projectReferences.cardResources.length, 234);
  assert.equal(converted.projectReferences.cardFinancials.length, 53);
  assert.equal(converted.projectReferences.sprintFinancials.length, 1);
  assert.equal(converted.projectReferences.views.length, 8);
  assert.equal(converted.projectReferences.policies.length, 2);
  assert.equal(converted.projectReferences.automations.length, 4);
  assert.equal(
    converted.projectReferences.cardPlanning.reduce(
      (total, entry) => total + entry.sprintExternalIds.length,
      0
    ),
    63
  );
  assert.deepEqual(
    converted.projectReferences.cardPlanning.reduce((counts, entry) => {
      counts[entry.cardType] = (counts[entry.cardType] || 0) + 1;
      return counts;
    }, {}),
    { sprint_control: 5, governance_reference: 1, activity: 46, milestone: 6 }
  );
  const sprintField = converted.projectReferences.customFields.find((field) => field.externalId === 'cf_sprint');
  assert.equal(sprintField.options.length, 5);
  assert.equal(sprintField.options[0].label, 'Sprint 1 – Informe de Avance');
  const acceptanceField = converted.projectReferences.customFields.find((field) => field.externalId === 'cf_acceptance');
  assert.equal(acceptanceField.defaultValue, 'pending_review');
  const firstWbs = converted.projectReferences.cardCustomFieldValues.find(
    (entry) => entry.fieldExternalId === 'cf_wbs'
  );
  assert.equal(firstWbs.value, '1.1');
  assert.ok(completedLabel);
  assert.ok(completedCard.labelIds.includes(completedLabel.externalId));
  assert.equal(cards.reduce((total, card) => total + card.checklists.length, 0), 109);
  assert.doesNotMatch(converted.warnings.join(' '), /dependencia\(s\) se omitirán/);
  assert.doesNotMatch(converted.warnings.join(' '), /recurso\(s\).*se omitirán/);
  assert.doesNotMatch(converted.warnings.join(' '), /resumen financiero.*se omitirán/);
  assert.doesNotMatch(converted.warnings.join(' '), /campo\(s\) personalizado/);
  assert.doesNotMatch(converted.warnings.join(' '), /sprint\(s\) se omitirán/);
});

test('external project validation rejects duplicate, self and cyclic dependencies', () => {
  const duplicate = readExample();
  duplicate.cards[1].dependencies.push({ ...duplicate.cards[1].dependencies[0] });
  assert.throws(
    () => externalImportService.parseExternalProjectDocument(duplicate),
    /identificadores duplicados/
  );

  const selfReference = readExample();
  selfReference.cards[0].dependencies = [{
    card_wbs: selfReference.cards[0].wbs,
    relationship: 'finish_to_start'
  }];
  assert.throws(
    () => externalImportService.parseExternalProjectDocument(selfReference),
    /depender de sí misma/
  );

  const cycle = readExample();
  cycle.cards[0].dependencies = [{
    card_wbs: cycle.cards[1].wbs,
    relationship: 'finish_to_start'
  }];
  assert.throws(
    () => externalImportService.parseExternalProjectDocument(cycle),
    /contienen un ciclo/
  );
});

test('semantic and hexadecimal colors have deterministic portable values', () => {
  assert.equal(externalImportService.normalizeColor('green'), '#00c875');
  assert.equal(externalImportService.normalizeColor('#ABCDEF'), '#abcdef');
  assert.equal(externalImportService.normalizeColor('unsupported-color'), '#808080');
});

test('external resource types map to the bounded DexFlow domain', () => {
  assert.equal(externalImportService.normalizeResourceType('technology'), 'software');
  assert.equal(externalImportService.normalizeResourceType('equipment'), 'hardware');
  assert.equal(externalImportService.normalizeResourceType('operational'), 'economic');
});

test('external mapping decisions never propose importing access permissions', () => {
  const decisions = externalImportService.getExternalMappingDecisions();
  const roles = decisions.find((decision) => decision.id === 'project_roles');

  assert.ok(roles);
  assert.match(roles.description, /nunca otorgarán acceso/);
  assert.equal(roles.options.some((option) => /administrador/i.test(option)), false);
});
