const test = require('node:test');
const assert = require('node:assert/strict');
const Country = require('../src/models/Country');
const University = require('../src/models/University');
const { getAvailableUniversityCountries } = require('../src/controllers/universityController');
const universityRoutes = require('../src/routes/universityRoutes');

function response() {
  return { json(data) { this.data = data; } };
}

test('available countries route is registered before the dynamic university id route', () => {
  const paths = universityRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => layer.route.path);

  assert.ok(paths.indexOf('/available-countries') >= 0);
  assert.ok(paths.indexOf('/available-countries') < paths.indexOf('/:id'));
});

test('available university countries returns only catalog countries in display order', async () => {
  const originalDistinct = University.distinct;
  const originalFind = Country.find;
  const ids = ['country-turkey', 'country-egypt'];
  const rows = [
    { code: 'EG', name: 'Egypt' },
    { code: 'TR', name: 'Turkey' },
  ];
  const calls = [];
  const query = {
    select(fields) { calls.push(['select', fields]); return this; },
    sort(fields) { calls.push(['sort', fields]); return this; },
    lean: async () => rows,
  };
  University.distinct = async (...args) => { calls.push(['distinct', ...args]); return ids; };
  Country.find = (...args) => { calls.push(['find', ...args]); return query; };

  try {
    const res = response();
    await getAvailableUniversityCountries({}, res, (error) => { throw error; });
    assert.deepEqual(res.data, rows);
    assert.deepEqual(calls[0], ['distinct', 'country', { country: { $ne: null } }]);
    assert.deepEqual(calls[1], ['find', { _id: { $in: ids } }]);
    assert.deepEqual(calls[2], ['select', 'name nameAr slug code heroImage featured']);
    assert.deepEqual(calls[3], ['sort', { name: 1 }]);
  } finally {
    University.distinct = originalDistinct;
    Country.find = originalFind;
  }
});

test('available university countries returns an empty list when the catalog has none', async () => {
  const originalDistinct = University.distinct;
  const originalFind = Country.find;
  University.distinct = async () => [];
  Country.find = () => { throw new Error('should not query countries for an empty catalog'); };

  try {
    const res = response();
    await getAvailableUniversityCountries({}, res, (error) => { throw error; });
    assert.deepEqual(res.data, []);
  } finally {
    University.distinct = originalDistinct;
    Country.find = originalFind;
  }
});
