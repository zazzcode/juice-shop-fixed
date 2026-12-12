/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'node:test'
import assert from 'node:assert/strict'
import type { Request, Response } from 'express'
import type { UserModel } from '@juice-shop/models/user'
import * as security from '../../lib/insecurity'

const fixture = { data: { id: 734 } as UserModel }

void it('rejects an expired cached session from a cookie lookup', (context) => {
  const issuedAt = Date.now()
  context.mock.timers.enable({ apis: ['Date'], now: issuedAt })
  const token = security.authorize(fixture)
  security.authenticatedUsers.put(token, fixture)
  assert.equal(security.authenticatedUsers.get(token), fixture)
  context.mock.timers.setTime(issuedAt + 6 * 60 * 60 * 1000)
  const cookies = { token }
  assert.equal(security.authenticatedUsers.get(cookies.token), undefined)
  assert.equal(security.authenticatedUsers.tokenOf(fixture.data), undefined)
})

void it('refuses purpose-specific tokens at the session cache boundary', () => {
  const token = security.authorize({ ...fixture, type: 'totp_setup_secret' })
  security.authenticatedUsers.put(token, fixture)
  assert.equal(security.authenticatedUsers.get(token), undefined)
  assert.equal(security.authenticatedUsers.from({ headers: { authorization: `Bearer ${token}` } } as Request), undefined)
})

void it('keeps a valid signature from repopulating a missing session', () => {
  const token = security.authorize(fixture)
  const response = { cookie: () => {} } as unknown as Response
  let calledNext = false
  assert.ok(security.verify(token))
  security.updateAuthenticatedUsers()({ cookies: { token } } as unknown as Request, response, () => { calledNext = true })
  assert.ok(calledNext)
  assert.equal(security.authenticatedUsers.get(token), undefined)
})

void it('invalidates credentials and their cached identities when the database generation changes', () => {
  const session = security.authorize(fixture)
  const pending = security.authorize({ type: 'password_valid_needs_second_factor_token', userId: fixture.data.id })
  security.authenticatedUsers.put(session, fixture)
  assert.equal(security.authenticatedUsers.get(session), fixture)
  assert.ok(security.verifiedClaims(pending))

  security.resetSessionGeneration()

  assert.equal(security.authenticatedUsers.get(session), undefined)
  assert.equal(security.authenticatedUsers.tokenOf(fixture.data), undefined)
  assert.equal(security.verify(session), false)
  assert.equal(security.verifiedClaims(pending), undefined)
  const current = security.authorize(fixture)
  security.authenticatedUsers.put(current, fixture)
  assert.equal(security.authenticatedUsers.get(current), fixture)
})

void it('rejects a previous process session under both the retained and a rotated operator key', () => {
  const directory = mkdtempSync(join(tmpdir(), 'juice-session-restart-'))
  try {
    const originalKey = join(directory, 'original.pem')
    const rotatedKey = join(directory, 'rotated.pem')
    for (const path of [originalKey, rotatedKey]) {
      const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
      writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
    }
    const run = (key: string, command: string, input?: string) => execFileSync(process.execPath,
      ['--import', 'tsx', '-e', command], {
        env: { ...process.env, NODE_ENV: 'test', JUICE_SHOP_SESSION_KEY_FILE: key },
        input,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      })
    const token = run(originalKey, `
      const { authorize } = require('./lib/insecurity.ts');
      process.stdout.write(authorize({data: {id: 734}}));
    `)
    const reuse = `
      const { readFileSync } = require('node:fs');
      const { verify, authenticatedUsers } = require('./lib/insecurity.ts');
      const previous = readFileSync(0, 'utf8');
      process.stdout.write(JSON.stringify([verify(previous), authenticatedUsers.get(previous) !== undefined]));
    `
    assert.deepEqual(JSON.parse(run(originalKey, reuse, token)), [false, false])
    assert.deepEqual(JSON.parse(run(rotatedKey, reuse, token)), [false, false])
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
