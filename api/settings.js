import { makeSettingsHandler } from '../lib/settings-handler.js'
import { getSql, hasDatabase } from '../lib/db.js'

export default makeSettingsHandler({ getSql, hasDatabase })
