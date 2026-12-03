import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
new Function(fs.readFileSync(new URL('../corrections.js', import.meta.url), 'utf8'))();
const { still, find } = globalThis.MeshCorrections;
const f = (wrong, fixed, point = '') => ({ status: 'accepted', wrong, fixed, point });
test('old lines that still say the mistake', () => {
  assert.ok(still('Renewal: all keratinocytes in the stratum basale are renewed every 2 to 3 days', f('Renewed every 2 to 3 days: all keratinocytes in the stratum basale', 'The epidermis is renewed about every 15 to 30 days by basal keratinocyte division')));
  assert.ok(still('Special sensory: taste from the posterior two-thirds of the tongue', f('Taste from posterior two-thirds of tongue', 'taste from posterior one-third of tongue')));
  assert.ok(still('Thymic cortex: keeps T cells that can recognize self peptides', f('it keeps T cells that recognize self peptides', 'it keeps T cells that recognize self MHC')));
});
test('lines that are already right, or about something else', () => {
  assert.ok(!still('Depolarization: voltage-gated sodium channels open rapidly → sodium rushes in → potential rises to about +30 mV', f('it rises up to about 30 mV, where voltage-gated sodium channels open rapidly', 'voltage-gated sodium channels open rapidly and it rises up to about +30 mV')));
  assert.ok(!still('Sensory: taste from the anterior two-thirds of the tongue and palate', f('Taste from posterior two-thirds of tongue', 'taste from posterior one-third of tongue')));
  assert.ok(!still('Exocytosis: infiltration of the epidermis by inflammatory cells', f('Exocytosis: infiltration of dermis with inflammatory cells', 'infiltration of epidermis with inflammatory cells')));
  assert.ok(!still('Pustule: discrete, pus-filled, raised lesion', f('Pustule: discrete, pastel, raised lesion', 'discrete, pus-filled, raised lesion')));
  assert.ok(!still('a b', { status: 'overridden', wrong: 'a b', fixed: 'c' }));
});
test('kept lines are left out', () => {
  const flag = f('Taste from posterior two-thirds of tongue', 'taste from posterior one-third of tongue');
  const lines = () => [{ section: 'S', sub: '', text: 'taste from the posterior two-thirds of the tongue', head: false }];
  assert.equal(find({ c: {} }, [flag], lines).length, 1);
  assert.equal(find({ c: {} }, [{ ...flag, keptLines: ['c|S||taste from the posterior two-thirds of the tongue'] }], lines).length, 0);
});

test('a line right in the correction itself is not called wrong', () => {
  const f = { status: 'accepted', wrong: 'There are no blood vessels in the dermis or the epidermis', fixed: 'There are no blood vessels in the epidermis; the dermis is vascular', point: 'No blood vessels in dermis or epidermis; nourished by underlying vasculature', pointFixed: 'No blood vessels in the epidermis; it is nourished by the underlying dermal vasculature' };
  assert.equal(globalThis.MeshCorrections.still('Epidermis: avascular (no blood vessels), so it is nourished by the underlying vasculature', f), false);
});
