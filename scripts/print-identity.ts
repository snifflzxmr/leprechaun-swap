import { resolveBuildIdentity } from '../src/lib/build-identity.ts'

process.stdout.write(JSON.stringify(resolveBuildIdentity()))
