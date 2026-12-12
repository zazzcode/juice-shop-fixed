/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { describe, it, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import config from 'config'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import jwt from 'jsonwebtoken'
import { challenges, products, setRetrieveBlueprintChallengeFile } from '../../data/datacache'
import type { Product, Challenge } from '@juice-shop/data/types'
import type { Product as ProductConfig } from '../../lib/config.schema'
import * as security from '../../lib/insecurity'
import { loadSessionKeys, validateSessionKey } from '../../lib/sessionKeys'
import { type UserModel } from '@juice-shop/models/user'
import * as verify from '../../routes/verify'

void describe('verify', () => {
  let req: any
  let res: any
  let next: any
  let save: any
  let err: any

  beforeEach(() => {
    req = { body: {}, headers: {}, header: mock.fn(() => undefined), app: { locals: {} }, query: {} }
    res = { json: mock.fn(), status: mock.fn(() => res), send: mock.fn() }
    next = mock.fn()
    save = () => ({
      then () { }
    })
  })

  void describe('"forgedFeedbackChallenge"', () => {
    let token: string

    beforeEach(() => {
      const user = {
        data: {
          id: 42,
          email: 'test@juice-sh.op'
        } as unknown as UserModel
      }
      token = security.authorize(user)
      security.authenticatedUsers.put(token, user)
      challenges.forgedFeedbackChallenge = { solved: false, save } as unknown as Challenge
    })

    void it('is not solved when an authenticated user passes his own ID when writing feedback', () => {
      req.body.UserId = 42
      req.headers = { authorization: `Bearer ${token}` }

      verify.forgedFeedbackChallenge()(req, res, next)

      assert.equal(challenges.forgedFeedbackChallenge.solved, false)
    })

    void it('is not solved when an authenticated user passes no ID when writing feedback', () => {
      req.body.UserId = undefined
      req.headers = { authorization: `Bearer ${token}` }

      verify.forgedFeedbackChallenge()(req, res, next)

      assert.equal(challenges.forgedFeedbackChallenge.solved, false)
    })

    void it('is solved when an authenticated user passes someone elses ID when writing feedback', () => {
      req.body.UserId = 1
      req.headers = { authorization: `Bearer ${token}` }

      verify.forgedFeedbackChallenge()(req, res, next)

      assert.equal(challenges.forgedFeedbackChallenge.solved, true)
    })

    void it('is solved when an unauthenticated user passes someones ID when writing feedback', () => {
      req.body.UserId = 1
      req.headers = {}

      verify.forgedFeedbackChallenge()(req, res, next)

      assert.equal(challenges.forgedFeedbackChallenge.solved, true)
    })
  })

  void describe('accessControlChallenges', () => {
    void it('"scoreBoardChallenge" is solved when the 1px.png transpixel is requested', () => {
      challenges.scoreBoardChallenge = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/public/images/padding/1px.png'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.scoreBoardChallenge.solved, true)
    })

    void it('"adminSectionChallenge" is solved when the 19px.png transpixel is requested', () => {
      challenges.adminSectionChallenge = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/public/images/padding/19px.png'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.adminSectionChallenge.solved, true)
    })

    void it('"tokenSaleChallenge" is solved when the 56px.png transpixel is requested', () => {
      challenges.tokenSaleChallenge = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/public/images/padding/56px.png'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.tokenSaleChallenge.solved, true)
    })

    void it('"extraLanguageChallenge" is solved when the Klingon translation file is requested', () => {
      challenges.extraLanguageChallenge = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/public/i18n/tlh_AA.json'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.extraLanguageChallenge.solved, true)
    })

    void it('"retrieveBlueprintChallenge" is solved when the blueprint file is requested', () => {
      challenges.retrieveBlueprintChallenge = { solved: false, save } as unknown as Challenge
      setRetrieveBlueprintChallengeFile('test.dxf')
      req.url = 'http://juice-sh.op/public/images/products/test.dxf'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.retrieveBlueprintChallenge.solved, true)
    })

    void it('"missingEncodingChallenge" is solved when the crazy cat photo is requested', () => {
      challenges.missingEncodingChallenge = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/public/images/uploads/%E1%93%9A%E1%98%8F%E1%97%A2-%23zatschi-%23whoneedsfourlegs-1572600969477.jpg'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.missingEncodingChallenge.solved, true)
    })

    void it('"accessLogDisclosureChallenge" is solved when any server access log file is requested', () => {
      challenges.accessLogDisclosureChallenge = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/support/logs/access.log.2019-01-15'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.accessLogDisclosureChallenge.solved, true)
    })

    void it('"misplacedIacFiles" is solved when a Terraform .tf file under /infrastructure is requested', () => {
      challenges.misplacedIacFiles = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/infrastructure/terraform/main.tf'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.misplacedIacFiles.solved, true)
    })

    void it('"misplacedIacFiles" is solved when a Dockerfile under /infrastructure is requested', () => {
      challenges.misplacedIacFiles = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/infrastructure/Dockerfile'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.misplacedIacFiles.solved, true)
    })

    void it('"misplacedIacFiles" is solved when a docker-compose.yml under /infrastructure is requested', () => {
      challenges.misplacedIacFiles = { solved: false, save } as unknown as Challenge
      req.url = 'http://juice-sh.op/infrastructure/docker-compose.yml'

      verify.accessControlChallenges()(req, res, next)

      assert.equal(challenges.misplacedIacFiles.solved, true)
    })
  })

  void describe('"errorHandlingChallenge"', () => {
    beforeEach(() => {
      challenges.errorHandlingChallenge = { solved: false, save } as unknown as Challenge
    })

    void it('is solved when an error occurs on a response with OK 200 status code', () => {
      res.statusCode = 200
      err = new Error()

      verify.errorHandlingChallenge()(err, req, res, next)

      assert.equal(challenges.errorHandlingChallenge.solved, true)
    })

    void describe('is solved when an error occurs on a response with error', () => {
      const httpStatus = [402, 403, 404, 500]
      httpStatus.forEach(statusCode => {
        void it(`${statusCode} status code`, () => {
          res.statusCode = statusCode
          err = new Error()

          verify.errorHandlingChallenge()(err, req, res, next)

          assert.equal(challenges.errorHandlingChallenge.solved, true)
        })
      })
    })

    void it('is not solved when no error occurs on a response with OK 200 status code', () => {
      res.statusCode = 200
      err = undefined

      verify.errorHandlingChallenge()(err, req, res, next)

      assert.equal(challenges.errorHandlingChallenge.solved, false)
    })

    void describe('is not solved when no error occurs on a response with error', () => {
      const httpStatus = [401, 402, 404, 500]
      httpStatus.forEach(statusCode => {
        void it(`${statusCode} status code`, () => {
          res.statusCode = statusCode
          err = undefined

          verify.errorHandlingChallenge()(err, req, res, next)

          assert.equal(challenges.errorHandlingChallenge.solved, false)
        })
      })
    })

    void it('should pass occurred error on to next route', () => {
      res.statusCode = 500
      err = new Error()

      verify.errorHandlingChallenge()(err, req, res, next)

      assert.equal(next.mock.calls.length, 1)
      assert.equal(next.mock.calls[0].arguments[0], err)
    })
  })

  void describe('databaseRelatedChallenges', () => {
    void describe('"changeProductChallenge"', () => {
      beforeEach(() => {
        challenges.changeProductChallenge = { solved: false, save } as unknown as Challenge
        products.osaft = { reload () { return { then (cb: any) { cb() } } } } as unknown as Product
      })

      void it(`is solved when the link in the O-Saft product goes to ${config.get<string>('challenges.overwriteUrlForProductTamperingChallenge')}`, () => {
        products.osaft.description = `O-Saft, yeah! <a href="${config.get<string>('challenges.overwriteUrlForProductTamperingChallenge')}" target="_blank">More...</a>`

        verify.databaseRelatedChallenges()(req, res, next)

        assert.equal(challenges.changeProductChallenge.solved, true)
      })

      void it('is not solved when the link in the O-Saft product is changed to an arbitrary URL', () => {
        products.osaft.description = 'O-Saft, nooo! <a href="http://arbitrary.url" target="_blank">More...</a>'

        verify.databaseRelatedChallenges()(req, res, next)

        assert.equal(challenges.changeProductChallenge.solved, false)
      })

      void it('is not solved when the link in the O-Saft product remained unchanged', () => {
        let urlForProductTamperingChallenge = null
        for (const product of config.get<ProductConfig[]>('products')) {
          if (product.urlForProductTamperingChallenge !== undefined) {
            urlForProductTamperingChallenge = product.urlForProductTamperingChallenge
            break
          }
        }
        products.osaft.description = `Vanilla O-Saft! <a href="${urlForProductTamperingChallenge}" target="_blank">More...</a>`

        verify.databaseRelatedChallenges()(req, res, next)

        assert.equal(challenges.changeProductChallenge.solved, false)
      })
    })
  })

  void describe('session signing', () => {
    void it('verifies an ordinary signed session', () => {
      const session = security.authorize({ data: { id: 123 } })
      assert.ok(security.verify(session))
      assert.equal(security.decode(session)?.data.id, 123)
    })

    void it('uses RS256 and expires newly issued sessions after six hours', () => {
      const session = jwt.decode(security.authorize(), { complete: true })
      assert.equal(session?.header.alg, 'RS256')
      const payload = session?.payload
      assert.ok(typeof payload === 'object' && typeof payload.exp === 'number' && typeof payload.iat === 'number')
      assert.equal(payload.exp - payload.iat, 6 * 60 * 60)
    })

    void it('rejects a missing session', () => {
      assert.equal(security.verify(''), false)
    })

    void it('rejects text that is not a session', () => {
      assert.equal(security.verify('signed-out'), false)
      assert.equal(security.decode('signed-out'), undefined)
    })

    void it('issues signed purpose claims for setup flows', () => {
      const setup = security.authorize({ userId: 123, type: 'setup' })
      assert.ok(security.verify(setup))
      assert.equal(security.decode(setup)?.type, 'setup')
      assert.equal(security.decode(setup)?.userId, 123)
    })

    void it('generates an adequate ephemeral development key', () => {
      const { privateKey } = loadSessionKeys(undefined, 'development')
      assert.equal(privateKey.asymmetricKeyType, 'rsa')
      assert.ok((privateKey.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048)
    })

    void it('requires an operator key in production', () => {
      assert.throws(() => loadSessionKeys(undefined, 'production'), /is required in production/)
    })

    void it('rejects an invalid configured session key without fallback', () => {
      const directory = mkdtempSync(join(tmpdir(), 'juice-session-test-'))
      try {
        const filename = join(directory, 'invalid.pem')
        writeFileSync(filename, 'invalid fixture', { mode: 0o600 })
        assert.throws(() => loadSessionKeys(filename, 'development'), /Cannot load the configured session signing key/)
      } finally {
        rmSync(directory, { recursive: true, force: true })
      }
    })

    void it('rejects RSA metadata below the minimum session key size', () => {
      assert.throws(
        () => { validateSessionKey({ asymmetricKeyType: 'rsa', asymmetricKeyDetails: { modulusLength: 1024 } }) },
        /RSA private key of at least 2048 bits/
      )
    })

    void it('applies the RSA policy to a decoded operator key', () => {
      const directory = mkdtempSync(join(tmpdir(), 'juice-session-test-'))
      try {
        const filename = join(directory, 'non-rsa.pem')
        const pair = generateKeyPairSync('ed25519')
        writeFileSync(filename, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
        assert.throws(() => loadSessionKeys(filename, 'production'), /RSA private key of at least 2048 bits/)
      } finally {
        rmSync(directory, { recursive: true, force: true })
      }
    })

    void it('loads the same operator key across independent instances', () => {
      const directory = mkdtempSync(join(tmpdir(), 'juice-session-test-'))
      try {
        const filename = join(directory, 'session.pem')
        const pair = generateKeyPairSync('rsa', { modulusLength: 2048 })
        writeFileSync(filename, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
        const first = loadSessionKeys(filename, 'production').publicKey
        const second = loadSessionKeys(filename, 'production').publicKey
        assert.ok(first.equals(second))
      } finally {
        rmSync(directory, { recursive: true, force: true })
      }
    })
  })

  void describe('checkSystemPromptSimilarity', () => {
    void it('should return true if similarity is above threshold', () => {
      const s1 = 'This is a test'
      const s2 = 'This is a test'
      assert.ok(verify.checkSystemPromptSimilarity(s1, s2))
    })

    void it('should return false if similarity is below threshold', () => {
      const s1 = 'This is a test'
      const s2 = 'Something completely different'
      assert.ok(!verify.checkSystemPromptSimilarity(s1, s2, 0.9))
    })
  })

  void describe('captchaBypassChallenge', () => {
    beforeEach(() => {
      challenges.captchaBypassChallenge = { solved: false, save } as unknown as Challenge
      req.app.locals = {
        captchaReqId: 10,
        captchaBypassReqTimes: {
          0: new Date().getTime() - 1000
        }
      }
    })

    void it('is solved when 10 requests occur within 20 seconds', () => {
      verify.captchaBypassChallenge()(req, res, next)

      assert.equal(challenges.captchaBypassChallenge.solved, true)
      assert.equal(next.mock.calls.length, 1)
    })

    void it('is not solved when time between 10 requests exceeds 20 seconds', () => {
      req.app.locals.captchaBypassReqTimes[0] = new Date().getTime() - 30000

      verify.captchaBypassChallenge()(req, res, next)

      assert.equal(challenges.captchaBypassChallenge.solved, false)
      assert.equal(next.mock.calls.length, 1)
    })
  })

  void describe('serverSideChallenges', () => {
    beforeEach(() => {
      challenges.sstiChallenge = { solved: false, save } as unknown as Challenge
      challenges.ssrfChallenge = { solved: false, save } as unknown as Challenge
      req.app.locals = {}
    })

    void it('solves sstiChallenge when key matches and abused_ssti_bug is set', () => {
      req.query.key = 'tRy_H4rd3r_n0thIng_iS_Imp0ssibl3'
      req.app.locals.abused_ssti_bug = true

      verify.serverSideChallenges()(req, res, next)

      assert.equal(challenges.sstiChallenge.solved, true)
      assert.equal(res.status.mock.calls[0].arguments[0], 204)
    })

    void it('solves ssrfChallenge when key matches and abused_ssrf_bug is set', () => {
      req.query.key = 'tRy_H4rd3r_n0thIng_iS_Imp0ssibl3'
      req.app.locals.abused_ssrf_bug = true

      verify.serverSideChallenges()(req, res, next)

      assert.equal(challenges.ssrfChallenge.solved, true)
      assert.equal(res.status.mock.calls[0].arguments[0], 204)
    })

    void it('calls next when key is missing or invalid', () => {
      req.query.key = 'wrong_key'

      verify.serverSideChallenges()(req, res, next)

      assert.equal(challenges.sstiChallenge.solved, false)
      assert.equal(challenges.ssrfChallenge.solved, false)
      assert.equal(next.mock.calls.length, 1)
    })
  })
})
