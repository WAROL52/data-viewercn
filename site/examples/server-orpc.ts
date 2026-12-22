import { ORPCError, os } from "@orpc/server"
import { z } from "zod"
import { RequestError } from "../../src/server/source"
import { source } from "./server"

// Your procedure base: authentication has put the reader in the context.
const signedIn = os.$context<{ userId?: string }>().use(({ context, next }) => {
  if (!context.userId) throw new ORPCError("UNAUTHORIZED")
  return next({ context: { userId: context.userId } })
})

export const router = {
  issues: {
    // The source checks the request itself: nothing to declare twice.
    query: signedIn.input(z.unknown()).handler(async ({ input, context, signal }) => {
      try {
        return await source.query(input, { userId: context.userId }, signal ? { signal } : {})
      } catch (error) {
        if (error instanceof RequestError)
          throw new ORPCError("BAD_REQUEST", { message: error.message })
        throw error
      }
    }),
  },
}
