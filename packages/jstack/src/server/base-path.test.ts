import * as assert from "node:assert/strict"
import { describe, test } from "node:test"
import { z } from "zod"
import {
  createClient,
  dynamic,
  jstack,
  normalizeBasePath,
  Router,
} from "../../dist/server/index.js"

function buildApp(basePath?: string) {
  const j = jstack.init()
  const publicProcedure = j.procedure

  const postRouter = j.router({
    recent: publicProcedure.get(({ c }) => {
      return c.superjson({ title: "hello", count: 1 })
    }),
    byId: publicProcedure
      .input(z.object({ id: z.number() }))
      .get(({ c, input }) => {
        return c.superjson({ id: input.id })
      }),
    create: publicProcedure
      .input(z.object({ name: z.string() }))
      .post(({ c, input }) => {
        return c.superjson({ created: input.name })
      }),
  })

  const nestedRouter = new Router({
    nested: {
      item: publicProcedure.get(({ c }) => {
        return c.superjson({ nested: true })
      }),
    },
  })

  const lazyRouter = j.router({
    ping: publicProcedure.get(({ c }) => {
      return c.superjson({ ok: true })
    }),
  })

  const baseApi =
    basePath !== undefined ? j.router().basePath(basePath) : j.router()
  const api = baseApi
    .use(async (c, next) => {
      await next()
      c.res.headers.set("x-custom-mw", "applied")
    })
    .onError(j.defaults.errorHandler)

  return j.mergeRouters(api, {
    post: postRouter,
    nested: nestedRouter,
    lazy: dynamic(async () => ({ lazyRouter })),
  })
}

async function withMockFetch<T>(
  app: ReturnType<typeof buildApp>,
  fn: () => Promise<T>,
): Promise<T> {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init)
    return Promise.resolve(app.fetch(req))
  }
  try {
    return await fn()
  } finally {
    globalThis.fetch = originalFetch
  }
}

describe("custom basePath routing (#75)", () => {
  test("default /api basePath routes GET, query input, POST, nested, and dynamic sub-routers", async () => {
    const app = buildApp("/api")

    await withMockFetch(app, async () => {
      const client = createClient<typeof app>({
        baseUrl: "http://localhost:3000/api",
      })

      const res = await client.post.recent.$get()
      assert.equal(res.headers.get("x-custom-mw"), "applied")
      assert.deepEqual(await res.json(), { title: "hello", count: 1 })

      const byId = await (await client.post.byId.$get({ id: 42 })).json()
      assert.deepEqual(byId, { id: 42 })

      const created = await (
        await client.post.create.$post({ name: "first" })
      ).json()
      assert.deepEqual(created, { created: "first" })

      const lazy1 = await (await client.lazy.ping.$get()).json()
      const lazy2 = await (await client.lazy.ping.$get()).json()
      assert.deepEqual(lazy1, { ok: true })
      assert.deepEqual(lazy2, { ok: true })
    })
  })

  test("single-segment custom basePath (/internal) routes static, nested, and dynamic routers", async () => {
    const app = buildApp("/internal")

    // Old hardcoded /api path must not match when basePath is /internal.
    const oldApiRes = await app.fetch(
      new Request("http://localhost:3000/api/post/recent"),
    )
    assert.equal(oldApiRes.status, 404)

    await withMockFetch(app, async () => {
      const client = createClient<typeof app>({
        baseUrl: "http://localhost:3000/internal",
      })

      const res = await client.post.recent.$get()
      assert.equal(res.headers.get("x-custom-mw"), "applied")
      assert.deepEqual(await res.json(), { title: "hello", count: 1 })

      const byId = await (await client.post.byId.$get({ id: 7 })).json()
      assert.deepEqual(byId, { id: 7 })

      const created = await (
        await client.post.create.$post({ name: "internal-post" })
      ).json()
      assert.deepEqual(created, { created: "internal-post" })

      const nestedRes = await app.fetch(
        new Request("http://localhost:3000/internal/nested/nested/item"),
      )
      assert.equal(nestedRes.status, 200)

      const lazy1 = await (await client.lazy.ping.$get()).json()
      const lazy2 = await (await client.lazy.ping.$get()).json()
      assert.deepEqual(lazy1, { ok: true })
      assert.deepEqual(lazy2, { ok: true })
    })
  })

  test("multi-segment basePath (/api/rpc and /v1/api/rpc) routes static, nested, and dynamic routers", async () => {
    const app = buildApp("/api/rpc")

    await withMockFetch(app, async () => {
      const client = createClient<typeof app>({
        baseUrl: "http://localhost:3000/api/rpc",
      })

      const recent = await (await client.post.recent.$get()).json()
      assert.deepEqual(recent, { title: "hello", count: 1 })

      const created = await (
        await client.post.create.$post({ name: "rpc-post" })
      ).json()
      assert.deepEqual(created, { created: "rpc-post" })

      const nestedRes = await app.fetch(
        new Request("http://localhost:3000/api/rpc/nested/nested/item"),
      )
      assert.equal(nestedRes.status, 200)

      const lazy1 = await (await client.lazy.ping.$get()).json()
      const lazy2 = await (await client.lazy.ping.$get()).json()
      assert.deepEqual(lazy1, { ok: true })
      assert.deepEqual(lazy2, { ok: true })
    })

    const deepApp = buildApp("/v1/api/rpc")
    const deepRes = await deepApp.fetch(
      new Request("http://localhost:3000/v1/api/rpc/post/recent"),
    )
    assert.equal(deepRes.status, 200)
  })

  test("root basePath (no .basePath() call) routes sub-routers at top level", async () => {
    const app = buildApp(undefined)

    await withMockFetch(app, async () => {
      const client = createClient<typeof app>({
        baseUrl: "http://localhost:3000",
      })

      const recent = await (await client.post.recent.$get()).json()
      assert.deepEqual(recent, { title: "hello", count: 1 })

      const created = await (
        await client.post.create.$post({ name: "root-post" })
      ).json()
      assert.deepEqual(created, { created: "root-post" })

      const lazy1 = await (await client.lazy.ping.$get()).json()
      const lazy2 = await (await client.lazy.ping.$get()).json()
      assert.deepEqual(lazy1, { ok: true })
      assert.deepEqual(lazy2, { ok: true })
    })
  })

  test("trailing slashes on basePath and client baseUrl normalize cleanly without double slashes", async () => {
    const app = buildApp("/internal/")

    await withMockFetch(app, async () => {
      const client = createClient<typeof app>({
        baseUrl: "http://localhost:3000/internal/",
      })

      assert.equal(
        client.post.recent.$url().toString(),
        "http://localhost:3000/internal/post/recent",
      )
      assert.equal(
        client.post.recent.$url({ query: { page: "2" } }).toString(),
        "http://localhost:3000/internal/post/recent?page=2",
      )

      const recent = await (await client.post.recent.$get()).json()
      assert.deepEqual(recent, { title: "hello", count: 1 })
    })
  })

  test("chained .basePath() calls and normalizeBasePath edge cases work cleanly", async () => {
    assert.equal(normalizeBasePath(undefined), "")
    assert.equal(normalizeBasePath(""), "")
    assert.equal(normalizeBasePath("/"), "")
    assert.equal(normalizeBasePath("///"), "")
    assert.equal(normalizeBasePath("/internal/"), "/internal")
    assert.equal(normalizeBasePath("api/rpc/"), "/api/rpc")

    const j = jstack.init()
    const chainedApi = j.router().basePath("/api").basePath("/v2")
    const pingRouter = j.router({
      ping: j.procedure.get(({ c }) => c.superjson({ chained: true })),
    })
    const app = j.mergeRouters(chainedApi, { health: pingRouter })

    const res = await app.fetch(
      new Request("http://localhost:3000/api/v2/health/ping"),
    )
    assert.equal(res.status, 200)
  })

  test("unknown routers and Object.prototype keys return 404 safely", async () => {
    const app = buildApp("/internal")

    for (const pathname of [
      "/internal",
      "/internal/",
      "/internal/unknown/recent",
      "/internal/toString/recent",
      "/internal/constructor/recent",
      "/internal/__proto__/recent",
    ]) {
      const res = await app.fetch(
        new Request(`http://localhost:3000${pathname}`),
      )
      assert.equal(res.status, 404, `expected 404 for ${pathname}`)
    }
  })
})
