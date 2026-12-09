import nock from 'nock';

// Each test file loads its own nock instance, which patches the global fetch. When Jest runs
// files in one process (e.g. CI with a single worker), a previous file's instance would keep
// intercepting requests meant for the next one. Releasing it after each file keeps them isolated.
afterAll(() => {
  nock.cleanAll();
  nock.restore();
});
