import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as api from '../index.mjs';
test('public package source and dependency boundary',()=>{assert.match(api.digest({source:'a'}),/^[a-f0-9]{64}$/);assert.notEqual(api.digest({source:'a'}),api.digest({source:'b'}));});
