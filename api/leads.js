import { makeLeadsHandler } from '../lib/leads-handler.js'
import { getSql, hasDatabase } from '../lib/db.js'

export default makeLeadsHandler({ getSql, hasDatabase })
