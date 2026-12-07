const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadApiEnv } = require('../dist/config/load-env');

describe('loadApiEnv (Environment Loading)', () => {
  it('loads variables from the given env file without overwriting pre-existing process.env values', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-env-test-'));
    const tmpEnv = path.join(tmpDir, '.env');
    fs.writeFileSync(
      tmpEnv,
      'TEST_LOAD_NEW_VAR=loaded_from_file\nTEST_EXISTING_VAR=file_value\n',
      'utf8',
    );

    const prevNew = process.env.TEST_LOAD_NEW_VAR;
    const prevExisting = process.env.TEST_EXISTING_VAR;
    delete process.env.TEST_LOAD_NEW_VAR;
    process.env.TEST_EXISTING_VAR = 'already_set_value';

    try {
      loadApiEnv(tmpEnv);
      assert.equal(process.env.TEST_LOAD_NEW_VAR, 'loaded_from_file');
      assert.equal(process.env.TEST_EXISTING_VAR, 'already_set_value');
    } finally {
      if (prevNew === undefined) delete process.env.TEST_LOAD_NEW_VAR;
      else process.env.TEST_LOAD_NEW_VAR = prevNew;

      if (prevExisting === undefined) delete process.env.TEST_EXISTING_VAR;
      else process.env.TEST_EXISTING_VAR = prevExisting;

      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('does not throw when the env file does not exist', () => {
    const missingPath = path.join(os.tmpdir(), 'non-existent-api-env-file-12345.env');
    assert.doesNotThrow(() => loadApiEnv(missingPath));
  });
});
