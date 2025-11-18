import { httpRouter } from 'convex/server'

import { reductoWebhook } from './rulebookParsing'

const http = httpRouter()

http.route({
  path: '/webhooks/reducto',
  method: 'POST',
  handler: reductoWebhook,
})

export default http
