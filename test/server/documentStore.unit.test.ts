/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { it } from 'node:test'
import assert from 'node:assert/strict'
import { reviewsCollection } from '../../data/mongodb'

void it('reads detached documents and updates one review by id', async () => {
  const first = await reviewsCollection.insert({
    product: 101, message: 'Fresh juice', author: 'reviewer@example.invalid', likesCount: 0, likedBy: []
  })
  await reviewsCollection.insert({
    product: 102, message: 'Orange juice', author: 'reviewer@example.invalid', likesCount: 0, likedBy: []
  })
  const review = await reviewsCollection.findOne({ _id: first })
  assert.ok(review)
  review.likedBy.push('another@example.invalid')
  assert.deepEqual((await reviewsCollection.findOne({ _id: first }))?.likedBy, [])

  const change = await reviewsCollection.update({ _id: first }, { $set: { message: 'Updated review' }, $inc: { likesCount: 1 } })
  assert.equal(change.modified, 1)
  assert.equal(change.original[0].message, 'Fresh juice')
  assert.equal(change.updated[0].likesCount, 1)
  assert.equal((await reviewsCollection.find({ product: 101 }))[0].message, 'Updated review')
  assert.equal(await reviewsCollection.count({ product: 102 }), 1)
  assert.equal((await reviewsCollection.find({ product: 102 }))[0].message, 'Orange juice')
})

void it('returns an empty update result for an unknown review', async () => {
  const change = await reviewsCollection.update({ _id: 'unknown-review' }, { $set: { message: 'Unused' } })
  assert.deepEqual(change, { modified: 0, original: [], updated: [] })
})
