import { createServer } from "http"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  createState,
  LISTEN_HOST,
  REDIRECT_URI,
  waitForAuthCode,
} from "../../oauth-callback.js"

const STATE = createState()

let server
let outcome

const visit = (params, path = "/oauth2callback") =>
  fetch(
    `http://${LISTEN_HOST}:${server.address().port}${path}?${new URLSearchParams(params)}`,
  )

beforeEach(async () => {
  server = createServer()
  outcome = waitForAuthCode(server, STATE).then(
    (code) => ({ code }),
    (error) => ({ error: error.message }),
  )
  await new Promise((resolve) => server.listen(0, LISTEN_HOST, resolve))
})

afterEach(() => server.close())

describe("oauth callback", () => {
  it("keeps the redirect URI and listens on this machine only", () => {
    expect(REDIRECT_URI).toBe("http://localhost:8391/oauth2callback")
    expect(server.address().address).toBe("127.0.0.1")
  })

  it("makes a new state every time", () => {
    expect(createState()).not.toBe(createState())
    expect(createState().length).toBeGreaterThanOrEqual(43)
  })

  it("resolves with the code that carries the state", async () => {
    const response = await visit({ code: "abc", state: STATE })

    expect(response.status).toBe(200)
    expect(await outcome).toEqual({ code: "abc" })
  })

  it.each([
    ["no state", { code: "other" }],
    ["another state", { code: "other", state: createState() }],
    ["an error without the state", { error: "access_denied" }],
  ])("ignores %s and keeps waiting", async (_label, params) => {
    expect((await visit(params)).status).toBe(400)

    await visit({ code: "abc", state: STATE })
    expect(await outcome).toEqual({ code: "abc" })
  })

  it("reports a refusal in the terminal, not in the page", async () => {
    const response = await visit({ error: "<b>denied</b>", state: STATE })

    expect(await response.text()).not.toContain("denied")
    expect(await outcome).toEqual({ error: "<b>denied</b>" })
  })

  it("answers 404 elsewhere", async () => {
    expect((await visit({ code: "abc", state: STATE }, "/")).status).toBe(404)
  })
})
