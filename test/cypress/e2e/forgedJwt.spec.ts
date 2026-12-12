describe('session authentication', () => {
  const protectedResource = '/rest/user/authentication-details'

  it('returns authentication details for a normal application session', () => {
    cy.login({ email: 'admin', password: 'admin123' })
    cy.window().then((window) => {
      cy.request({
        url: protectedResource,
        headers: { Authorization: `Bearer ${window.localStorage.getItem('token')}` }
      }).its('status').should('equal', 200)
    })
  })

  for (const [caseName, authorization] of [
    ['missing credentials', undefined],
    ['non-session text', 'Bearer signed-out'],
    ['an empty bearer value', 'Bearer'],
    ['a different authorization scheme', 'Basic account'],
    ['a session label without credentials', 'session']
  ] as const) {
    it(`denies authentication details with ${caseName}`, () => {
      cy.request({
        url: protectedResource,
        headers: authorization === undefined ? {} : { Authorization: authorization },
        failOnStatusCode: false
      }).its('status').should('equal', 401)
    })
  }
})
