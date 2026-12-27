import { randomBytes, timingSafeEqual } from "crypto"

export const REDIRECT_PORT = 8391
export const REDIRECT_URI = `http://localhost:${REDIRECT_PORT}/oauth2callback`

// The redirect only ever comes from a browser on this machine.
export const LISTEN_HOST = "127.0.0.1"

export const createState = () => randomBytes(32).toString("base64url")

const sameState = (received, expected) => {
  const a = Buffer.from(received ?? "")
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

const page = (res, status, html) => {
  res.writeHead(status, { "Content-Type": "text/html" })
  res.end(html)
}

// Resolves with the code from the redirect that carries our state. Any other
// request is answered and ignored, so the sign-in in progress carries on.
export const waitForAuthCode = (server, expectedState) =>
  new Promise((resolve, reject) => {
    server.on("error", reject)
    server.on("request", (req, res) => {
      const url =
        URL.canParse(req.url, REDIRECT_URI) && new URL(req.url, REDIRECT_URI)
      if (!url || url.pathname !== "/oauth2callback") {
        res.writeHead(404)
        res.end()
        return
      }
      if (!sameState(url.searchParams.get("state"), expectedState)) {
        page(
          res,
          400,
          "<h1>This link does not match the sign-in in progress</h1><p>Return to the terminal and open the link it shows.</p>",
        )
        return
      }
      const error = url.searchParams.get("error")
      const code = url.searchParams.get("code")
      if (error || !code) {
        page(
          res,
          200,
          "<h1>Authorization failed</h1><p>The terminal says why. You can close this tab.</p>",
        )
        reject(
          new Error(error ?? "The redirect carried no authorization code."),
        )
        return
      }
      page(
        res,
        200,
        "<h1>Authorization complete</h1><p>You can close this tab and return to the terminal.</p>",
      )
      resolve(code)
    })
  })
