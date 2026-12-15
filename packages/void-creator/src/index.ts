#!/usr/bin/env node
import * as NodeRuntime from '@effect/platform-node/NodeRuntime'
import * as NodeServices from '@effect/platform-node/NodeServices'
import { Effect } from 'effect'

import { voidCreatorCli } from './cli/index.js'

NodeRuntime.runMain(voidCreatorCli().pipe(Effect.provide(NodeServices.layer)))
