import { definePluginEntry } from 'openclaw/plugin-sdk/plugin-entry'

import { createPluginDefinition } from './plugin.js'

export default definePluginEntry(createPluginDefinition())
