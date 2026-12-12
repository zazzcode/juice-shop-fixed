/*
 * Copyright (c) 2014-2026 Bjoern Kimminich & the OWASP Juice Shop contributors.
 * SPDX-License-Identifier: MIT
 */

import { type Request, type Response } from 'express'
import * as security from '../lib/insecurity'
import * as db from '../data/mongodb'
import * as utils from '../lib/utils'

export function showProductReviews () {
  return (req: Request, res: Response) => {
    const product = Number(req.params.id)
    if (!Number.isSafeInteger(product) || product < 1) {
      return res.status(400).json({ error: 'Wrong Params' })
    }

    void db.reviewsCollection.find({ product }).then((reviews) => {
      const user = security.authenticatedUsers.from(req)
      for (const review of reviews) {
        if (user === undefined || review.likedBy.includes(user.data.email)) {
          review.liked = true
        }
      }
      res.json(utils.queryResultToJson(reviews))
    }, () => {
      res.status(400).json({ error: 'Wrong Params' })
    })
  }
}
